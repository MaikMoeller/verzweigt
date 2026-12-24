import { useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import { m } from "~/paraglide/messages.js";
import { appInfoQuery, repoSearchQuery } from "~/queries/index.ts";
import { REPO_SORTS } from "~/server/fns/repos.ts";
import { RepoBrowser } from "./RepoBrowser.tsx";

export const exploreSearchSchema = z.object({
  q: z.string().default("").catch(""),
  sort: z.enum(REPO_SORTS).default("updated").catch("updated"),
  page: z.number().int().min(1).default(1).catch(1),
});

export type ExploreSearch = z.infer<typeof exploreSearchSchema>;

export const EXPLORE_DEFAULTS = { q: "", sort: "updated" as const, page: 1 };

/** Repos der Instanz mit Suche und Sortierung; anonym unter /, angemeldet unter /explore */
export function ExplorePage({ search, path }: { search: ExploreSearch; path: "/" | "/explore" }) {
  const { data } = useSuspenseQuery(repoSearchQuery(search));
  const { data: app } = useSuspenseQuery(appInfoQuery());
  // Angemeldet stehen auch private Repos in der Liste
  const subtitle = path === "/" ? m.explore_subtitle : m.explore_subtitle_signed_in;
  return (
    <div className="flex flex-col gap-7 px-6 pt-7 pb-12 md:px-9">
      <div className="flex flex-wrap items-center gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{m.explore_title()}</h1>
          <p className="mt-1 text-muted-foreground">{subtitle({ instance: app.instance })}</p>
        </div>
      </div>
      <RepoBrowser
        title={m.explore_repositories()}
        data={data}
        search={search}
        showOwner
        linkTo={(next) => ({ to: path, search: next })}
      />
    </div>
  );
}
