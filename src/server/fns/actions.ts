import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  type ActionRunList,
  type ActionRunPage,
  type DispatchWorkflow,
  type JobLog,
  RUN_STATUSES,
} from "../../lib/action-types.ts";
import { findRun, loadArtifacts, loadDispatchWorkflows, loadJobLog, loadJobs, loadWorkflows } from "../action-calls.ts";
import { toRun } from "../actions.ts";
import { call, forgejo } from "../forgejo/client.ts";
import { unwrap } from "./shared.ts";

/** Forgejo Actions: Läufe eines Repos, ein Lauf mit Jobs und Schritten, das Log eines Jobs */

const name = z.string().min(1).max(100);
const repoSchema = z.object({ owner: name, repo: name });

export const RUNS_PER_PAGE = 20;

const runFilterSchema = z.object({
  status: z.enum(RUN_STATUSES).optional(),
  /** Dateiname des Workflows wie in workflow_id, etwa ci.yml */
  workflow: z.string().max(255).optional(),
  page: z.number().int().min(1).max(10_000).default(1),
});

/** Läufe, neueste zuerst (FindRunOptions in models/actions/run_list.go sortiert nach ID absteigend) */
export const listRuns = createServerFn({ method: "GET" })
  .validator(repoSchema.extend(runFilterSchema.shape))
  .handler(async ({ data }): Promise<ActionRunList> => {
    const path = { owner: data.owner, repo: data.repo };
    const [result, workflows] = await Promise.all([
      call(() =>
        forgejo().GET("/repos/{owner}/{repo}/actions/runs", {
          params: {
            path,
            query: {
              page: data.page,
              limit: RUNS_PER_PAGE,
              ...(data.status ? { status: [data.status] } : {}),
              ...(data.workflow ? { workflow_id: data.workflow } : {}),
            },
          },
        }),
      ),
      loadWorkflows(path),
    ]);
    const list = unwrap(result);
    return {
      items: (list.workflow_runs ?? []).map(toRun),
      total: list.total_count ?? 0,
      page: data.page,
      limit: RUNS_PER_PAGE,
      workflows,
    };
  });

/** Ein Lauf nach seiner Nummer im Repo, mit Jobs, Schritten und Artefakten */
export const getRunPage = createServerFn({ method: "GET" })
  .validator(repoSchema.extend({ number: z.number().int().min(1) }))
  .handler(async ({ data }): Promise<ActionRunPage> => {
    const path = { owner: data.owner, repo: data.repo };
    const found = unwrap(await findRun(path, data.number));
    if (!found) return unwrap<never>({ ok: false, error: "not_found" });
    const [jobs, artifacts] = await Promise.all([loadJobs(path, found.run.id), loadArtifacts(path, found.run.id)]);
    return { run: found.run, jobs: unwrap(jobs), artifacts: unwrap(artifacts), canWrite: found.canWrite };
  });

/** Das Ende des Logs eines Jobs als Zeilen; `none`, solange es keins gibt */
export const getJobLog = createServerFn({ method: "GET" })
  .validator(repoSchema.extend({ jobId: z.number().int().min(1) }))
  .handler(
    async ({ data }): Promise<JobLog> => unwrap(await loadJobLog({ owner: data.owner, repo: data.repo }, data.jobId)),
  );

/** Workflows mit `workflow_dispatch` auf dem Standard-Branch, mit ihren Eingaben */
export const listDispatchWorkflows = createServerFn({ method: "GET" })
  .validator(repoSchema)
  .handler(({ data }): Promise<DispatchWorkflow[]> => loadDispatchWorkflows({ owner: data.owner, repo: data.repo }));
