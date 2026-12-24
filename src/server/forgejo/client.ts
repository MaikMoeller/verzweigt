import createClient from "openapi-fetch";
import { hasDotSegment } from "../../lib/paths.ts";
import { currentSession } from "../auth/session.ts";
import { config } from "../config.ts";
import { errorFromStatus, type Result } from "./errors.ts";
import type { paths } from "./schema.gen.ts";

/** Zeit, nach der eine Anfrage an Forgejo als „nicht erreichbar“ gilt */
const TIMEOUT_MS = 15_000;

let client: ReturnType<typeof createClient<paths>> | undefined;

/** Header mit dem Token der angemeldeten Person; anonym leer, mit den Rechten eines Besuchers ohne Anmeldung */
export async function authHeaders(): Promise<Record<string, string>> {
  const session = await currentSession();
  return session ? { authorization: `token ${session.accessToken}` } : {};
}

/** Ob die laufende Anfrage angemeldet ist; Antworten dürfen dann nur privat zwischengespeichert werden */
export const isSignedIn = async () => (await currentSession()) !== null;

/**
 * Typisierter Client für /api/v1 der konfigurierten Instanz; nur auf dem Server. Je Anfrage kommt das Token der
 * angemeldeten Person dazu (src/server/auth/session.ts), außer der Aufruf setzt selbst eins (Render-Token).
 */
export function forgejo() {
  if (!client) {
    client = createClient<paths>({
      baseUrl: `${config().FORGEJO_URL}/api/v1`,
      fetch: (request) => fetch(request, { signal: AbortSignal.timeout(TIMEOUT_MS) }),
    });
    client.use({
      async onRequest({ request }) {
        if (request.headers.has("authorization")) return request;
        for (const [name, value] of Object.entries(await authHeaders())) request.headers.set(name, value);
        return request;
      },
    });
  }
  return client;
}

/** Meldung aus dem Fehler-JSON der API, sonst leer */
const messageOf = (error: unknown): string =>
  typeof error === "object" && error !== null && "message" in error && typeof error.message === "string"
    ? error.message
    : "";

type Fetched<T> = { data?: T; error?: unknown; response: Response };

/**
 * Macht aus einer Antwort von openapi-fetch ein Result. Netzwerkfehler und Zeitüberschreitung werden „unavailable“;
 * die Gesamtzahl aus x-total-count wird für die Paginierung mitgegeben.
 */
export async function call<T>(request: () => Promise<Fetched<T>>): Promise<Result<T>> {
  try {
    const { data, error, response } = await request();
    if (!response.ok || data === undefined) {
      if (response.status >= 500) console.error(`Forgejo ${response.status} ${response.url}`);
      return { ok: false, error: errorFromStatus(response.status, messageOf(error)) };
    }
    const total = Number(response.headers.get("x-total-count"));
    return { ok: true, data, ...(Number.isFinite(total) && response.headers.has("x-total-count") ? { total } : {}) };
  } catch (error) {
    console.error("Forgejo unreachable:", error instanceof Error ? error.message : error);
    return { ok: false, error: "unavailable" };
  }
}

/**
 * Wie `call` für Aufrufe, die mit 204 ohne Text antworten (Stern setzen, Beobachten beenden): Erfolg ist der Status.
 * `reached`: Status, mit denen Forgejo sagt, dass das Ziel schon erreicht ist.
 */
export function callNoContent(
  request: () => Promise<{ response: Response }>,
  reached: number[] = [],
): Promise<Result<true>> {
  return call(async () => {
    const answer = (await request()).response;
    const response = reached.includes(answer.status) ? new Response(null, { status: 204 }) : answer;
    return { data: response.ok ? (true as const) : undefined, response };
  });
}

/**
 * Rohe Antwort (Dateien, Diffs) mit derselben Fehlerzuordnung. `pass`: Status, die der Aufrufer selbst behandelt und
 * als Antwort bekommt statt als Fehler (etwa 416 auf einen Range).
 */
export async function fetchRaw(path: string, init?: RequestInit, pass: number[] = []): Promise<Result<Response>> {
  // Pfade aus der URL nie über „..“ aus /repos/{owner}/{repo}/… hinaus (fetch normalisiert die Segmente)
  if (hasDotSegment(path.split("?", 1)[0] ?? "")) return { ok: false, error: "not_found" };
  try {
    const response = await fetch(`${config().FORGEJO_URL}/api/v1${path}`, {
      ...init,
      headers: { ...(await authHeaders()), ...init?.headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok && !pass.includes(response.status)) return { ok: false, error: errorFromStatus(response.status) };
    return { ok: true, data: response };
  } catch (error) {
    console.error("Forgejo unreachable:", error instanceof Error ? error.message : error);
    return { ok: false, error: "unavailable" };
  }
}
