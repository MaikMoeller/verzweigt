import { issueKeys } from "./labels.ts";

/**
 * Meilensteine bearbeiten, gemeinsam für Server und Browser (routers/api/v1/repo/milestone.go). Die Fälligkeit ist im
 * Formular ein Tag (`YYYY-MM-DD`), in der API ein Zeitpunkt.
 */

/** Was nach einer Änderung an einem Meilenstein neu lädt */
export const milestoneKeys = (repo: { owner: string; repo: string }) => [
  ["milestones", repo.owner, repo.repo],
  ...issueKeys(repo),
];

/** Was das Formular bearbeitet; `due` leer heißt ohne Fälligkeit */
export type MilestoneInput = { title: string; description: string; due: string };

/** Wie LABEL_NAME_MAX (src/lib/labels.ts): Die API nimmt längere Titel an als das Formular von Forgejo */
export const MILESTONE_TITLE_MAX = 255;

/**
 * „Keine Fälligkeit“ speichert Forgejo als 31.12.9999 und gibt dann kein `due_on` zurück (CreateMilestone und
 * ToAPIMilestone in services/convert/issue.go). Bearbeiten übergeht einen leeren Zeitpunkt (`!form.Deadline.IsZero()`
 * in EditMilestone); eine Fälligkeit entfernen geht deshalb nur, indem Verzweigt diesen Tag schickt. Mittag UTC liegt
 * in jeder Zeitzone des Servers noch im Jahr 9999.
 */
export const NO_DUE_DATE = "9999-12-31T12:00:00Z";

/** Der Zeitpunkt für die API: das Ende des Tages in UTC, damit der Tag in keiner Zeitzone davor fällig wird */
export function dueToApi(day: string): string {
  return day ? `${day}T23:59:59Z` : NO_DUE_DATE;
}
