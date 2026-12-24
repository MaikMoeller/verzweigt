import { Link } from "@tanstack/react-router";
import { History } from "lucide-react";
import { joinSplat } from "~/lib/paths.ts";
import type { RefInfo } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { Breadcrumbs } from "./Breadcrumbs.tsx";
import { GoToFile } from "./FileFinder.tsx";
import { NewFileLink } from "./files/NewFileLink.tsx";
import { RefPicker } from "./RefPicker.tsx";

/** Zeile über Ordner und Dateien: Ref-Auswahl, Brotkrumen, Dateisuche, Verlauf */
export function PathHeader({
  owner,
  repo,
  gitRef,
  path,
  kind,
  canEdit = false,
}: {
  owner: string;
  repo: string;
  gitRef: RefInfo;
  path: string;
  kind: "tree" | "blob";
  /** Schreibrecht: in Ordnern auf einem Branch „Neue Datei“ */
  canEdit?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <RefPicker owner={owner} repo={repo} current={gitRef} path={path} target={kind} />
      <Breadcrumbs owner={owner} repo={repo} gitRef={gitRef.ref} path={path} />
      <div className="ml-auto flex items-center gap-2">
        <GoToFile />
        {canEdit && kind === "tree" && gitRef.kind === "branch" ? (
          <NewFileLink {...{ owner, repo }} dir={joinSplat(gitRef.ref, path)} />
        ) : null}
        <Link
          to="/$owner/$repo/commits/$"
          params={{ owner, repo, _splat: joinSplat(gitRef.ref, path) }}
          className="flex items-center gap-1.5 px-2 text-[13px] text-muted-foreground hover:text-foreground"
        >
          <History aria-hidden="true" className="size-3.5" />
          {m.history()}
        </Link>
      </div>
    </div>
  );
}
