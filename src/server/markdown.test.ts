import { describe, expect, it } from "vitest";
import { contextUrl, renderLocally, resolveRelative, sanitizeMarkdown } from "./markdown.ts";

const F = "https://git.example.org";

describe("sanitizeMarkdown", () => {
  it("removes scripts, handlers and javascript links", () => {
    const html = sanitizeMarkdown(
      '<p onclick="x()">Hi<script>alert(1)</script><a href="javascript:alert(1)">x</a><iframe src="https://e"></iframe></p>',
      F,
    );
    expect(html).not.toMatch(/script|onclick|javascript|iframe|href/);
    expect(html).toContain("<p>Hi<a");
  });

  it("makes code blocks focusable so they scroll with the keyboard", () => {
    expect(sanitizeMarkdown('<pre tabindex="-1" onfocus="x()"><code>a</code></pre>', F)).toBe(
      '<pre tabindex="0"><code>a</code></pre>',
    );
  });

  it("rewrites Forgejo links and images to Verzweigt", () => {
    const html = sanitizeMarkdown(
      `<p><a href="/acme/app/src/branch/main/docs/a.md">a</a><img src="${F}/acme/app/media/branch/main/logo.png" alt="Logo"></p>`,
      F,
    );
    expect(html).toContain('href="/acme/app/blob/main/docs/a.md"');
    expect(html).toContain('src="/acme/app/raw/main/logo.png"');
    expect(html).toContain('loading="lazy"');
  });

  it("marks external links and keeps task list checkboxes read-only", () => {
    const html = sanitizeMarkdown(
      '<a href="https://example.com">e</a><ul><li><input type="checkbox" checked="">done</li></ul><input type="text" value="x">',
      F,
    );
    expect(html).toContain('rel="noopener noreferrer nofollow"');
    expect(html).toContain('<input type="checkbox" disabled aria-label="☑" checked />');
    expect(html).not.toContain('type="text"');
  });

  it("keeps only the classes Forgejo's sanitizer allows", () => {
    // Forgejo (modules/markup/sanitizer.go) erlaubt class nur mit festen Mustern; beliebige Klassen aus einem README
    // wären hier Utility-Klassen von Verzweigt (fixed inset-0 z-50) und könnten die Oberfläche überdecken
    const html = sanitizeMarkdown(
      '<div class="fixed inset-0 z-50">x</div><ul><li class="task-list-item">t</li></ul>' +
        '<blockquote class="attention-header attention-note"><p class="attention-title">Note</p></blockquote>' +
        '<pre class="code-block"><code class="chroma language-ts display"><span class="kd">const</span></code></pre>',
      F,
    );
    expect(html).toContain("<div>x</div>");
    expect(html).not.toMatch(/fixed|inset-0|z-50/);
    expect(html).toContain('<li class="task-list-item">');
    expect(html).toContain('<blockquote class="attention-header attention-note"><p class="attention-title">');
    expect(html).toContain(
      '<pre class="code-block" tabindex="0"><code class="chroma language-ts display"><span class="kd">',
    );
  });

  it("rewrites srcset of <picture> sources like the image", () => {
    // Das übliche README-Muster für helle und dunkle Logos; relativ bliebe der Pfad an der Seite von Verzweigt hängen
    const html = sanitizeMarkdown(
      '<picture><source media="(prefers-color-scheme: dark)" srcset="./logo-dark.png 1x, logo-dark@2x.png 2x"><img src="./logo.png"></picture>',
      F,
      `${F}/acme/app/src/branch/main/docs`,
    );
    expect(html).toContain(
      'srcset="/acme/app/raw/main/docs/logo-dark.png 1x, /acme/app/raw/main/docs/logo-dark@2x.png 2x"',
    );
    expect(html).toContain('src="/acme/app/raw/main/docs/logo.png"');
  });
});

describe("issue references", () => {
  const forgejo = "https://git.example.org";
  const link = (href: string) => `<a href="${forgejo}${href}" class="ref-issue">x</a>`;
  const at = (html: string) => sanitizeMarkdown(html, forgejo, `${forgejo}/alice/repo/src/branch/v1`);

  it("points #3 and !3 without a repository at the one the text is in", () => {
    expect(at(link("/issues/3"))).toContain('href="/alice/repo/issues/3"');
    expect(at(link("/pulls/3"))).toContain('href="/alice/repo/pulls/3"');
  });

  it("keeps the repository Forgejo names, and ordinary links", () => {
    expect(at(link("/bob/other/issues/3"))).toContain('href="/bob/other/issues/3"');
    expect(at(`<a href="${forgejo}/issues/3">x</a>`)).toContain(`href="${forgejo}/issues/3"`);
  });
});

describe("local rendering", () => {
  it("breaks single lines in comments, not in files", () => {
    expect(renderLocally("a\nb", "https://git.example.org/a/b", true)).toContain("a<br>b");
    expect(renderLocally("a\nb", "https://git.example.org/a/b")).toBe("<p>a\nb</p>\n");
  });

  const base = contextUrl(F, { owner: "acme", repo: "app", ref: "main", path: "docs/index.md" });

  it("builds the same context URL as Forgejo", () => {
    expect(base).toBe(`${F}/acme/app/src/branch/main/docs`);
    expect(contextUrl(F, { owner: "acme", repo: "app" })).toBe(`${F}/acme/app`);
  });

  it("resolves relative links against the folder of the file", () => {
    expect(resolveRelative("guide.md", base)).toBe(`${F}/acme/app/src/branch/main/docs/guide.md`);
    expect(resolveRelative("../README.md", base)).toBe(`${F}/acme/app/src/branch/main/README.md`);
    expect(resolveRelative("https://example.com", base)).toBe("https://example.com");
    expect(resolveRelative("#setup", base)).toBe("#setup");
  });

  it("renders GFM and ends up with Verzweigt links after sanitizing", () => {
    const html = sanitizeMarkdown(
      renderLocally("| a |\n| - |\n| [g](guide.md) |\n\n![l](../logo.png)\n\n- [x] done", base),
      F,
    );
    expect(html).toContain("<table>");
    expect(html).toContain('href="/acme/app/blob/main/docs/guide.md"');
    expect(html).toContain('src="/acme/app/raw/main/logo.png"');
    expect(html).toContain('type="checkbox"');
  });

  it("renders alerts like Forgejo, with the attention classes kept by the sanitizer", () => {
    const html = sanitizeMarkdown(renderLocally("> [!NOTE]\n> Read the [guide](guide.md).\n>\n> More.", base), F);
    expect(html).toBe(
      '<blockquote class="attention-header attention-note"><p class="attention-title"><strong class="attention-note">Note</strong></p>\n' +
        '<p>Read the <a href="/acme/app/blob/main/docs/guide.md">guide</a>.</p>\n<p>More.</p>\n</blockquote>\n',
    );
    for (const type of ["tip", "important", "warning", "caution"])
      expect(renderLocally(`> [!${type.toUpperCase()}]\n> x`, base)).toContain(
        `class="attention-header attention-${type}"`,
      );
  });

  it("leaves plain quotes and unknown markers as quotes", () => {
    expect(renderLocally("> just a quote", base)).toBe("<blockquote>\n<p>just a quote</p>\n</blockquote>\n");
    expect(renderLocally("> [!DANGER]\n> x", base)).toContain("<blockquote>\n<p>[!DANGER]");
    expect(renderLocally("> text [!NOTE]", base)).not.toContain("attention");
  });

  it("renders an alert without body as the title alone", () => {
    expect(renderLocally("> [!warning]", base)).toBe(
      '<blockquote class="attention-header attention-warning"><p class="attention-title"><strong class="attention-warning">Warning</strong></p>\n</blockquote>\n',
    );
  });

  it("resolves relative paths in raw HTML against the context", () => {
    const base = "https://forgejo.example/acme/showcase/src/branch/main/docs";
    const html = sanitizeMarkdown(
      '<img src="./assets/logo.svg"><a href="guide.md">g</a><a href="#top">t</a>',
      "https://forgejo.example",
      base,
    );
    expect(html).toContain('src="/acme/showcase/raw/main/docs/assets/logo.svg"');
    expect(html).toContain('href="/acme/showcase/blob/main/docs/guide.md"');
    expect(html).toContain('href="#top"');
  });
});
