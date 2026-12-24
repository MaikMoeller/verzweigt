import { useQuery } from "@tanstack/react-query";
import { UserRound } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { ISSUE_SORTS, type IssueSearch, type IssueSort, LOGIN_MAX } from "~/lib/issue-search.ts";
import { m } from "~/paraglide/messages.js";
import { assigneesQuery } from "~/queries/index.ts";
import { IssueFilterMenus } from "./IssueFilterMenus.tsx";
import { Button } from "./ui/button.tsx";
import { TextField } from "./ui/field.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover.tsx";

const SORT_LABELS: Record<IssueSort, () => string> = {
  "": m.issues_sort_newest,
  oldest: m.issues_sort_oldest,
  recentupdate: m.issues_sort_recentupdate,
  leastupdate: m.issues_sort_leastupdate,
  mostcomment: m.issues_sort_mostcomment,
  leastcomment: m.issues_sort_leastcomment,
  nearduedate: m.issues_sort_nearduedate,
};

type People = Pick<IssueSearch, "author" | "assignee">;

/** Werkzeuge neben der Suche in den Listen von Issues und Pull Requests: nach Label, Meilenstein und Personen
 * filtern und sortieren */
export function IssueListTools({
  repoKey,
  search,
  viewer,
  go,
}: {
  repoKey: { owner: string; repo: string };
  search: IssueSearch;
  /** Login der angemeldeten Person */
  viewer: string | undefined;
  go: (next: Partial<People & Pick<IssueSearch, "label" | "milestone">> & { sort?: IssueSort; page: number }) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <IssueFilterMenus repoKey={repoKey} search={search} apply={(filters) => go({ ...filters, page: 1 })} />
      <PeopleFilter repoKey={repoKey} search={search} viewer={viewer} apply={(people) => go({ ...people, page: 1 })} />
      <select
        aria-label={m.sort_label()}
        value={search.sort}
        onChange={(event) => go({ sort: event.target.value as IssueSort, page: 1 })}
        className="h-8 min-w-0 rounded-md border border-border bg-surface px-2 text-[13px] text-foreground"
      >
        {ISSUE_SORTS.map((sort) => (
          <option key={sort} value={sort}>
            {SORT_LABELS[sort]()}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Autor und Zuständige eintippen; Vorschläge sind, wer im Repo schreiben darf (nur angemeldet nennt sie die API) */
function PeopleFilter({
  repoKey,
  search,
  viewer,
  apply,
}: {
  repoKey: { owner: string; repo: string };
  search: People;
  viewer: string | undefined;
  apply: (people: Partial<People>) => void;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const { data: people } = useQuery({ ...assigneesQuery(repoKey), enabled: open && viewer !== undefined });
  const pick = (next: Partial<People>) => {
    setOpen(false);
    apply(next);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const login = (field: string) =>
      String(form.get(field) ?? "")
        .trim()
        .replace(/^@/, "");
    pick({ author: login("author"), assignee: login("assignee") });
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm">
          <UserRound aria-hidden="true" />
          {m.issues_people()}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-3" aria-label={m.issues_people()}>
        <form onSubmit={submit} className="flex flex-col gap-3">
          {viewer ? (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => pick({ author: viewer })}>
                {m.issues_people_mine()}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => pick({ assignee: viewer })}>
                {m.issues_people_assigned()}
              </Button>
            </div>
          ) : null}
          <TextField
            label={m.issues_author()}
            name="author"
            defaultValue={search.author}
            list={listId}
            maxLength={LOGIN_MAX}
          />
          <TextField
            label={m.issue_sidebar_assignees()}
            name="assignee"
            defaultValue={search.assignee}
            list={listId}
            maxLength={LOGIN_MAX}
          />
          <datalist id={listId}>
            {people?.map((person) => (
              <option key={person.login} value={person.login} />
            ))}
          </datalist>
          <Button type="submit" size="sm" className="self-end">
            {m.issues_people_apply()}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
