import { isNotFound } from "@tanstack/react-router";
import { m } from "~/paraglide/messages.js";
import { errorCodeOf } from "~/server/forgejo/errors.ts";

/** Meldung zu einem fehlgeschlagenen Schreibvorgang, ohne interne Details (wie die Fehlerseiten) */
export function mutationErrorText(error: unknown): string {
  // unwrap wirft bei 404 das notFound() des Routers statt eines Fehlers mit Code (src/server/fns/shared.ts)
  if (isNotFound(error)) return m.action_error_not_found();
  const code = errorCodeOf(error);
  if (code === "forbidden") return m.action_error_forbidden();
  if (code === "not_found") return m.action_error_not_found();
  if (code === "open_dependencies") return m.action_error_open_dependencies();
  if (code === "rate_limited") return m.action_error_rate_limited();
  return m.action_error_unavailable();
}
