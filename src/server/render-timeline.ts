import type { TimelineItem } from "../lib/types.ts";
import { renderMarkdown } from "./markdown.ts";

/** Rendert den Text von Kommentaren und Reviews der Timeline; ohne Ergebnis bleibt das HTML leer */
export function renderItems(items: TimelineItem[], owner: string, repo: string): Promise<TimelineItem[]> {
  return Promise.all(
    items.map(async (item) => {
      if ((item.kind !== "comment" && item.kind !== "review") || !item.body) return item;
      const html = await renderMarkdown(item.body, { owner, repo, kind: "comment" });
      return { ...item, bodyHtml: html.ok ? html.data : "" };
    }),
  );
}
