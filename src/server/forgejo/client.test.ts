import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, it, vi } from "vitest";
import { fetchDownload, fetchHeaders, fetchRaw } from "./client.ts";

const instance = vi.hoisted(() => ({ FORGEJO_URL: "" }));
vi.mock("../config.ts", () => ({ config: () => instance }));
vi.mock("../auth/session.ts", () => ({ currentSession: async () => null }));

async function withServer(listener: RequestListener, run: () => Promise<void>) {
  const server = createServer(listener);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  instance.FORGEJO_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    await run();
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

/** Schickt den Rest erst, wenn eine Frist von 100 ms längst um ist */
const slow: RequestListener = (request, response) => {
  response.write(`${request.headers["accept-encoding"]}, `);
  setTimeout(() => response.end("Ende"), 300);
};

it("fetchHeaders: ohne Antwort endet die Anfrage mit der Frist", () =>
  withServer(
    () => {},
    async () => {
      await expect(fetchHeaders(instance.FORGEJO_URL, {}, 100)).rejects.toThrow();
    },
  ));

it("fetchHeaders: ein langer Download läuft nach der Frist weiter", () =>
  withServer(slow, async () => {
    expect(await (await fetchHeaders(instance.FORGEJO_URL, {}, 100)).text()).toMatch(/, Ende$/);
  }));

it("fetchDownload lädt ungepackt und ohne Frist für den Körper, fetchRaw mit", () =>
  withServer(slow, async () => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    const spy = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => timeout(100));
    try {
      const download = await fetchDownload("/file");
      expect(download.ok && (await download.data.text())).toBe("identity, Ende");
      const raw = await fetchRaw("/file");
      await expect(raw.ok ? raw.data.text() : "kein Körper").rejects.toThrow();
    } finally {
      spy.mockRestore();
    }
  }));
