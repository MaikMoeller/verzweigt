/**
 * Ersatz für @git-diff-view/lowlight (Alias in vite.config.ts). Das Original bringt highlight.js mit allen Sprachen
 * mit, rund 340 KB gzip, obwohl Verzweigt die Farben auf dem Server rechnet und über einen eigenen Highlighter
 * einsetzt (patchHighlighter in src/lib/patch-colors.ts). Der Ersatz hat dieselbe Form und hebt nichts hervor.
 */

type SyntaxResult = { syntaxFileObject: Record<number, unknown>; syntaxFileLineNumber: number };

export const versions = "0.1.8";

export const processAST = (): SyntaxResult => ({ syntaxFileObject: {}, syntaxFileLineNumber: 0 });

export const _getAST = (): undefined => undefined;

export const highlighter = {
  name: "none",
  type: "class" as const,
  maxLineToIgnoreSyntax: 0,
  setMaxLineToIgnoreSyntax: (_value: number) => {},
  ignoreSyntaxHighlightList: [] as (string | RegExp)[],
  setIgnoreSyntaxHighlightList: (_value: (string | RegExp)[]) => {},
  getAST: _getAST,
  processAST,
  hasRegisteredCurrentLang: (_lang: string) => false,
  getHighlighterEngine: () => null,
};
