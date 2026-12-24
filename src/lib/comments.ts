/** Anker eines Kommentars oder Reviews in der Timeline, derselbe wie in Forgejo (`html_url`): Links passen für beide */
export const commentAnchor = (id: number) => `issuecomment-${id}`;

/** Hängt `text` als Markdown-Zitat an den Entwurf; darunter eine leere Zeile zum Weiterschreiben */
export function appendQuote(draft: string, text: string): string {
  const quote = text
    .trim()
    .split(/\r?\n/)
    .map((line) => (line ? `> ${line}` : ">"))
    .join("\n");
  const before = draft.trimEnd();
  return `${before ? `${before}\n\n` : ""}${quote}\n\n`;
}
