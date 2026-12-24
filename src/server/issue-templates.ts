import type { FieldOption, IssueTemplate, TemplateChoice, TemplateField } from "../lib/issue-templates.ts";
import type { Label } from "../lib/types.ts";
import { call, forgejo } from "./forgejo/client.ts";
import type { Result } from "./forgejo/errors.ts";
import type { components } from "./forgejo/schema.gen.ts";
import { loadRepoAndOrgLabels } from "./label-list.ts";
import { renderMarkdown } from "./markdown.ts";

/**
 * Vorlagen für neue Issues aus dem Standard-Branch: `GET …/issue_templates` liest sie und übergeht ungültige,
 * `GET …/issue_config` nennt Links und ob es ohne Vorlage geht. Attribute der Felder sind untypisiert.
 */

type S = components["schemas"];
type Loose = Record<string, unknown>;

const str = (value: unknown): string =>
  typeof value === "string" ? value : typeof value === "number" ? String(value) : "";
const loose = (value: unknown): Loose => (typeof value === "object" && value !== null ? (value as Loose) : {});
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** Ohne Angabe steht ein Feld im Formular und im Issue */
const visibility = (visible: unknown) => {
  const places = list(visible);
  return {
    inForm: places.length === 0 || places.includes("form"),
    inContent: places.length === 0 || places.includes("content"),
  };
};

const toOption = (value: unknown): FieldOption => {
  const option = loose(value);
  return { label: str(option.label), html: "", required: option.required === true, ...visibility(option.visible) };
};

/** Ein Feld der Vorlage, noch ohne HTML; unbekannte Arten fallen weg */
export function toField(field: S["IssueFormField"]): TemplateField | null {
  const attributes = loose(field.attributes);
  const rules = loose(field.validations);
  const id = field.id ?? "";
  const seen = visibility(field.visible);
  const base = {
    id,
    label: str(attributes.label),
    hideLabel: attributes.hide_label === true,
    hint: str(attributes.description),
    required: rules.required === true,
    ...seen,
  };
  const value = str(attributes.value);
  const placeholder = str(attributes.placeholder);
  switch (field.type) {
    case "markdown":
      return { type: "markdown", id, text: value, html: "", ...seen };
    case "input":
      return {
        ...base,
        type: "input",
        value,
        placeholder,
        numeric: rules.is_number === true,
        pattern: str(rules.regex),
      };
    case "textarea":
      return { ...base, type: "textarea", value, placeholder, render: str(attributes.render) };
    case "dropdown": {
      const options = list(attributes.options).map(str);
      const preset = attributes.default;
      return {
        ...base,
        type: "dropdown",
        options,
        multiple: attributes.multiple === true,
        list: attributes.list === true,
        preset: typeof preset === "number" && preset >= 0 && preset < options.length ? preset : null,
      };
    }
    case "checkboxes":
      return { ...base, type: "checkboxes", options: list(attributes.options).map(toOption) };
    default:
      return null;
  }
}

/** Texte und Beschreibungen des Formulars als gesäubertes HTML */
async function withHtml(field: TemplateField, owner: string, repo: string): Promise<TemplateField> {
  const toHtml = async (source: string) => {
    const rendered = source ? await renderMarkdown(source, { owner, repo, kind: "document" }) : null;
    return rendered?.ok ? rendered.data : "";
  };
  if (field.type === "markdown") return { ...field, html: field.inForm ? await toHtml(field.text) : "" };
  const hint = await toHtml(field.hint);
  if (field.type !== "checkboxes") return { ...field, hint };
  const options = await Promise.all(
    field.options.map(async (option) => ({ ...option, html: await toHtml(option.label) })),
  );
  return { ...field, hint, options };
}

export function toChoice(templates: S["IssueTemplate"][], config: S["IssueConfig"] | null): TemplateChoice {
  return {
    templates: templates.map((template) => ({
      file: template.file_name ?? "",
      name: template.name || (template.file_name ?? ""),
      about: template.about ?? "",
    })),
    // Die Adressen schreibt, wer im Repo schreiben darf; nur echte Webseiten
    links: (config?.contact_links ?? [])
      .map((link) => ({ name: link.name ?? "", url: link.url ?? "", about: link.about ?? "" }))
      .filter((link) => /^https?:\/\//i.test(link.url)),
    blank: config?.blank_issues_enabled ?? true,
  };
}

/** Ohne Vorlagen antwortet die API mit null; 404 heißt hier, dass die Person den Code nicht lesen darf */
async function loadTemplates(owner: string, repo: string): Promise<Result<S["IssueTemplate"][]>> {
  const params = { path: { owner, repo } };
  const result = await call(() => forgejo().GET("/repos/{owner}/{repo}/issue_templates", { params }));
  if (result.ok) return { ok: true, data: result.data ?? [] };
  return result.error === "not_found" ? { ok: true, data: [] } : result;
}

export async function loadTemplateChoice(owner: string, repo: string): Promise<Result<TemplateChoice>> {
  const params = { path: { owner, repo } };
  const [templates, config] = await Promise.all([
    loadTemplates(owner, repo),
    call(() => forgejo().GET("/repos/{owner}/{repo}/issue_config", { params })),
  ]);
  if (!templates.ok) return templates;
  if (!config.ok && config.error !== "not_found") return config;
  return { ok: true, data: toChoice(templates.data, config.ok ? config.data : null) };
}

const byName = (labels: Label[], names: string[]) => {
  const wanted = new Set(names.map((name) => name.toLowerCase()));
  return labels.filter((label) => wanted.has(label.name.toLowerCase()));
};

export async function loadTemplate(owner: string, repo: string, file: string): Promise<Result<IssueTemplate>> {
  const templates = await loadTemplates(owner, repo);
  if (!templates.ok) return templates;
  const template = templates.data.find((candidate) => candidate.file_name === file);
  if (!template) return { ok: false, error: "not_found" };
  const names = template.labels ?? [];
  const [fields, repoResult, labels] = await Promise.all([
    Promise.all(
      (template.body ?? []).flatMap((field) => toField(field) ?? []).map((field) => withHtml(field, owner, repo)),
    ),
    call(() => forgejo().GET("/repos/{owner}/{repo}", { params: { path: { owner, repo } } })),
    names.length > 0 ? loadRepoAndOrgLabels(owner, repo) : [],
  ]);
  return {
    ok: true,
    data: {
      title: template.title ?? "",
      content: (template.content ?? "").trimStart(),
      fields,
      // Ohne Angabe kommt „refs/heads/“
      ref: template.ref?.replace(/^refs\/heads\/$/, "") ?? "",
      labels: byName(labels, names),
      mayLabel: repoResult.ok && (repoResult.data.permissions?.push ?? false),
    },
  };
}
