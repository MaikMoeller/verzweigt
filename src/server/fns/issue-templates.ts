import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { IssueTemplate, TemplateChoice } from "../../lib/issue-templates.ts";
import { slugSchema } from "../../lib/schemas/settings.ts";
import { loadTemplate, loadTemplateChoice } from "../issue-templates.ts";
import { unwrap } from "./shared.ts";

const repoSchema = z.object({ owner: slugSchema, repo: slugSchema });

/** Vorlagen, Links und ob es ohne Vorlage geht */
export const listIssueTemplates = createServerFn({ method: "GET" })
  .validator(repoSchema)
  .handler(({ data }): Promise<TemplateChoice> => loadTemplateChoice(data.owner, data.repo).then(unwrap));

/** Eine Vorlage zum Ausfüllen; `file` ist ihr Pfad im Repo und wird nur mit der Liste von Forgejo verglichen */
export const getIssueTemplate = createServerFn({ method: "GET" })
  .validator(repoSchema.extend({ file: z.string().min(1).max(500) }))
  .handler(({ data }): Promise<IssueTemplate> => loadTemplate(data.owner, data.repo, data.file).then(unwrap));
