import type { LabelInput, LabelScope, ManagedLabel } from "../lib/labels.ts";
import type { Label } from "../lib/types.ts";
import type { components } from "./forgejo/schema.gen.ts";

/** Übersetzt Labels zwischen Forgejo und der Verwaltung (routers/api/v1/repo/label.go, routers/api/v1/org/label.go) */

type S = components["schemas"];

/**
 * Der Pfad der API bis /labels. Owner, Repo und Organisation sind vorher als Name geprüft (slugSchema), damit kein „..“
 * aus dem Pfad führt; Anfragen und Antworten sind auf beiden Ebenen dieselben.
 */
export function labelsBase(scope: LabelScope): string {
  return scope.kind === "repo"
    ? `/repos/${encodeURIComponent(scope.owner)}/${encodeURIComponent(scope.repo)}/labels`
    : `/orgs/${encodeURIComponent(scope.org)}/labels`;
}

export const toManagedLabel = (label: S["Label"]): ManagedLabel => ({
  id: label.id ?? 0,
  name: label.name ?? "",
  color: (label.color ?? "").replace(/^#/, ""),
  description: label.description ?? "",
  exclusive: label.exclusive ?? false,
  archived: label.is_archived ?? false,
});

/**
 * Was die Auswahl an einem Issue anbietet: Labels des Repos und seiner Organisation, archivierte nur, wenn sie schon am
 * Issue sind, damit sie sich noch entfernen lassen.
 */
export const pickableLabels = (labels: ManagedLabel[], attached: number[]): Label[] =>
  labels
    .filter((label) => !label.archived || attached.includes(label.id))
    .map(({ id, name, color, description, exclusive }) => ({ id, name, color, description, exclusive }));

/**
 * Text für POST und PATCH …/labels. Alle Felder gehen immer mit: EditLabel setzt `is_archived` auch, wenn es fehlt,
 * und holt das Label dann aus dem Archiv (`form.IsArchived != nil && *form.IsArchived`).
 */
export const toLabelOption = (input: LabelInput): S["CreateLabelOption"] => ({
  name: input.name,
  color: input.color,
  description: input.description,
  exclusive: input.exclusive,
  is_archived: input.archived,
});
