import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { isDueDay, issueDueToApi } from "../../lib/due-date.ts";
import { EDIT_MAX_BYTES, PATH_MAX_LENGTH } from "../../lib/file-edit.ts";
import type { Person } from "../../lib/types.ts";
import { currentSession } from "../auth/session.ts";
import { call, callNoContent, forgejo } from "../forgejo/client.ts";
import { sortedPersons, toIssueSummary, withAssignee } from "../issues.ts";
import { renderMarkdown } from "../markdown.ts";
import { unwrap } from "./shared.ts";

/**
 * Schreibende Aufrufe für Issues, immer im Namen der angemeldeten Person; Forgejo prüft die Rechte. Anonym ergibt
 * jeder Aufruf „forbidden“. Fremde Seiten können sie nicht auslösen (isForeignWrite in src/server/security.ts).
 */

const name = z.string().min(1).max(100);
const repoSchema = z.object({ owner: name, repo: name });
const issueSchema = repoSchema.extend({ number: z.number().int().min(1) });
/** Forgejo begrenzt Titel auf 255 Zeichen; Texte auf eine Größe, die ein Mensch schreibt */
const title = z.string().trim().min(1).max(255);
const body = z.string().max(65_535);

async function requireSession() {
  if (!(await currentSession())) unwrap({ ok: false, error: "forbidden" });
}

export const createIssue = createServerFn({ method: "POST" })
  .validator(
    repoSchema.extend({
      title,
      body,
      labels: z.array(z.number().int()).max(50).default([]),
      milestone: z.number().int().min(1).optional(),
      ref: z.string().max(255).optional(),
    }),
  )
  .handler(async ({ data }): Promise<{ number: number }> => {
    await requireSession();
    const result = await call(() =>
      forgejo().POST("/repos/{owner}/{repo}/issues", {
        params: { path: { owner: data.owner, repo: data.repo } },
        body: {
          title: data.title,
          body: data.body,
          labels: data.labels,
          milestone: data.milestone,
          ref: data.ref,
        },
      }),
    );
    return { number: unwrap(result).number ?? 0 };
  });

export const addComment = createServerFn({ method: "POST" })
  .validator(issueSchema.extend({ body: body.min(1) }))
  .handler(async ({ data }): Promise<void> => {
    await requireSession();
    unwrap(
      await call(() =>
        forgejo().POST("/repos/{owner}/{repo}/issues/{index}/comments", {
          params: { path: { owner: data.owner, repo: data.repo, index: data.number } },
          body: { body: data.body },
        }),
      ),
    );
  });

export const editComment = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ id: z.number().int().min(1), body: body.min(1) }))
  .handler(async ({ data }): Promise<void> => {
    await requireSession();
    unwrap(
      await call(() =>
        forgejo().PATCH("/repos/{owner}/{repo}/issues/comments/{id}", {
          params: { path: { owner: data.owner, repo: data.repo, id: data.id } },
          body: { body: data.body },
        }),
      ),
    );
  });

/**
 * Löscht einen Kommentar; Forgejo erlaubt es der Autorin und mit Schreibrecht (deleteIssueComment in
 * routers/api/v1/repo/issue_comment.go). Zeilenkommentare eines Reviews löscht deleteReviewComment.
 */
export const deleteComment = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ id: z.number().int().min(1) }))
  .handler(async ({ data }): Promise<void> => {
    await requireSession();
    unwrap(
      await callNoContent(() =>
        forgejo().DELETE("/repos/{owner}/{repo}/issues/comments/{id}", {
          params: { path: { owner: data.owner, repo: data.repo, id: data.id } },
        }),
      ),
    );
  });

/**
 * Titel, Text, Zustand, Meilenstein oder Frist; nur die gesetzten Felder ändern sich. Meilenstein 0
 * entfernt ihn, eine leere Frist entfernt sie.
 */
export const editIssue = createServerFn({ method: "POST" })
  .validator(
    issueSchema.extend({
      title: title.optional(),
      body: body.optional(),
      state: z.enum(["open", "closed"]).optional(),
      milestone: z.number().int().min(0).optional(),
      due: z
        .string()
        .refine((value) => value === "" || isDueDay(value))
        .optional(),
    }),
  )
  .handler(async ({ data }): Promise<void> => {
    await requireSession();
    unwrap(
      await call(() =>
        forgejo().PATCH("/repos/{owner}/{repo}/issues/{index}", {
          params: { path: { owner: data.owner, repo: data.repo, index: data.number } },
          body: {
            title: data.title,
            body: data.body,
            state: data.state,
            milestone: data.milestone,
            ...(data.due === undefined ? {} : issueDueToApi(data.due)),
          },
        }),
      ),
    );
  });

/** Wem sich ein Issue oder Pull Request zuweisen lässt (`GET …/assignees`): wer im Repo schreiben darf */
export const listAssignees = createServerFn({ method: "GET" })
  .validator(repoSchema)
  .handler(async ({ data }): Promise<Person[]> => {
    await requireSession();
    const users = await call(() =>
      forgejo().GET("/repos/{owner}/{repo}/assignees", { params: { path: { owner: data.owner, repo: data.repo } } }),
    );
    return sortedPersons(unwrap(users));
  });

/**
 * Weist eine Person zu oder nimmt sie heraus. `assignees` ersetzt bei Forgejo alle; Verzweigt liest sie deshalb frisch,
 * sonst ginge verloren, was seit dem Laden der Seite jemand anderes geändert hat.
 */
export const setAssignee = createServerFn({ method: "POST" })
  .validator(issueSchema.extend({ login: name, assigned: z.boolean() }))
  .handler(async ({ data }): Promise<void> => {
    await requireSession();
    const params = { path: { owner: data.owner, repo: data.repo, index: data.number } };
    const issue = unwrap(await call(() => forgejo().GET("/repos/{owner}/{repo}/issues/{index}", { params })));
    const current = toIssueSummary(issue).assignees.map((person) => person.login);
    const assignees = withAssignee(current, data.login, data.assigned);
    unwrap(await call(() => forgejo().PATCH("/repos/{owner}/{repo}/issues/{index}", { params, body: { assignees } })));
  });

/** Ersetzt die Labels eines Issues durch die angegebenen */
export const setLabels = createServerFn({ method: "POST" })
  .validator(issueSchema.extend({ labels: z.array(z.number().int()).max(50) }))
  .handler(async ({ data }): Promise<void> => {
    await requireSession();
    unwrap(
      await call(() =>
        forgejo().PUT("/repos/{owner}/{repo}/issues/{index}/labels", {
          params: { path: { owner: data.owner, repo: data.repo, index: data.number } },
          body: { labels: data.labels },
        }),
      ),
    );
  });

/** Vorschau beim Schreiben, gerendert wie der fertige Kommentar */
export const previewMarkdown = createServerFn({ method: "POST" })
  .validator(
    repoSchema.extend({
      // Auch ganze Dateien, nicht nur Kommentare
      text: z.string().max(EDIT_MAX_BYTES),
      ref: z.string().max(255).optional(),
      path: z.string().max(PATH_MAX_LENGTH).optional(),
    }),
  )
  .handler(async ({ data }): Promise<string> => {
    await requireSession();
    if (!data.text.trim()) return "";
    return unwrap(
      await renderMarkdown(data.text, {
        owner: data.owner,
        repo: data.repo,
        ref: data.ref,
        path: data.path,
        kind: data.path === undefined ? "comment" : "document",
      }),
    );
  });
