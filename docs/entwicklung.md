---
description: >-
  Verzweigt entwickeln: Voraussetzungen, Start mit Forgejo und Testdaten, Prüfungen, API-Client, Konventionen,
  Doku-Website und Release (auf Deutsch).
---

# Entwicklung

Wie die Teile zusammenspielen, steht in
[`ARCHITECTURE.md`](https://github.com/Speicherstadt/verzweigt/blob/main/ARCHITECTURE.md), der Ablauf eines Beitrags in [`mitwirken.md`](mitwirken.md).

## Voraussetzungen

Bun (Version in `package.json`, `packageManager`) und Docker oder Podman mit Docker-kompatiblem Befehl für die E2E-Tests.

```sh
bun install
git clone --depth 1 --branch v1 https://github.com/firsttris/workflows .checks-tool
bun install --frozen-lockfile --cwd .checks-tool
```

## Starten

Gegen eine vorhandene Instanz:

```sh
FORGEJO_URL=https://codeberg.org bun run dev
```

Gegen ein lokales Forgejo mit denselben Testdaten wie die E2E-Tests (Organisation `acme`, Benutzerin `alice`, Repos
mit großen Ordnern, Branches, Tags, Releases, Mirror, Issues mit Labels und Meilensteinen, Pull Requests, Workflows
mit einem Runner für Actions):

```sh
bun scripts/dev-forgejo.ts
```

Das Skript legt eine OAuth2-App an und gibt den Befehl für `bun run dev` mit allen Variablen aus, auch denen für die
Anmeldung. Verzweigt läuft dann auf <http://localhost:3000>; anmelden als `alice` mit dem Passwort aus `e2e/auth.ts`.

## Konfiguration

Nur Umgebungsvariablen, beim ersten Zugriff geprüft (`src/server/config.ts`); die Liste steht in
[`ARCHITECTURE.md`](https://github.com/Speicherstadt/verzweigt/blob/main/ARCHITECTURE.md#aufbau).

## Prüfungen

```sh
bun run build       # auch für Lint und Typecheck: erzeugt src/routeTree.gen.ts und src/paraglide
bun run lint        # Biome und checks
bun run typecheck
bun run test        # Vitest
bun run e2e         # Playwright gegen Forgejo im Container
bun run screenshots # docs/screenshots/, hell und dunkel
```

Die E2E-Tests starten `codeberg.org/forgejo/forgejo` in der Version aus `e2e/forgejo-version.ts` als Container
`verzweigt-e2e-forgejo` (Port 3001), legen die Testdaten über die API an (`e2e/seed.ts`) und starten den gebauten
Server auf Port 3100, dazu einen zweiten ohne Anmeldung und ohne Render-Token (Markdown mit `marked`) auf 3102.
axe prüft jede Seite hell und dunkel auf dem Desktop und in Telefon-Breite (Projekte in `playwright.config.ts`).
Für Forgejo Actions startet daneben ein Forgejo-Runner (`e2e/runner.ts`, Image und Version dort) als Container
`verzweigt-e2e-runner` im Netz des Forgejo-Containers. Er ist über die API für das Repo `acme/pipelines` registriert
und führt dessen Workflows (`e2e/seed-actions.ts`) mit dem Executor `host` im eigenen Container aus, ohne Docker im
Runner. `gated.yml` prüft dort jeden neuen Pull Request und wird erst grün, wenn er das Label `go` trägt; so läuft
die Prüfung sicher noch, während der Test des Auto-Merge (`e2e/auto-merge.spec.ts`) plant und abbricht. Der Job
wartet höchstens vier Minuten und gibt den Runner danach frei. `dispatch.yml` und `artifact.yml` liegen in
`e2e/workflows/` und laufen nur von Hand: das erste mit Eingaben aller Arten, das zweite lädt ohne Node und curl, nur
mit Bash, zwei Artefakte über das Protokoll v3 hoch, eins davon gleich fällig; abgelaufen ist es, sobald ein Test die
Cron-Aufgabe `cleanup_actions` startet. Läuft der Runner nicht oder hängt er an einem alten Forgejo-Container, registriert der nächste Lauf einen
neuen.
Die Einstellungen prüft axe in `acme/governance` (`e2e/seed-settings.ts`), in dem alice Admin ist, mit einer Regel für
`main`, einem geschützten Tag und einem Deploy Key; Tests, die Einstellungen ändern, legen eigene Repos von alice an,
damit diese Daten gleich bleiben. Dazu kommen dort ein Webhook und ein Push-Mirror, ein Secret und eine Variable an
`alice/dotfiles`, bei alice selbst und in der Organisation `workshop`, deren Owner alice ist
(`e2e/seed-operations.ts`), dort auch das Team `reviewers` mit alice (`e2e/seed-orgs.ts`). Die Tests für
Organisationen (`e2e/settings-org.spec.ts`) legen je eine eigene Organisation und weitere Personen an und löschen sie
am Ende.
`acme/upstream` hat zwei Forks (`e2e/seed-forks.ts`): `alice/upstream` liegt einen Commit hinter der Quelle,
`workshop/upstream` hat einen eigenen. Tests, die forken, legen eigene Personen an.
Der letzte Commit in `alice/dotfiles` hat einen langen Titel, den die Seitenleiste in einer Zeile kürzt: Daran prüft
`e2e/appearance.spec.ts`, dass die Repo-Übersicht auf dem Telefon nicht breiter als der Bildschirm wird.
Tests für Webhooks, Mirrors und Actions-Einstellungen legen eigene private Repos und Organisationen an und löschen sie
am Ende wieder. Die Kontoseiten (`e2e/settings-account.spec.ts`) ändern nie alice: Jeder Test legt eine eigene Person
an, meldet sich als sie an (`signIn` in `e2e/auth.ts`) und löscht sie am Ende. Der GPG-Schlüssel des Tests gehört zur
Adresse `gpg-e2e@example.org`; wer sie aus einem abgebrochenen Lauf noch hat, wird vorher gelöscht.
Branches, Löschen beim Merge und Review-Anfragen (`e2e/branches.spec.ts`) prüfen die Tests je in einem eigenen
Repo von alice, das sie am Ende löschen; `acme/showcase` lesen sie nur. Ebenso Reaktionen und das Löschen von
Kommentaren (`e2e/reactions.spec.ts`), in öffentlichen Repos, damit auch die Ansicht ohne Anmeldung sie sieht.
Die Liste der Pull Requests prüfen die Tests in `acme/review-queue` (`e2e/seed-queue.ts`): je ein offener Pull
Request pro Zustand (bereit mit und ohne Prüfung, Prüfung rot, Konflikt, Entwurf, Review von alice angefragt,
Änderungen angefordert); die Tests lesen es nur. Große Diffs prüfen die Tests in `acme/large-diff`
(`e2e/seed-large.ts`): ein Pull Request mit einer Datei von 50.000 Zeilen, einem Lockfile und einer nach
`.gitattributes` erzeugten Datei, ein zweiter mit einem Diff über 8 MB; die Beschreibung des Repos ist der Marker,
dass es fertig angelegt ist.
Die Dateisuche prüfen die Tests in `acme/many-files` (`e2e/seed-files.ts`): 10.001 Dateien in einem Commit, mehr
als die Suche lädt; das Anlegen dauert gut zwei Minuten, die Beschreibung ist auch hier der Marker.
Die Container bleiben stehen und werden beim nächsten Lauf wiederverwendet; die Daten früherer Läufe bleiben darin.
Schlagen Listen-Tests nach vielen Läufen fehl, `docker rm -f verzweigt-e2e-forgejo verzweigt-e2e-runner` und neu
starten.

## API-Client

`bun run api:generate` erzeugt `src/server/forgejo/schema.gen.ts` aus der Swagger-Spezifikation der Forgejo-Version in
`e2e/forgejo-version.ts`. Für eine neue Forgejo-Version: die Version dort ändern, `bun run api:generate`, dann alle
Prüfungen.

## Konventionen

- Server-Funktionen in `src/server/fns/` exportieren nur `createServerFn` und Konstanten. Was sie benutzen, liegt in
  `src/server/*.ts`; sonst bleibt es nach dem Entfernen der Handler im Browser-Bundle hängen (Shiki, sanitize-html).
  Schemas, die Formulare oder andere Dateien mitbenutzen, liegen in `src/lib/schemas/`; exportiert in `fns/` zögen sie
  Zod in das Startpaket jeder Seite.
- Fehler aus Forgejo sind Werte (`Result`); `unwrap` macht daraus die 404-Seite oder die Fehlerseite.
- Seiten laden ihre Daten im Loader mit `ensureQueryData` und lesen sie mit `useSuspenseQuery`, mit denselben
  `queryOptions` aus `src/queries/`. So rendert der Server die Seite, und der Router lädt beim Hover vor.
- Listen ab 100 Einträgen (Commits ab 40, Diff-Dateien ab 20) virtualisiert `src/components/VirtualList.tsx`.
- Farben nur als Tokens aus `src/styles/themes/`; ein neues Theme ist eine Datei mit denselben Tokens.
- Kein `let` im Produktionscode (Tests ausgenommen): zuerst eine Funktion extrahieren, die den Wert zurückgibt, sonst
  `const` mit Ausdrücken, map/filter/reduce oder Array.from. Mutation über Umwege, etwa ein leeres `{} as …`, das
  später `Object.assign` oder Zuweisungen füllen, ersetzt `const` nicht.

## Doku-Website

Die Seiten in `docs/` sind zugleich die Website unter <https://speicherstadt.github.io/verzweigt/>, gebaut mit
[Zensical](https://zensical.org) nach `mkdocs.yml`. Die Seiten für Nutzerinnen und Nutzer sind englisch, die für
Mitwirkende (diese und `mitwirken.md`) deutsch; jede Seite braucht `description:` im Front Matter, und Links aus
`docs/` heraus gehen als volle Adresse auf GitHub. Vorschau mit Python 3:

```sh
pip install -r requirements-docs.txt
zensical serve
```

Der Workflow `docs.yml` baut in jedem Pull Request, der `docs/` berührt, mit `--strict` (kaputte Links und Anker) und veröffentlicht nach dem Merge auf GitHub Pages.

## Release

**Actions → Bump version → Run workflow** (lokal nur der Maintainer: `bun run release:patch|minor|major` auf `main`) taggt die Version;
`.github/workflows/release.yml` baut daraus das Image `tristanteu/verzweigt` für amd64 und arm64 (Docker Hub und
GHCR) und legt das GitHub-Release an. Dafür braucht das Repository die Secrets `DOCKER_PAT` (Docker Hub) und
`BUMP_DEPLOY_KEY`.
