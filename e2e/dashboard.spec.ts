import { expect, test } from "@playwright/test";
import { api } from "./api.ts";
import { signIn } from "./auth.ts";
import { ADMIN } from "./forgejo.ts";

/** „Wartet auf dich“ auf dem Dashboard, je Test mit einer eigenen Person, damit andere Tests nichts dazustellen */

const admin = api();
const PASSWORD = "waiting-Passw0rd-e2e";

async function newPerson(): Promise<string> {
  const login = `waits-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const email = `${login}@example.com`;
  await admin("POST", "/admin/users", { username: login, email, password: PASSWORD, must_change_password: false });
  return login;
}

const removePerson = (login: string) => admin("DELETE", `/admin/users/${login}?purge=true`);

/** Ein Pull Request im Repo `todo` der Person, eröffnet von `author` */
async function openPull(owner: string, author: string, title: string) {
  const as = api(author);
  const branch = title.toLowerCase().replaceAll(" ", "-");
  const base = `/repos/${owner}/todo`;
  await as("POST", `${base}/contents/${branch}.txt`, {
    branch: "main",
    new_branch: branch,
    content: Buffer.from(title).toString("base64"),
    message: title,
  });
  return as<{ number: number; head: { sha: string } }>("POST", `${base}/pulls`, { title, head: branch, base: "main" });
}

test("requested reviews, own broken pull requests and assigned issues wait on the dashboard", async ({ page }) => {
  const login = await newPerson();
  const base = `/repos/${login}/todo`;
  await admin("POST", `/admin/users/${login}/repos`, { name: "todo", auto_init: true, default_branch: "main" });
  const review = await openPull(login, ADMIN.username, "Please review");
  await admin("POST", `${base}/pulls/${review.number}/requested_reviewers`, { reviewers: [login] });
  const red = await openPull(login, login, "Checks are red");
  await admin("POST", `${base}/statuses/${red.head.sha}`, { state: "failure", context: "ci" });
  await openPull(login, login, "All fine");
  await admin("POST", `${base}/issues`, { title: "Assigned to me", assignees: [login] });
  await admin("POST", `${base}/issues`, { title: "Not mine" });

  await signIn(page, login, PASSWORD);
  const waiting = page.getByRole("region", { name: "Waiting for you" });
  const reviews = waiting.getByRole("region", { name: "Requested reviews" });
  await expect(reviews.getByRole("link", { name: "Please review" })).toBeVisible();
  const broken = waiting.getByRole("region", { name: /^Your pull requests with failed checks/ });
  await expect(broken.getByRole("link", { name: "Checks are red" })).toBeVisible();
  await expect(broken.getByText("Checks failed")).toBeVisible();
  await expect(waiting.getByText("All fine")).toHaveCount(0);
  const assigned = waiting.getByRole("region", { name: "Assigned issues" });
  await expect(assigned.getByRole("link", { name: "Assigned to me" })).toBeVisible();
  await expect(waiting.getByText("Not mine")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Activity" })).toBeVisible();

  await assigned.getByRole("link", { name: /^Show all/ }).click();
  await expect(page).toHaveURL(/\/issues\?filter=assigned$/);
  await expect(page.getByRole("link", { name: "Assigned to me" })).toBeVisible();
  await removePerson(login);
});

test("says in one line when nothing waits, and leaves the page for visitors alone", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Explore" })).toBeVisible();
  await expect(page.getByText("Waiting for you")).toHaveCount(0);

  const login = await newPerson();
  await signIn(page, login, PASSWORD);
  const waiting = page.getByRole("region", { name: "Waiting for you" });
  await expect(waiting.getByText("Nothing is waiting for you.")).toBeVisible();
  await expect(waiting.getByRole("region")).toHaveCount(0);
  await removePerson(login);
});

test("says that failed checks are looked up only for the newest own pull requests", async ({ page }) => {
  const login = await newPerson();
  await admin("POST", `/admin/users/${login}/repos`, { name: "todo", auto_init: true, default_branch: "main" });
  for (const index of Array.from({ length: 11 }, (_, at) => at)) await openPull(login, login, `Pull ${index}`);
  await signIn(page, login, PASSWORD);
  const waiting = page.getByRole("region", { name: "Waiting for you" });
  await expect(waiting.getByText("only for your 10 most recently updated")).toBeVisible();
  await waiting.getByRole("link", { name: "Show all of yours" }).click();
  await expect(page).toHaveURL(/\/pulls\?group=created$/);
  await removePerson(login);
});
