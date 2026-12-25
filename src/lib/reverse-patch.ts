/**
 * Dreht einen Patch von git um, mit dem Forgejo einen Merge zurücknimmt (`POST …/diffpatch`, die API kennt kein
 * Revert). Binärdateien brauchen einen Diff mit `binary=true` (withBinaries): Nur dort stehen beide Richtungen.
 */

/** `whitespace`: git wendet den Patch in Forgejo mit `--whitespace=fix` an und änderte solche Zeilen still */
export type ReverseFailure = "whitespace" | "unsupported" | "empty";
export type Reversed = { ok: true; patch: string } | { ok: false; reason: ReverseFailure };

type Section = { header: string[]; body: string[] };

const BODY = /^(@@ |--- |GIT binary patch|Binary files )/;

function parseSection(text: string): Section {
  const lines = text.replace(/\n$/, "").split("\n");
  const start = lines.findIndex((line, index) => index > 0 && BODY.test(line));
  return start < 0 ? { header: lines, body: [] } : { header: lines.slice(0, start), body: lines.slice(start) };
}

/** Ein Text je Datei; `^` träfe auch nach einem einzelnen CR und U+2028 */
const splitFiles = (diff: string) =>
  diff.split(/(?<=^|\n)(?=diff --git )/).filter((text) => text.startsWith("diff --git "));

const PAIRS: [string, string][] = [
  ["new file mode ", "deleted file mode "],
  ["rename from ", "rename to "],
  ["old mode ", "new mode "],
];

const headerValue = (header: string[], prefix: string) =>
  header.find((line) => line.startsWith(prefix))?.slice(prefix.length);

/** `a/x` oder `"a/x"`, wenn git den Namen in Anführungszeichen setzt */
const withSide = (side: string, name: string) =>
  name.startsWith('"') ? `"${side}/${name.slice(1)}` : `${side}/${name}`;

function reverseHeader(header: string[]): string[] {
  const from = headerValue(header, "rename from ");
  const to = headerValue(header, "rename to ");
  const first = from && to ? `diff --git ${withSide("a", to)} ${withSide("b", from)}` : (header[0] ?? "");
  const swapped = header.slice(1).map((line) => {
    const index = /^index (\w+)\.\.(\w+)(.*)$/.exec(line);
    if (index) return `index ${index[2]}..${index[1]}${index[3]}`;
    for (const [one, other] of PAIRS) {
      // Paare stehen in fester Reihenfolge im Kopf; statt der Zeilen tauschen die Werte
      if (one !== "new file mode ") {
        if (line.startsWith(one)) return one + (headerValue(header, other) ?? "");
        if (line.startsWith(other)) return other + (headerValue(header, one) ?? "");
      } else if (line.startsWith(one)) return other + line.slice(one.length);
      else if (line.startsWith(other)) return one + line.slice(other.length);
    }
    return line;
  });
  return [first, ...swapped];
}

/** „--- a/x“ und „+++ b/x“ tauschen; /dev/null bleibt */
const reverseName = (name: string, from: string, to: string) =>
  name === "/dev/null" ? name : name.replace(new RegExp(`^("?)${from}/`), `$1${to}/`);

function reverseLine(line: string): string {
  const hunk = /^@@ -(\S+) \+(\S+) @@(.*)$/.exec(line);
  if (hunk) return `@@ -${hunk[2]} +${hunk[1]} @@${hunk[3]}`;
  if (line.startsWith("+")) return `-${line.slice(1)}`;
  if (line.startsWith("-")) return `+${line.slice(1)}`;
  return line;
}

function reverseBody(body: string[]): string[] {
  const [first = "", second = "", ...rest] = body;
  if (first === "GIT binary patch") {
    // Zwei Blöcke, durch eine Leerzeile getrennt: hin und zurück
    const [forward = "", backward = ""] = body.slice(1).join("\n").trim().split("\n\n");
    return [first, backward, "", forward, ""];
  }
  if (!first.startsWith("--- ")) return body;
  return [
    `--- ${reverseName(second.slice(4), "b", "a")}`,
    `+++ ${reverseName(first.slice(4), "a", "b")}`,
    ...rest.map(reverseLine),
  ];
}

const isBlank = (line: string) => line.slice(1).trim() === "";

/**
 * Ob das Zurücknehmen Zeilen einsetzte, die `git apply --whitespace=fix` ändert (core.whitespace, Vorgabe): Leerraum am
 * Zeilenende, ein Leerzeichen vor einem Tab in der Einrückung und neue Leerzeilen am Ende der Datei; auch CRLF, außer
 * die jetzige Datei zeigt im Patch schon eins. Gemessen an Forgejo 17.0.5: Es antwortet mit 200, und in der Datei fehlt
 * der Leerraum.
 */
function changesWhitespace({ body }: Section): boolean {
  if (!body[0]?.startsWith("--- ")) return false;
  const lines = body.slice(2);
  const restored = lines.filter((line) => line.startsWith("-"));
  if (restored.some((line) => /(?:[ \t\f\v]\r?|\r\r)$/.test(line.slice(1)) || /^[ \t]* \t/.test(line.slice(1))))
    return true;
  const hasCrlf = lines.some((line) => /^[ +]/.test(line) && line.endsWith("\r"));
  const lostCr = lines.some(
    (line, index) =>
      line.startsWith("-") && line.endsWith("\r") && (!hasCrlf || (lines[index + 1]?.startsWith("\\") ?? false)),
  );
  if (lostCr) return true;
  const old = lines.filter((line) => line.startsWith("-") || line.startsWith(" "));
  const tail = old.slice(old.findLastIndex((line) => !isBlank(line)) + 1);
  return tail.some((line) => line.startsWith("-"));
}

/** Submodule, Kopien und Binärdateien ohne Inhalt lassen sich so nicht umdrehen */
const isUnsupported = ({ header, body }: Section) =>
  header.some((line) => /^copy from /.test(line) || /\b160000$/.test(line)) ||
  Boolean(body[0]?.startsWith("Binary files "));

const BLOBS = /^index (\w+)\.\.(\w+)/m;

/**
 * Setzt für „Binary files differ“ den Inhalt aus einem Diff mit `binary=true` ein, wenn dort dieselbe Datei mit
 * denselben Blobs steht; sonst bleibt die Zeile, und reversePatch lehnt ab.
 */
export function withBinaries(diff: string, binary: string): string {
  const sources = splitFiles(binary).filter((text) => text.includes("\nGIT binary patch\n"));
  return splitFiles(diff)
    .map((text) => {
      const blobs = /^Binary files .* differ$/m.test(text) && BLOBS.exec(text);
      if (!blobs) return text;
      const [first] = text.split("\n", 1);
      const [, before = "", after = ""] = blobs;
      const same = sources.find((source) => {
        const [, from = "", to = ""] = BLOBS.exec(source) ?? [];
        // Im Diff eines Commits sind die SHAs gekürzt
        return source.startsWith(`${first}\n`) && from.startsWith(before) && to.startsWith(after);
      });
      return same ?? text;
    })
    .join("");
}

/** Der umgekehrte Patch; Dateien in umgekehrter Reihenfolge, falls eine erst gelöscht und dann neu angelegt wurde */
export function reversePatch(diff: string): Reversed {
  const sections = splitFiles(diff).map(parseSection);
  if (sections.length === 0) return { ok: false, reason: "empty" };
  if (sections.some(isUnsupported)) return { ok: false, reason: "unsupported" };
  if (sections.some(changesWhitespace)) return { ok: false, reason: "whitespace" };
  const lines = sections.toReversed().flatMap(({ header, body }) => [...reverseHeader(header), ...reverseBody(body)]);
  return { ok: true, patch: `${lines.join("\n")}\n` };
}
