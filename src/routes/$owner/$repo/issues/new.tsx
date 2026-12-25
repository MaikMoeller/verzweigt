import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { NewIssueForm } from "~/components/issue/NewIssueForm.tsx";
import { BLANK, TemplateChooser } from "~/components/issue/TemplateChooser.tsx";
import type { TemplateChoice } from "~/lib/issue-templates.ts";
import { optionalText, searchParams } from "~/lib/search-params.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { issueTemplateQuery, issueTemplatesQuery } from "~/queries/issue-templates.ts";
import { requireViewer } from "~/queries/require-viewer.ts";

/** Pfad der Vorlage wie in Forgejo (`/issues/new?template=…`) oder `blank`; ohne steht hier die Auswahl */
const searchSchema = searchParams({ template: optionalText({ min: 1, max: 500 }) });

/** Ob es etwas auszuwählen gibt; ohne Vorlagen und Links geht es gleich zum leeren Formular */
const hasChoice = (choice: TemplateChoice) => choice.templates.length + choice.links.length > 0;

/** Vorlage, die das Formular füllt; ohne Vorlage null, `undefined` heißt: erst auswählen */
function chosenFile(template: string | undefined, choice: TemplateChoice): string | null | undefined {
  if (!hasChoice(choice)) return null;
  if (template === BLANK) return choice.blank ? null : undefined;
  return template;
}

export const Route = createFileRoute("/$owner/$repo/issues/new")({
  validateSearch: searchSchema,
  // Nur angemeldet; sonst zur Anmeldung und danach wieder hierher
  beforeLoad: ({ context, location }) => requireViewer(context.queryClient, location.href),
  loaderDeps: ({ search }) => search,
  loader: async ({ context, params, deps }) => {
    const choice = await context.queryClient.ensureQueryData(issueTemplatesQuery(params));
    const file = chosenFile(deps.template, choice);
    if (file) await context.queryClient.ensureQueryData(issueTemplateQuery({ ...params, file }));
  },
  head: ({ params }) => pageTitle(m.issue_new(), `${params.owner}/${params.repo}`),
  component: NewIssuePage,
});

function NewIssuePage() {
  const params = Route.useParams();
  const { template } = Route.useSearch();
  const { data: choice } = useSuspenseQuery(issueTemplatesQuery(params));
  const file = chosenFile(template, choice);
  return (
    <div className="flex max-w-4xl flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold">{m.issue_new()}</h2>
        {file !== undefined && hasChoice(choice) ? (
          <Link
            to="/$owner/$repo/issues/new"
            params={params}
            search={{}}
            className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            {m.issue_template_change()}
          </Link>
        ) : null}
      </div>
      {file === undefined ? (
        <TemplateChooser {...params} choice={choice} />
      ) : file === null ? (
        <NewIssueForm key={`${params.owner}/${params.repo}`} {...params} />
      ) : (
        <FromTemplate key={`${params.owner}/${params.repo}/${file}`} {...params} file={file} />
      )}
    </div>
  );
}

function FromTemplate({ owner, repo, file }: { owner: string; repo: string; file: string }) {
  const { data: template } = useSuspenseQuery(issueTemplateQuery({ owner, repo, file }));
  return <NewIssueForm owner={owner} repo={repo} template={template} />;
}
