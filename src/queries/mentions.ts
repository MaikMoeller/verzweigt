import { queryOptions } from "@tanstack/react-query";
import type { MentionToken } from "~/lib/mention-token.ts";
import type { Person } from "~/lib/types.ts";
import { type IssueSuggestion, suggestIssues, suggestPersons } from "~/server/fns/mentions.ts";
import type { RepoKey } from "./index.ts";

export type Suggestion = { insert: string; person?: Person; issue?: IssueSuggestion };

/** Vorschläge zu dem, was hinter `@` oder `#` steht; eine Minute alt reicht beim Tippen */
export const mentionsQuery = ({ owner, repo, kind, query }: RepoKey & Pick<MentionToken, "kind" | "query">) =>
  queryOptions({
    queryKey: ["mentions", owner, repo, kind, query],
    queryFn: async (): Promise<Suggestion[]> => {
      const data = { owner, repo, q: query };
      return kind === "person"
        ? (await suggestPersons({ data })).map((person) => ({ insert: `@${person.login}`, person }))
        : (await suggestIssues({ data })).map((issue) => ({ insert: `#${issue.number}`, issue }));
    },
    staleTime: 60_000,
    retry: false,
  });
