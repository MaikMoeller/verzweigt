# Hinweise für Claude

Die Regeln für alle Agenten stehen in [`AGENTS.md`](AGENTS.md); lies sie zuerst. Die Skills liegen in
`.agents/skills/`, `.claude/skills` ist ein Verweis dorthin.

## Dokumentation

[`ARCHITECTURE.md`](ARCHITECTURE.md) erklärt, wie die Teile zusammenspielen, [`ROADMAP.md`](ROADMAP.md) die Phasen,
[`DESIGN.md`](DESIGN.md) die Gestaltung, [`docs/entwicklung.md`](docs/entwicklung.md) Bauen und Testen, [`docs/mitwirken.md`](docs/mitwirken.md) den Ablauf.
Vor dem Start die Abschnitte lesen, die die Änderung berühren.

## Referenzimplementierungen

Details aus den Quellen, nicht aus dem Gedächtnis: Forgejo selbst (`codeberg.org/forgejo/forgejo`, Version in
`e2e/forgejo-version.ts`): `routers/api/v1/` für die API, `routers/web/web.go` für die URLs des UIs
(`src/lib/forgejo-links.ts`), `modules/markup/` für das Markdown, `templates/swagger/v1_json.tmpl` für die
Spezifikation. Flach klonen (`git clone --depth 1`) und die Datei im Kommentar nennen, wo sie ein Detail entscheidet.

## Bei jeder Änderung

Im selben Pull Request, und nur das:

- Tests: Vitest für reine Funktionen, Playwright gegen das echte Forgejo für Seiten (keine Mocks der API);
- die Doku in `docs/`, `ARCHITECTURE.md` oder `ROADMAP.md`, die es beschreibt;
- das README, wenn eine sichtbare Funktion dazukommt, sich ändert oder wegfällt;
- nach einer Änderung am Aussehen die Screenshots: Sie laufen nach dem nächsten Release von selbst; wer sie eher
  braucht: **Actions → Update screenshots → Run workflow**. Danach ansehen.

## Prüfungen

Grün vor jedem Push, danach die CI ansehen (Skill `checks`):

```sh
bun run build && bun run lint && bun run typecheck && bun run test && bun run e2e
```

## Pull Requests

- Ein Thema je Pull Request, als Entwurf, gemergt per Squash; Titel und Abschnitte nach `docs/mitwirken.md`.
- Vor jedem Push prüfen, ob der Pull Request des Branches noch offen ist; ist er gemergt, neu von `origin/main`.

## Arbeitsregeln

- Befehle als root (`sudo`, `pkexec`) führt die Nutzerin oder der Nutzer aus.
- Laufende Prozesse der Nutzerin oder des Nutzers werden nicht gestoppt; für Tests andere Ports.
- Deutsch für Kommentare, Commits, Pull Requests und die Doku für Mitwirkende; Bezeichner englisch. Die Oberfläche
  in Englisch und Deutsch (Paraglide), das README und die Doku-Website für Nutzerinnen und Nutzer auf Englisch.

## Code-Stil

Technik nach `tech-stack.md` in firsttris/workflows. Clean Code, funktional: reine Funktionen, Seiteneffekte an den
Rändern, Funktionskomponenten und Hooks, keine Klassen, Fehler als Werte (`Result` in
`src/server/forgejo/errors.ts`). Eine Datei über ~400 Zeilen und eine Funktion über ~80 werden geteilt. Ein Umbau
ändert kein Verhalten.

### Abweichungen und warum

- **`checks` aus einem Klon** (`scripts/checks.ts`, `.checks-tool`) statt `@firsttris/checks` als Abhängigkeit: Das
  Paket kommt von GitHub, die Umgebung, in der Verzweigt entstand, konnte es nicht laden. Die CI klont `v1`.
- **E2E und Screenshots direkt auf dem Runner**, nicht im Playwright-Image und nicht mit `screenshots.yml` aus
  firsttris/workflows: `e2e/forgejo.ts` startet Forgejo mit `docker run` und legt den Admin mit `docker exec` an; im
  Image gibt es kein Docker.
- **openapi-typescript mit TypeScript 5** über `bunx` (`scripts/api-generate.ts`): Es braucht die JavaScript-API von
  TypeScript 5, das Projekt prüft mit TypeScript 7.
- **Themes mit `light-dark()`** und `color-scheme` statt einer Klasse `.dark`: Hell, dunkel und „wie das System“
  kommen so ohne Inline-Skript aus, das die strikte CSP verbieten würde.
- **Syntaxfarben im Diff vom Server** (`src/server/diff-colors.ts`, Shiki) statt aus der Bibliothek:
  `@git-diff-view/lowlight` ist per Alias durch `src/lib/diff-highlighter-stub.ts` ersetzt, sonst kämen highlight.js
  und alle Sprachen (rund 340 KB gzip) ins Browser-Bundle.
- **`Containerfile`** im Wurzelverzeichnis statt `docker/Dockerfile`: neutral für Docker und Podman, wie in den
  übrigen Projekten der Speicherstadt.

## Besonderheiten

- `bun scripts/dev-forgejo.ts` startet dasselbe Forgejo mit Testdaten wie die E2E-Tests (Port 3001) und gibt den
  Befehl für `bun run dev` aus.
- Server-Funktionen (`src/server/fns/`) exportieren nur `createServerFn` und Konstanten; Hilfsfunktionen liegen in
  `src/server/*.ts`, geteilte Schemas in `src/lib/schemas/`. Sonst landen Shiki, der Sanitizer und Zod im Startpaket
  des Browsers.
- Der Browser spricht nie mit Forgejo, außer zur Anmeldung auf dessen Seite: Rohdateien über `/$owner/$repo/raw/…`,
  Avatare über `/api/avatar`.
