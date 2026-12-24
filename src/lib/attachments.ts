/** Anhänge von Issues, Pull Requests und Kommentaren: Dateien hochladen und im Text verlinken */

/** Issue oder Pull Request, an den der Editor hochlädt, und die Grenze je Datei */
export type UploadTarget = { number: number; maxBytes: number };

const IMAGE = /\.(avif|gif|jpe?g|png|svg|webp)$/i;

/** Dateinamen erscheinen, wie sie sind: `__init__.py` nicht fett, `<b>` nicht als HTML */
const linkLabel = (text: string) => text.replace(/[[\]\\`*_~<&]/g, "\\$&").replace(/\s+/g, " ");

/** Markdown zum Anhang, wie Forgejos Editor es einfügt: Bilder erscheinen, alles andere ist ein Link */
export function attachmentMarkdown(name: string, uuid: string): string {
  return `${IMAGE.test(name) ? "!" : ""}[${linkLabel(name)}](/attachments/${uuid})`;
}

/** Platzhalter im Text, solange die Datei lädt; `text` ist übersetzt */
export const uploadPlaceholder = (text: string) => `[${linkLabel(text)}]()`;

/** Ein Textfeld: Inhalt und Auswahl */
export type FieldState = { text: string; start: number; end: number };

/** Setzt `insert` hinter die Auswahl in eine eigene Zeile, der Cursor steht danach dahinter */
export function insertLine({ text, end }: FieldState, insert: string): FieldState {
  const before = text.slice(0, end);
  const start = before === "" || before.endsWith("\n") ? before : `${before}\n`;
  const line = `${start}${insert}\n`;
  return { text: line + text.slice(end), start: line.length, end: line.length };
}

/**
 * Tauscht den Platzhalter gegen `markdown`, ohne den Cursor im Text zu verschieben; leer entfernt seine ganze Zeile.
 * Hat jemand den Platzhalter gelöscht, kommt das Markdown ans Ende.
 */
export function replacePlaceholder(state: FieldState, placeholder: string, markdown: string): FieldState {
  const at = state.text.indexOf(placeholder);
  if (at < 0)
    return markdown ? { ...state, text: insertLine({ ...state, end: state.text.length }, markdown).text } : state;
  const after = at + placeholder.length;
  const cut = markdown === "" && state.text[after] === "\n" ? after + 1 : after;
  const move = (position: number) =>
    position <= at ? position : position >= cut ? position + markdown.length - (cut - at) : at + markdown.length;
  return {
    text: state.text.slice(0, at) + markdown + state.text.slice(cut),
    start: move(state.start),
    end: move(state.end),
  };
}

/** Ziel des Uploads (src/server/attachments.ts); der Name geht als Parameter mit, die Datei als Inhalt */
export const issueUploadPath = (owner: string, repo: string, number: number, name: string) =>
  `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/${number}/upload?name=${encodeURIComponent(name)}`;
