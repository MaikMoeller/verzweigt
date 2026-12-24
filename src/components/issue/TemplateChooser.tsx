import { Link } from "@tanstack/react-router";
import { ChevronRight, ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import type { TemplateChoice } from "~/lib/issue-templates.ts";
import { m } from "~/paraglide/messages.js";

/** Wert von `?template=` für ein Issue ohne Vorlage; Vorlagen sind Pfade und heißen nie so */
export const BLANK = "blank";

const rowClass = "flex items-center gap-4 px-4 py-3 hover:bg-muted/50 focus-visible:bg-muted/50";

function Row({ name, about, icon }: { name: string; about: string; icon: ReactNode }) {
  return (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-medium">{name}</span>
        {about ? <span className="text-muted-foreground">{about}</span> : null}
      </span>
      <span className="shrink-0 text-muted-foreground [&_svg]:size-4">{icon}</span>
    </>
  );
}

/** Auswahl vor einem neuen Issue: Vorlagen des Repos, Links nach außen und, wenn erlaubt, ohne Vorlage */
export function TemplateChooser({ owner, repo, choice }: { owner: string; repo: string; choice: TemplateChoice }) {
  const link = (template: string, name: string, about: string) => (
    <li key={template}>
      <Link to="/$owner/$repo/issues/new" params={{ owner, repo }} search={{ template }} className={rowClass}>
        <Row name={name} about={about} icon={<ChevronRight aria-hidden="true" />} />
      </Link>
    </li>
  );
  return (
    <ul
      aria-label={m.issue_templates()}
      className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border bg-surface"
    >
      {choice.templates.map((template) => link(template.file, template.name, template.about))}
      {choice.links.map((contact) => (
        <li key={`${contact.name} ${contact.url}`}>
          <a href={contact.url} rel="noopener noreferrer nofollow" className={rowClass}>
            <Row name={contact.name} about={contact.about} icon={<ExternalLink aria-hidden="true" />} />
          </a>
        </li>
      ))}
      {choice.blank ? link(BLANK, m.issue_template_blank(), m.issue_template_blank_about()) : null}
    </ul>
  );
}
