import { createFileRoute, redirect } from "@tanstack/react-router";
import { stripRefKind } from "~/lib/forgejo-links.ts";

/**
 * Adresse einer Datei oder eines Ordners wie in Forgejo (/src/branch/main/docs), etwa aus einer Mail: leitet auf /blob
 * um, das für Ordner weiter auf /tree leitet. Einen Anker (#L10) behält der Browser.
 */
export const Route = createFileRoute("/$owner/$repo/src/$")({
  beforeLoad: ({ params }) => {
    const { owner, repo, _splat = "" } = params;
    throw redirect({ to: "/$owner/$repo/blob/$", params: { owner, repo, _splat: stripRefKind(_splat) } });
  },
});
