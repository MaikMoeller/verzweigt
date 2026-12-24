import { queryOptions } from "@tanstack/react-query";
import { getIssueTemplate, listIssueTemplates } from "~/server/fns/issue-templates.ts";

/** Vorlagen für neue Issues; Schlüssel wie in index.ts */

type RepoKey = { owner: string; repo: string };

export const issueTemplatesQuery = (key: RepoKey) =>
  queryOptions({
    queryKey: ["issue-templates", key.owner, key.repo],
    queryFn: () => listIssueTemplates({ data: { owner: key.owner, repo: key.repo } }),
  });

export const issueTemplateQuery = (key: RepoKey & { file: string }) =>
  queryOptions({
    queryKey: ["issue-template", key.owner, key.repo, key.file],
    queryFn: () => getIssueTemplate({ data: { owner: key.owner, repo: key.repo, file: key.file } }),
  });
