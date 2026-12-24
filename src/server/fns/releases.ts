import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  type AssetResult,
  type CreateReleaseResult,
  isValidTagName,
  type ReleaseDetail,
  type ReleaseResult,
} from "../../lib/release-types.ts";
import type { Page, Release } from "../../lib/types.ts";
import { loadUploadSettings } from "../attachments.ts";
import { currentSession } from "../auth/session.ts";
import { refusable } from "../branches.ts";
import { config } from "../config.ts";
import { call, forgejo } from "../forgejo/client.ts";
import { renderMarkdown } from "../markdown.ts";
import { assetFailure, releaseFailure, toRelease, toReleaseDetail } from "../releases.ts";
import { unwrap, unwrapPage } from "./shared.ts";

/**
 * Releases eines Repos: Liste, eines zum Bearbeiten, anlegen, bearbeiten, löschen, Anhänge umbenennen und löschen
 * (routers/api/v1/repo/release.go, release_attachment.go). Schreiben im Namen der angemeldeten Person; das Recht
 * prüft Forgejo (reqRepoWriter(unit.TypeReleases) in routers/api/v1/api.go). Hochladen und Laden der Dateien geht
 * nicht über Server-Funktionen, sondern über eigene Routen (src/server/release-assets.ts).
 */

export const RELEASES_PER_PAGE = 10;

const name = z.string().min(1).max(100);
const repoSchema = z.object({ owner: name, repo: name });
const releaseSchema = repoSchema.extend({ id: z.number().int().min(1) });
const assetSchema = releaseSchema.extend({ assetId: z.number().int().min(1) });
/** Forgejo begrenzt Titel und Tag auf 255 Zeichen (maxlength in templates/repo/release/new.tmpl) */
const fields = z.object({
  name: z.string().trim().max(255),
  body: z.string().max(65_536),
  draft: z.boolean(),
  prerelease: z.boolean(),
});

async function requireSession() {
  if (!(await currentSession())) unwrap({ ok: false, error: "forbidden" });
}

/**
 * Eine Seite der Releases, neueste zuerst. Ohne Filter `draft` zeigt Forgejo Entwürfe nur, wer auf Releases schreiben
 * darf (IncludeDrafts in ListReleases); alle anderen sehen nur veröffentlichte.
 */
export const getReleases = createServerFn({ method: "GET" })
  .validator(repoSchema.extend({ page: z.number().int().min(1).default(1) }))
  .handler(async ({ data }): Promise<Page<Release>> => {
    const result = await call(() =>
      forgejo().GET("/repos/{owner}/{repo}/releases", {
        params: { path: { owner: data.owner, repo: data.repo }, query: { page: data.page, limit: RELEASES_PER_PAGE } },
      }),
    );
    const { data: releases, total } = unwrapPage(result);
    const forgejoUrl = config().FORGEJO_URL;
    const items = await Promise.all(
      releases.map(async (release) => {
        const ref = release.tag_name ?? "";
        // Nur Leerraum: so speichert editRelease leere Notizen, es gibt nichts zu rendern
        const html = release.body?.trim()
          ? unwrap(await renderMarkdown(release.body, { owner: data.owner, repo: data.repo, ref, kind: "comment" }))
          : "";
        return toRelease(release, data.owner, data.repo, html, forgejoUrl);
      }),
    );
    return { items, total, page: data.page, limit: RELEASES_PER_PAGE };
  });

/** Ein Release mit Notizen als Markdown, zum Bearbeiten; Entwürfe nur mit Schreibrecht (GetRelease) */
export const getRelease = createServerFn({ method: "GET" })
  .validator(releaseSchema)
  .handler(async ({ data }): Promise<ReleaseDetail> => {
    const [release, uploads] = await Promise.all([
      call(() =>
        forgejo().GET("/repos/{owner}/{repo}/releases/{id}", {
          params: { path: { owner: data.owner, repo: data.repo, id: data.id } },
        }),
      ),
      loadUploadSettings(),
    ]);
    return toReleaseDetail(unwrap(release), data.owner, data.repo, uploads ?? { enabled: false, maxBytes: 0 });
  });

export const createReleaseSchema = repoSchema.merge(fields).extend({
  tag: z.string().trim().min(1).max(255),
  target: z.string().trim().max(255),
});

/**
 * Legt ein Release an. Gibt es den Tag schon, nutzt Forgejo ihn, und das Ziel zählt nicht; sonst legt es ihn am Ziel
 * an (leer: Standard-Branch), bei einem Entwurf erst beim Veröffentlichen (createTag in services/release/release.go).
 */
export const createRelease = createServerFn({ method: "POST" })
  .validator(createReleaseSchema)
  .handler(async ({ data }): Promise<CreateReleaseResult> => {
    await requireSession();
    if (!isValidTagName(data.tag)) return { ok: false, reason: "tag_invalid" };
    try {
      const {
        data: created,
        response,
        error,
      } = await forgejo().POST("/repos/{owner}/{repo}/releases", {
        params: { path: { owner: data.owner, repo: data.repo } },
        body: {
          tag_name: data.tag,
          target_commitish: data.target || undefined,
          name: data.name,
          body: data.body,
          draft: data.draft,
          prerelease: data.prerelease,
        },
      });
      if (response.ok && created?.id) return { ok: true, id: created.id };
      if (response.status >= 500) console.error(`Forgejo ${response.status} ${response.url}`);
      const text = typeof error === "string" ? error : JSON.stringify(error ?? "");
      return { ok: false, reason: response.ok ? "unknown" : releaseFailure(response.status, text) };
    } catch (error) {
      console.error("Forgejo unreachable:", error instanceof Error ? error.message : error);
      return { ok: false, reason: "unknown" };
    }
  });

/**
 * Ändert Titel, Notizen, Entwurf und Vorabversion. Tag und Ziel bleiben, wie im Formular von Forgejo
 * (templates/repo/release/new.tmpl zeigt sie beim Bearbeiten nur an). Leere Felder übergeht EditRelease
 * (`len(form.Note) > 0`); leere Notizen gehen deshalb als ein Leerzeichen hinaus, das als nichts erscheint.
 */
export const editRelease = createServerFn({ method: "POST" })
  .validator(releaseSchema.merge(fields).extend({ name: z.string().trim().min(1).max(255) }))
  .handler(async ({ data }): Promise<ReleaseResult> => {
    await requireSession();
    return refusable(
      () =>
        forgejo().PATCH("/repos/{owner}/{repo}/releases/{id}", {
          params: { path: { owner: data.owner, repo: data.repo, id: data.id } },
          body: { name: data.name, body: data.body || " ", draft: data.draft, prerelease: data.prerelease },
        }),
      releaseFailure,
    );
  });

/** Löscht ein Release mit seinen Anhängen; der Tag bleibt (DeleteReleaseByID mit delTag false) */
export const deleteRelease = createServerFn({ method: "POST" })
  .validator(releaseSchema)
  .handler(async ({ data }): Promise<ReleaseResult> => {
    await requireSession();
    return refusable(
      () =>
        forgejo().DELETE("/repos/{owner}/{repo}/releases/{id}", {
          params: { path: { owner: data.owner, repo: data.repo, id: data.id } },
        }),
      releaseFailure,
    );
  });

/** Benennt einen Anhang um (EditReleaseAttachment antwortet mit 201) */
export const renameAsset = createServerFn({ method: "POST" })
  .validator(assetSchema.extend({ name: z.string().trim().min(1).max(255) }))
  .handler(async ({ data }): Promise<AssetResult> => {
    await requireSession();
    return refusable(
      () =>
        forgejo().PATCH("/repos/{owner}/{repo}/releases/{id}/assets/{attachment_id}", {
          params: { path: { owner: data.owner, repo: data.repo, id: data.id, attachment_id: data.assetId } },
          body: { name: data.name },
        }),
      assetFailure,
    );
  });

/** Löscht einen Anhang samt Datei (DeleteAttachment mit remove true) */
export const deleteAsset = createServerFn({ method: "POST" })
  .validator(assetSchema)
  .handler(async ({ data }): Promise<AssetResult> => {
    await requireSession();
    return refusable(
      () =>
        forgejo().DELETE("/repos/{owner}/{repo}/releases/{id}/assets/{attachment_id}", {
          params: { path: { owner: data.owner, repo: data.repo, id: data.id, attachment_id: data.assetId } },
        }),
      assetFailure,
    );
  });
