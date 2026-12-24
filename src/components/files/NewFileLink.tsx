import { Link } from "@tanstack/react-router";
import { FilePlus } from "lucide-react";
import { m } from "~/paraglide/messages.js";
import { buttonVariants } from "../ui/button.tsx";

/** „Neue Datei“ in einem Ordner; `dir` ist Branch und Pfad */
export function NewFileLink({ owner, repo, dir }: { owner: string; repo: string; dir: string }) {
  return (
    <Link
      to="/$owner/$repo/new/$"
      params={{ owner, repo, _splat: dir }}
      className={buttonVariants({ variant: "outline", size: "sm" })}
    >
      <FilePlus aria-hidden="true" />
      {m.file_new()}
    </Link>
  );
}
