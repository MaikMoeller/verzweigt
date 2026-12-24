import { describe, expect, it } from "vitest";
import { fieldProblem, initialValues, type TemplateField, toMarkdown } from "./issue-templates.ts";

const base = { hideLabel: false, hint: "", required: false, inForm: true, inContent: true };
const input = { ...base, type: "input", id: "i", label: "I", value: "", placeholder: "", numeric: false, pattern: "" };
const area = { ...base, type: "textarea", id: "t", label: "T", value: "", placeholder: "", render: "" };
const select = { ...base, type: "dropdown", id: "d", label: "D", multiple: true, list: false, preset: null };
const field = (part: object) => part as TemplateField;
const text = (value: string) => ({ text: value, chosen: [] });
const chosen = (...indexes: number[]) => ({ text: "", chosen: indexes });

describe("toMarkdown", () => {
  it("gibt dasselbe wie Forgejo 17.0.5 aus", () => {
    const option = { required: false, inForm: true, inContent: true };
    const fields = [
      field({ type: "markdown", id: "0", text: "Thanks", html: "", inForm: true, inContent: false }),
      field({ type: "markdown", id: "1", text: "Kept in the issue", html: "", inForm: false, inContent: true }),
      field({ ...input, id: "version", label: "Version", value: "2.0" }),
      field({ ...area, id: "log", label: "Log", render: "shell" }),
      field({ ...area, id: "empty", label: "Empty" }),
      field({ ...select, id: "os", label: "OS", options: ["Linux", "macOS"], preset: 1 }),
      field({ ...select, id: "browsers", label: "Browsers", options: ["Firefox", "Chrome", "Safari"] }),
      field({
        ...base,
        type: "checkboxes",
        id: "terms",
        label: "Terms",
        options: [
          { ...option, label: "I searched" },
          { ...option, label: "I agree" },
          { ...option, label: "Only form", inContent: false },
        ],
      }),
      field({ ...input, id: "hidden", label: "Hidden label", hideLabel: true }),
      field({ ...input, id: "formonly", label: "Form only", inContent: false }),
    ];
    const values = {
      ...initialValues(fields),
      log: text("$ run\nboom"),
      browsers: chosen(2, 0),
      terms: chosen(0, 2),
      hidden: text("secret"),
      formonly: text("fo"),
    };
    expect(toMarkdown(fields, values)).toBe(
      "Kept in the issue\n\n### Version\n\n2.0\n\n### Log\n\n```shell\n$ run\nboom\n```\n\n### Empty\n\n_No response_\n\n" +
        "### OS\n\nmacOS\n\n### Browsers\n\nFirefox, Safari\n\n### Terms\n\n- [x] I searched\n- [ ] I agree\n\nsecret\n\n",
    );
  });

  it("zäunt Code mit mehr Backticks ein, als er enthält", () => {
    const fields = [field({ ...area, render: "shell" })];
    expect(toMarkdown(fields, { t: text("a ``` b\n````\nc") })).toBe(
      "### T\n\n`````shell\na ``` b\n````\nc\n`````\n\n",
    );
  });

  it("schneidet Leerraum am Rand ab wie Forgejo", () => {
    expect(toMarkdown([field(input)], { i: text("  padded  ") })).toBe("### I\n\npadded\n\n");
    expect(toMarkdown([field(area)], { t: text("   ") })).toBe("### T\n\n_No response_\n\n");
    expect(toMarkdown([field({ ...area, render: "shell" })], { t: text("\n  indented\nx\n\n") })).toBe(
      "### T\n\n```shell\nindented\nx\n```\n\n",
    );
  });

  it("setzt eine Auswahl als Liste, wenn die Vorlage es will", () => {
    const fields = [field({ ...select, list: true, options: ["A", "B", "C"] })];
    expect(toMarkdown(fields, { d: chosen(0, 2) })).toBe("### D\n\n- A\n- C\n\n");
  });
});

describe("fieldProblem", () => {
  it("prüft Pflicht, Zahl und Muster", () => {
    expect(fieldProblem(field({ ...input, required: true }), text(" "))).toBe("required");
    expect(fieldProblem(field(input), text(""))).toBeNull();
    expect(fieldProblem(field({ ...input, numeric: true }), text("abc"))).toBe("number");
    expect(fieldProblem(field({ ...input, numeric: true }), text("0x10"))).toBe("number");
    expect(fieldProblem(field({ ...input, numeric: true }), text("1.5"))).toBeNull();
    expect(fieldProblem(field({ ...input, pattern: "v[0-9]+" }), text("v1x"))).toBe("pattern");
    expect(fieldProblem(field({ ...input, pattern: "v[0-9]+" }), text("v1"))).toBeNull();
    expect(fieldProblem(field({ ...input, pattern: "(" }), text("x"))).toBeNull();
  });

  it("verlangt Auswahl und Kästchen, die Pflicht sind", () => {
    expect(fieldProblem(field({ ...select, required: true, options: ["A"] }), chosen())).toBe("required");
    const must = { label: "x", required: true, inForm: true, inContent: true };
    const boxes = field({ ...base, type: "checkboxes", id: "c", label: "C", options: [must] });
    expect(fieldProblem(boxes, chosen())).toBe("required");
    expect(fieldProblem(boxes, chosen(0))).toBeNull();
  });

  it("verlangt nichts, was das Formular nicht zeigt", () => {
    expect(fieldProblem(field({ ...input, required: true, inForm: false }), text(""))).toBeNull();
  });
});
