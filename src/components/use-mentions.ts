import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { type KeyboardEvent, type RefObject, useEffect, useId, useState } from "react";
import { type MentionToken, mentionAt } from "~/lib/mention-token.ts";
import { mentionsQuery, type Suggestion } from "~/queries/mentions.ts";
import { caretPosition } from "./caret-position.ts";

/** Wartezeit nach dem Tippen, bevor Verzweigt Vorschläge holt */
const DELAY_MS = 200;

type Open = MentionToken & { top: number; left: number };

/**
 * Vorschläge zu Personen und Issues, während jemand im Textfeld schreibt. Der Fokus bleibt im Feld, die Auswahl nennt
 * `aria-activedescendant`. Pfeiltasten wählen, Enter und Tab setzen ein, Esc schließt.
 */
export function useMentions({
  owner,
  repo,
  field,
  enabled,
}: {
  owner: string;
  repo: string;
  field: RefObject<HTMLTextAreaElement | null>;
  enabled: boolean;
}) {
  const listId = useId();
  const [open, setOpen] = useState<Open | null>(null);
  const [asked, setAsked] = useState<MentionToken | null>(null);
  /** null, bis jemand mit den Pfeiltasten wählt; markiert ist dann der erste */
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setAsked(open), open ? DELAY_MS : 0);
    return () => clearTimeout(timer);
  }, [open]);
  const current = open && asked && open.kind === asked.kind && open.start === asked.start ? asked : null;
  const { data, isPlaceholderData } = useQuery({
    ...mentionsQuery({ owner, repo, kind: current?.kind ?? "person", query: current?.query ?? "" }),
    enabled: current !== null,
    placeholderData: (previous, query) =>
      // Beim Weitertippen bleibt die alte Liste stehen, nicht aber die Personen unter einem neuen „#“
      query?.queryKey[3] === current?.kind ? keepPreviousData(previous) : undefined,
  });
  /** Solange die Antwort zum jetzigen Text fehlt, steht die alte Liste nur da; Enter setzte sonst etwas Falsches ein */
  const fresh = !isPlaceholderData && current?.query === open?.query;
  const isWritten = (item: Suggestion) => item.insert.slice(1).toLowerCase() === open?.query.toLowerCase();
  const items = ((current && data) || []).toSorted((a, b) => Number(isWritten(b)) - Number(isWritten(a)));
  const index = Math.min(active ?? 0, items.length - 1);
  const close = () => setOpen(null);

  /** Nach jeder Eingabe und Bewegung des Cursors */
  const update = () => {
    const element = field.current;
    if (!enabled || !element) return;
    const token =
      element.selectionStart === element.selectionEnd ? mentionAt(element.value, element.selectionStart) : null;
    if (token?.start !== open?.start || token?.query !== open?.query) setActive(null);
    setOpen(token ? { ...token, ...caretPosition(element, token.start) } : null);
  };

  const choose = (at: number) => {
    const element = field.current;
    const item = items[at];
    if (!element || !item || !open) return;
    element.focus();
    element.setSelectionRange(open.start, element.selectionEnd);
    // Wie getippt: React bekommt das Ereignis, und Strg+Z nimmt es zurück
    document.execCommand("insertText", false, `${item.insert} `);
    close();
  };

  /** Ob die Taste den Vorschlägen galt */
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    const item = items[index];
    // Safari meldet das Enter, das eine IME-Eingabe bestätigt, erst nach deren Ende; keyCode 229 verrät es
    if (!open || !item || event.nativeEvent.isComposing || event.keyCode === 229) return false;
    if (event.ctrlKey || event.metaKey || event.altKey) {
      // Strg+Enter schickt ab: Die Liste gehörte sonst zu einem Text, den es nicht mehr gibt
      if (event.key === "Enter") close();
      return false;
    }
    // Schon ausgeschrieben, und eine Nummer meint sich selbst: Enter macht dann eine neue Zeile
    const written = active === null && (isWritten(item) || (open.kind === "issue" && /^\d+$/.test(open.query)));
    if (event.key === "ArrowDown") setActive((index + 1) % items.length);
    else if (event.key === "ArrowUp") setActive((index - 1 + items.length) % items.length);
    else if (event.key === "Escape") close();
    else if ((event.key === "Enter" || event.key === "Tab") && fresh && !written && !event.shiftKey) choose(index);
    else {
      // Vor dem Wechsel weg damit: Der Browser hielte die scrollbare Liste sonst für das nächste Ziel
      if (event.key === "Tab") close();
      return false;
    }
    event.preventDefault();
    return true;
  };

  const shown = open !== null && items.length > 0;
  return {
    items,
    index,
    listId,
    position: shown ? open : null,
    update,
    choose,
    close,
    onKeyDown,
    fieldProps: {
      "aria-autocomplete": enabled ? ("list" as const) : undefined,
      "aria-controls": shown ? listId : undefined,
      "aria-activedescendant": shown ? `${listId}-${index}` : undefined,
    },
  };
}
