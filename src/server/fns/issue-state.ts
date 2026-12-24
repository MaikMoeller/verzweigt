import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { sameIssue } from "../../lib/issue-ref.ts";
import { LOCK_REASONS, type PinResult } from "../../lib/issue-state.ts";
import { slugSchema } from "../../lib/schemas/settings.ts";
import type { IssueSummary } from "../../lib/types.ts";
import { currentSession } from "../auth/session.ts";
import { call, callNoContent, forgejo } from "../forgejo/client.ts";
import { toIssueSummary } from "../issues.ts";
import { unwrap } from "./shared.ts";

/**
 * Sperren, Abhängigkeiten (Schreibrecht) und Anpinnen (Adminrecht am Repo) von Issues, im Namen der angemeldeten Person; Forgejo prüft
 * die Rechte.
 */

const repoSchema = z.object({ owner: slugSchema, repo: slugSchema });
const issueSchema = repoSchema.extend({ number: z.number().int().min(1) });

async function requireSession() {
  if (!(await currentSession())) unwrap({ ok: false, error: "forbidden" });
}

/** Sperrt die Unterhaltung mit einem Grund, ohne (`null`) hebt es die Sperre auf */
export const setIssueLock = createServerFn({ method: "POST" })
  .validator(issueSchema.extend({ reason: z.enum(LOCK_REASONS).nullable() }))
  .handler(async ({ data: { owner, repo, number, reason } }): Promise<void> => {
    await requireSession();
    const params = { path: { owner, repo, index: number } };
    unwrap(
      await callNoContent(
        () =>
          reason
            ? forgejo().PUT("/repos/{owner}/{repo}/issues/{index}/lock", { params, body: { reason } })
            : forgejo().DELETE("/repos/{owner}/{repo}/issues/{index}/lock", { params }),
        // Jemand anderes war schneller: schon gesperrt oder entsperrt
        [409],
      ),
    );
  });

/** Pinnt ein Issue an oder löst es. Über der Grenze antwortet Forgejo mit 500, deshalb fragt Verzweigt vorher */
export const setIssuePin = createServerFn({ method: "POST" })
  .validator(issueSchema.extend({ pinned: z.boolean() }))
  .handler(async ({ data: { owner, repo, number, pinned } }): Promise<PinResult> => {
    await requireSession();
    const params = { path: { owner, repo, index: number } };
    if (pinned) {
      const allowed = await call(() =>
        forgejo().GET("/repos/{owner}/{repo}/new_pin_allowed", { params: { path: { owner, repo } } }),
      );
      if (!unwrap(allowed).issues) return { ok: false, reason: "limit" };
    }
    unwrap(
      await callNoContent(() =>
        pinned
          ? forgejo().POST("/repos/{owner}/{repo}/issues/{index}/pin", { params })
          : forgejo().DELETE("/repos/{owner}/{repo}/issues/{index}/pin", { params }),
      ),
    );
    return { ok: true };
  });

/**
 * Fügt eine Abhängigkeit hinzu oder entfernt sie: `blocker` blockiert das Issue. Für die andere Richtung tauscht der
 * Aufrufer beide. Dass ein Issue sich selbst blockiert, nimmt Forgejo an (gemessen gegen 17.0.5), Verzweigt nicht.
 */
export const setDependency = createServerFn({ method: "POST" })
  .validator(
    issueSchema.extend({ blocker: issueSchema, add: z.boolean() }).refine((data) => !sameIssue(data, data.blocker)),
  )
  .handler(async ({ data: { owner, repo, number, blocker, add } }): Promise<void> => {
    await requireSession();
    const params = { path: { owner, repo, index: number } };
    const body = { owner: blocker.owner, repo: blocker.repo, index: blocker.number };
    unwrap(
      await call(() =>
        add
          ? forgejo().POST("/repos/{owner}/{repo}/issues/{index}/dependencies", { params, body })
          : forgejo().DELETE("/repos/{owner}/{repo}/issues/{index}/dependencies", { params, body }),
      ),
    );
  });

/** Angepinnte Issues eines Repos in ihrer Reihenfolge; ein Fehler lässt sie weg, die Liste darunter bleibt */
export const listPinnedIssues = createServerFn({ method: "GET" })
  .validator(repoSchema)
  .handler(async ({ data: { owner, repo } }): Promise<IssueSummary[]> => {
    const result = await call(() =>
      forgejo().GET("/repos/{owner}/{repo}/issues/pinned", { params: { path: { owner, repo } } }),
    );
    return result.ok ? result.data.map(toIssueSummary) : [];
  });
