import type { DiffFile, DiffStats } from "./types.ts";

/**
 * Zerlegt einen Unified Diff aus git (GET /repos/{owner}/{repo}/git/commits/{sha}.diff) in Dateien. Die Darstellung
 * übernimmt @git-diff-view/react; hier entstehen nur die Abschnitte je Datei und die Zählung für die Übersicht.
 */

/** Ab so vielen geänderten Zeilen ist eine Datei anfangs eingeklappt und ihr Patch wird nachgeladen */
export const LARGE_FILE_LINES = 400;

const HEADER = /^diff --git a\/(.*) b\/(.*)$/;

function unquote(name: string): string {
  return name.startsWith('"') && name.endsWith('"') ? name.slice(1, -1) : name;
}

/** Eine Datei ab der Zeile „diff --git“; genügt auch der Kopf allein (ohne Abschnitte) für die Namen */
export function parseFile(lines: string[]): DiffFile {
  const header = HEADER.exec(lines[0] ?? "");
  let oldName = unquote(header?.[1] ?? "");
  let newName = unquote(header?.[2] ?? "");
  let status: DiffFile["status"] = "modified";
  let binary = false;
  let additions = 0;
  let deletions = 0;
  let inHunk = false;
  for (const line of lines.slice(1)) {
    if (inHunk) {
      if (line.startsWith("+")) additions++;
      else if (line.startsWith("-")) deletions++;
      continue;
    }
    if (line.startsWith("@@")) inHunk = true;
    else if (line.startsWith("new file mode")) status = "added";
    else if (line.startsWith("deleted file mode")) status = "deleted";
    else if (line.startsWith("rename from ")) {
      oldName = line.slice("rename from ".length);
      status = "renamed";
    } else if (line.startsWith("rename to ")) newName = line.slice("rename to ".length);
    else if (line.startsWith("Binary files ") || line === "GIT binary patch") binary = true;
  }
  return {
    oldName,
    newName,
    status,
    additions,
    deletions,
    binary,
    generated: false,
    deferred: false,
    digest: "",
    patch: lines.join("\n"),
  };
}

/** Teilt den Diff an jeder Zeile „diff --git“ */
export function parseDiff(diff: string): DiffFile[] {
  const files: DiffFile[] = [];
  let current: string[] | undefined;
  for (const line of diff.split("\n")) {
    if (line.startsWith("diff --git ")) {
      if (current) files.push(parseFile(current));
      current = [line];
    } else if (current) current.push(line);
  }
  if (current) files.push(parseFile(trimTrailingEmpty(current)));
  return files;
}

function trimTrailingEmpty(lines: string[]): string[] {
  let end = lines.length;
  while (end > 1 && lines[end - 1] === "") end--;
  return lines.slice(0, end);
}

/** Summe der Zeilen und Dateien für den Kopf der Commit-Ansicht */
export function diffStats(files: DiffFile[]): DiffStats {
  return files.reduce(
    (sum, file) => ({
      additions: sum.additions + (file.additions ?? 0),
      deletions: sum.deletions + (file.deletions ?? 0),
      files: sum.files + 1,
    }),
    { additions: 0, deletions: 0, files: 0 },
  );
}

/** Erzeugte Dateien und solche mit mehr als LARGE_FILE_LINES geänderten Zeilen: eingeklappt, Patch kommt später */
export function isHeavy(file: DiffFile): boolean {
  return file.generated || (file.additions ?? 0) + (file.deletions ?? 0) > LARGE_FILE_LINES;
}

/** Schwere Dateien ohne Patch, damit er nicht in der ersten Antwort an den Browser steckt; Binärdateien bleiben */
export function deferHeavy(files: DiffFile[]): DiffFile[] {
  return files.map((file) => (isHeavy(file) && !file.binary ? { ...file, patch: "", deferred: true } : file));
}

/** Ob eine Datei anfangs eingeklappt ist: schwere Dateien und alles nach den ersten Dateien eines großen Commits */
export function collapsedByDefault(file: DiffFile, index: number, total: number): boolean {
  return file.patch === "" || isHeavy(file) || (total > 20 && index >= 10);
}

const HUNK = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

/**
 * Inhalt einer Zeile im Patch einer Datei, auf der alten oder neuen Seite, ohne das Zeichen davor; null, wenn die Zeile
 * im Diff nicht vorkommt.
 */
export function lineInPatch(patch: string, side: "old" | "new", line: number): string | null {
  let oldLine = 0;
  let newLine = 0;
  let inHunk = false;
  for (const text of patch.split("\n")) {
    const hunk = HUNK.exec(text);
    if (hunk) {
      oldLine = Number(hunk[1]);
      newLine = Number(hunk[2]);
      inHunk = true;
      continue;
    }
    if (!inHunk || text.startsWith("\\")) continue;
    const marker = text[0];
    if (marker === "-" || marker === " ") {
      if (side === "old" && oldLine === line) return text.slice(1);
      oldLine++;
    }
    if (marker === "+" || marker === " ") {
      if (side === "new" && newLine === line) return text.slice(1);
      newLine++;
    }
  }
  return null;
}

/** Die kommentierte Zeile aus dem Ausschnitt eines Zeilenkommentars (diff_hunk): seine letzte, ohne Zeichen davor */
export function lastHunkLine(hunk: string): string | null {
  const lines = hunk.split("\n").filter((line) => line && !line.startsWith("@@") && !line.startsWith("\\"));
  const last = lines.at(-1);
  return last === undefined ? null : last.slice(1);
}

/**
 * Zeile, an der ein Zeilenkommentar steht, aus seinem `diff_hunk`: die letzte Zeile des Ausschnitts auf der Seite des
 * Kommentars. `position` der API ist die Zeile im Commit, den Forgejo per Blame findet (services/pull/review.go),
 * und verschiebt sich, sobald darüber Zeilen eingefügt wurden; der Ausschnitt dagegen ist am Kopf geschnitten
 * (CutDiffAroundLine in modules/git/diff.go).
 */
export function hunkEndLine(hunk: string, side: "old" | "new"): number | null {
  let oldLine = 0;
  let newLine = 0;
  let last: number | null = null;
  for (const text of hunk.split("\n")) {
    const header = HUNK.exec(text);
    if (header) {
      oldLine = Number(header[1]);
      newLine = Number(header[2]);
      continue;
    }
    if (!text || text.startsWith("\\")) continue;
    const marker = text[0];
    if (marker === "-" || marker === " ") {
      if (side === "old") last = oldLine;
      oldLine++;
    }
    if (marker === "+" || marker === " ") {
      if (side === "new") last = newLine;
      newLine++;
    }
    // Die kommentierte Zeile ist die letzte; eine Zeile der anderen Seite danach macht sie ungültig
    if ((side === "old" && marker === "+") || (side === "new" && marker === "-")) last = null;
  }
  return oldLine === 0 && newLine === 0 ? null : last;
}

/** Alle Zeilen einer Seite des Patches mit ihrer Nummer */
export function patchLines(patch: string, side: "old" | "new"): [number, string][] {
  const lines: [number, string][] = [];
  let oldLine = 0;
  let newLine = 0;
  let inHunk = false;
  for (const text of patch.split("\n")) {
    const hunk = HUNK.exec(text);
    if (hunk) {
      oldLine = Number(hunk[1]);
      newLine = Number(hunk[2]);
      inHunk = true;
      continue;
    }
    if (!inHunk || !text || text.startsWith("\\")) continue;
    const marker = text[0];
    if (marker === "-" || marker === " ") {
      if (side === "old") lines.push([oldLine, text.slice(1)]);
      oldLine++;
    }
    if (marker === "+" || marker === " ") {
      if (side === "new") lines.push([newLine, text.slice(1)]);
      newLine++;
    }
  }
  return lines;
}
