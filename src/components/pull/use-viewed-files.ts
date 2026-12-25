import { useEffect, useMemo, useRef, useState } from "react";
import type { DiffFile } from "~/lib/types.ts";
import { markViewed, parseViewed, pullKey, VIEWED_KEY, viewedPaths } from "~/lib/viewed-files.ts";

const read = () => {
  try {
    return parseViewed(localStorage.getItem(VIEWED_KEY));
  } catch {
    return [];
  }
};

/** Als angesehen markierte Dateien eines Pull Requests, gemerkt im Browser (localStorage) */
export function useViewedFiles(owner: string, repo: string, number: number, files: DiffFile[]) {
  const pull = pullKey(owner, repo, number);
  const [stored, setStored] = useState<ReturnType<typeof read>>([]);
  const unsaved = useRef(false);
  // Erst nach dem Rendern auf dem Client lesen, sonst unterschiede sich das HTML vom Server; andere Tabs melden sich
  useEffect(() => {
    const load = () => setStored(read());
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, []);
  const paths = useMemo(() => viewedPaths(stored, pull, files), [stored, pull, files]);
  const mark = (file: DiffFile, viewed: boolean) => {
    // Frisch gelesen, damit ein zweiter Tab nichts verliert; ohne Speicher zählt, was diese Seite weiß
    const next = markViewed(unsaved.current ? stored : read(), pull, file, viewed);
    setStored(next);
    try {
      localStorage.setItem(VIEWED_KEY, JSON.stringify(next));
      unsaved.current = false;
    } catch {
      unsaved.current = true;
      // Ohne Speicher gilt die Markierung bis zum Neuladen
    }
  };
  return { paths, mark };
}
