import { type UseMutationResult, useMutation } from "@tanstack/react-query";
import { Tabs } from "radix-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import type { UploadTarget } from "~/lib/attachments.ts";
import { cn } from "~/lib/cn.ts";
import { m } from "~/paraglide/messages.js";
import { previewMarkdown } from "~/server/fns/issue-actions.ts";
import { AttachBar } from "./AttachBar.tsx";
import { Markdown } from "./Markdown.tsx";
import { MentionList } from "./MentionList.tsx";
import { mutationErrorText } from "./mutation-error.ts";
import { segmentClass } from "./ui/segmented.ts";
import { useAttachments } from "./use-attachments.ts";
import { useMentions } from "./use-mentions.ts";

const focusEnd = (field: HTMLTextAreaElement) => {
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
};

/**
 * Textfeld für Markdown mit Vorschau; die Vorschau rendert der Server wie den fertigen Text (Forgejo oder marked,
 * gesäubert). Der Text gehört dem Aufrufer (`value`, `onChange`). Die Tabs sind Radix Tabs (Pfeiltasten wie WAI-ARIA).
 * Nach `@` und `#` schlägt das Feld Personen und Issues vor, in ganzen Dateien (`large`) nicht.
 */
export function MarkdownEditor({
  owner,
  repo,
  value,
  onChange,
  label,
  placeholder,
  autoFocus,
  onSubmitShortcut,
  onCancel,
  context,
  large,
  readOnly,
  uploads,
  onUploading,
  focusKey = 0,
}: {
  owner: string;
  repo: string;
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  autoFocus?: boolean;
  /** Strg+Enter bzw. ⌘+Enter */
  onSubmitShortcut?: () => void;
  /** Esc, etwa um das Bearbeiten abzubrechen */
  onCancel?: () => void;
  /** Datei, deren relative Links die Vorschau auflöst */
  context?: { ref: string; path: string };
  /** Für ganze Dateien: höher und ohne Umbau der Schrift */
  large?: boolean;
  readOnly?: boolean;
  /** Mit Ziel lassen sich Dateien auswählen, einfügen und hineinziehen */
  uploads?: UploadTarget;
  /** Solange Dateien laden, steht im Text nur ein Platzhalter: nicht abschicken */
  onUploading?: (uploading: boolean) => void;
  /** Ändert er sich, holt das Feld den Fokus und setzt den Cursor ans Ende, etwa nach einem Zitat */
  focusKey?: number;
}) {
  const [tab, setTab] = useState("write");
  const field = useRef<HTMLTextAreaElement>(null);
  const preview = useMutation({
    mutationFn: (text: string) => previewMarkdown({ data: { owner, repo, text, ...context } }),
  });
  const { attach, uploading, errors } = useAttachments({
    owner,
    repo,
    target: uploads,
    value,
    onChange,
    field,
    onDone: (text) => {
      if (tab === "preview") preview.mutate(text);
    },
  });
  const mentions = useMentions({ owner, repo, field, enabled: !large && !readOnly });
  const busy = uploading !== null;
  useEffect(() => {
    onUploading?.(busy);
    return () => onUploading?.(false);
  }, [busy, onUploading]);
  /** Dateien aus der Zwischenablage oder vom Ziehen; Text daneben bleibt dem Browser */
  const take = (event: { preventDefault: () => void }, data: DataTransfer) => {
    if (!uploads || data.files.length === 0 || data.types.includes("text/plain")) return;
    event.preventDefault();
    attach([...data.files]);
  };
  useEffect(() => {
    // Nach „Bearbeiten“ ans Ende: Dort schreibt man weiter, und dort landet ein Anhang
    if (autoFocus) field.current?.setSelectionRange(field.current.value.length, field.current.value.length);
  }, [autoFocus]);
  const focusOnMount = useRef(false);
  useEffect(() => {
    if (focusKey === 0) return;
    if (field.current) return focusEnd(field.current);
    // In der Vorschau gibt es das Feld nicht; es holt sich den Fokus, sobald es da ist
    focusOnMount.current = true;
    setTab("write");
  }, [focusKey]);
  const attachField = useCallback((element: HTMLTextAreaElement | null) => {
    field.current = element;
    if (!element || !focusOnMount.current) return;
    focusOnMount.current = false;
    focusEnd(element);
  }, []);
  const changeTab = (next: string) => {
    setTab(next);
    if (next === "preview") preview.mutate(value);
  };
  return (
    <Tabs.Root
      value={tab}
      onValueChange={changeTab}
      className="flex flex-col rounded-xl border border-border bg-surface focus-within:ring-2 focus-within:ring-ring"
    >
      <Tabs.List aria-label={label} className="flex gap-1 border-b border-border p-1.5">
        <Tabs.Trigger value="write" className={segmentClass(tab === "write")}>
          {m.editor_write()}
        </Tabs.Trigger>
        <Tabs.Trigger value="preview" className={segmentClass(tab === "preview")}>
          {m.editor_preview()}
        </Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="write" className="relative outline-none">
        <textarea
          ref={attachField}
          aria-label={label}
          value={value}
          placeholder={placeholder}
          readOnly={readOnly}
          // biome-ignore lint/a11y/noAutofocus: nur nach einem Klick auf „Bearbeiten“
          autoFocus={autoFocus}
          onChange={(event) => onChange(event.target.value)}
          // Auch beim Bewegen des Cursors
          onSelect={mentions.update}
          onBlur={mentions.close}
          onScroll={mentions.close}
          {...mentions.fieldProps}
          onPaste={(event) => take(event, event.clipboardData)}
          // Ohne das nimmt ein Textfeld nur Text an, und der Browser öffnet die Datei
          onDragOver={(event) => {
            if (uploads && event.dataTransfer.types.includes("Files")) event.preventDefault();
          }}
          onDrop={(event) => take(event, event.dataTransfer)}
          onKeyDown={(event) => {
            if (mentions.onKeyDown(event)) return;
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && onSubmitShortcut) {
              event.preventDefault();
              onSubmitShortcut();
            } else if (event.key === "Escape" && onCancel) {
              event.preventDefault();
              onCancel();
            }
          }}
          className={cn(
            "block min-h-36 w-full resize-y rounded-b-xl bg-transparent px-3 py-2.5 font-sans text-sm placeholder:text-muted-foreground focus:outline-none",
            large && "min-h-[55vh] font-mono text-[13px]",
          )}
        />
        <MentionList
          id={mentions.listId}
          items={mentions.items}
          index={mentions.index}
          position={mentions.position}
          onChoose={mentions.choose}
        />
      </Tabs.Content>
      <Tabs.Content value="preview" className="min-h-36 px-4 py-3 outline-none">
        <Preview preview={preview} />
      </Tabs.Content>
      {uploads && (tab === "write" || busy || errors.length > 0) ? (
        <AttachBar uploading={uploading} errors={errors} onFiles={tab === "write" ? attach : undefined} />
      ) : null}
    </Tabs.Root>
  );
}

/** Der gerenderte Text, sein Laden oder warum es nicht ging */
function Preview({ preview }: { preview: UseMutationResult<string, Error, string> }) {
  if (preview.isPending) return <p className="text-muted-foreground">{m.editor_loading()}</p>;
  if (preview.isError)
    return (
      <p role="alert" className="text-deleted-foreground">
        {mutationErrorText(preview.error)}
      </p>
    );
  if (preview.data) return <Markdown html={preview.data} />;
  return <p className="text-muted-foreground">{m.editor_nothing()}</p>;
}
