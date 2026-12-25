import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { splatSchema } from "../../lib/schemas/refs.ts";
import type { FileIndex, Tree } from "../../lib/types.ts";
import { describeBlob, listFolder, MARKDOWN, readRaw } from "../blob.ts";
import { listFiles } from "../file-index.ts";
import { call, forgejo } from "../forgejo/client.ts";
import { toEntry } from "../forgejo/map.ts";
import { HIGHLIGHT_MAX_BYTES, plainLines } from "../highlight.ts";
import { renderMarkdown } from "../markdown.ts";
import { resolveSplat } from "../refs.ts";
import { unwrap } from "./shared.ts";

/** Ordner und Dateien eines Refs (Datei-Browser, Repo-Übersicht); die Arbeit steckt in src/server/blob.ts */

export const getTree = createServerFn({ method: "GET" })
  .validator(splatSchema)
  .handler(async ({ data }): Promise<Tree> => {
    const resolved = unwrap(await resolveSplat(data.owner, data.repo, data.splat));
    const entries = unwrap(await listFolder(data.owner, data.repo, resolved.ref, resolved.path));
    const { path, ...ref } = resolved;
    return { ref, path, entries };
  });

/** Alle Dateipfade eines Refs für die Dateisuche (`t`); die Arbeit steckt in src/server/file-index.ts */
export const getFileIndex = createServerFn({ method: "GET" })
  .validator(z.object({ owner: z.string().min(1), repo: z.string().min(1), ref: z.string().min(1).max(4096) }))
  .handler(async ({ data }): Promise<FileIndex> => unwrap(await listFiles(data.owner, data.repo, data.ref)));

/** Wurzel des Standard-Branches für die Repo-Übersicht */
export const getRootEntries = createServerFn({ method: "GET" })
  .validator(z.object({ owner: z.string().min(1), repo: z.string().min(1), ref: z.string().min(1) }))
  .handler(async ({ data }) => unwrap(await listFolder(data.owner, data.repo, data.ref, "")));

export const getBlob = createServerFn({ method: "GET" })
  .validator(splatSchema)
  .handler(async ({ data }) => {
    const resolved = unwrap(await resolveSplat(data.owner, data.repo, data.splat));
    const { path, ...ref } = resolved;
    const meta = unwrap(
      await call(() =>
        forgejo().GET("/repos/{owner}/{repo}/contents/{filepath}", {
          params: { path: { owner: data.owner, repo: data.repo, filepath: path }, query: { ref: ref.ref } },
        }),
      ),
    );
    if (Array.isArray(meta) || !path) return { ref, path, isDir: true as const };
    const entry = toEntry(meta);
    const blob = unwrap(
      await describeBlob({ owner: data.owner, repo: data.repo, ref: ref.ref, path, size: entry.size }),
    );
    return { ref, path, isDir: false as const, entry, blob };
  });

/** README der Wurzel (Name aus pickReadme), gerendert; null, wenn es fehlt oder zu groß ist */
export const getReadme = createServerFn({ method: "GET" })
  .validator(
    z.object({ owner: z.string().min(1), repo: z.string().min(1), ref: z.string().min(1), name: z.string().min(1) }),
  )
  .handler(async ({ data }): Promise<{ name: string; html: string } | null> => {
    const raw = await readRaw(data.owner, data.repo, data.ref, data.name);
    if (!raw.ok || raw.data.length > HIGHLIGHT_MAX_BYTES) return null;
    const text = new TextDecoder().decode(raw.data);
    if (!MARKDOWN.test(data.name)) return { name: data.name, html: `<pre>${plainLines(text).join("\n")}</pre>` };
    const html = await renderMarkdown(text, {
      owner: data.owner,
      repo: data.repo,
      ref: data.ref,
      path: data.name,
      kind: "document",
    });
    return html.ok ? { name: data.name, html: html.data } : null;
  });
