import { type BundledLanguage, bundledLanguagesInfo, type GrammarState, type Highlighter } from "shiki";
import { THEMES, withHighlighter } from "./highlighter.ts";

/**
 * Syntax-Highlighting mit Shiki, nur auf dem Server (ARCHITECTURE.md, Rendering). Der Browser bekommt je Zeile
 * fertiges HTML mit den Farben beider Themes als CSS-Variablen (--shiki-light, --shiki-dark); styles.css wählt.
 */

/** Ab dieser Größe oder Zeilenzahl wird nicht hervorgehoben, sondern Download angeboten */
export const HIGHLIGHT_MAX_BYTES = 512 * 1024;
export const HIGHLIGHT_MAX_LINES = 10_000;

/** Dateinamen ohne Endung, die Shiki unter anderem Namen kennt */
const BY_NAME = new Map(
  Object.entries({
    dockerfile: "docker",
    containerfile: "docker",
    makefile: "make",
    "cmakelists.txt": "cmake",
    justfile: "just",
    ".gitignore": "ini",
    ".editorconfig": "ini",
    ".env": "dotenv",
    "go.mod": "go",
    "cargo.lock": "toml",
  }),
);

/** Endungen, die in bundledLanguagesInfo weder als id noch als Alias stehen */
const BY_EXTENSION = new Map(
  Object.entries({
    mjs: "javascript",
    cjs: "javascript",
    mts: "typescript",
    cts: "typescript",
    yml: "yaml",
    htm: "html",
    md: "markdown",
    rs: "rust",
    py: "python",
    rb: "ruby",
    kt: "kotlin",
    sh: "shellscript",
    bash: "shellscript",
    zsh: "shellscript",
    h: "c",
    hpp: "cpp",
    cc: "cpp",
    cs: "csharp",
    jsonc: "jsonc",
    conf: "ini",
    container: "ini",
    service: "ini",
    svg: "xml",
    lock: "json",
  }),
);

const LANGUAGE_IDS = new Map<string, string>();
for (const info of bundledLanguagesInfo) {
  LANGUAGE_IDS.set(info.id, info.id);
  for (const alias of info.aliases ?? []) LANGUAGE_IDS.set(alias, info.id);
}

/** Sprache für einen Dateinamen, "text" wenn unbekannt */
export function languageFor(fileName: string): string {
  const name = fileName.split("/").pop()?.toLowerCase() ?? "";
  const extension = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1) : "";
  return BY_NAME.get(name) ?? LANGUAGE_IDS.get(BY_EXTENSION.get(extension) ?? extension) ?? "text";
}

/** Binär, wenn in den ersten 8000 Bytes ein Nullbyte steht (wie git, buffer_is_binary) */
export function isBinary(bytes: Uint8Array): boolean {
  const length = Math.min(bytes.length, 8000);
  for (let index = 0; index < length; index++) if (bytes[index] === 0) return true;
  return false;
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Zeilen als HTML ohne Farben, für Text und Sprachen, die Shiki nicht laden kann */
export function plainLines(code: string): string[] {
  return splitLines(code).map(escapeHtml);
}

/** Zerlegt in Zeilen; ein abschließender Zeilenumbruch ergibt keine leere letzte Zeile */
export function splitLines(code: string): string[] {
  const lines = code.split(/\r?\n/);
  if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

export type StyledToken = { content: string; style: string };

/** Längere Zeilen bleiben einfarbig: Bei manchen Grammatiken wächst die Rechenzeit mit dem Quadrat der Länge */
const MAX_LINE_LENGTH = 1_000;

/** So viele Zeichen rechnet Shiki am Stück; dazwischen kommen andere Anfragen dran */
const CHUNK_LENGTH = 2 * 1024;

/** So lange darf ein Text höchstens rechnen, der Rest bleibt einfarbig */
const BUDGET_MS = 2_000;

/** Zeilen in Stücken von rund CHUNK_LENGTH Zeichen */
export function chunkLines(lines: string[]): string[][] {
  const chunks: string[][] = [[]];
  const size = { current: 0 };
  for (const line of lines) {
    if (size.current > CHUNK_LENGTH) {
      chunks.push([]);
      size.current = 0;
    }
    chunks.at(-1)?.push(line);
    size.current += line.length + 1;
  }
  return chunks;
}

const styleOf = (htmlStyle: Record<string, string> | undefined) =>
  Object.entries(htmlStyle ?? {})
    .map(([key, value]) => `${key}:${value}`)
    .join(";");

const plainTokens = (content: string): StyledToken[] => (content ? [{ content, style: "" }] : []);

/**
 * Zerlegt Code in gefärbte Stücke je Zeile; null, wenn Shiki die Sprache nicht laden kann. Rechnet in Stücken und mit
 * Frist (`deadline`, Uhr von performance.now), damit eine Datei nicht den ganzen Server aufhält. Das Warten auf den
 * Highlighter zählt mit: Bei Andrang kommt eine Seite lieber einfarbig als spät.
 */
export async function highlightTokens(
  code: string,
  language: string,
  deadline = performance.now() + BUDGET_MS,
): Promise<StyledToken[][] | null> {
  try {
    const tokens = await withHighlighter(language, (shiki) => tokenize(shiki, code, language, deadline), deadline);
    return tokens ?? code.split(/\r?\n/).map(plainTokens);
  } catch (error) {
    console.error(`Highlighting failed for ${language}:`, error instanceof Error ? error.message : error);
    return null;
  }
}

async function tokenize(shiki: Highlighter, code: string, language: string, deadline: number) {
  const lines: StyledToken[][] = [];
  const last: { state?: GrammarState } = {};
  for (const chunk of chunkLines(code.split(/\r?\n/))) {
    if (performance.now() > deadline) {
      lines.push(...chunk.map(plainTokens));
      continue;
    }
    const { tokens, grammarState } = shiki.codeToTokens(chunk.join("\n"), {
      lang: language as BundledLanguage,
      themes: THEMES,
      defaultColor: false,
      tokenizeMaxLineLength: MAX_LINE_LENGTH,
      grammarState: last.state,
    });
    last.state = grammarState;
    lines.push(...tokens.map((line) => line.map(({ content, htmlStyle }) => ({ content, style: styleOf(htmlStyle) }))));
    await new Promise((resolve) => setImmediate(resolve));
  }
  return lines;
}

/** Hebt Code hervor und gibt eine HTML-Zeichenkette je Zeile zurück */
export async function highlightLines(code: string, language: string): Promise<string[]> {
  const tokens = language === "text" ? null : await highlightTokens(code, language);
  if (!tokens) return plainLines(code);
  const lines = tokens.map((line) =>
    line
      .map(({ content, style }) =>
        style ? `<span style="${escapeHtml(style)}">${escapeHtml(content)}</span>` : escapeHtml(content),
      )
      .join(""),
  );
  if (lines.length > 1 && lines[lines.length - 1] === "" && code.endsWith("\n")) lines.pop();
  return lines;
}
