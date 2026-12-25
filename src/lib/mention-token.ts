/** Woran der Editor erkennt, dass jemand gerade eine Person (`@`) oder ein Issue (`#`) nennt */

export type MentionToken = { kind: "person" | "issue"; query: string; start: number };

/** Das Zeichen steht am Anfang eines Worts; was folgt, ist ein Login oder ein Wort aus dem Titel */
const TOKEN = /(?:^|[\s([{"'])([@#])([\p{L}\p{N}_.-]{0,40})$/u;

/** Zitat- und Listenzeichen und Einrückung davor */
const CONTAINER = /^(?:\s*(?:>|[-*+]\s|\d{1,9}[.)]\s))*\s*/;

/** Nach ``` steht im Kopf des Blocks kein weiteres `, sonst ist es Code in der Zeile */
const FENCE = /^(`{3,}(?!.*`)|~{3,})/;

/** Ob der Text in einem mit ``` oder ~~~ begonnenen Block endet */
function inFence(lines: string[]): boolean {
  const open = { mark: "" };
  for (const raw of lines) {
    const line = raw.replace(CONTAINER, "");
    const mark = FENCE.exec(line)?.[1] ?? "";
    if (!open.mark) open.mark = mark;
    else if (mark.startsWith(open.mark) && line.trim() === mark) open.mark = "";
  }
  return open.mark !== "";
}

const isIndented = (line: string) => /^(?: {4}|\t)/.test(line);

/** Vier Leerzeichen machen nur nach einer leeren Zeile Code, sonst gehören sie zum Absatz oder zur Liste darüber */
function inIndentedCode(lines: string[], line: string): boolean {
  const above = lines.findLast((other) => !isIndented(other) || !other.trim());
  return isIndented(line) && !above?.trim();
}

/** Was vor dem Cursor steht; null in Code, mitten im Wort und wenn dort kein `@` oder `#` anfängt */
export function mentionAt(text: string, cursor: number): MentionToken | null {
  const before = text.slice(0, cursor);
  const match = TOKEN.exec(before.slice(before.lastIndexOf("\n") + 1));
  // Im Wort: Der Cursor steht davor, nicht dahinter
  if (!match || /^[\p{L}\p{N}_]/u.test(text.slice(cursor))) return null;
  const lines = before.split("\n");
  const line = lines.pop() ?? "";
  if (inIndentedCode(lines, line) || (line.split("`").length - 1) % 2 === 1 || inFence(lines)) return null;
  const query = match[2] ?? "";
  return { kind: match[1] === "@" ? "person" : "issue", query, start: cursor - query.length - 1 };
}
