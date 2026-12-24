import { Marked, type Tokens } from "marked";
import sanitizeHtml from "sanitize-html";
import { rewriteForgejoLink } from "../lib/forgejo-links.ts";
import { encodePath, parentPath } from "../lib/paths.ts";
import { config } from "./config.ts";
import { call, forgejo, isSignedIn } from "./forgejo/client.ts";
import type { Result } from "./forgejo/errors.ts";

/**
 * Markdown rendert Forgejo selbst (POST /markdown mit Repo-Kontext), damit es aussieht wie dort. Forgejo beantwortet
 * das nur mit Token; ohne FORGEJO_RENDER_TOKEN und ohne Anmeldung rendert Verzweigt mit marked (GFM) und baut die Links wie Forgejo.
 * In beiden Fällen wird das HTML gesäubert und seine Links auf Verzweigt umgeschrieben (ARCHITECTURE.md, Rendering).
 */

/**
 * Forgejos UI rendert auf zwei Arten (gemessen mit 17.0.5): `comment` für Issues, Pull Requests, Kommentare und
 * Releases, mit <br> für einfache Zeilenumbrüche und `#3` als Link; `document` für Dateien und die Texte in
 * Issue-Formularen, ohne beides.
 */
export type MarkdownContext = {
  owner: string;
  repo: string;
  kind: "comment" | "document";
  ref?: string;
  path?: string;
};

const ALLOWED_TAGS = [
  ...sanitizeHtml.defaults.allowedTags,
  "img",
  "picture",
  "source",
  "del",
  "ins",
  "s",
  "sup",
  "sub",
  "kbd",
  "details",
  "summary",
  "input",
  "span",
  "div",
  "h1",
  "h2",
];

/**
 * Klassen wie in Forgejos Sanitizer (modules/markup/sanitizer.go), alle anderen fallen weg: Beliebige Klassen wären
 * Utility-Klassen von Verzweigt, mit denen ein README die Oberfläche überdecken könnte (fixed inset-0 z-50).
 */
const ALLOWED_CLASSES: Record<string, (string | RegExp)[]> = {
  "*": [],
  pre: ["code-block", "is-loading"],
  code: ["chroma", "display", "is-loading", "code-inner", /^language-[\w-]+$/],
  span: ["emoji", "color-preview", "ambiguous-code-point", /^[a-z][a-z0-9]{0,2}$/],
  p: ["attention-title"],
  blockquote: ["attention-header", /^attention-\w+$/],
  strong: [/^attention-\w+$/],
  li: ["task-list-item", "unchecked", "checked", "indeterminate"],
  a: ["ref-issue", "ref-external-issue", "mention"],
  img: ["emoji"],
};

/** Säubert gerendertes HTML und schreibt Links und Bilder um; `forgejoBase` ist die Basis-URL der Instanz */
export function sanitizeMarkdown(html: string, forgejoBase: string, base = forgejoBase): string {
  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      "*": ["class", "id", "title", "align", "dir", "lang", "aria-label"],
      a: ["href", "name", "rel"],
      img: ["src", "alt", "width", "height", "loading"],
      source: ["srcset", "media", "type"],
      input: ["type", "checked", "disabled", "aria-label"],
      td: ["colspan", "rowspan", "align"],
      th: ["colspan", "rowspan", "align", "scope"],
      ol: ["start", "type"],
      details: ["open"],
      pre: ["tabindex"],
    },
    allowedClasses: ALLOWED_CLASSES,
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["http", "https"] },
    allowProtocolRelative: false,
    transformTags: {
      // Breite Codeblöcke scrollen; mit tabindex auch mit der Tastatur (WCAG 2.1.1, axe scrollable-region-focusable)
      pre: (tagName, attribs) => ({ tagName, attribs: { ...attribs, tabindex: "0" } }),
      a: (tagName, attribs) => {
        if (!attribs.href) return { tagName, attribs };
        const { href, internal } = rewriteForgejoLink(
          resolveRelative(issueRefHref(attribs, forgejoBase, base), base),
          forgejoBase,
        );
        return {
          tagName,
          attribs: internal ? { ...attribs, href, rel: "" } : { ...attribs, href, rel: "noopener noreferrer nofollow" },
        };
      },
      img: (tagName, attribs) => {
        // Relative Pfade auch aus rohem HTML im Markdown (<img src="./assets/logo.svg">) im Kontext auflösen
        const src = attribs.src
          ? rewriteForgejoLink(resolveRelative(attribs.src, base), forgejoBase, "image").href
          : "";
        return { tagName, attribs: { ...attribs, src, loading: "lazy" } };
      },
      // <picture><source srcset="./logo-dark.png 2x"> wie das Bild: jede Adresse der Liste auf die Rohdatei
      source: (tagName, attribs) => {
        if (!attribs.srcset) return { tagName, attribs };
        const srcset = attribs.srcset
          .split(",")
          .map((candidate) => {
            const [url = "", ...descriptor] = candidate.trim().split(/\s+/);
            const href = rewriteForgejoLink(resolveRelative(url, base), forgejoBase, "image").href;
            return [href, ...descriptor].join(" ");
          })
          .join(", ");
        return { tagName, attribs: { ...attribs, srcset } };
      },
      // Nur Checkboxen von Aufgabenlisten, immer schreibgeschützt; das Zeichen als Name, damit Screenreader den Zustand
      // ohne übersetzten Text vorlesen (der Server kennt beim Säubern die Sprache nicht)
      input: (tagName, attribs) => {
        if (attribs.type !== "checkbox") return { tagName, attribs: {} };
        const checked = attribs.checked !== undefined;
        return {
          tagName,
          attribs: {
            type: "checkbox",
            disabled: "",
            "aria-label": checked ? "☑" : "☐",
            ...(checked ? { checked: "" } : {}),
          },
        };
      },
    },
    exclusiveFilter: (frame) => frame.tag === "input" && frame.attribs.type !== "checkbox",
  });
}

/** URL des Ordners im Forgejo-UI, gegen den relative Links aufgelöst werden (wie Forgejos eigener Kontext) */
export function contextUrl(forgejoBase: string, context: Omit<MarkdownContext, "kind">): string {
  const repo = `${forgejoBase}/${encodeURIComponent(context.owner)}/${encodeURIComponent(context.repo)}`;
  if (!context.ref) return repo;
  const folder = parentPath(context.path ?? "");
  return `${repo}/src/branch/${encodePath(context.ref)}${folder ? `/${encodePath(folder)}` : ""}`;
}

/**
 * `#3` ohne Repo davor: POST /markdown kennt nur den Kontext, nicht das Repo, und verlinkt auf {instanz}/issues/3
 * (gemessen mit Forgejo 17.0.5). Gemeint ist das Repo, in dem der Text steht.
 */
function issueRefHref(
  { href = "", class: className }: Record<string, string>,
  forgejoBase: string,
  base: string,
): string {
  const match = className === "ref-issue" && href.startsWith(`${forgejoBase}/`) && base.startsWith(`${forgejoBase}/`);
  const path = match ? href.slice(forgejoBase.length) : "";
  if (!/^\/(issues|pulls)\/\d+$/.test(path)) return href;
  const [owner, repo] = base.slice(forgejoBase.length + 1).split("/");
  return `${forgejoBase}/${owner}/${repo}${path}`;
}

/** Relativer Link → absolute Forgejo-URL im Kontext; alles mit Schema, Anker oder Wurzelpfad bleibt */
export function resolveRelative(href: string, base: string): string {
  if (/^([a-z][a-z0-9+.-]*:|#|\/)/i.test(href)) return href;
  return new URL(href, `${base}/`).toString();
}

/** Hinweise wie bei GitHub; Forgejo erkennt dieselben fünf (modules/markup/markdown/callout/github.go) */
const ATTENTION = /^\[!(note|tip|important|warning|caution)\][ \t]*\n?/i;

type Attention = Tokens.Blockquote & { attention?: string };

/**
 * `> [!NOTE]` am Anfang eines Zitats: merkt die Art am Zitat und nimmt die Markierung aus dem Text, wie Forgejos
 * GitHubCalloutTransformer; der Renderer unten gibt dann dessen HTML aus.
 */
function markAttention(quote: Attention): void {
  const paragraph = quote.tokens[0] as Tokens.Paragraph | undefined;
  if (paragraph?.type !== "paragraph") return;
  const first = paragraph.tokens[0] as Tokens.Text | undefined;
  const match = first?.type === "text" ? ATTENTION.exec(first.text) : null;
  if (!first || !match?.[1]) return;
  quote.attention = match[1].toLowerCase();
  first.text = first.text.slice(match[0].length);
  first.raw = first.raw.slice(match[0].length);
  if (first.text === "") paragraph.tokens.shift();
  if (paragraph.tokens.length === 0) quote.tokens.shift();
}

/** Rendert ohne Forgejo: GFM mit marked, relative Links und Hinweise (`attention-*`) wie Forgejo */
export function renderLocally(text: string, base: string, breaks = false): string {
  const marked = new Marked({ gfm: true, breaks, async: false });
  marked.use({
    walkTokens: (token) => {
      if (token.type === "link" || token.type === "image") token.href = resolveRelative(token.href, base);
      if (token.type === "blockquote") markAttention(token as Attention);
    },
    renderer: {
      blockquote(token: Attention) {
        const type = token.attention;
        if (!type) return false;
        const title = `${type.charAt(0).toUpperCase()}${type.slice(1)}`;
        return `<blockquote class="attention-header attention-${type}"><p class="attention-title"><strong class="attention-${type}">${title}</strong></p>\n${this.parser.parse(token.tokens)}</blockquote>\n`;
      },
    },
  });
  return marked.parse(text) as string;
}

/** Rendert Markdown im Kontext eines Repos und Refs; relative Links zeigen dann auf Dateien dieses Refs */
export async function renderMarkdown(text: string, context: MarkdownContext): Promise<Result<string>> {
  const { FORGEJO_URL, FORGEJO_RENDER_TOKEN } = config();
  const base = contextUrl(FORGEJO_URL, context);
  // Angemeldet rendert Forgejo auch ohne Render-Token, mit dem Token der Person (src/server/forgejo/client.ts)
  if (!FORGEJO_RENDER_TOKEN && !(await isSignedIn()))
    return {
      ok: true,
      data: sanitizeMarkdown(renderLocally(text, base, context.kind === "comment"), FORGEJO_URL, base),
    };
  const result = await call(() =>
    forgejo().POST("/markdown", {
      body: { Text: text, Mode: context.kind === "comment" ? "comment" : "gfm", Context: base, Wiki: false },
      headers: FORGEJO_RENDER_TOKEN ? { Authorization: `token ${FORGEJO_RENDER_TOKEN}` } : {},
      parseAs: "text",
    }),
  );
  if (!result.ok) return result;
  return { ok: true, data: sanitizeMarkdown(result.data as unknown as string, FORGEJO_URL, base) };
}
