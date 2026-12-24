import { describe, expect, it } from "vitest";
import {
  assetFailure,
  assetName,
  multipartEnvelope,
  multipartStream,
  numericId,
  releaseFailure,
  toAsset,
  toRelease,
  toReleaseDetail,
  uploadLimit,
  uploadSize,
} from "./releases.ts";

const json = (message: string) => JSON.stringify({ message });

async function readAll(stream: ReadableStream<Uint8Array>): Promise<string> {
  return new TextDecoder().decode(await new Response(stream).arrayBuffer());
}

const streamOf = (...chunks: string[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
      controller.close();
    },
  });

describe("toAsset", () => {
  it("links files through Verzweigt and external assets to their address", () => {
    expect(
      toAsset({ id: 5, name: "a.zip", size: 10, download_count: 2, type: "attachment" }, "acme", "app", 3),
    ).toEqual({ id: 5, name: "a.zip", size: 10, downloads: 2, url: "/acme/app/releases/3/assets/5", external: false });
    const external = toAsset(
      { id: 6, name: "docs", type: "external", browser_download_url: "https://example.org/docs" },
      "acme",
      "app",
      3,
    );
    expect(external).toMatchObject({ url: "https://example.org/docs", external: true });
  });
});

describe("toRelease and toReleaseDetail", () => {
  it("falls back to the tag as name and builds the archive links", () => {
    const release = toRelease({ id: 3, tag_name: "v1", draft: true }, "acme", "app", "", "https://git.example.org");
    expect(release).toMatchObject({ name: "v1", draft: true, zip: "https://git.example.org/acme/app/archive/v1.zip" });
  });

  it("shows notes saved as a single space as empty", () => {
    const uploads = { enabled: true, maxBytes: 1 };
    expect(toReleaseDetail({ id: 1, body: " " }, "a", "b", uploads).body).toBe("");
    expect(toReleaseDetail({ id: 1, body: "Notes" }, "a", "b", uploads).body).toBe("Notes");
  });
});

describe("releaseFailure", () => {
  it("maps Forgejo's answers from release.go", () => {
    expect(releaseFailure(409, json("release already exist"))).toBe("exists");
    expect(releaseFailure(422, json("repo is empty"))).toBe("empty");
    expect(releaseFailure(422, json("user not allowed to delete protected tag"))).toBe("protected");
    expect(releaseFailure(404, json('target "nope" not found: object does not exist'))).toBe("target_not_found");
    expect(releaseFailure(404, json("The target couldn't be found."))).toBe("target_not_found");
    expect(releaseFailure(404, "")).toBe("not_found");
    expect(releaseFailure(423, json("repo is archived"))).toBe("archived");
    expect(releaseFailure(403, "")).toBe("forbidden");
    expect(releaseFailure(500, "")).toBe("unknown");
  });
});

describe("assetFailure", () => {
  it("maps Forgejo's answers from release_attachment.go", () => {
    expect(assetFailure(400, json("this file cannot be uploaded or modified due to a forbidden file type"))).toBe(
      "type_forbidden",
    );
    expect(assetFailure(400, json("Missing 'name' parameter"))).toBe("name_invalid");
    expect(assetFailure(422, json("This file extension or type is not allowed to be uploaded."))).toBe(
      "type_forbidden",
    );
    expect(assetFailure(423, json("<Repository 1:a/b> is archived"))).toBe("forbidden");
    expect(assetFailure(404, json("Attachment is not enabled"))).toBe("disabled");
    expect(assetFailure(404, "")).toBe("not_found");
    expect(assetFailure(413, "")).toBe("quota");
    expect(assetFailure(401, "")).toBe("forbidden");
    expect(assetFailure(500, "")).toBe("unknown");
  });
});

describe("numericId and assetName", () => {
  it("take only safe values from the URL", () => {
    expect(numericId("12")).toBe(12);
    for (const value of ["0", "012", "-1", "1.5", "..", "%2e", "", "99999999999999999"])
      expect(numericId(value)).toBeNull();
    expect(assetName("  build.zip ")).toBe("build.zip");
    for (const value of [null, "", "   ", "a\nb", "x".repeat(256)]) expect(assetName(value)).toBeNull();
  });
});

describe("uploadLimit and uploadSize", () => {
  it("use Forgejo's MAX_SIZE in MB, 2048 by default", () => {
    expect(uploadLimit(4)).toBe(4 * 1024 * 1024);
    expect(uploadLimit(undefined)).toBe(2048 * 1024 * 1024);
  });

  it("need a Content-Length within the limit", () => {
    expect(uploadSize("10", 10)).toEqual({ ok: true, size: 10 });
    expect(uploadSize("0", 10)).toEqual({ ok: true, size: 0 });
    expect(uploadSize("11", 10)).toEqual({ ok: false, reason: "too_large" });
    for (const value of [null, "", "-1", "1e3", "abc"])
      expect(uploadSize(value, 10)).toEqual({ ok: false, reason: "length_required" });
  });
});

describe("multipartStream", () => {
  it("wraps the file in one part named attachment, with the exact length", async () => {
    const { body, length } = multipartStream(streamOf("hel", "lo"), 5, "B");
    const text = await readAll(body);
    expect(text).toBe(
      '--B\r\nContent-Disposition: form-data; name="attachment"; filename="upload"\r\nContent-Type: application/octet-stream\r\n\r\nhello\r\n--B--\r\n',
    );
    expect(new TextEncoder().encode(text).byteLength).toBe(length);
    const { head, tail } = multipartEnvelope("B");
    expect(length).toBe(head.byteLength + 5 + tail.byteLength);
  });

  it("fails when the file is longer or shorter than announced", async () => {
    await expect(readAll(multipartStream(streamOf("toolong"), 3, "B").body)).rejects.toThrow(/longer/);
    await expect(readAll(multipartStream(streamOf("ab"), 3, "B").body)).rejects.toThrow(/shorter/);
  });
});
