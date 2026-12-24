import { type ComponentType, useEffect, useState } from "react";
import { usePalette } from "./palette-context.ts";

const load = () => import("./CommandPalette.tsx").then((module) => module.CommandPalette);

/** Wartet, bis der Browser Ruhe hat; Safari kennt requestIdleCallback nicht */
function whenIdle(run: () => void): () => void {
  if (!("requestIdleCallback" in window)) {
    const timer = setTimeout(run, 1_000);
    return () => clearTimeout(timer);
  }
  const handle = requestIdleCallback(run, { timeout: 3_000 });
  return () => cancelIdleCallback(handle);
}

/**
 * ⌘K / Strg+K und die Befehlspalette dazu. Sie gehört nicht zum Start der Seite, sondern lädt danach, sobald der Browser
 * Ruhe hat, spätestens beim ersten Öffnen. Scheitert das Laden, versucht es das nächste Öffnen noch einmal.
 */
export function LazyPalette() {
  const { open, setOpen } = usePalette();
  const [Palette, setPalette] = useState<ComponentType | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen(!open);
      } else if (event.key === "Escape" && open && !Palette) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [Palette, open, setOpen]);

  useEffect(() => {
    if (Palette) return;
    const start = () =>
      load().then(
        (component) => setPalette(() => component),
        () => setOpen(false),
      );
    if (!open) return whenIdle(start);
    start();
  }, [Palette, open, setOpen]);

  return Palette ? <Palette /> : null;
}
