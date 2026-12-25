<div align="center">

<h1>Verzweigt</h1>

**A fast, modern web interface for Forgejo and Codeberg**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/repo-dark.png">
  <img src="docs/screenshots/repo-light.png" alt="Verzweigt, a modern Forgejo web UI, showing a repository: file list, last commit, README and a sidebar with recent commits" width="900">
</picture>

Code, issues, pull requests and Actions in one clean, keyboard-driven interface, in front of any Forgejo.<br>
One container, built only on the Forgejo API. No database, no plugin, no fork. Made in Europe.

![Status: Beta](https://img.shields.io/badge/Status-Beta-orange)
[![CI](https://github.com/Speicherstadt/verzweigt/actions/workflows/ci.yml/badge.svg)](https://github.com/Speicherstadt/verzweigt/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Speicherstadt/verzweigt?logo=github&label=release)](https://github.com/Speicherstadt/verzweigt/releases/latest)
[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue)](LICENSE)
[![Docs](https://img.shields.io/badge/Docs-speicherstadt.org-4f46e5?logo=zensical&logoColor=white)](https://speicherstadt.org/verzweigt/)
[![Docker Pulls](https://img.shields.io/docker/pulls/tristanteu/verzweigt?logo=docker&logoColor=white)](https://hub.docker.com/r/tristanteu/verzweigt)

[Why?](#why-verzweigt) •
[Features](#features) •
[Screenshots](#screenshots) •
[Quick start](#quick-start) •
[FAQ](#faq) •
[Documentation](https://speicherstadt.org/verzweigt/) •
[Development](#development)

<sub>🇩🇪 Verzweigt ist eine moderne Weboberfläche für Forgejo und Codeberg: Code, Issues, Pull Requests und Forgejo Actions in einer schnellen, aufgeräumten Oberfläche, hell und dunkel, auf Deutsch und Englisch. Ein Container vor deiner Forgejo-Instanz, nur über die Forgejo-API, ohne Datenbank und ohne Änderung an Forgejo.</sub>

</div>

> [!NOTE]
> **Beta:** Verzweigt is young and grows quickly. It stores nothing itself, so an update cannot lose data. What it does
> not cover yet ([roadmap](ROADMAP.md)) you do in Forgejo's own interface, which keeps working next to it.

## Why Verzweigt?

*Verzweigt* is German for “branched”. Forgejo is a great forge: lightweight, community-run and easy to host. Its web
interface, though, is built from server-rendered templates and shows its age. Verzweigt puts a modern interface in
front of it, the kind you know from GitHub, without forking or patching Forgejo.

**Who is it for?** Teams and companies that host their own Forgejo and want their developers to enjoy it, people on
[Codeberg](https://codeberg.org) who want a faster way through their repositories, and anyone moving away from GitHub
who does not want to give up a polished interface.

- **Works with any Forgejo**: it only talks to the public API, so it runs in front of Codeberg or your own
  instance, and Forgejo's own interface keeps working next to it.
- **Fast, even for big repositories**: rendered on the server, data prefetched on hover, virtualised lists for
  folders with thousands of files and diffs with hundreds of changed files.
- **Designed for high-volume review**: an inbox across all repositories, the quick filters “Ready”, “Broken” and
  “Waiting for me”, one-click approval, auto-merge when checks pass and keyboard shortcuts for everything (`⌘K`, `t`,
  `w`, `j`/`k`), for teams in which coding agents open many pull requests in parallel. A settings page connects
  Claude Code and other agents to your instance.
- **Safe by default**: the browser never talks to Forgejo except to sign in, a strict Content Security Policy,
  sanitised Markdown and raw files in a sandbox ([Security](https://speicherstadt.org/verzweigt/security.html)).
- **Nothing to operate**: one container, a few environment variables, no state to back up.

## Features

In brief per area; the details are in the [documentation](https://speicherstadt.org/verzweigt/). Browse without
an account, or [sign in with Forgejo](https://speicherstadt.org/verzweigt/configuration.html#sign-in) for
everything else.

| Area | What Verzweigt does |
|---|---|
| 🧭 Explore | Repository search across the instance, pages for organisations and users, create or import a repository, recently viewed repositories, a command palette (`⌘K` / `Ctrl+K`) |
| 📂 Code | File browser with syntax highlighting (Shiki, on the server), linkable line ranges, permalinks, raw view and download; branch and tag picker, create and delete branches; fork a repository and sync the fork with its source; jump to any file with `t`; edit, create and delete files in the browser, on the branch or as a pull request |
| 📝 Markdown | READMEs, release notes and comments rendered like in Forgejo, with relative links, images and alerts; optionally [rendered by Forgejo itself](https://speicherstadt.org/verzweigt/configuration.html#markdown-rendering) |
| 🔀 Pull requests | Checks, conflicts, review state and size per row, and at the top of each pull request; a dashboard that shows what waits for you; an inbox across all repositories worked through with the keyboard; line comments and reviews, files marked as viewed, one-click approve; merge, rebase, squash or fast-forward, now or automatically when checks pass; revert a merged pull request |
| 🐞 Issues | Filter by label, milestone, author and assignee, sort the list, your issues across repositories, issue templates and forms, comments with Markdown preview, suggestions for people and issues, quoting and links to a single comment, file uploads and reactions; assignees and due dates, dependencies, locking and pinning; create and edit labels (also of an organisation) and milestones |
| 🕓 History | Commits grouped by day, for a folder or a file too; split and unified diffs with syntax highlighting and a file tree that stay fast for huge changes; releases with notes and assets, created and edited in place |
| ⚙️ Forgejo Actions | Workflow runs, jobs and live logs; re-run, cancel and run by hand with inputs; artifacts, secrets, variables and runners |
| 🛠️ Settings | Repository settings, collaborators and teams, branch and tag protection, deploy keys, webhooks and mirrors; organisations with members and teams; your account with SSH and GPG keys and OAuth2 apps |
| 🤖 Coding agents | A page to connect Claude Code and other agents: a Forgejo token with the right permissions, a ready-made skill and an MCP configuration for your instance |
| 🎨 Interface | Light, dark or system, English and German, [themes](https://speicherstadt.org/verzweigt/themes.html) as CSS tokens, accessible and checked with axe in both modes and at phone width |

Also: one container for amd64 and arm64, [Docker Compose and Podman Quadlet](https://speicherstadt.org/verzweigt/installation.html),
a health check and [hardened defaults](https://speicherstadt.org/verzweigt/security.html).

## Screenshots

<table>
  <tr>
    <td width="50%"><a href="docs/screenshots/pulls-light.png?raw=true"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/pulls-dark.png"><img src="docs/screenshots/pulls-light.png" alt="Pull request list with checks, conflicts, review state and the quick filters Ready, Broken and Waiting for me"></picture></a><br><sub><b>Pull requests</b>: checks, conflicts and reviews per row, with quick filters</sub></td>
    <td width="50%"><a href="docs/screenshots/inbox-light.png?raw=true"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/inbox-dark.png"><img src="docs/screenshots/inbox-light.png" alt="Pull request inbox across repositories with groups, owner filter, quick filters and a keyboard shortcuts button"></picture></a><br><sub><b>Inbox</b>: open pull requests of every repository, worked through with the keyboard</sub></td>
  </tr>
  <tr>
    <td width="50%"><a href="docs/screenshots/blob-light.png?raw=true"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/blob-dark.png"><img src="docs/screenshots/blob-light.png" alt="Source file with syntax highlighting and line numbers"></picture></a><br><sub><b>Code</b>: highlighted on the server, every line linkable</sub></td>
    <td width="50%"><a href="docs/screenshots/commits-light.png?raw=true"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/commits-dark.png"><img src="docs/screenshots/commits-light.png" alt="Commit history grouped by day"></picture></a><br><sub><b>History</b>: commits grouped by day, for a folder or a file too</sub></td>
  </tr>
  <tr>
    <td width="50%"><a href="docs/screenshots/compare-light.png?raw=true"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/compare-dark.png"><img src="docs/screenshots/compare-light.png" alt="Comparison of two branches with the form to open a pull request, its commits and changed files"></picture></a><br><sub><b>New pull request</b>: compare two branches, then open the pull request</sub></td>
    <td width="50%"><a href="docs/screenshots/explore-light.png?raw=true"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/explore-dark.png"><img src="docs/screenshots/explore-light.png" alt="Explore page listing the repositories of a Forgejo instance with search and sorting"></picture></a><br><sub><b>Explore</b>: every repository of the instance, searchable and sorted</sub></td>
  </tr>
  <tr>
    <td width="50%"><a href="docs/screenshots/agents-light.png?raw=true"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/agents-dark.png"><img src="docs/screenshots/agents-light.png" alt="Connect agents page with the recommended token permissions, a skill for agents with a shell and an MCP configuration"></picture></a><br><sub><b>Agents</b>: token, skill and MCP configuration for coding agents</sub></td>
    <td width="50%"><a href="docs/screenshots/team-light.png?raw=true"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/team-dark.png"><img src="docs/screenshots/team-light.png" alt="Team of an organisation with its members, repositories and access per area"></picture></a><br><sub><b>Teams</b>: members, repositories and access of an organisation's team</sub></td>
  </tr>
  <tr>
    <td width="50%"><a href="docs/screenshots/repo-light.png?raw=true"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/repo-dark.png"><img src="docs/screenshots/repo-light.png" alt="Repository overview with file list, README and recent commits"></picture></a><br><sub><b>Repository</b>: files, README and the latest commits at a glance</sub></td>
    <td width="50%"><a href="docs/screenshots/account-light.png?raw=true"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/account-dark.png"><img src="docs/screenshots/account-light.png" alt="Account settings with profile, privacy and avatar, and the sections emails, SSH and GPG keys, OAuth apps and blocked users"></picture></a><br><sub><b>Account</b>: profile, keys, emails, OAuth apps and blocked users</sub></td>
  </tr>
</table>

## Verzweigt and the alternatives

| | What it is | What Verzweigt does differently |
|---|---|---|
| [Forgejo web UI](https://forgejo.org) | The built-in interface, complete and server-rendered | A modern, faster interface for daily work; Forgejo stays one click away for the rest |
| [Codeberg](https://codeberg.org) | The largest public Forgejo instance, run by a non-profit | Runs in front of Codeberg without any change there: your account, your repositories, a new interface |
| [Gitea](https://about.gitea.com) | The project Forgejo forked from, with a similar interface | A front end, not a forge; built and tested against Forgejo |
| [GitLab](https://about.gitlab.com) | A complete DevOps platform, self-hosted or as a service | Keeps Forgejo's small footprint: one more small container, not a platform to run |
| [GitHub](https://github.com) | Hosted forge with a polished interface | A similar experience on a forge you control, in Europe or in your own office |

## Quick start

Try it against Codeberg in one minute, nothing to set up on the forge:

```bash
docker run -p 3000:3000 -e FORGEJO_URL=https://codeberg.org tristanteu/verzweigt
```

Then open http://localhost:3000. For a permanent setup, pick the way that suits your server:

- **Docker Compose:** [`deploy/compose.yml`](deploy/compose.yml), behind a reverse proxy for HTTPS
  ([Installation](https://speicherstadt.org/verzweigt/installation.html#docker-compose)).
- **Podman Quadlet:** [`deploy/verzweigt.container`](deploy/verzweigt.container)
  ([Installation](https://speicherstadt.org/verzweigt/installation.html#podman-quadlet)).
- **By an agent:** give Claude Code or another coding agent this repository and SSH access to your server and say:
  “Set up Verzweigt in front of my Forgejo, following the
  [installation guide](https://speicherstadt.org/verzweigt/installation.html).”

To let people sign in, register Verzweigt as an OAuth2 application in Forgejo and set four environment variables
([Sign-in](https://speicherstadt.org/verzweigt/configuration.html#sign-in)); every setting is in [Configuration](https://speicherstadt.org/verzweigt/configuration.html).

## FAQ

<details>
<summary><b>Do I have to change my Forgejo installation?</b></summary>

No. Verzweigt needs nothing but the URL of your instance. Forgejo and its own interface keep working; Verzweigt runs
next to it, for example on its own subdomain.
</details>

<details>
<summary><b>What does it cost?</b></summary>

Nothing: Verzweigt is free and open source (AGPL). It is a small container that fits next to Forgejo on the same
server.
</details>

<details>
<summary><b>Does Verzweigt store my code or my data?</b></summary>

No. It has no database: everything comes live from the Forgejo API, and your session is an encrypted cookie in your
browser. There is nothing to back up and nothing to migrate.
</details>

<details>
<summary><b>Can I log in, open issues or review pull requests?</b></summary>

Yes: sign in with your Forgejo account once the instance has an OAuth2 application for Verzweigt
([Configuration](https://speicherstadt.org/verzweigt/configuration.html#sign-in)). You can then work on issues
and pull requests, run and re-run Forgejo Actions, and, with the rights for it, manage repositories, organisations and
your account. What the API cannot do yet ([roadmap](ROADMAP.md)) stays in Forgejo's own interface; where a step
needs it (resolving a conflict, the full log of a job), Verzweigt links there.
</details>

<details>
<summary><b>Does it work with Gitea?</b></summary>

It is built and tested against Forgejo only. Much of the API is shared with Gitea, but that is not tested.
</details>

<details>
<summary><b>Can Claude or other coding agents work with my repositories?</b></summary>

Yes, through Forgejo: the page “Connect agents” in your settings prepares a Forgejo token with the recommended
permissions, a skill (`SKILL.md`) for agents with a shell and an MCP configuration for clients without one, both for
your instance. Verzweigt never sees the token.
</details>

<details>
<summary><b>Is it secure?</b></summary>

Verzweigt shows content anyone can push, so it treats every file as untrusted: the browser only talks to Verzweigt,
scripts run only with the nonce of the request, raw files are served in a sandbox and HTML only as plain text,
Markdown passes a sanitiser, and paths cannot leave the repository. Details in
[Security](https://speicherstadt.org/verzweigt/security.html). There is no independent audit yet, but the code
is open for anyone to check. Please report problems privately via
[security advisories](https://github.com/Speicherstadt/verzweigt/security/advisories/new).
</details>

<details>
<summary><b>Is Verzweigt developed with AI?</b></summary>

Yes, largely with coding agents, but not unchecked: every change comes with tests (unit tests and end-to-end tests
against a real Forgejo, with axe for accessibility), fresh agents review it and report only what a failing test
proves, and a human merges. How that works is in [Contributing](docs/mitwirken.md) (German).
</details>

## Documentation

Everything in detail, with search: **https://speicherstadt.org/verzweigt/**. To get started
[Installation](https://speicherstadt.org/verzweigt/installation.html) and
[Configuration](https://speicherstadt.org/verzweigt/configuration.html), for your own look
[Themes](https://speicherstadt.org/verzweigt/themes.html), for the background
[Security](https://speicherstadt.org/verzweigt/security.html), the [architecture](ARCHITECTURE.md) and the
[roadmap](ROADMAP.md).

## Development

[![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Bun](https://img.shields.io/badge/Bun-000000?logo=bun&logoColor=white)](https://bun.sh)
[![TanStack](https://img.shields.io/badge/TanStack-Start%20%7C%20Router%20%7C%20Query-ff4154?logo=reactquery&logoColor=white)](https://tanstack.com/start)
[![React](https://img.shields.io/badge/React-149eca?logo=react&logoColor=white)](https://react.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06b6d4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Forgejo](https://img.shields.io/badge/Forgejo-API-fb923c?logo=forgejo&logoColor=white)](https://forgejo.org)

Requirements: Bun in the version from `packageManager` in `package.json`, and Docker for the Forgejo with test data.

```bash
git clone https://github.com/Speicherstadt/verzweigt && cd verzweigt
bun install
bun scripts/dev-forgejo.ts   # starts Forgejo with test data and prints the command for `bun run dev`
```

How the parts fit together is in the [architecture](ARCHITECTURE.md); building, checks and releases in
[Development](docs/entwicklung.md) (German).

## Contributing

Bugs and ideas are welcome as [issues](https://github.com/Speicherstadt/verzweigt/issues/new); a good bug report names
the Forgejo instance (or version) and the page URL. What has to pass before a pull request is in
[Contributing](docs/mitwirken.md).

Verzweigt is a German project: issues and pull requests are in German; issues in English are welcome too.

---

<div align="center">

⭐ **Like Verzweigt?** A [star on GitHub](https://github.com/Speicherstadt/verzweigt) helps others find it.

[Report a bug](https://github.com/Speicherstadt/verzweigt/issues/new) &nbsp;·&nbsp; [Suggest an idea](https://github.com/Speicherstadt/verzweigt/issues/new)

More open-source apps for your own server, for example for accounting, mail and office documents: **[speicherstadt.org](https://speicherstadt.org)**

<sub>License: <a href="LICENSE">AGPL-3.0-only</a> · © Tristan Teufel and contributors<br>
Anyone who distributes a modified version or runs it for others must offer its source code under the AGPL; a commercial license without these obligations is available via <a href="https://teufel-it.de">teufel-it.de</a>.<br>
Verzweigt is not affiliated with Forgejo, Codeberg, Gitea, GitLab, GitHub or Anthropic; the names are trademarks of their owners.</sub>

</div>
