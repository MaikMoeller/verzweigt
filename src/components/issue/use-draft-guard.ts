import { useBlocker } from "@tanstack/react-router";
import { useRef } from "react";
import { m } from "~/paraglide/messages.js";

type Location = { pathname: string; search: unknown };

/** Höchstens der Anker ist anders */
const isSamePage = (current: Location, next: Location) =>
  current.pathname === next.pathname && JSON.stringify(current.search) === JSON.stringify(next.search);

/**
 * Fragt nach, bevor ein ungespeicherter Text durch Navigieren oder Schließen verloren geht. `release()` vor einer
 * gewollten Navigation (nach dem Speichern) aufrufen.
 */
export function useDraftGuard(dirty: boolean): { release: () => void } {
  const released = useRef(false);
  useBlocker({
    // Ein Sprung zu einem Anker derselben Seite verwirft nichts; andere Suchparameter können das Formular ersetzen
    shouldBlockFn: ({ current, next }) =>
      !isSamePage(current, next) && !released.current && !window.confirm(m.draft_discard()),
    enableBeforeUnload: () => dirty && !released.current,
    disabled: !dirty,
  });
  return {
    release: () => {
      released.current = true;
    },
  };
}
