import { Link } from "@tanstack/react-router";
import { Download, FileQuestion, FileText, Link2, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { cn } from "~/lib/cn.ts";
import { formatBytes } from "~/lib/format.ts";
import { encodePath, joinSplat } from "~/lib/paths.ts";
import type { Blob } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { getLocale } from "~/paraglide/runtime.js";
import { CopyButton } from "./CloneButton.tsx";
import { CodeView } from "./CodeView.tsx";
import { EmptyState } from "./EmptyState.tsx";
import { Markdown } from "./Markdown.tsx";
import { buttonVariants } from "./ui/button.tsx";

/** URL der Rohdatei über Verzweigt (src/routes/$owner/$repo/raw.$.ts) */
export function rawUrl(owner: string, repo: string, ref: string, path: string, download = false): string {
  const url = `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/raw/${encodePath(joinSplat(ref, path))}`;
  return download ? `${url}?download=1` : url;
}

/** Datei: Werkzeugleiste (Roh, Download, Kopieren) und je nach Art Code, Markdown, Bild oder Download */
export function BlobView({
  owner,
  repo,
  gitRef,
  path,
  blob,
  canEdit,
  permalink,
}: {
  owner: string;
  repo: string;
  gitRef: string;
  path: string;
  blob: Blob;
  /** Auf einem Branch und mit Schreibrecht: bearbeiten und löschen */
  canEdit: boolean;
  /** Commit für den dauerhaften Link; null, wenn die Adresse schon einen Commit nennt */
  permalink: string | null;
}) {
  const locale = getLocale();
  const [preview, setPreview] = useState(true);
  const raw = rawUrl(owner, repo, gitRef, path);
  const copyText = async () => (await fetch(raw)).text();
  const lineCount = "lineCount" in blob ? blob.lineCount : undefined;
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-surface" aria-label={path}>
      <div className="flex flex-wrap items-center gap-3 border-b border-border bg-muted/50 px-4 py-2">
        {blob.kind === "markdown" ? (
          <fieldset className="flex rounded-md border border-border p-0.5">
            <legend className="sr-only">{m.view_mode()}</legend>
            {[true, false].map((value) => (
              <button
                key={String(value)}
                type="button"
                aria-pressed={preview === value}
                onClick={() => setPreview(value)}
                className={cn(
                  "rounded px-2.5 py-0.5 text-[13px]",
                  preview === value ? "bg-surface font-medium shadow-sm" : "text-muted-foreground",
                )}
              >
                {value ? m.view_preview() : m.view_code()}
              </button>
            ))}
          </fieldset>
        ) : null}
        <span className="text-[13px] text-muted-foreground">
          {lineCount !== undefined ? `${m.lines_count({ count: String(lineCount) })} · ` : ""}
          {formatBytes(blob.size, locale)}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <a href={raw} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <FileText aria-hidden="true" />
            {m.raw()}
          </a>
          <a
            href={rawUrl(owner, repo, gitRef, path, true)}
            className={buttonVariants({ variant: "outline", size: "icon-sm" })}
            aria-label={m.download()}
          >
            <Download aria-hidden="true" />
          </a>
          {blob.kind === "code" || blob.kind === "markdown" ? <CopyButton text={copyText} /> : null}
          {permalink ? (
            <Link
              to="/$owner/$repo/blob/$"
              params={{ owner, repo, _splat: joinSplat(permalink, path) }}
              // Die gewählten Zeilen (#L10-L20) bleiben
              hash
              className={buttonVariants({ variant: "outline", size: "icon-sm" })}
              aria-label={m.permalink()}
              title={m.permalink()}
            >
              <Link2 aria-hidden="true" />
            </Link>
          ) : null}
          {canEdit && blob.kind !== "image" ? (
            <Link
              to="/$owner/$repo/edit/$"
              params={{ owner, repo, _splat: joinSplat(gitRef, path) }}
              className={buttonVariants({ variant: "outline", size: "icon-sm" })}
              aria-label={m.file_edit()}
              title={m.file_edit()}
            >
              <Pencil aria-hidden="true" />
            </Link>
          ) : null}
          {canEdit ? (
            <Link
              to="/$owner/$repo/delete/$"
              params={{ owner, repo, _splat: joinSplat(gitRef, path) }}
              className={buttonVariants({ variant: "outline", size: "icon-sm" })}
              aria-label={m.file_delete()}
              title={m.file_delete()}
            >
              <Trash2 aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </div>
      <BlobBody
        blob={blob}
        preview={preview}
        raw={raw}
        download={rawUrl(owner, repo, gitRef, path, true)}
        path={path}
      />
    </section>
  );
}

function BlobBody({
  blob,
  preview,
  raw,
  download,
  path,
}: {
  blob: Blob;
  preview: boolean;
  raw: string;
  download: string;
  path: string;
}) {
  switch (blob.kind) {
    case "code":
      return <CodeView lines={blob.lines} />;
    case "markdown":
      return preview ? <Markdown html={blob.html} className="px-8 py-7" /> : <CodeView lines={blob.lines} />;
    case "image":
      return (
        <div className="flex justify-center bg-[repeating-conic-gradient(var(--muted)_0_25%,transparent_0_50%)] bg-[length:16px_16px] p-8">
          <img src={raw} alt={path.split("/").pop() ?? ""} className="max-h-[70vh] max-w-full" />
        </div>
      );
    default:
      return (
        <EmptyState
          icon={<FileQuestion aria-hidden="true" />}
          title={blob.kind === "binary" ? m.blob_binary_title() : m.blob_large_title()}
          text={blob.kind === "binary" ? m.blob_binary_text() : m.blob_large_text()}
        >
          <a href={download} className={cn(buttonVariants({ size: "sm" }), "mt-2")}>
            <Download aria-hidden="true" />
            {m.download()}
          </a>
        </EmptyState>
      );
  }
}
