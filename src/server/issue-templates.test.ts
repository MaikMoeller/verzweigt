import { describe, expect, it } from "vitest";
import { toChoice, toField } from "./issue-templates.ts";

describe("toField", () => {
  it("liest Attribute, Regeln und Sichtbarkeit", () => {
    const field = toField({
      type: "input",
      id: "version",
      attributes: { label: "Version", value: 2, placeholder: "1.0" },
      validations: { required: true, regex: "[0-9.]+" },
      visible: ["form"],
    });
    expect(field).toMatchObject({ label: "Version", value: "2", required: true, pattern: "[0-9.]+" });
    expect(field).toMatchObject({ inForm: true, inContent: false });
  });

  it("nimmt die Vorauswahl nur, wenn es die Option gibt", () => {
    const attributes = { label: "OS", options: ["Linux", "macOS"] };
    expect(toField({ type: "dropdown", attributes: { ...attributes, default: 1 } })).toMatchObject({ preset: 1 });
    expect(toField({ type: "dropdown", attributes: { ...attributes, default: 5 } })).toMatchObject({ preset: null });
  });

  it("zeigt Kästchen ohne Angabe überall", () => {
    const options = [
      { label: "a", required: true },
      { label: "b", visible: ["content"] },
    ];
    expect(toField({ type: "checkboxes", attributes: { options } })).toMatchObject({
      options: [
        { label: "a", required: true, inForm: true, inContent: true },
        { label: "b", required: false, inForm: false, inContent: true },
      ],
    });
  });

  it("lässt unbekannte Arten weg", () => {
    expect(toField({ type: "video" })).toBeNull();
  });
});

describe("toChoice", () => {
  it("nimmt nur Links ins Web", () => {
    const contact_links = [
      { name: "Chat", url: "https://example.org/chat", about: "Ask" },
      { name: "Bad", url: "javascript:alert(1)" },
    ];
    expect(toChoice([], { blank_issues_enabled: false, contact_links })).toEqual({
      templates: [],
      links: [{ name: "Chat", url: "https://example.org/chat", about: "Ask" }],
      blank: false,
    });
  });

  it("erlaubt ohne Konfiguration leere Issues", () => {
    expect(toChoice([{ file_name: "a.md" }], null)).toMatchObject({ templates: [{ name: "a.md" }], blank: true });
  });
});
