import { createFileRoute } from "@tanstack/react-router";
import { serveAttachment } from "~/server/attachments.ts";

/** Anhang eines Issues oder Kommentars über Verzweigt (src/server/attachments.ts); keine Seite */
export const Route = createFileRoute("/attachments/$uuid")({
  server: { handlers: { GET: ({ params }) => serveAttachment(params.uuid) } },
});
