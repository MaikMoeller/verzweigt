# Hinweise für Coding-Agenten

<!-- Vorlage aus https://github.com/Speicherstadt/werkbank (vorlagen/AGENTS.md). Gilt für jeden Agenten
     (Claude, Codex, Gemini und andere); CLAUDE.md verweist hierher. Höchstens 10.000 Zeichen. -->

Verzweigt: eine Weboberfläche für Forgejo, die nur über die Forgejo-API arbeitet und nichts selbst speichert
(TanStack Start mit SSR auf Bun, React, TanStack Query und Router, Tailwind).

Die Regeln stehen einmal, in [`docs/mitwirken.md`](docs/mitwirken.md) (Beitragen) und
[`docs/entwicklung.md`](docs/entwicklung.md) (Bauen), auf Deutsch, für Menschen und Agenten. Wie die Teile
zusammenspielen, steht in [`ARCHITECTURE.md`](ARCHITECTURE.md), was als Nächstes kommt in [`ROADMAP.md`](ROADMAP.md).
Diese Datei sagt, wo was steht und was nie passieren darf. Vor dem Start die Abschnitte lesen, die die Änderung
berühren.

## Skills

Die Schritte für wiederkehrende Aufgaben stehen in [`.agents/skills`](.agents/skills); jeder Agent folgt denselben
Dateien. Aus der Werkbank (gleich in allen Projekten, Änderungen dort): `beitrag` (Branch, Commits, Pull Request
als Entwurf, dann Selbstprüfung und Review), `beitrag-pruefen` (gewollt, Quellen, einfachste Lösung, Regeln),
`tdd-review` (unabhängiges Review, ein Befund braucht einen fehlschlagenden Test), `doku-pruefen` (Review des
Markdowns), `design-pruefen` (Oberfläche gegen `DESIGN.md`, Screenshots und Barrierefreiheit prüfen), `fork-pushen`
(Push auf den Fork einer anderen Person), `prs-abarbeiten` (alle offenen Pull Requests, vom einfachsten Merge an),
`issue-schreiben`, `board-pflegen` (das Board auf GitHub), `release`, `fehler-eingrenzen` (Ursache eines Fehlers über
eine rote Prüfung finden) und `vorhaben-klaeren` (einen Plan vor dem Bauen mit der Person durchfragen),
`sicherheit-pruefen` (Lücken mit Angriffstest belegen, parallel zu `tdd-review` oder als Audit),
`funde-sichten` (ob aus einem Nebenfund ein Issue wird).
Aus diesem Projekt: `checks` (alle Prüfungen, auch E2E gegen Forgejo im Container).

## Nie

- Auf `main` pushen (Ausnahme: Reparatur eines roten `main` durch oder auf Anweisung des Maintainers), Commits von
  Beitragenden umschreiben, mergen (nur Maintainer oder Collaborator mit dessen Zustimmung), eigenen Code reviewen.
- Einen Test überspringen, abschwächen oder löschen, um grün zu werden; einen übersprungenen Test als bestanden melden.
- Issues und Pull Requests ohne Auftrag anlegen oder kommentieren.
- Eine Abhängigkeit hinzufügen, ohne zuerst eigenen Code zu versuchen und den Grund je Paket unter
  „## Neue Abhängigkeiten“ im Pull Request zu nennen.
- Prozesse der Nutzerin oder des Nutzers stoppen; `sudo` umgehen.
- Projekt: Den Browser direkt mit Forgejo sprechen lassen, außer zur Anmeldung auf dessen Seite (Daten nur über
  Server-Funktionen, Dateien und Avatare über Verzweigt); HTML aus Forgejo oder einem Repo ungesäubert ausgeben; die
  CSP lockern oder Inline-Skripte ohne Nonce einbauen; ein Token in den Browser geben; die Forgejo-API in Tests mocken.

## Bei jeder Änderung

- Jede berührte Datei sauberer hinterlassen, ohne das Verhalten zu ändern, und unter „Aufgeräumt“ nennen.
- Tests für das, was sich ändert; ein Bugfix beginnt mit einem fehlschlagenden Test.
- Doku in `docs/`, `ARCHITECTURE.md` oder `ROADMAP.md` im selben Pull Request, kurz und für Menschen.
- Issues mit `Umgesetzt #…` oder `Refs #…`, nie `Closes`/`Fixes`.
- Prüfungen grün vor jedem Push (Skill `checks`), übersprungene Tests nennen; danach die CI prüfen.
- Die Beschreibung des Pull Requests wird die Squash-Nachricht: bei jedem Push nachziehen, der etwas daran ändert.
- Vor dem Merge ein unabhängiges Review durch einen eigenen Agenten: `tdd-review` für Code, `doku-pruefen` für Markdown.

## Arbeitsweise

- Deutsch für Kommentare, Commits, Pull Requests und die Doku für Mitwirkende; Bezeichner englisch. Die Oberfläche
  in Englisch und Deutsch (Paraglide), das README und die Doku-Website für Nutzerinnen und Nutzer auf Englisch.
- Funktional, keine Klassen; eine Datei über ~400 Zeilen und eine Funktion über ~80 werden geteilt.
- Fremde, nicht committete Änderungen gehören jemand anderem (oft einem anderen Agenten): beim eigenen Umfang bleiben.
- Quellen nennen, wo sie ein Detail entscheiden; GitHub-Quellen flach in ein temporäres Verzeichnis klonen.
- Projekt: Bun, TypeScript strict, Biome. Texte der Oberfläche in `messages/en.json` und `messages/de.json`
  (Paraglide), beide im selben Pull Request. Jede neue Seite kommt in die axe-Prüfung (Skill `checks`). Die
  Forgejo-Version steht nur in `e2e/forgejo-version.ts`; der API-Client wird mit `bun run api:generate` erzeugt, nie
  von Hand geändert.
