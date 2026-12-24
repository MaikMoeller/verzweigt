import { queryOptions } from "@tanstack/react-query";
import { getIssueFilters } from "~/server/fns/issues.ts";
import type { RepoKey } from "./index.ts";

/** Labels und Meilensteine zum Filtern; unter „issues“, damit sie nach einer Änderung an einem davon neu laden */
export const issueFiltersQuery = ({ owner, repo }: RepoKey) =>
  queryOptions({
    queryKey: ["issues", owner, repo, "filters"],
    queryFn: () => getIssueFilters({ data: { owner, repo } }),
  });
