import { Link } from "@tanstack/react-router";
import { FileX } from "lucide-react";
import type { NotEditable } from "~/lib/file-edit.ts";
import { joinSplat } from "~/lib/paths.ts";
import { m } from "~/paraglide/messages.js";
import { EmptyState } from "../EmptyState.tsx";
import { buttonVariants } from "../ui/button.tsx";

const TEXT: Record<NotEditable, () => string> = {
  binary: m.file_not_editable_binary,
  large: m.file_not_editable_large,
  line_endings: m.file_not_editable_line_endings,
  lfs: m.file_not_editable_lfs,
  not_file: m.file_not_editable_not_file,
};

/** Statt des Editors: warum sich die Datei nicht im Browser bearbeiten lässt */
export function NotEditableNotice({
  owner,
  repo,
  branch,
  path,
  reason,
}: {
  owner: string;
  repo: string;
  branch: string;
  path: string;
  reason: NotEditable;
}) {
  return (
    <EmptyState icon={<FileX aria-hidden="true" />} title={m.file_not_editable()} text={TEXT[reason]()}>
      <Link
        to="/$owner/$repo/blob/$"
        params={{ owner, repo, _splat: joinSplat(branch, path) }}
        className={buttonVariants({ variant: "outline", size: "sm" })}
      >
        {m.file_back()}
      </Link>
    </EmptyState>
  );
}
