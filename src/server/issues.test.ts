import { describe, expect, it } from "vitest";
import { sortedPersons, toIssue, toIssueSummary, toTimeline, toTimelineItem, withAssignee } from "./issues.ts";

const user = { login: "alice", login_name: "", avatar_url: "https://git.example.org/a.png" };

describe("toIssueSummary", () => {
  it("nimmt Owner und Repo aus `repository`, sonst aus der Adresse", () => {
    const fromRepo = toIssueSummary({ number: 3, repository: { owner: "acme", name: "app" } });
    expect(fromRepo).toMatchObject({ owner: "acme", repo: "app", number: 3, state: "open" });
    const fromUrl = toIssueSummary({ number: 4, url: "https://git.example.org/api/v1/repos/acme/app/issues/4" });
    expect(fromUrl).toMatchObject({ owner: "acme", repo: "app" });
  });

  it("erkennt geschlossene Issues und Pull Requests", () => {
    expect(toIssueSummary({ state: "closed", pull_request: { merged: false } })).toMatchObject({
      state: "closed",
      isPull: true,
    });
  });
});

describe("toIssue", () => {
  it("nimmt die Frist, leer ohne", () => {
    expect(toIssue({ number: 1, due_date: "2027-01-05T23:59:59Z" }).dueOn).toBe("2027-01-05T23:59:59Z");
    expect(toIssue({ number: 1 }).dueOn).toBe("");
  });

  it("ist angepinnt ab der ersten Stelle", () => {
    expect(toIssue({ number: 1, pin_order: 1 }).pinned).toBe(true);
    expect(toIssue({ number: 1, pin_order: 0 }).pinned).toBe(false);
  });
});

describe("sortedPersons", () => {
  it("sortiert nach Login und lässt Einträge ohne Login weg", () => {
    const person = (login: string) => ({ ...user, login });
    expect(sortedPersons([person("zoe"), person(""), person("alice")]).map(({ login }) => login)).toEqual([
      "alice",
      "zoe",
    ]);
  });
});

describe("withAssignee", () => {
  it("ändert nur die eine Person", () => {
    expect(withAssignee(["bob"], "alice", true)).toEqual(["bob", "alice"]);
    expect(withAssignee(["bob", "alice"], "alice", true)).toEqual(["bob", "alice"]);
    expect(withAssignee(["bob", "alice"], "bob", false)).toEqual(["alice"]);
  });
});

describe("toTimelineItem", () => {
  it("übersetzt Kommentare mit Text", () => {
    expect(toTimelineItem({ id: 1, type: "comment", body: "Hi", user })).toMatchObject({
      kind: "comment",
      body: "Hi",
      actor: { login: "alice" },
    });
  });

  it("unterscheidet hinzugefügte und entfernte Labels am Inhalt „1“", () => {
    const label = { id: 2, name: "bug", color: "ee0701" };
    expect(toTimelineItem({ type: "label", body: "1", label })).toMatchObject({ added: true, label: { name: "bug" } });
    expect(toTimelineItem({ type: "label", body: "", label })).toMatchObject({ added: false });
  });

  it("übersetzt Zuständige, Meilensteine, Titel und Verweise", () => {
    expect(toTimelineItem({ type: "assignees", assignee: user, removed_assignee: true })).toMatchObject({
      kind: "assignee",
      added: false,
      assignee: { login: "alice" },
    });
    expect(
      toTimelineItem({ type: "milestone", milestone: { title: "v2" }, old_milestone: { title: "v1" } }),
    ).toMatchObject({ milestone: "v2", oldMilestone: "v1" });
    expect(toTimelineItem({ type: "change_title", old_title: "a", new_title: "b" })).toMatchObject({
      kind: "title",
      oldTitle: "a",
      newTitle: "b",
    });
    expect(
      toTimelineItem({
        type: "issue_ref",
        ref_issue: { number: 9, title: "Other", repository: { owner: "acme", name: "lib" } },
      }),
    ).toMatchObject({ kind: "issue_ref", ref: { owner: "acme", repo: "lib", number: 9, isPull: false } });
  });

  it("unterscheidet gesetzte, geänderte und entfernte Fristen", () => {
    expect(toTimelineItem({ type: "added_deadline", body: "2027-01-05" })).toMatchObject({
      kind: "due_date",
      added: true,
    });
    expect(toTimelineItem({ type: "modified_deadline" })).toMatchObject({ kind: "due_date", added: true });
    expect(toTimelineItem({ type: "removed_deadline" })).toMatchObject({ kind: "due_date", added: false });
  });

  it("übersetzt Sperren mit Grund und Pins", () => {
    expect(toTimelineItem({ type: "lock", body: "Spam" })).toMatchObject({ kind: "lock", added: true, body: "Spam" });
    expect(toTimelineItem({ type: "unlock" })).toMatchObject({ kind: "lock", added: false });
    expect(toTimelineItem({ type: "pin" })).toMatchObject({ kind: "pin", added: true });
    expect(toTimelineItem({ type: "unpin" })).toMatchObject({ kind: "pin", added: false });
  });

  it("übersetzt Abhängigkeiten mit dem anderen Issue", () => {
    const dependent_issue = { number: 3, title: "First", repository: { owner: "acme", name: "lib" } };
    expect(toTimelineItem({ type: "add_dependency", dependent_issue })).toMatchObject({
      kind: "dependency",
      added: true,
      ref: { owner: "acme", repo: "lib", number: 3 },
    });
    expect(toTimelineItem({ type: "remove_dependency", dependent_issue })).toMatchObject({ added: false });
  });

  it("lässt Arten weg, die Verzweigt nicht zeigt", () => {
    expect(toTimelineItem({ type: "add_time_manual" })).toBeNull();
    expect(toTimelineItem({ type: "label" })).toBeNull();
  });
});

describe("toTimeline", () => {
  it("nimmt null wie eine leere Timeline (Issue ohne Ereignisse)", () => {
    expect(toTimeline(null)).toEqual([]);
  });

  it("lässt Ereignisse weg, die Verzweigt nicht zeigt", () => {
    expect(
      toTimeline([
        { id: 1, type: "comment", body: "Hi" },
        { id: 2, type: "add_time_manual" },
      ]).map((item) => item.id),
    ).toEqual([1]);
  });
});
