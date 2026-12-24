import { useEffect, useLayoutEffect, useRef } from "react";
import { cn } from "~/lib/cn.ts";
import { m } from "~/paraglide/messages.js";
import type { Suggestion } from "~/queries/mentions.ts";
import { Avatar } from "./Avatar.tsx";
import { IssueStateIcon } from "./IssueBits.tsx";

const MAX_HEIGHT = 256;
/** Abstand zur Zeile und zum Rand des Fensters */
const GAP = 4;
/** Höhe der Zeile mit dem Cursor (text-sm), über ihr beginnt eine Liste nach oben */
const LINE = 20;

/** Stellt die Liste unter die Zeile, oder darüber, wenn dort mehr Platz ist; `position` zählt ab der Ecke des Felds */
function place(list: HTMLElement, position: { top: number; left: number }) {
  const field = list.parentElement?.getBoundingClientRect();
  if (!field) return;
  const line = field.top + position.top;
  const height = window.visualViewport?.height ?? window.innerHeight;
  const below = height - line - 2 * GAP;
  const above = line - LINE - 2 * GAP;
  const up = below < Math.min(list.scrollHeight, MAX_HEIGHT) && above > below;
  const left = Math.min(field.left + position.left, field.right - list.offsetWidth);
  Object.assign(list.style, {
    maxWidth: `${field.width}px`,
    maxHeight: `${Math.min(MAX_HEIGHT, up ? above : below)}px`,
    top: up ? "auto" : `${line + GAP}px`,
    bottom: up ? `${window.innerHeight - line + LINE + GAP}px` : "auto",
    left: `${Math.max(left, field.left)}px`,
  });
}

/** Die Vorschläge an der Zeile mit dem Cursor; Fokus und Tasten bleiben im Textfeld (useMentions) */
export function MentionList({
  id,
  items,
  index,
  position,
  onChoose,
}: {
  id: string;
  items: Suggestion[];
  index: number;
  position: { top: number; left: number } | null;
  onChoose: (index: number) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: Die Auswahl scrollt ins Bild, sobald sie wechselt
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [index]);
  // Im „top layer“ schneidet kein Dialog sie ab; dafür wandert sie beim Scrollen nicht von selbst mit
  useLayoutEffect(() => {
    const element = list.current;
    if (!element || !position) return;
    if (!element.matches(":popover-open")) element.showPopover();
    const update = () => place(element, position);
    update();
    window.addEventListener("scroll", update, { capture: true, passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, { capture: true });
      window.removeEventListener("resize", update);
    };
  });
  return (
    <>
      <span role="status" className="sr-only">
        {position ? m.mentions_status({ count: items.length }) : ""}
      </span>
      {position ? (
        <div
          ref={list}
          id={id}
          role="listbox"
          aria-label={m.mentions_label()}
          popover="manual"
          // Auch auf Rand und Scrollbalken: Der Fokus bleibt im Textfeld
          onMouseDown={(event) => event.preventDefault()}
          className="fixed inset-auto m-0 w-72 overflow-y-auto rounded-lg border border-border bg-surface p-1 text-foreground shadow-popover"
        >
          {items.map(({ insert, person, issue }, at) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: Die Tasten behandelt das Textfeld
            // biome-ignore lint/a11y/useFocusableInteractive: Der Fokus bleibt im Textfeld (aria-activedescendant)
            <div
              key={insert}
              id={`${id}-${at}`}
              role="option"
              aria-selected={at === index}
              onClick={() => onChoose(at)}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm",
                at === index && "bg-muted forced-colors:outline",
              )}
            >
              {person ? <Avatar src={person.avatar} name={person.login} size={20} /> : null}
              {issue ? <IssueStateIcon item={issue} /> : null}
              <span className="shrink-0 font-medium">{person?.login ?? insert}</span>
              {issue ? <span className="truncate text-muted-foreground">{issue.title}</span> : null}
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}
