import type { DiffFile } from "./diff-types.ts";

/** Baum der geänderten Dateien neben einem Diff, als flache Zeilen mit Tiefe, damit er sich virtualisieren lässt */

export type TreeRow =
  | { kind: "folder"; path: string; name: string; depth: number; open: boolean }
  | { kind: "file"; path: string; name: string; depth: number; file: DiffFile };

type Folder = { folders: Map<string, Folder>; files: { name: string; file: DiffFile }[] };

/** Der Pfad, unter dem eine Datei im Baum steht; eine gelöschte steht unter ihrem alten */
export const treePath = (file: DiffFile) => file.newName || file.oldName;

/** Eindeutig je Datei eines Diffs, auch wenn eine Umbenennung und eine neue Datei sich einen Namen teilen */
export const fileKey = (file: DiffFile) => `${file.oldName}→${file.newName}`;

/** Dateien, deren alter oder neuer Pfad den Text enthält, ohne Groß und Klein zu unterscheiden */
export function filterFiles(files: DiffFile[], query: string): DiffFile[] {
  const text = query.trim().toLowerCase();
  if (!text) return files;
  return files.filter((file) => [file.oldName, file.newName].some((name) => name.toLowerCase().includes(text)));
}

const emptyFolder = (): Folder => ({ folders: new Map(), files: [] });

function toFolders(files: DiffFile[]): Folder {
  const root = emptyFolder();
  for (const file of files) {
    const parts = treePath(file).split("/");
    const name = parts.pop() ?? "";
    const folder = parts.reduce((parent, part) => {
      const child = parent.folders.get(part) ?? emptyFolder();
      parent.folders.set(part, child);
      return child;
    }, root);
    folder.files.push({ name, file });
  }
  return root;
}

const byName = <T>([a]: [string, T], [b]: [string, T]) => (a < b ? -1 : 1);

/** Fasst Ordner zusammen, die nur einen Ordner enthalten: `src/components/pull` in einer Zeile */
function joinSingle(name: string, folder: Folder): [string, Folder] {
  const [only, ...more] = folder.folders;
  return only && more.length === 0 && folder.files.length === 0
    ? joinSingle(`${name}/${only[0]}`, only[1])
    : [name, folder];
}

function toRows(folder: Folder, prefix: string, depth: number, closed: ReadonlySet<string>): TreeRow[] {
  const folders = [...folder.folders].sort(byName).flatMap(([first, child]): TreeRow[] => {
    const [name, inner] = joinSingle(first, child);
    const path = `${prefix}${name}`;
    const open = !closed.has(path);
    return [{ kind: "folder", path, name, depth, open }, ...(open ? toRows(inner, `${path}/`, depth + 1, closed) : [])];
  });
  const files = folder.files.map(
    ({ name, file }): TreeRow => ({ kind: "file", path: treePath(file), name, depth, file }),
  );
  return [...folders, ...files];
}

/** Zeilen des Baums: Ordner vor Dateien, Ordner nach Namen, Dateien wie im Diff; `closed` nennt zugeklappte Ordner */
export const treeRows = (files: DiffFile[], closed: ReadonlySet<string>): TreeRow[] =>
  toRows(toFolders(files), "", 0, closed);
