/**
 * Fälligkeit von Meilensteinen und Frist von Issues: im Formular ein Tag (`YYYY-MM-DD`), in der API ein Zeitpunkt.
 * Verzweigt schickt das Ende des Tages in UTC, Forgejo selbst speichert es in der Zeitzone des Servers.
 */

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Ein Tag, den es gibt: `Date` rechnet den 30. Februar sonst still in den März um */
export const isDueDay = (value: string) => DAY.test(value) && dueFromApi(`${value}T00:00:00Z`) === value;

const END_OF_SERVER_DAY = /T23:59:59/;

/**
 * Der Tag aus dem Zeitpunkt der API, die in der Zeitzone des Servers antwortet; leer ohne Fälligkeit. Steht dort das
 * Ende des Tages, stammt er aus dem Forgejo-UI und gilt, wie er dasteht; sonst gilt der Tag in UTC.
 */
export function dueFromApi(iso: string): string {
  if (!iso) return "";
  if (END_OF_SERVER_DAY.test(iso)) return iso.slice(0, 10);
  const time = Date.parse(iso);
  return Number.isNaN(time) ? "" : new Date(time).toISOString().slice(0, 10);
}

/** Frist eines Issues für `PATCH …/issues/{index}`; ein leeres `due_date` übergeht Forgejo, entfernt wird sie eigens */
export const issueDueToApi = (day: string): { due_date: string } | { unset_due_date: true } =>
  day ? { due_date: `${day}T23:59:59Z` } : { unset_due_date: true };

/** Ob der Zeitpunkt vorbei ist */
export const isOverdue = (iso: string, now: Date) => Date.parse(iso) < now.getTime();
