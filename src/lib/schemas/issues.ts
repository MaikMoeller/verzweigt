import { z } from "zod";
import { canFilterByLabel, ISSUE_SORTS, LOGIN_MAX } from "../issue-search.ts";
import { LABEL_NAME_MAX } from "../labels.ts";
import { MILESTONE_TITLE_MAX } from "../milestones.ts";
import { repoSchema } from "./settings.ts";

export const ISSUE_STATES = ["open", "closed"] as const;

export const issueListSchema = repoSchema.extend({
  type: z.enum(["issues", "pulls"]).default("issues"),
  state: z.enum(ISSUE_STATES).default("open"),
  q: z.string().max(200).default(""),
  // Forgejo trennt `labels` an Kommas und sucht nur nach Namen (routers/api/v1/repo/issue.go)
  labels: z.array(z.string().max(LABEL_NAME_MAX).refine(canFilterByLabel)).max(20).default([]),
  milestone: z.string().max(MILESTONE_TITLE_MAX).default(""),
  author: z.string().max(LOGIN_MAX).default(""),
  assignee: z.string().max(LOGIN_MAX).default(""),
  sort: z.enum(ISSUE_SORTS).default(""),
  page: z.number().int().min(1).max(10_000).default(1),
});
