import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { type ActionResult, postAction } from "../action-calls.ts";
import { type DispatchFailure, dispatchFailure } from "../action-dispatch.ts";
import { currentSession } from "../auth/session.ts";
import { forgejo } from "../forgejo/client.ts";
import { unwrap } from "./shared.ts";

/**
 * Neu starten, Abbrechen, von Hand starten und Artefakte löschen im Namen der angemeldeten Person. Forgejo prüft das Schreibrecht auf Actions
 * (reqRepoWriter(unit.TypeActions) in routers/api/v1/api.go); abgelehnte Aufrufe kommen als Grund zurück.
 */

const name = z.string().min(1).max(100);
const repoSchema = z.object({ owner: name, repo: name });
const runSchema = repoSchema.extend({ runId: z.number().int().min(1) });
const jobSchema = repoSchema.extend({ jobId: z.number().int().min(1) });

async function requireSession() {
  if (!(await currentSession())) unwrap({ ok: false, error: "forbidden" });
}

/** Startet alle Jobs eines fertigen Laufs neu (RerunActionRun); ein laufender ergibt 400 */
export const rerunRun = createServerFn({ method: "POST" })
  .validator(runSchema)
  .handler(async ({ data }): Promise<ActionResult> => {
    await requireSession();
    return postAction(() =>
      forgejo().POST("/repos/{owner}/{repo}/actions/runs/{run_id}/rerun", {
        params: { path: { owner: data.owner, repo: data.repo, run_id: data.runId } },
        parseAs: "text",
      }),
    );
  });

/** Startet einen fertigen Job und die Jobs, die von ihm abhängen, neu (RerunActionJob) */
export const rerunJob = createServerFn({ method: "POST" })
  .validator(jobSchema)
  .handler(async ({ data }): Promise<ActionResult> => {
    await requireSession();
    return postAction(() =>
      forgejo().POST("/repos/{owner}/{repo}/actions/jobs/{job_id}/rerun", {
        params: { path: { owner: data.owner, repo: data.repo, job_id: data.jobId } },
        parseAs: "text",
      }),
    );
  });

/** Bricht wartende und laufende Jobs ab; ein fertiger Lauf bleibt, wie er ist, auch dann 204 (CancelActionRun) */
export const cancelRun = createServerFn({ method: "POST" })
  .validator(runSchema)
  .handler(async ({ data }): Promise<ActionResult> => {
    await requireSession();
    return postAction(() =>
      forgejo().POST("/repos/{owner}/{repo}/actions/runs/{run_id}/cancel", {
        params: { path: { owner: data.owner, repo: data.repo, run_id: data.runId } },
        parseAs: "text",
      }),
    );
  });

/** Löscht ein Artefakt; Forgejo markiert es und gibt den Platz später frei (DeleteActionArtifact) */
export const deleteArtifact = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ artifactId: z.number().int().min(1) }))
  .handler(async ({ data }): Promise<ActionResult> => {
    await requireSession();
    return postAction(() =>
      forgejo().DELETE("/repos/{owner}/{repo}/actions/artifacts/{artifact_id}", {
        params: { path: { owner: data.owner, repo: data.repo, artifact_id: data.artifactId } },
        parseAs: "text",
      }),
    );
  });

/** Höchstens so viele Eingaben; Forgejo begrenzt sie selbst (LimitDispatchInputs in modules/setting/actions.go) */
const MAX_INPUTS = 100;

const dispatchSchema = repoSchema.extend({
  /** Nur ein Dateiname, kein Pfad: Forgejo sucht ihn im Workflow-Ordner des Refs (GetWorkflowFromCommit) */
  workflow: z
    .string()
    .max(255)
    .regex(/^[^/\\]+\.ya?ml$/),
  ref: z.string().min(1).max(255),
  inputs: z
    .record(z.string().min(1).max(100), z.string().max(10_000))
    .refine((inputs) => Object.keys(inputs).length <= MAX_INPUTS),
});

export type DispatchResult = { ok: true; number: number } | { ok: false; reason: DispatchFailure };

/**
 * Startet einen Workflow auf einem Branch (DispatchWorkflow in routers/api/v1/repo/action.go). Mit
 * `return_run_info` antwortet Forgejo mit 201 und der Nummer des neuen Laufs, sonst nur 204.
 */
export const dispatchWorkflow = createServerFn({ method: "POST" })
  .validator(dispatchSchema)
  .handler(async ({ data }): Promise<DispatchResult> => {
    await requireSession();
    try {
      const { data: run, response } = await forgejo().POST(
        "/repos/{owner}/{repo}/actions/workflows/{workflowfilename}/dispatches",
        {
          params: { path: { owner: data.owner, repo: data.repo, workflowfilename: data.workflow } },
          body: { ref: data.ref, inputs: data.inputs, return_run_info: true },
        },
      );
      if (response.ok && run?.run_number) return { ok: true, number: run.run_number };
      if (response.status >= 500) console.error(`Forgejo ${response.status} ${response.url}`);
      return { ok: false, reason: response.ok ? "unknown" : dispatchFailure(response.status) };
    } catch (error) {
      console.error("Forgejo unreachable:", error instanceof Error ? error.message : error);
      return { ok: false, reason: "unknown" };
    }
  });
