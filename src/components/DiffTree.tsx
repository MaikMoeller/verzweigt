import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Check,
  ChevronDown,
  ChevronRight,
  FileDiff,
  FileMinus,
  FilePlus,
  FileSymlink,
  Folder,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { cn } from "~/lib/cn.ts";
import { filterFiles, type TreeRow, treeRows } from "~/lib/diff-tree.ts";
import type { DiffFile } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { STATUS_LABEL } from "./diff-status.ts";
import { Input } from "./ui/input.tsx";

const ROW_HEIGHT = 30;

const STATUS_ICON: Record<DiffFile["status"], { icon: LucideIcon; className: string }> = {
  added: { icon: FilePlus, className: "text-added-foreground" },
  deleted: { icon: FileMinus, className: "text-deleted-foreground" },
  modified: { icon: FileDiff, className: "text-muted-foreground" },
  renamed: { icon: FileSymlink, className: "text-warning-foreground" },
};

/**
 * Baum der geänderten Dateien mit Filter. Ein Klick auf eine Datei ruft `onSelect`, einer auf einen Ordner klappt ihn
 * zu. Virtualisiert, weil ein Diff Tausende Dateien haben kann; alle Zeilen sind gleich hoch.
 */
export function DiffTree({
  files,
  onSelect,
  viewed,
  className,
}: {
  files: DiffFile[];
  onSelect: (file: DiffFile) => void;
  /** Pfade der als angesehen markierten Dateien */
  viewed?: ReadonlySet<string>;
  /** Höhe des Bereichs, der scrollt */
  className?: string;
}) {
  const [query, setQuery] = useState("");
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const rows = useMemo(() => treeRows(filterFiles(files, query), closed), [files, query, closed]);
  const scroller = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
    initialRect: { width: 260, height: 600 },
  });
  const toggle = (path: string) =>
    setClosed(
      (current) => new Set(current.has(path) ? [...current].filter((item) => item !== path) : [...current, path]),
    );
  return (
    <nav aria-label={m.diff_tree_label()} className="flex min-h-0 flex-col gap-2">
      <Input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={m.diff_tree_filter()}
        aria-label={m.diff_tree_filter()}
        className="h-8 shrink-0"
      />
      {rows.length === 0 ? (
        <p role="status" className="px-2 py-1 text-muted-foreground">
          {m.diff_tree_empty()}
        </p>
      ) : null}
      <div ref={scroller} className={cn("overflow-y-auto", className)}>
        <ul className="relative" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((item) => {
            const row = rows[item.index] as TreeRow;
            return (
              <li
                key={`${row.kind}:${row.path}:${item.index}`}
                className="absolute inset-x-0 top-0"
                style={{ height: ROW_HEIGHT, transform: `translateY(${item.start}px)` }}
              >
                <TreeButton
                  row={row}
                  viewed={viewed?.has(row.path) ?? false}
                  onClick={() => (row.kind === "file" ? onSelect(row.file) : toggle(row.path))}
                />
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

function TreeButton({ row, viewed, onClick }: { row: TreeRow; viewed: boolean; onClick: () => void }) {
  const Chevron = row.kind === "folder" && row.open ? ChevronDown : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      title={row.path}
      aria-expanded={row.kind === "folder" ? row.open : undefined}
      className="flex h-full w-full items-center gap-1.5 rounded-md pr-2 text-left text-[13px] hover:bg-muted"
      style={{ paddingLeft: 6 + Math.min(row.depth, 8) * 12 }}
    >
      {row.kind === "folder" ? (
        <>
          <Chevron aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          <Folder aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate text-muted-foreground">{row.name}</span>
        </>
      ) : (
        <FileLabel row={row} viewed={viewed} />
      )}
    </button>
  );
}

function FileLabel({ row, viewed }: { row: TreeRow & { kind: "file" }; viewed: boolean }) {
  const { icon: Icon, className } = STATUS_ICON[row.file.status];
  return (
    <>
      <Icon aria-hidden="true" className={cn("size-3.5 shrink-0", className)} />
      <span className={cn("truncate", viewed && "text-muted-foreground")}>{row.name}</span>
      <span className="sr-only">({STATUS_LABEL[row.file.status]()})</span>
      {viewed ? (
        <>
          <Check aria-hidden="true" className="ml-auto size-3.5 shrink-0 text-muted-foreground" />
          <span className="sr-only">{m.diff_viewed()}</span>
        </>
      ) : null}
    </>
  );
}
