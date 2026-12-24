import { createFileRoute } from "@tanstack/react-router";
import { uploadIssueAttachment } from "~/server/attachments.ts";

/** Upload eines Anhangs über Verzweigt (src/server/attachments.ts); keine Seite, nur POST */
export const Route = createFileRoute("/$owner/$repo/issues/$number_/upload")({
  server: {
    handlers: {
      POST: ({ request, params }) => uploadIssueAttachment(request, params.owner, params.repo, params.number),
    },
  },
});
