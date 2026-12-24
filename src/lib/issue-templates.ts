import type { Label } from "./types.ts";

/** Vorlagen für neue Issues: Felder der Formulare, ihre Prüfung und das Markdown, das Forgejo daraus macht */

export type TemplateSummary = { file: string; name: string; about: string };

export type ContactLink = { name: string; url: string; about: string };

/** Womit ein neues Issue anfangen kann; `blank`: auch ohne Vorlage */
export type TemplateChoice = { templates: TemplateSummary[]; links: ContactLink[]; blank: boolean };

/** `html`: die Beschriftung als gesäubertes HTML, sie darf Links enthalten */
export type FieldOption = { label: string; html: string; required: boolean; inForm: boolean; inContent: boolean };

type FieldBase = {
  id: string;
  label: string;
  /** Die Beschriftung steht nicht im Issue */
  hideLabel: boolean;
  /** Beschreibung als gesäubertes HTML */
  hint: string;
  required: boolean;
  inForm: boolean;
  inContent: boolean;
};

export type TemplateField =
  | { type: "markdown"; id: string; text: string; html: string; inForm: boolean; inContent: boolean }
  | (FieldBase & { type: "input"; value: string; placeholder: string; numeric: boolean; pattern: string })
  | (FieldBase & { type: "textarea"; value: string; placeholder: string; render: string })
  | (FieldBase & { type: "dropdown"; options: string[]; multiple: boolean; list: boolean; preset: number | null })
  | (FieldBase & { type: "checkboxes"; options: FieldOption[] });

/** Eine Vorlage zum Ausfüllen: ein Formular mit `fields` oder Markdown in `content` */
export type IssueTemplate = {
  title: string;
  content: string;
  fields: TemplateField[];
  ref: string;
  /** Labels der Vorlage, die es gibt */
  labels: Label[];
  /**
   * Ob die Person sie sicher setzen darf. Ein Recht nur auf Issues nennt die API nicht; mitgeschickt werden sie
   * deshalb immer, ohne Recht übergeht Forgejo sie
   */
  mayLabel: boolean;
};

/** Text der Eingaben, Stellen der gewählten Optionen (ab 0) */
export type FieldValue = { text: string; chosen: number[] };
export type FieldValues = Record<string, FieldValue>;

const NOTHING: FieldValue = { text: "", chosen: [] };

export const fieldValue = (values: FieldValues, id: string): FieldValue => values[id] ?? NOTHING;

export const initialValues = (fields: TemplateField[]): FieldValues =>
  Object.fromEntries(
    fields.map((field) => [
      field.id,
      {
        text: field.type === "input" || field.type === "textarea" ? field.value : "",
        chosen: field.type === "dropdown" && field.preset !== null ? [field.preset] : [],
      },
    ]),
  );

export type FieldProblem = "required" | "number" | "pattern";

/** Wie das Attribut `pattern` in HTML: der ganze Text muss passen; einen ungültigen Ausdruck übergeht der Browser */
function matches(pattern: string, text: string): boolean {
  try {
    return new RegExp(`^(?:${pattern})$`, "v").test(text);
  } catch {
    return true;
  }
}

/** Zahlen wie in `<input type="number">` */
const NUMBER = /^-?(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?$/;

/** Was an einer Eingabe fehlt oder falsch ist. Forgejo prüft das nur im Browser, die API nimmt alles an */
export function fieldProblem(field: TemplateField, value: FieldValue): FieldProblem | null {
  if (field.type === "markdown" || !field.inForm) return null;
  if (field.type === "checkboxes") {
    const missing = field.options.some(
      (option, index) => option.required && option.inForm && !value.chosen.includes(index),
    );
    return missing ? "required" : null;
  }
  if (field.type === "dropdown") return field.required && value.chosen.length === 0 ? "required" : null;
  const text = value.text.trim();
  if (text === "") return field.required ? "required" : null;
  if (field.type === "input" && field.numeric && !NUMBER.test(text)) return "number";
  if (field.type === "input" && field.pattern && !matches(field.pattern, value.text)) return "pattern";
  return null;
}

const NO_RESPONSE = "_No response_";

/** Codeblock; die Umzäunung ist länger als jede Folge von Backticks im Text */
function codeBlock(text: string, language: string): string {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  return `${fence}${language}\n${text}\n${fence}`;
}

function answer(field: Exclude<TemplateField, { type: "markdown" }>, value: FieldValue): string {
  const text = value.text.trim();
  switch (field.type) {
    case "input":
      return text || NO_RESPONSE;
    case "textarea":
      if (!text) return NO_RESPONSE;
      return field.render ? codeBlock(text, field.render) : text;
    case "dropdown": {
      const chosen = field.options.filter((_, index) => value.chosen.includes(index));
      if (chosen.length === 0) return NO_RESPONSE;
      return field.list ? chosen.map((option) => `- ${option}`).join("\n") : chosen.join(", ");
    }
    case "checkboxes":
      return field.options
        .map((option, index) => ({ option, checked: value.chosen.includes(index) }))
        .filter(({ option }) => option.inContent)
        .map(({ option, checked }) => `- [${checked ? "x" : " "}] ${option.label}`)
        .join("\n");
  }
}

/** Das ausgefüllte Formular als Markdown, gleich dem, was Forgejo 17.0.5 aus demselben Formular macht (gemessen) */
export const toMarkdown = (fields: TemplateField[], values: FieldValues): string =>
  fields
    .filter((field) => field.inContent)
    .map((field) => {
      if (field.type === "markdown") return `${field.text}\n\n`;
      const heading = field.hideLabel ? "" : `### ${field.label}\n\n`;
      return `${heading}${answer(field, fieldValue(values, field.id))}\n\n`;
    })
    .join("");
