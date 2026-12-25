---
description: Verzweigt is a modern, open-source web UI for Forgejo and Codeberg. One container in front of any Forgejo instance, built only on the Forgejo API.
---

# Verzweigt

**A modern web interface for any Forgejo instance, built only on the Forgejo API.**

Verzweigt runs as one container in front of Codeberg or your own Forgejo. It reads repositories, code, commits, diffs,
releases, issues, pull requests and Actions runs through the Forgejo API and shows them in a fast, accessible interface, light and dark, in English and
German. Forgejo itself stays untouched and keeps its own interface.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screenshots/repo-dark.png">
  <img src="screenshots/repo-light.png" alt="Verzweigt showing a repository: file list, last commit, README and recent commits">
</picture>

## Quick start

```bash
docker run -p 3000:3000 -e FORGEJO_URL=https://codeberg.org tristanteu/verzweigt
```

Open <http://localhost:3000>. For a permanent setup with Compose or Podman see [Installation](installation.md), for
all settings [Configuration](configuration.md).

## What it does today

Verzweigt covers code, issues, pull requests and running repositories (phases 1 to 4 of the
[roadmap](https://github.com/Speicherstadt/verzweigt/blob/main/ROADMAP.md)):

- **Explore** the repositories of the instance, with search and sorting; pages for organisations and users.
- **Create a repository** for yourself or an organisation: empty, or with a README, a license and a `.gitignore`;
  or import code, branches and tags from any http(s) Git address, once or as a mirror.
- **Browse code** with server-side syntax highlighting, linkable line ranges, permalinks to the version you see, raw
  view, download and copy; file and folder addresses copied from Forgejo work too; branches
  and tags in a searchable picker; a list of branches to create a branch from a branch, tag or commit and to
  delete one (not the default or a protected branch); READMEs rendered like in Forgejo. Press `t` on any page of a repository to find
  a file, `w` to switch branch or tag and `?` for the list of shortcuts; single-key shortcuts can be turned off under
  Preferences.
- **Edit files** in the browser with write access: change, rename, create or delete a text file, with a preview for
  Markdown, and commit to the branch or to a new one that becomes a pull request. If the file changed in the meantime,
  nothing is overwritten. Binary files, files over 512 KB and files with mixed line endings are read-only.
- **Follow history**: commits grouped by day, for the repository, a folder or a file; split and unified diffs with
  syntax highlighting that stay fast for large changes (generated files collapsed, large files loaded on expand and drawn in chunks);
  releases with notes and attachments. With write access, create a release from a new or existing tag (as a draft or
  published), edit and delete it, and upload, rename and delete its assets; downloads go through Verzweigt.
- **Find anything** with the command palette (⌘K / Ctrl+K).
- **Sign in with Forgejo** ([Configuration](configuration.md#sign-in)) for private repositories,
  notifications (mark one, all, or all of one repository as read), stars with a list of yours, watching and a
  dashboard: what waits for you (requested reviews, your pull requests with failed
  checks or a conflict, assigned issues) and the activity in your repositories.
- **Fork** a repository into your account or an organisation from its list of forks. When the default branch of your
  fork is behind the source, the overview shows by how many commits and syncs it with one click; Forgejo can only do
  that while the branch has no commits of its own.
- **Work on issues**: lists with sorting and filters for label, milestone, author and assignee, for pull requests too;
  your issues across repositories, opening (with the repository's templates and forms), commenting with preview,
  quoting and linking to a single comment, editing,
  mentioning people with `@` and issues with `#` from a list of suggestions,
  attaching files (choose, paste or drop them into the text; on your own issues, or on any with write access),
  deleting comments (also comments on lines of a pull request), reactions on issues, pull requests and comments,
  closing, labels, milestones, assignees, due dates and dependencies; locking a conversation and pinning issues to the top of the
  list. With write access, create, edit and delete a repository's labels (name, color, description, exclusive,
  archived) and milestones (title, description, due date), and close or reopen milestones.
- **Review pull requests**: a list that shows checks, conflicts, drafts and the review state of every open pull
  request and the size of all, with quick filters for what is ready to merge, what is broken (failed checks or a conflict) and, signed
  in, what waits for your review; an inbox at Pull requests in the sidebar with the pull requests of all
  repositories whose review is requested from you, that you opened, or all open ones, limited to one owner if you
  like, and worked through with the keyboard (`j`/`k` to move, `Enter` to open, `o` to open in Forgejo, `?` for
  help); open a pull request from a comparison of two branches (its commits and changed files) and edit its title
  and description; conversation with reviews and checks, commits, files with a file tree, a
  “Viewed” mark per file that this browser remembers until the file changes, and comments on lines and replies;
  submit a review that comments, approves or requests changes, or approve with one click from the header; request
  reviews and withdraw requests; see checks, reviews and conflicts at the top of every tab; merge in the styles the
  repository allows, right away or automatically once the checks pass (auto-merge, which you can cancel), and delete the branch afterwards; revert a
  merged pull request with a new one; update a branch that is behind its target by merge or, where the repository allows it, rebase.
- **Watch Forgejo Actions**: workflow runs filtered by workflow and status, jobs with their steps and logs that update
  while a run is in progress; re-run a run or a single job, or cancel it. Run a workflow that has `workflow_dispatch`
  by hand, on a branch you pick and with its inputs (text, number, switch, choice). Download a run's artifacts as ZIP
  through Verzweigt, see which have expired, and delete them.
- **Manage a repository** as its admin: description, website, visibility and template; which features are on; merge
  styles and other pull request defaults; the default branch; rename, transfer and archive. Add collaborators with
  read, write or admin access and, in organisations, teams; deploy keys; rules for protected branches (who may push,
  required approvals, status checks, signed commits, protected files) and protected tags.
- **Connect a repository**: webhooks of type Forgejo or Gitea for push, all or chosen events, with a branch filter and
  a test delivery; push mirrors to other servers, synced at an interval, on every push or on demand; the interval of a
  pull mirror and syncing it now.
- **Configure Forgejo Actions** for a repository (as its owner), an organization (as its owner) or yourself: secrets,
  whose values Forgejo never shows again; variables; runners with their status, registered with a configuration
  snippet for forgejo-runner and deleted when no longer needed. Your own settings are in the account menu.
- **Manage your account** under Settings: name, pronouns, website, location, bio and privacy; upload or remove your
  avatar; add and delete email addresses (the primary one is changed in Forgejo); see and delete your SSH
  keys (new ones are added in Forgejo, whose API no longer accepts them from apps); add and delete GPG keys, a
  GPG key without a verified address of yours with a signed token, and verify a key added earlier the same way; create OAuth2 applications, whose secret is shown
  once, and delete them; block and unblock users. Password, two-factor authentication and access tokens stay in
  Forgejo.
- **Manage an organization** from its page: owners edit its profile (name, email, website, location, description,
  visibility) and avatar, remove members, and create, edit and delete teams with administrator access or access per
  area (code, issues, pull requests and more), optionally to all repositories, adding and removing their members and
  repositories. Adding someone to a team makes them a member. Members see the members and the teams and open their
  own teams; everyone shows or hides their own membership on their profile. The Owners team cannot be changed or
  deleted. Owners also manage the organization's labels, available in all its repositories, and its webhooks, like those of a repository but without a test delivery,
  which Forgejo's API only offers for repositories. In the danger zone of the profile, owners rename the organization
  (links with the old name redirect) or delete it, after typing its name; Forgejo deletes only an organization without
  repositories and packages.
- **Connect coding agents** under Settings → Agents: a link to Forgejo's token form with the recommended permissions
  selected (repository and issues read and write, your user read, no administration), a skill (`SKILL.md`) with the
  API of your instance and the calls for pull requests, reviews, merge, auto-merge, Actions and issues for agents with
  a shell, and a configuration for the MCP server forgejo-mcp for clients without one. You create the token in
  Forgejo and give it to the agent; Verzweigt never creates, stores or shows it.

The quick filters look only at the pull requests on the current page: Forgejo's API cannot filter by checks, conflicts
or reviews. “Ready” means open, not a draft, no conflict, checks passed or none, no changes requested and as many approvals
as the branch protection of the target branch requires (none without protection). Every request for changes counts,
and approvals count even after new commits, because only repository admins can read those protection settings.

Forgejo merges a scheduled auto-merge itself as soon as the checks that the branch protection of the target branch
requires have passed; without such a rule, the next successful check is enough. Commits pushed in the meantime are
merged too. If that merge fails, Forgejo only writes it to its log, and the pull request still shows the auto-merge as
scheduled; cancelling it then says that nothing is scheduled any more. While checks run or an auto-merge waits, the
pull request page reloads every few seconds; while it cannot be merged, for up to a minute after each new commit, as
Forgejo may still be checking for conflicts.

Leaving an organization or a team stays in Forgejo.
Steps that only Forgejo can do (resolving a conflict, the full log of a job, editing some settings) link to Forgejo.

## How it works

The browser only talks to Verzweigt, except to sign in on Forgejo's page; Verzweigt talks to the Forgejo API on the server, renders the page and sends
HTML. There is no database and no state: every setting is an environment variable. Details for the curious are in
[Security](security.md) and in the [architecture](https://github.com/Speicherstadt/verzweigt/blob/main/ARCHITECTURE.md).
