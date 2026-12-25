import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router";
import { Building2, Globe, MapPin, Plus, Settings, User, Users } from "lucide-react";
import { Avatar } from "~/components/Avatar.tsx";
import { RepoBrowser } from "~/components/RepoBrowser.tsx";
import { Badge } from "~/components/ui/badge.tsx";
import { buttonVariants } from "~/components/ui/button.tsx";
import { oneOf, pageNumber, searchParams, text } from "~/lib/search-params.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { orgRoleQuery, ownerQuery, repoSearchQuery, viewerQuery } from "~/queries/index.ts";
import { newRepoOptionsQuery } from "~/queries/new-repo.ts";
import { REPO_SORTS } from "~/server/fns/repos.ts";

const searchSchema = searchParams({
  q: text(),
  sort: oneOf(REPO_SORTS, "updated"),
  page: pageNumber,
});

export const Route = createFileRoute("/$owner/")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ q: "", sort: "updated" as const, page: 1 })] },
  loaderDeps: ({ search }) => search,
  loader: async ({ context, params, deps }) => {
    const owner = await context.queryClient.ensureQueryData(ownerQuery(params.owner));
    await context.queryClient.ensureQueryData(repoSearchQuery({ ...deps, ownerId: owner.id, owner: owner.login }));
    return { title: owner.fullName || owner.login };
  },
  head: ({ loaderData }) => pageTitle(loaderData?.title),
  component: OwnerPage,
});

function OwnerPage() {
  const params = Route.useParams();
  const search = Route.useSearch();
  const { data: owner } = useSuspenseQuery(ownerQuery(params.owner));
  const { data } = useSuspenseQuery(repoSearchQuery({ ...search, ownerId: owner.id, owner: owner.login }));
  return (
    <div className="flex flex-col gap-7 px-6 pt-7 pb-12 md:px-9">
      <header className="flex flex-wrap items-start gap-4">
        <Avatar src={owner.avatar} name={owner.login} size={64} square={owner.isOrg} />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{owner.fullName || owner.login}</h1>
            <Badge>
              {owner.isOrg ? (
                <Building2 aria-hidden="true" className="size-3" />
              ) : (
                <User aria-hidden="true" className="size-3" />
              )}
              {owner.isOrg ? m.owner_organization() : m.owner_user()}
            </Badge>
          </div>
          {owner.fullName ? <p className="text-muted-foreground">{owner.login}</p> : null}
          {owner.description ? <p className="max-w-2xl text-subtle-foreground">{owner.description}</p> : null}
          <div className="flex flex-wrap gap-4 text-muted-foreground">
            {owner.location ? (
              <span className="flex items-center gap-1.5">
                <MapPin aria-hidden="true" className="size-3.5" />
                {owner.location}
              </span>
            ) : null}
            {owner.website ? (
              <a
                href={owner.website}
                rel="noopener noreferrer nofollow"
                className="flex items-center gap-1.5 underline-offset-2 hover:underline"
              >
                <Globe aria-hidden="true" className="size-3.5" />
                {owner.website.replace(/^https?:\/\//, "")}
              </a>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <NewRepoLink owner={owner.login} />
          {owner.isOrg ? <OrgSettingsLink org={owner.login} /> : null}
        </div>
      </header>
      <RepoBrowser
        title={m.owner_repositories()}
        data={data}
        search={search}
        showOwner={false}
        linkTo={(next) => ({ to: "/$owner", params: { owner: params.owner }, search: next })}
      />
    </div>
  );
}

/** „Neues Repository“ auf der eigenen Seite und in Organisationen, in denen die Person eins anlegen darf */
function NewRepoLink({ owner }: { owner: string }) {
  const { data: viewer } = useSuspenseQuery(viewerQuery());
  const { data: options } = useQuery({ ...newRepoOptionsQuery(), enabled: viewer !== null });
  if (!options?.owners.some(({ login }) => login === owner)) return null;
  return (
    <Link to="/repo/create" search={{ owner }} className={buttonVariants({ variant: "outline", size: "sm" })}>
      <Plus aria-hidden="true" />
      {m.repo_new()}
    </Link>
  );
}

/**
 * „Einstellungen“ für Owner der Organisation, „Mitglieder und Teams“ für ihre Mitglieder; die Prüfung läuft erst nach
 * dem Laden, die Seite wartet nicht darauf
 */
function OrgSettingsLink({ org }: { org: string }) {
  const { data: viewer } = useSuspenseQuery(viewerQuery());
  const { data: role } = useQuery({ ...orgRoleQuery(org), enabled: viewer !== null });
  if (!role) return null;
  return (
    <Link
      to={role === "owner" ? "/org/$org/settings" : "/org/$org/settings/members"}
      params={{ org }}
      className={buttonVariants({ variant: "outline", size: "sm" })}
    >
      {role === "owner" ? <Settings aria-hidden="true" /> : <Users aria-hidden="true" />}
      {role === "owner" ? m.org_settings_link() : m.org_people_link()}
    </Link>
  );
}
