import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Eye, GitFork, Star } from "lucide-react";
import { formatCount } from "~/lib/format.ts";
import type { Repo } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { getLocale } from "~/paraglide/runtime.js";
import { repoSocialQuery, viewerQuery } from "~/queries/index.ts";
import { setStar, setWatch } from "~/server/fns/repo-social.ts";
import { Button, buttonVariants } from "./ui/button.tsx";

/**
 * Sterne, Beobachten und der Weg zu den Forks. Anonym nur die Zahlen; angemeldet zwei Umschalter, deren Zustand nach
 * dem Laden der Seite kommt (er hängt an der Person, nicht am Repo).
 */
export function RepoSocialButtons({ repo }: { repo: Repo }) {
  const locale = getLocale();
  const client = useQueryClient();
  const key = { owner: repo.owner, repo: repo.name };
  const { data: viewer } = useQuery(viewerQuery());
  const { data: social } = useQuery({ ...repoSocialQuery(key), enabled: Boolean(viewer) });
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["repo-social", repo.owner, repo.name] }),
      client.invalidateQueries({ queryKey: ["repo", repo.owner, repo.name] }),
      client.invalidateQueries({ queryKey: ["starred"] }),
    ]);
  const star = useMutation({ mutationFn: (on: boolean) => setStar({ data: { ...key, on } }), onSuccess: refresh });
  const watch = useMutation({ mutationFn: (on: boolean) => setWatch({ data: { ...key, on } }), onSuccess: refresh });
  if (!viewer) {
    return (
      <>
        {repo.stars > 0 ? (
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <Star aria-hidden="true" className="size-4" />
            <span className="sr-only">{m.repo_stars()}</span>
            {formatCount(repo.stars, locale)}
          </span>
        ) : null}
        {repo.forks > 0 ? <ForksLink repo={repo} /> : null}
      </>
    );
  }
  const starred = social?.starred ?? false;
  const watching = social?.watching ?? false;
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="aria-pressed:bg-muted"
        aria-pressed={watching}
        disabled={!social || watch.isPending}
        onClick={() => watch.mutate(!watching)}
      >
        <Eye aria-hidden="true" className={watching ? "text-foreground" : undefined} />
        <span className="sr-only sm:not-sr-only">{m.repo_watch()}</span>
      </Button>
      <Button
        variant="outline"
        size="sm"
        className="aria-pressed:bg-muted"
        aria-pressed={starred}
        disabled={!social || star.isPending}
        onClick={() => star.mutate(!starred)}
      >
        <Star aria-hidden="true" className={starred ? "fill-current" : undefined} />
        <span className="sr-only sm:not-sr-only">{m.repo_star()}</span>
        <span className="text-muted-foreground tabular-nums">{formatCount(repo.stars, locale)}</span>
      </Button>
      <ForksLink repo={repo} />
    </>
  );
}

/** Zur Liste der Forks, angemeldet auch zum Anlegen */
function ForksLink({ repo }: { repo: Repo }) {
  return (
    <Link
      to="/$owner/$repo/forks"
      params={{ owner: repo.owner, repo: repo.name }}
      className={buttonVariants({ variant: "outline", size: "sm" })}
    >
      <GitFork aria-hidden="true" />
      <span className="sr-only sm:not-sr-only">{m.forks_title()}</span>
      <span className="text-muted-foreground tabular-nums">{formatCount(repo.forks, getLocale())}</span>
    </Link>
  );
}
