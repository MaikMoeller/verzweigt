import { unwrap } from "./fns/shared.ts";
import type { Result } from "./forgejo/errors.ts";

/** So viele Branches und so viele Tags zeigt die Auswahl höchstens; die API kann nach dem Namen nicht suchen */
export const REF_LIMIT = 1000;
/** Mehr Anfragen stellt eine Liste nie, auch wenn Forgejo sehr kleine Seiten liefert */
const MAX_PAGES = 40;

type RefPage = Result<{ name?: string }[]> & { total?: number };

/**
 * Namen aller Seiten bis REF_LIMIT. Wie viele Einträge eine Seite hat, bestimmt Forgejo (MAX_RESPONSE_ITEMS), deshalb
 * zählt die Länge der ersten; die übrigen laden parallel. Scheitert eine davon, fehlen ihre Namen, und `more` sagt es.
 */
export async function loadRefNames(
  fetchPage: (page: number) => Promise<RefPage>,
): Promise<{ names: string[]; more: boolean }> {
  const first = await fetchPage(1);
  const items = unwrap(first);
  const total = first.total ?? items.length;
  const pages = items.length ? Math.min(Math.ceil(Math.min(total, REF_LIMIT) / items.length), MAX_PAGES) : 1;
  const rest = await Promise.all(Array.from({ length: pages - 1 }, (_, index) => fetchPage(index + 2)));
  const names = [...items, ...rest.flatMap((page) => (page.ok ? page.data : []))]
    .slice(0, REF_LIMIT)
    .map((ref) => ref.name ?? "");
  return { names: names.filter(Boolean), more: total > names.length };
}
