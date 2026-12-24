import { describe, expect, it } from "vitest";
import { attachmentHeaders, dispositionName, serveAttachment, uploadIssueAttachment, uuidOf } from "./attachments.ts";

const uuid = "2e434ee2-6eb6-4a9a-9189-5dbc47f24004";

describe("serveAttachment", () => {
  it("fragt Forgejo nur nach einer UUID", async () => {
    for (const id of ["", "..", `${uuid}/x`, uuid.slice(1), "-".repeat(36)])
      expect((await serveAttachment(id)).status).toBe(404);
  });
});

describe("attachmentHeaders", () => {
  it("zeigt nur Bilder, alles andere lädt der Browser herunter", () => {
    expect(attachmentHeaders("a.png", false).get("content-type")).toBe("image/png");
    expect(attachmentHeaders("a.png", false).get("content-disposition")).toMatch(/^inline/);
    for (const name of ["a.html", "a.pdf", "a.svg.html", "a", "a.constructor"]) {
      const headers = attachmentHeaders(name, true);
      expect(headers.get("content-type")).toBe("application/octet-stream");
      expect(headers.get("content-disposition")).toMatch(/^attachment/);
    }
  });

  it("sperrt Skripte auch in SVG und teilt nichts Privates mit Zwischenspeichern", () => {
    const headers = attachmentHeaders("a.svg", true);
    expect(headers.get("content-security-policy")).toContain("sandbox");
    expect(headers.get("x-content-type-options")).toBe("nosniff");
    expect(headers.get("cache-control")).toMatch(/^private/);
  });
});

it("dispositionName liest den Namen in UTF-8", () => {
  expect(dispositionName(`inline; filename="b"; filename*=UTF-8''bild%20%C3%A4.png`)).toBe("bild ä.png");
  expect(dispositionName("inline; filename*=UTF-8''%E0%A4%A")).toBe("download");
  expect(dispositionName(null)).toBe("download");
  // SERVE_DIRECT, gemessen an 17.0.5 mit Objektspeicher; die Bytes kommen als Latin-1 an
  expect(dispositionName('attachment; filename="bild ä.png"')).toBe("bild ä.png");
  expect(dispositionName(`attachment; filename="${Buffer.from("bild ä.png").toString("latin1")}"`)).toBe("bild ä.png");
  expect(dispositionName('attachment; filename="a\\"b.txt"')).toBe('a"b.txt');
});

it("uuidOf nimmt nur eine UUID", () => {
  expect(uuidOf(JSON.stringify({ uuid }))).toBe(uuid);
  expect(uuidOf('{"uuid":"../x"}')).toBe("");
  expect(uuidOf("<html>")).toBe("");
});

it("uploadIssueAttachment lehnt falsche Nummern und Pfade ab", async () => {
  const request = new Request("http://localhost/a/b/issues/1/upload?name=a", { method: "POST", body: "a" });
  expect((await uploadIssueAttachment(request, "a", "b", "0")).status).toBe(404);
  expect((await uploadIssueAttachment(request, "..", "b", "1")).status).toBe(404);
});
