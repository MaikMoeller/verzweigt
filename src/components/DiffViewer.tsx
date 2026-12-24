import { DiffModeEnum, DiffView, type DiffViewProps } from "@git-diff-view/react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight, FileWarning } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "~/lib/cn.ts";
import { collapsedByDefault } from "~/lib/diff.ts";
import { fileKey, treePath } from "~/lib/diff-tree.ts";
import { CHUNK_LINES, patchHead } from "~/lib/patch.ts";
import { colorsFor, type PatchColors, patchHighlighter } from "~/lib/patch-colors.ts";
import { joinSplat } from "~/lib/paths.ts";
import type { DiffFile } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { getLocale } from "~/paraglide/runtime.js";
import { type DiffOrigin, diffColorsQuery, filePatchQuery } from "~/queries/diff.ts";
import { DiffLayout } from "./DiffLayout.tsx";
import { STATUS_LABEL, STATUS_STYLE } from "./diff-status.ts";
import { Badge } from "./ui/badge.tsx";
import { Button } from "./ui/button.tsx";
import { useDark } from "./use-dark.ts";
import { VirtualList, type VirtualListHandle } from "./VirtualList.tsx";

export type DiffMode = "split" | "unified";

/** Was eine Seite je Datei an den Diff hängt: Zeilen unter Zeilen (Kommentare) und ein Formular an einer Zeile */
export type DiffAnnotations<T> = Pick<
  DiffViewProps<T>,
  "extendData" | "renderExtendLine" | "diffViewAddWidget" | "renderWidgetLine"
>;

/** Welche Dateien als angesehen markiert sind (Pfade nach treePath) und wie man das ändert */
export type ViewedFiles = { paths: ReadonlySet<string>; mark: (file: DiffFile, viewed: boolean) => void };

/**
 * Alle Dateien eines Commits oder Pull Requests, daneben ihr Baum (DiffLayout). Die Liste der Dateien ist virtualisiert; schwere Dateien sind
 * eingeklappt, ihr Patch kommt erst beim Aufklappen (DiffFile.deferred), und eine Datei zeichnet ihre Zeilen in
 * Stücken (patchHead). Die Syntaxfarben rechnet der Server, damit kein Highlighter ins Browser-Bundle kommt.
 */
export function DiffViewer<T>({
  origin,
  files,
  mode,
  annotate,
  viewed,
}: {
  origin: DiffOrigin;
  files: DiffFile[];
  mode: DiffMode;
  /** Bekommt die Datei mit ihrem Patch, auch einem nachgeladenen */
  annotate?: (file: DiffFile) => DiffAnnotations<T>;
  /** Häkchen je Datei, nur an Pull Requests; angesehene Dateien sind eingeklappt */
  viewed?: ViewedFiles;
}) {
  const list = useRef<VirtualListHandle>(null);
  // Nach dem Diff, damit er nicht auf Shiki wartet; schwere Dateien bringen ihre Farben mit dem Patch
  const colors = useQuery({ ...diffColorsQuery(origin), enabled: files.some((file) => file.patch !== "") });
  // Hier statt in der Datei, damit der Baum aufklappen kann und die Virtualisierung den Stand nicht vergisst
  const [toggled, setToggled] = useState<ReadonlyMap<string, boolean>>(new Map());
  const setOpen = (file: DiffFile, open: boolean) => setToggled((current) => new Map(current).set(fileKey(file), open));
  const isViewed = (file: DiffFile) => viewed?.paths.has(treePath(file)) ?? false;
  const mark = (file: DiffFile, on: boolean) => {
    // Ohne eigene Wahl folgt der Zustand dem Häkchen, auch wenn es nach einem Push wegfällt
    setToggled((current) => new Map([...current].filter(([key]) => key !== fileKey(file))));
    viewed?.mark(file, on);
  };
  const jumpTo = useJump(list, files);
  return (
    <DiffLayout
      files={files}
      viewed={viewed?.paths}
      wide={mode === "split"}
      onSelect={(file) => {
        setOpen(file, true);
        jumpTo(file);
      }}
    >
      <VirtualList
        handle={list}
        as="div"
        threshold={20}
        items={files}
        estimateSize={120}
        getKey={fileKey}
        render={(file, index) => (
          <div className="pb-4">
            <FileDiff
              origin={origin}
              file={file}
              colors={colorsFor(colors.data, file)}
              mode={mode}
              open={toggled.get(fileKey(file)) ?? !(isViewed(file) || collapsedByDefault(file, index, files.length))}
              setOpen={(open) => setOpen(file, open)}
              annotate={annotate}
              viewedToggle={viewed ? <ViewedToggle viewed={isViewed(file)} onChange={(on) => mark(file, on)} /> : null}
            />
          </div>
        )}
      />
    </DiffLayout>
  );
}

/** Ohne Leerzeichen, sonst liest aria-controls mehrere IDs */
const bodyId = (file: DiffFile) => `diff-${encodeURIComponent(treePath(file))}`;

/** Bilder, nach denen ein Sprung aufgibt, und wie viele davon die Stelle ruhig bleiben muss */
const JUMP_FRAMES = 60;
const STILL_FRAMES = 3;

/**
 * Springt zu einer Datei und setzt den Fokus auf ihren Schalter. Die Virtualisierung misst erst, was sie auf dem Weg
 * zeichnet, und verschiebt dabei alles darunter; deshalb Bild für Bild, bis die Datei an ihrer Stelle bleibt.
 */
function useJump(list: { current: VirtualListHandle | null }, files: DiffFile[]) {
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return (file: DiffFile) => {
    cancelAnimationFrame(frame.current);
    const step = (left: number, still: number) => {
      const toggle = document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(bodyId(file))}"]`);
      const section = toggle?.closest("section");
      const before = section?.getBoundingClientRect().top;
      if (section) section.scrollIntoView();
      else list.current?.scrollTo(files.indexOf(file));
      toggle?.focus({ preventScroll: true });
      const settled = section && Math.abs(section.getBoundingClientRect().top - (before ?? 0)) < 1;
      if (left > 0 && still < STILL_FRAMES)
        frame.current = requestAnimationFrame(() => step(left - 1, settled ? still + 1 : 0));
    };
    frame.current = requestAnimationFrame(() => step(JUMP_FRAMES, 0));
  };
}

function FileDiff<T>({
  origin,
  file,
  colors,
  mode,
  open,
  setOpen,
  annotate,
  viewedToggle,
}: {
  origin: DiffOrigin;
  file: DiffFile;
  colors?: PatchColors;
  mode: DiffMode;
  open: boolean;
  setOpen: (open: boolean) => void;
  annotate?: (file: DiffFile) => DiffAnnotations<T>;
  viewedToggle: ReactNode;
}) {
  const name = file.status === "renamed" ? `${file.oldName} → ${file.newName}` : file.newName || file.oldName;
  const id = bodyId(file);
  return (
    <section
      className="scroll-mt-16 overflow-hidden rounded-xl border border-border bg-surface md:scroll-mt-4"
      aria-label={name}
    >
      <div className="flex items-center gap-3 border-b border-border bg-muted/50 px-3 py-2">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls={id}
          aria-label={open ? m.diff_collapse() : m.diff_expand()}
          className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          {open ? (
            <ChevronDown aria-hidden="true" className="size-4" />
          ) : (
            <ChevronRight aria-hidden="true" className="size-4" />
          )}
        </button>
        <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", STATUS_STYLE[file.status])}>
          {STATUS_LABEL[file.status]()}
        </span>
        {file.status === "deleted" ? (
          <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{name}</span>
        ) : (
          <Link
            to="/$owner/$repo/blob/$"
            params={{ owner: origin.owner, repo: origin.repo, _splat: joinSplat(origin.sha, file.newName) }}
            className="min-w-0 flex-1 truncate font-mono text-[13px] hover:underline"
          >
            {name}
          </Link>
        )}
        {file.generated ? <Badge>{m.diff_generated()}</Badge> : null}
        {file.additions !== null && file.deletions !== null ? (
          <span className="font-mono text-xs">
            <span className="text-added-foreground">+{file.additions}</span>{" "}
            <span className="text-deleted-foreground">−{file.deletions}</span>
          </span>
        ) : null}
        {viewedToggle}
      </div>
      <div id={id} hidden={!open}>
        {open ? (
          file.deferred ? (
            <DeferredBody origin={origin} file={file} mode={mode} annotate={annotate} />
          ) : (
            <FileDiffBody file={file} colors={colors} mode={mode} annotations={annotate?.(file)} />
          )
        ) : null}
      </div>
    </section>
  );
}

function ViewedToggle({ viewed, onChange }: { viewed: boolean; onChange: (viewed: boolean) => void }) {
  return (
    <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
      <input
        type="checkbox"
        checked={viewed}
        onChange={(event) => onChange(event.target.checked)}
        className="size-3.5 accent-accent"
      />
      {/* Auf dem Telefon braucht der Dateiname den Platz */}
      <span className="max-sm:sr-only">{m.diff_viewed()}</span>
    </label>
  );
}

/** Holt den Patch einer schweren Datei beim ersten Aufklappen; danach bleibt er im Cache */
function DeferredBody<T>({
  origin,
  file,
  mode,
  annotate,
}: {
  origin: DiffOrigin;
  file: DiffFile;
  mode: DiffMode;
  annotate?: (file: DiffFile) => DiffAnnotations<T>;
}) {
  const patch = useQuery(filePatchQuery(origin, file.newName));
  if (patch.isPending) return <Note status>{m.diff_loading()}</Note>;
  const loaded = patch.data?.file;
  if (!loaded) return <Note>{patch.isError ? m.diff_load_failed() : m.diff_too_large()}</Note>;
  const full = { ...file, ...loaded };
  return <FileDiffBody file={full} colors={loaded.colors ?? undefined} mode={mode} annotations={annotate?.(full)} />;
}

/** Statt der Zeilen ein Hinweis; beim Laden als Status, den Screenreader ansagen */
function Note({ status, children }: { status?: boolean; children: ReactNode }) {
  return (
    <p role={status ? "status" : undefined} className="flex items-center gap-2 px-4 py-6 text-muted-foreground">
      <FileWarning aria-hidden="true" className="size-4" />
      {children}
    </p>
  );
}

function FileDiffBody<T>({
  file,
  colors,
  mode,
  annotations,
}: {
  file: DiffFile;
  colors?: PatchColors;
  mode: DiffMode;
  annotations?: DiffAnnotations<T>;
}) {
  const dark = useDark();
  const [limit, setLimit] = useState(CHUNK_LINES);
  const head = useMemo(() => patchHead(file.patch, limit), [file.patch, limit]);
  // Dasselbe Objekt, solange sich der Patch nicht ändert: Ein neues ließe die Bibliothek alles neu aufbauen, und ein
  // begonnener Zeilenkommentar wäre weg
  const data = useMemo(
    () => ({ oldFile: { fileName: file.oldName }, newFile: { fileName: file.newName }, hunks: [head.patch] }),
    [file.oldName, file.newName, head.patch],
  );
  const highlighter = useMemo(() => (colors ? patchHighlighter(file.patch, colors) : undefined), [file.patch, colors]);
  if (file.binary || !file.patch) return <Note>{file.binary ? m.diff_binary() : m.diff_too_large()}</Note>;
  const format = new Intl.NumberFormat(getLocale());
  return (
    <>
      <ScrollableByKeyboard label={file.newName || file.oldName}>
        <DiffView
          data={data}
          diffViewMode={mode === "split" ? DiffModeEnum.Split : DiffModeEnum.Unified}
          diffViewTheme={dark ? "dark" : "light"}
          diffViewHighlight={highlighter !== undefined}
          registerHighlighter={highlighter}
          diffViewWrap={false}
          diffViewFontSize={12.5}
          {...annotations}
        />
      </ScrollableByKeyboard>
      {head.shown < head.total ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-border px-3 py-2">
          <Button variant="outline" size="sm" onClick={() => setLimit(limit + CHUNK_LINES)}>
            {m.diff_show_more()}
          </Button>
          <span className="text-xs text-muted-foreground">
            {m.diff_lines_shown({ shown: format.format(head.shown), total: format.format(head.total) })}
          </span>
        </div>
      ) : null}
    </>
  );
}

/**
 * Die Bibliothek scrollt breite Diffs in eigenen Containern, die die Tastatur nicht erreicht (axe
 * scrollable-region-focusable, etwa auf dem Telefon); sie bekommen tabindex und einen Namen. Ihr Knopf für
 * Zeilenkommentare reagiert nur auf mousedown und hat keinen Namen: Er bekommt einen, und ein Klick per Tastatur
 * (Enter, Leertaste; detail 0) wird als mousedown weitergereicht.
 */
function ScrollableByKeyboard({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const mark = () => {
      for (const element of root.querySelectorAll<HTMLElement>(".diff-table-scroll-container:not([tabindex])")) {
        element.tabIndex = 0;
        element.setAttribute("role", "region");
        element.setAttribute("aria-label", label);
      }
      for (const button of root.querySelectorAll<HTMLButtonElement>(".diff-add-widget:not([aria-label])")) {
        button.type = "button";
        button.setAttribute("aria-label", m.review_comment_line());
      }
    };
    const keyboardClick = (event: MouseEvent) => {
      const button = (event.target as HTMLElement).closest(".diff-add-widget");
      if (button && event.detail === 0) button.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    };
    mark();
    // Die Ansicht baut ihre Container bei Modus, Theme und Messung neu
    const observer = new MutationObserver(mark);
    observer.observe(root, { childList: true, subtree: true });
    root.addEventListener("click", keyboardClick);
    return () => {
      observer.disconnect();
      root.removeEventListener("click", keyboardClick);
    };
  }, [label]);
  return <div ref={ref}>{children}</div>;
}
