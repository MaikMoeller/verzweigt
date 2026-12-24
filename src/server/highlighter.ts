import { createHighlighter, type Highlighter } from "shiki";

/**
 * Der gemeinsame Shiki-Highlighter. Shiki behält jede geladene Sprache samt ihren Regeln, zusammen über 600 MB, und
 * gibt sie nur mit dem ganzen Highlighter frei (`dispose`). Kommt eine Sprache über MAX_LANGUAGES dazu, beginnt deshalb
 * ein neuer; den alten gibt frei, wer ihn als Letzter benutzt. Mehr als MAX_ACTIVE färben nie zugleich: Sonst lüden alle
 * wartenden Anfragen ihre Sprache noch in denselben, oder mehrere alte lebten nebeneinander.
 */

// Die „default“-Varianten, weil Kommentare in github-dark auf dunklem Grund unter 4,5:1 Kontrast liegen
export const THEMES = { light: "github-light-default", dark: "github-dark-default" } as const;

/** Mit Alias-Namen und eingebetteten Sprachen gezählt */
export const MAX_LANGUAGES = 25;

export const MAX_ACTIVE = 2;

type Shared = { shiki: Promise<Highlighter>; users: number };

const slot: { current?: Shared } = {};
const queue: { active: number; waiting: (() => void)[] } = { active: 0, waiting: [] };

function create(): Shared {
  const shared = { shiki: createHighlighter({ themes: Object.values(THEMES), langs: [] }), users: 0 };
  // Ein gescheiterter darf nicht stehen bleiben, sonst gäbe es bis zum Neustart keine Farben
  shared.shiki.catch(() => {
    if (slot.current === shared) slot.current = undefined;
  });
  return shared;
}

async function release(shared: Shared) {
  shared.users -= 1;
  if (shared.users === 0 && slot.current !== shared) (await shared.shiki).dispose();
}

async function runShared<T>(language: string, run: (shiki: Highlighter) => Promise<T>): Promise<T> {
  slot.current ??= create();
  const shared = slot.current;
  shared.users += 1;
  try {
    const shiki = await shared.shiki;
    const loaded = new Set(shiki.getLoadedLanguages());
    if (loaded.has(language) || loaded.size < MAX_LANGUAGES) {
      if (!loaded.has(language)) await shiki.loadLanguage(language as never);
      return await run(shiki);
    }
    if (slot.current === shared) slot.current = undefined;
  } finally {
    await release(shared);
  }
  return runShared(language, run);
}

/**
 * Führt `run` mit einem Highlighter aus, der die Sprache kennt; danach darf er freigegeben werden. In `run` nicht noch
 * einmal aufrufen, der innere Aufruf könnte ewig auf den äußeren warten. null, wenn die Frist (Uhr von performance.now)
 * schon beim Anstehen ablief: Dann lohnt es nicht, die Sprache noch zu laden.
 */
export async function withHighlighter<T>(
  language: string,
  run: (shiki: Highlighter) => Promise<T>,
  deadline = Number.POSITIVE_INFINITY,
): Promise<T | null> {
  // Wer dran ist, gibt seinen Platz weiter; `active` sinkt nur, wenn niemand wartet
  if (queue.active >= MAX_ACTIVE) await new Promise<void>((resolve) => queue.waiting.push(resolve));
  else queue.active += 1;
  try {
    return performance.now() > deadline ? null : await runShared(language, run);
  } finally {
    const next = queue.waiting.shift();
    if (next) next();
    else queue.active -= 1;
  }
}
