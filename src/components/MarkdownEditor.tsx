import { useMutation } from "@tanstack/react-query";
import { Tabs } from "radix-ui";
import { useState } from "react";
import { cn } from "~/lib/cn.ts";
import { m } from "~/paraglide/messages.js";
import { previewMarkdown } from "~/server/fns/issue-actions.ts";
import { Markdown } from "./Markdown.tsx";
import { mutationErrorText } from "./mutation-error.ts";
import { segmentClass } from "./ui/segmented.ts";

/**
 * Textfeld für Markdown mit Vorschau; die Vorschau rendert der Server wie den fertigen Text (Forgejo oder marked,
 * gesäubert). Der Text gehört dem Aufrufer (`value`, `onChange`). Die Tabs sind Radix Tabs (Pfeiltasten wie WAI-ARIA).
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
}) {
  const [tab, setTab] = useState("write");
  const preview = useMutation({
    mutationFn: (text: string) => previewMarkdown({ data: { owner, repo, text, ...context } }),
  });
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
      <Tabs.Content value="write" className="outline-none">
        <textarea
          aria-label={label}
          value={value}
          placeholder={placeholder}
          readOnly={readOnly}
          // biome-ignore lint/a11y/noAutofocus: nur nach einem Klick auf „Bearbeiten“
          autoFocus={autoFocus}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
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
      </Tabs.Content>
      <Tabs.Content value="preview" className="min-h-36 px-4 py-3 outline-none">
        {preview.isPending ? (
          <p className="text-muted-foreground">{m.editor_loading()}</p>
        ) : preview.isError ? (
          <p role="alert" className="text-deleted-foreground">
            {mutationErrorText(preview.error)}
          </p>
        ) : preview.data ? (
          <Markdown html={preview.data} />
        ) : (
          <p className="text-muted-foreground">{m.editor_nothing()}</p>
        )}
      </Tabs.Content>
    </Tabs.Root>
  );
}
