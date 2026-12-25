# Architektur

## Ziel

Verzweigt ist eine Oberfläche für [Forgejo](https://forgejo.org), die schöner und schneller ist als die eingebaute
und als GitHub. Forgejo bleibt das Backend für Git, Benutzer, Rechte, Issues und Pull Requests. Verzweigt speichert
selbst nichts: Es arbeitet nur über die Forgejo-API und läuft vor jeder Forgejo-Instanz, nicht nur vor einer
bestimmten.

## Stack

Nach [`tech-stack.md`](https://github.com/firsttris/workflows/blob/main/tech-stack.md); Abweichungen stehen mit
Grund in [`CLAUDE.md`](CLAUDE.md).

| Bereich | Wahl |
| --- | --- |
| UI | React 19, TanStack Start (SSR) |
| Routen | TanStack Router, dateibasiert unter `src/routes/`, typisierte Links und Parameter |
| Serverdaten | TanStack Query: Caching, Prefetch beim Hover, Hydration der SSR-Daten |
| Lange Listen | TanStack Virtual (Ordner, Commit-Listen, Diffs) |
| Komponenten | shadcn/ui-Stil: eigene Komponenten in `src/components/ui/` auf Radix, Varianten mit `class-variance-authority`, Tailwind CSS 4, `lucide-react` |
| Grenzen | Zod für Konfiguration, Eingaben und die Antworten, die Verzweigt weiterverarbeitet; Suchparameter mit eigenen Funktionen (`src/lib/search-params.ts`), damit Zod nicht mit jeder Seite lädt |
| Sprachen | Paraglide JS, Deutsch und Englisch, Texte in `messages/{de,en}.json` |
| Werkzeuge | Bun, Vite, Biome, TypeScript strict, Vitest, Playwright mit `@axe-core/playwright` |

## Aufbau

```text
Browser ──HTML, JSON──▶ Verzweigt (TanStack Start, Bun) ──REST──▶ Forgejo /api/v1
                          │  Server-Funktionen
                          │  Shiki, Markdown-Sanitizer
                          └─ keine Datenbank
```

- **Der Browser spricht nie direkt mit Forgejo**, nur zur Anmeldung auf der Seite von Forgejo. Alle Daten holen Server-Funktionen (`src/server/`). Kein CORS,
  Tokens bleiben auf dem Server, und die Antworten lassen sich vor dem Ausliefern verkleinern.
- **Keine eigene Datenbank.** Konfiguration nur über Umgebungsvariablen, beim ersten Zugriff mit Zod geprüft
  (`src/server/config.ts`):

  | Variable | Pflicht | Bedeutung |
  | --- | --- | --- |
  | `FORGEJO_URL` | ja | Basis-URL der Forgejo-Instanz, etwa `https://codeberg.org` |
  | `PUBLIC_URL` | für die Anmeldung | Öffentliche URL von Verzweigt: Redirect-URI, `Secure` am Cookie, Prüfung von `Origin` |
  | `SESSION_SECRET` | für die Anmeldung | Mindestens 32 Zeichen; Schlüssel für das verschlüsselte Sitzungs-Cookie |
  | `FORGEJO_RENDER_TOKEN` | nein | Token nur mit `read:misc` für `POST /markdown`; ohne rendert Verzweigt selbst (marked). Nie im Browser |
  | `THEME` | nein | `neutral` (Standard und bisher einziges Theme) |
  | `FORGEJO_OAUTH_CLIENT_ID`, `FORGEJO_OAUTH_CLIENT_SECRET` | für die Anmeldung | OAuth2-Anwendung in Forgejo; fehlt eine der vier Variablen, bleibt Verzweigt anonym (`loginConfig`) |

### API-Client

Generiert, nicht von Hand. `bun run api:generate` (`scripts/api-generate.ts`) lädt die Swagger-2.0-Vorlage
`templates/swagger/v1_json.tmpl` der Version aus `e2e/forgejo-version.ts` von Codeberg, wandelt sie mit
`swagger2openapi` nach OpenAPI 3 und erzeugt mit `openapi-typescript` die Typen in `src/server/forgejo/schema.gen.ts`.
Die erzeugten Typen sind eingecheckt. Aufgerufen wird mit `openapi-fetch` (`src/server/forgejo/client.ts`), sodass
Pfade, Parameter und Antworten typisiert sind. Dieselbe Version startet die E2E-Tests als Container.

### Rendering

- **Markdown** (READMEs, Release-Notizen, Issues und Kommentare) rendert Forgejo selbst über `POST /markdown` mit
  Repo-Kontext (`context: owner/repo`), damit es aussieht wie in Forgejo. Dateien und die Texte in
  Issue-Formularen gehen mit `mode: gfm`, alles andere mit `mode: comment`: Einfache Zeilenumbrüche bleiben dann
  stehen, und `#3` und `!3` werden Links. Das Repo dazu ergänzt Verzweigt, weil die API es nicht kennt. Aus demselben
  Grund verlinkt sie reine Commit-Nummern im Text nicht, und `#3` zeigt auch bei einem externen Issue-Tracker auf
  Verzweigt. Links auf Issues, Pull Requests und einzelne Kommentare bleiben in Verzweigt; die Karten der Timeline
  tragen dafür denselben Anker wie in Forgejo (`#issuecomment-…`, `src/lib/comments.ts`).
  Verzweigt säubert das HTML mit `sanitize-html` und einer festen Liste von Tags und Attributen, bevor es ausgeliefert wird, und schreibt relative Links und Bilder auf die Rohdateien um, auch in rohem
  HTML. Forgejo (Version in `e2e/forgejo-version.ts`) verlangt für `/markdown` ein Token (`read:misc`); ohne
  `FORGEJO_RENDER_TOKEN` rendert Forgejo mit dem Token der angemeldeten Person, für anonyme Besucher dann `marked`
  auf dem Server, mit demselben Sanitizer. Hinweise (`> [!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`,
  `[!CAUTION]`) baut Verzweigt dann wie Forgejo mit den Klassen `attention-*`, ohne dessen Icon (SVG fällt beim
  Säubern ohnehin weg); die ältere Form `> **Note**` erkennt nur Forgejo.
- **Syntax-Highlighting** mit Shiki auf dem Server, Themes für hell und dunkel als CSS-Variablen. Im Browser-Bundle
  steckt nichts davon; der Browser bekommt fertiges HTML. Binärdateien und Dateien über einer Grenze (512 KB oder
  10.000 Zeilen) werden nicht hervorgehoben, sondern als Download angeboten. Shiki behält jede geladene Sprache,
  alle zusammen brauchen über 500 MB; ab 25 beginnt deshalb ein neuer Highlighter, und nur zwei
  Dateien färben zugleich (`src/server/highlighter.ts`). Wer dabei länger als seine Frist wartet, bleibt einfarbig.
- **Diffs** zeigt `@git-diff-view/react` (Split und Unified). Die Syntaxfarben rechnet Shiki auf dem Server
  (`src/server/diff-colors.ts`): Steht der Diff, fragt die Seite sie mit `getDiffColors` ab, je Zeile nur Längen und
  Farben, die `patchHighlighter` der Bibliothek als Highlighter unterschiebt. Nachgeladene Dateien bringen ihre mit.
  Einfarbig bleibt, was über 4.000 Zeilen je Diff oder 256 KB je Datei hinausgeht, jede Zeile über
  1.000 Zeichen und was in 3 Sekunden nicht fertig wird (bei manchen Grammatiken wächst die Zeit mit dem Quadrat der
  Zeilenlänge; gerechnet wird in Stücken, damit andere Anfragen drankommen). Die Farben tragen den Abdruck des
  Patches: Nach einem Push dazwischen passen sie nicht mehr und bleiben weg. Ein Abschnitt, der mitten in einem
  Kommentar beginnt, kann falsche Farben haben, weil der Patch den Anfang nicht enthält. Die Dateiliste ist virtualisiert ab 20 Dateien. Daneben steht der
  Baum der Dateien (`DiffLayout`, `DiffTree`, Zeilen aus `src/lib/diff-tree.ts`), selbst virtualisiert; ein Klick
  klappt die Datei auf und springt Bild für Bild hin, bis die gemessenen Höhen stehen (`useJump`). An Pull Requests lässt
  sich jede Datei als angesehen markieren; die API von Forgejo kennt das nicht, deshalb merkt es sich der Browser
  (`localStorage`, `src/lib/viewed-files.ts`) mit einem Abdruck des Patches vom Server (`patchDigest`). Passt der nach
  einem Push nicht mehr, gilt die Datei wieder als offen. Für große Diffs
  (`src/server/diff.ts`, `src/lib/patch.ts`):
  - Bis 8 MB liest der Server den ganzen `.diff` und zerlegt ihn. Schwere Dateien, also erzeugte und solche mit mehr
    als 400 geänderten Zeilen, gehen nur mit Name und Zahlen an den Browser und sind eingeklappt; ihr Patch kommt beim
    Aufklappen über `getFilePatch`, das den `.diff` erneut liest und nach der Datei aufhört. Eingeklappt ist außerdem
    alles ab der elften Datei, wenn es mehr als 20 sind.
  - Über 8 MB kommt nur die Liste der Dateien: beim Pull Request aus `GET …/pulls/{index}/files` (höchstens 1.000
    Dateien, die Zahlen aus dem Pull Request), beim Commit aus `GET …/git/commits/{sha}?files=true` (ohne Zeilen je
    Datei). Jede Datei lädt einzeln beim Aufklappen, bis 8 MB je Datei.
  - Eine aufgeklappte Datei zeichnet die ersten 1.000 Zeilen, „Weitere Zeilen anzeigen“ je 1.000 mehr;
    `@git-diff-view/react` 0.1.8 virtualisiert die Zeilen nicht selbst. Der Abschnitt, in dem geschnitten wird, bekommt
    einen Kopf mit den Zahlen der gezeigten Zeilen (`patchHead`).
  - Erzeugt ist eine Datei wie in Forgejo (`GetDiffFull` in `services/gitdiff/gitdiff.go`): `linguist-generated` aus
    der `.gitattributes`, sonst die Namen aus go-enry (Lockfiles wie `package-lock.json`, `Cargo.lock`,
    `pnpm-lock.yaml`, `node_modules/`; `src/lib/generated.ts`). Verzweigt liest nur die `.gitattributes` im
    Wurzelverzeichnis am Kopf, Forgejo fragt `git check-attr` und kennt auch die in Unterordnern.

### Login

OAuth2 mit Forgejo als Provider (`src/server/auth/`), mit PKCE (S256):

1. `GET /auth/login?redirect=…` legt `state` und `code_verifier` in ein kurzlebiges, verschlüsseltes Cookie
   (`verzweigt_oauth`, 10 Minuten; über HTTPS wie das Sitzungs-Cookie mit dem Präfix `__Host-`) und leitet zu `/login/oauth/authorize` von Forgejo.
2. `GET /auth/callback` prüft `state`, tauscht den Code gegen Tokens, holt `/user` und setzt das Sitzungs-Cookie
   `verzweigt_session`; die Rückleitung erlaubt nur Pfade von Verzweigt (`safeRedirect`).
3. `POST /auth/logout` löscht es.

Das Cookie enthält Access- und Refresh-Token und die Person, verschlüsselt mit AES-256-GCM (Schlüssel per HKDF aus
`SESSION_SECRET`, je Zweck ein eigener; `seal.ts`), `httpOnly`, `SameSite=Lax`, `Secure` bei HTTPS. `currentSession()`
entschlüsselt es einmal je Anfrage; der Client hängt das Token an jeden Aufruf (`authHeaders` in
`src/server/forgejo/client.ts`). Das Access-Token gilt bei Forgejo eine Stunde; eine Minute vor Ablauf erneuert
`loadSession` es mit dem Refresh-Token. Forgejo macht ein Refresh-Token nach Gebrauch ungültig
(`InvalidateRefreshTokens`), deshalb teilen sich gleichzeitige Anfragen derselben Sitzung eine Erneuerung
(`refreshOnce`). Lehnt Forgejo das Refresh-Token ab, ist die Sitzung vorbei; ist Forgejo nicht erreichbar, bleibt das
Cookie, und die Anfrage läuft anonym. Ohne Sitzung ruft Verzweigt die API anonym wie in Phase 1.

Forgejo führt je Person und App einen Grant mit Zähler (`routers/web/auth/oauth.go`, `newAccessTokenResponse` und
`handleRefreshToken`): Jede Anmeldung und jede Erneuerung macht die Refresh-Tokens aller anderen Sitzungen derselben
Person ungültig. Wer sich auf einem zweiten Gerät anmeldet, ist deshalb auf dem ersten spätestens nach einer Stunde
abgemeldet, solange `[oauth2] INVALIDATE_REFRESH_TOKENS` in Forgejo auf `true` (Standard) steht.

Schreibende Anfragen (Server-Funktionen mit POST, Abmelden) nimmt `src/server.ts` nur von den eigenen Seiten an
(`isForeignWrite`: `Sec-Fetch-Site`, sonst `Origin` gegen `PUBLIC_URL`). Rohdateien gehen angemeldet mit
`Cache-Control: private` und `Vary: Cookie` hinaus.

### Adressen aus Forgejo

Wer in einer Adresse nur den Host tauscht, soll ankommen: `/src/branch/main/…` leitet auf `/blob` um
(`src/routes/$owner/$repo/src.$.tsx`), das für Ordner auf `/tree` weiterleitet. In `/commits/branch/…` und
`/raw/branch/…` überspringt `resolveSplat` die Art des Refs, wenn es keinen Ref dieses Namens gibt.

### Auswahl von Branch und Tag

Forgejo kann Branches und Tags nicht nach dem Namen suchen. `loadRefNames` (`src/server/ref-list.ts`) lädt deshalb
alle Seiten, je höchstens 1000 Namen, und die Auswahl filtert im Browser. Fehlen welche, steht es unter der Liste.

### Listen von Issues und Pull Requests

Filter und Sortierung stehen in der URL (`src/lib/issue-search.ts`) und gehen an `GET …/issues`
(`resolveIssueQuery` in `src/server/issue-list.ts`). Einen unbekannten Meilenstein übergeht Forgejo, auf eine
unbekannte Person antwortet es mit 404; in beiden Fällen bleibt die Liste leer. Ist nach einer Person gefiltert,
kostet das eine zusätzliche Anfrage. Vorschläge für Namen kommen aus `GET …/assignees`, das die Anmeldung verlangt.
Die Menüs für Label und Meilenstein (`IssueFilterMenus`) laden beim Öffnen die Labels von Repo und Organisation und je
bis zu 50 offene und geschlossene Meilensteine. Nach einem Label mit Komma
oder mit demselben Namen an Repo und Organisation kann Forgejo nicht richtig filtern, das Menü sperrt es.

### Reaktionen und Kommentare

Issues und Pull Requests teilen sich die Timeline (`IssueTimeline`, `CommentCard`). Unter dem Text und jedem
Kommentar stehen die Reaktionen (`useReactions` in `src/components/issue/use-reactions.tsx`, `src/server/reactions.ts`):

- **Laden:** Weder die Timeline noch die Kommentarliste enthalten Reaktionen; die API liefert sie je Issue und je
  Kommentar (`routers/api/v1/repo/issue_reaction.go`). Die Seite lädt sie nach dem Text in einer eigenen Abfrage
  (`getReactions`): `GET /settings/ui` für die erlaubten Arten (`allowed_reactions`, `[ui] REACTIONS` der Instanz),
  einmal `…/issues/{index}/reactions` (ohne `page` alle) und `…/issues/comments/{id}/reactions` für die letzten 50
  Kommentare, höchstens acht gleichzeitig. Ältere Kommentare zeigen keine Leiste, Zeilenkommentare auch nicht.
- **Umschalten** (`toggleReaction`): `POST` oder `DELETE` mit `content`; danach lädt nur die Abfrage der Reaktionen
  neu. Reagieren bietet die Seite an, wer kommentieren darf (im gesperrten Issue mit Schreibrecht,
  `reqIssueUnlockedOrCanWrite`, im archivierten Repo nicht); ohne Anmeldung nur die Anzeige, wer reagiert hat im
  `title`.
- **Löschen** von Kommentaren (`deleteComment`): `DELETE …/issues/comments/{id}` für Autorin oder Schreibrecht.
  Zeilenkommentare lässt dieser Aufruf stehen und antwortet trotzdem mit 204 (`deleteIssueComment` prüft den Typ,
  `routers/api/v1/repo/issue_comment.go`); sie löscht `deleteReviewComment` über
  `DELETE …/pulls/{index}/reviews/{id}/comments/{comment}`.

### Labels und Meilensteine

- **Labels** verwaltet eine Komponente (`src/components/labels/`) für Repo (`/{owner}/{repo}/labels`) und Organisation
  (`/org/{org}/settings/labels`, nur Owner); Server-Funktionen in `src/server/fns/labels.ts`, die Pfade unterscheidet
  `labelsBase`. Bearbeiten schickt immer alle Felder: Fehlt `is_archived`, holt Forgejo das Label aus dem Archiv.
- **Auswahl am Issue:** Labels des Repos und seiner Organisation, archivierte nur, solange sie am Issue sind
  (`pickableLabels`).
- **Zahl der offenen Issues je Label:** Am Label nennt die API keine. `loadLabelCounts` liest nach dem Laden der Seite
  die offenen Issues und zählt; bei mehr als 500 offenen entfällt die Zahl.
- **Rechte:** Die Knöpfe zeigt das Schreibrecht am Repo (`canPush`), Forgejo prüft das auf Issues und Pull Requests.
  Die API nennt nur `admin`, `push` und `pull`; wer in einer Organisation nur Issues schreiben darf, sieht die Knöpfe
  nicht, wer nur Code schreiben darf, bekommt eine Meldung.
- **Meilensteine** (`src/components/milestones/`, `src/server/fns/milestones.ts`): Eine Fälligkeit entfernt nur der
  31.12.9999, ein leeres `due_on` übergeht die API. Eine unveränderte Fälligkeit geht nicht mit.
- Danach laden auch Listen und Seiten der Issues und Pull Requests neu (`issueKeys`), sie zeigen Namen und Farben.

### Zuständige und Frist

- **Zuständige:** `PATCH …/issues/{index}` mit `assignees` ersetzt alle. Zur Auswahl steht, wen `GET …/assignees`
  nennt; eine Person ohne Zugriff beantwortet Forgejo mit 500. `setAssignee` ändert eine Person am frisch gelesenen
  Stand, damit keine Zuweisung von jemand anderem verloren geht.
- **Frist** (`src/lib/due-date.ts`): Das Forgejo-UI speichert das Ende des Tages in der Zeitzone des Servers. Forgejo
  setzt jede Frist aus der API auf 23:59:59 UTC dieses Tages und nennt in der Timeline den Tag in der Zeitzone des
  Servers, in Berlin also den nächsten; die Timeline von Verzweigt zeigt ihn deshalb nicht. Entfernen geht nur mit
  `unset_due_date`.

### Sperren und Anpinnen

- **Sperren** (`setIssueLock` in `src/server/fns/issue-state.ts`, Schreibrecht, auch an Pull Requests): Die API
  verlangt einen Grund. Verzweigt bietet die vier aus Forgejo an und übersetzt sie nur in der Anzeige.
- **Anpinnen** (`setIssuePin`, Adminrecht am Repo, nur Issues): Über der Grenze antwortet Forgejo mit 500; Verzweigt
  fragt deshalb vorher `GET …/new_pin_allowed`. Die Liste zeigt angepinnte Issues oben, solange niemand filtert.

### Abhängigkeiten

- **Laden** (`src/server/dependencies.ts`): mit der Seite `GET …/dependencies` („blockiert von“) und `GET …/blocks`,
  je höchstens 50. Nutzt das Repo keine Abhängigkeiten, antwortet Forgejo mit 404 und der Abschnitt fehlt. Blocker in
  Repos ohne Leserecht kommen mit Nummer 0 und ohne Repo, die Seite nennt nur ihre Zahl; in `blocks` fehlen sie ganz.
- **Ändern** (`setDependency`): immer über `…/dependencies`, für „blockiert“ mit vertauschten Seiten. Forgejo verlangt
  Schreibrecht im Repo des blockierten Issues und antwortet sonst mit 404. Doppelte und gegenseitige Abhängigkeiten
  beantwortet es mit 500, sich selbst nimmt es an; beides prüft Verzweigt vorher. Adressen gelten nur von Verzweigt und
  der eigenen Instanz (`src/lib/issue-ref.ts`).
- **Schließen** lehnt Forgejo mit 412 ab, solange ein blockierendes Issue offen ist (`open_dependencies`); derselbe
  Status mit anderer Meldung kommt bei gemergten Pull Requests. Mergen lehnt es mit 405 ohne Grund ab, deshalb nennt
  das Merge-Feld offene Blocker vorher und bei solchen ohne Leserecht, dass es scheitern kann.

### Dateien bearbeiten

- **Seiten** `/edit/<branch>/<pfad>`, `/new/<branch>/<ordner>` und `/delete/<branch>/<pfad>`, nur mit Schreibrecht und
  auf Branches. Je Speichern ein Commit über `…/contents/{filepath}` (`src/server/fns/file-edit.ts`), direkt oder mit
  `new_branch`; danach geht es zum Vergleich mit dem Formular für den Pull Request.
- **Konflikte**: Beim Ändern vergleicht Forgejo die `sha` (409), beim Löschen übergeht es sie. Verzweigt fragt deshalb
  vor beidem nach dem Stand der Datei (`fileStillAt`); zwischen Frage und Löschen bleibt ein kurzer Moment.
  Gelesen wird über den Kopf-Commit des Branches: Heißt ein Tag gleich, nähme Forgejo bei `?ref=` den Tag.
- **Pfade** der geöffneten Datei gehen unverändert zurück; nur neu eingetippte räumt `filePath` auf,
  ohne die Ordner darin zu ändern. ` a.txt` und
  `a.txt` sind für Git zwei Dateien.
- **Unverändert zurückschreiben**: Ein Textfeld kennt nur `\n`. Verzweigt merkt sich CRLF und stellt es wieder her;
  gemischte Zeilenenden, andere Kodierungen als UTF-8, Git LFS und mehr als 512 KB lassen sich nicht bearbeiten
  (`toEditable` in `src/server/file-edit.ts`).

### Vorschläge im Editor

Nach `@` und `#` schlägt der Editor Personen und Issues vor (`src/components/use-mentions.ts`). `mentionAt`
(`src/lib/mention-token.ts`) entscheidet, ob der Cursor in so einem Wort steht; in Code und mitten im Wort nicht. Gefragt
wird 200 ms nach dem letzten Tastendruck: Personen sind zuerst, wer im Repo schreiben darf, dann die Benutzersuche; für
Issues sucht Forgejo in Titel, Text und Nummer. Der Fokus bleibt im Textfeld, die Auswahl nennt
`aria-activedescendant`. Enter setzt nur ein, was zum jetzigen Text gehört, und ersetzt keinen ausgeschriebenen Namen und
keine Nummer. Wo die Liste steht, misst ein unsichtbares Element (`caret-position.ts`); als `popover` liegt sie über
allem, auch über dem Rand eines Dialogs, und öffnet nach oben, wenn unten kein Platz ist.

### Anhänge an Issues und Kommentaren

- **Laden** `/attachments/{uuid}` (`src/server/attachments.ts`): Links im Text zeigen in Forgejo auf
  `/attachments/{uuid}` oder `/{owner}/{repo}/attachments/{uuid}`; `rewriteForgejoLink` schreibt beide um. Verzweigt
  holt die Datei mit dem Token der Person, ohne Leserecht antwortet Forgejo mit 404. Bilder gehen mit ihrem Typ
  hinaus, alles andere als Download, immer mit `RAW_CSP` und `nosniff`.
- **Hochladen** `POST /$owner/$repo/issues/{number}/upload?name=…`, wie bei Releases gestreamt an
  `POST …/issues/{index}/assets`. Der Editor nimmt Dateien aus der Auswahl, der Zwischenablage und vom Ziehen und
  setzt ihr Markdown in den Text (`src/components/use-attachments.ts`). Forgejo erlaubt es der Autorin des Issues und
  mit Schreibrecht; alle anderen dürften nur an einen Kommentar anhängen, den es dafür schon geben muss. Dateien
  hängen deshalb immer am Issue, auch wenn ein Kommentar sie zeigt. Beim Anlegen eines Issues gibt es noch keins.

### Vorlagen für Issues

- **Laden** (`src/server/issue-templates.ts`): `GET …/issue_templates` liest sie aus dem Standard-Branch und lässt
  ungültige weg, `GET …/issue_config` nennt Links nach außen und ob es ohne Vorlage geht. Gibt es etwas auszuwählen,
  zeigt `/issues/new` zuerst die Auswahl; `?template=` ist der Pfad wie in Forgejo, `blank` heißt ohne Vorlage.
- **Formulare**: Die API kennt nur den fertigen Text. Das Markdown baut deshalb `toMarkdown`
  (`src/lib/issue-templates.ts`) genau so, wie es Forgejos Web-UI macht. Pflichtfelder prüft Forgejo nur im Browser,
  Verzweigt auch (`fieldProblem`).
- **Labels** der Vorlage gehen immer mit, ohne Recht übergeht die API sie. Zeigen kann sie das Formular nur mit
  Schreibrecht: Ein Recht nur auf Issues, etwa aus einem Team, nennt die API nicht.
- Eine einzelne Standardvorlage (`.forgejo/issue_template.md` ohne Ordner) liefert die API nicht.

### Forks

- **Liste** (`/$owner/$repo/forks`, `listForks` in `src/server/fns/forks.ts`): `GET …/forks`, seitenweise; Forgejo
  zeigt nur Forks, die die Person sehen darf, die Zahl im Kopf (`forks_count`) zählt alle.
- **Anlegen** (`createFork`): Zur Auswahl stehen der eigene Account und die Organisationen, in denen die Person Repos
  anlegen darf (`loadForkTargets` in `src/server/forks.ts`: die ersten 50 aus `GET /user/orgs`, je Organisation
  `can_create_repository` aus `GET /users/{username}/orgs/{org}/permissions`), ohne den Besitzer der Quelle. Anders
  als im Forgejo-UI stehen auch Accounts dabei, die schon einen Fork haben; das meldet erst das Anlegen. Forgejo klont,
  bevor es antwortet, und verwirft den Fork, wenn die Anfrage abbricht; der Aufruf darf deshalb zwei Minuten dauern
  statt 15 Sekunden.
- **Umbenannte Repos:** Unter dem alten Namen leitet Forgejo weiter, und aus dem `POST` würde ein `GET`, das gelingt.
  Anlegen und Synchronisieren folgen deshalb keiner Weiterleitung (`postOnce`).
- **Synchronisieren** (`syncFork`, nur der Standard-Branch): Der Hinweis über der Dateiliste (`ForkSyncNotice`)
  erscheint mit Schreibrecht am Fork. `loadForkSync` unterscheidet hinter der Quelle, hinter der Quelle und geschützt
  (`user_can_push` des Branches), eigene Commits, während welche der Quelle fehlen, und aktuell
  ([Grenzen der API](ROADMAP.md#grenzen-der-api)). Eine Ablehnung bleibt stehen, auch wenn das Schreibrecht
  inzwischen weg ist.

### Pull Requests

- **Liste** (`listPulls` in `src/server/fns/pulls.ts`, Laden in `src/server/pull-list.ts`): `GET …/pulls` liefert
  `mergeable`, `draft`, `head.sha` und die Größe, kennt aber keine Textsuche und Labels und Meilensteine nur als ID.
  Mit Suche, Label oder Meilenstein sucht deshalb die Issue-Liste, und je Treffer kommt `GET …/pulls/{index}`. Die
  Zeilen stehen damit sofort da. Prüfungen und Reviews holt die Seite danach in einer Anfrage (`listPullSignals`,
  `usePullSignals`; bis dahin Platzhalter, bei einem Fehler ein Hinweis mit „Erneut versuchen“): je offener Zeile
  parallel der kombinierte Status des Kopf-Commits und die Reviews, dazu je Ziel-Branch `GET …/branches/{branch}`
  für die Pflicht-Zustimmungen (`required_approvals`, für alle mit Leserecht) und angemeldet einmal die Teams der
  Person, wenn eine Zeile ein Team anfragt.
  Für „wartet auf mich“ zählt das letzte entscheidende Review der Person, nicht `requested_reviewers`
  ([Grenzen der API](ROADMAP.md#grenzen-der-api)). Die Schnellfilter „bereit“, „kaputt“ und „wartet auf mich“
  (Suchparameter `filter`) wirken im Browser auf die geladene Seite; die Entscheidung steht in
  `src/lib/pull-filters.ts`.
- **„Wartet auf dich“** auf dem Dashboard (`getWaiting` in `src/server/fns/dashboard.ts`) nutzt dieselbe Suche: fünf
  angeforderte Reviews, unter den zehn zuletzt geänderten eigenen Pull Requests die mit roten Prüfungen oder Konflikt
  und fünf zugewiesene Issues. Die Seite lädt es nach, die Aktivität wartet nicht darauf.
- **Inbox** (`/pulls`, `listInbox` in `src/server/fns/inbox.ts`, Laden in `src/server/inbox.ts`): offene Pull
  Requests aller Repos aus `GET /repos/issues/search` mit `type=pulls`, je Gruppe `review_requested`, `created` oder
  ohne Schalter, optional `owner` (`SearchIssues` in `routers/api/v1/repo/issue.go`; einen unbekannten Besitzer
  beantwortet Forgejo mit 400, deshalb klärt nach einem Fehler `GET /users/{username}`, ob es ihn gibt). Die Suche
  liefert Issues ohne `mergeable` und Kopf-Commit, je Treffer kommt deshalb `GET …/pulls/{index}`, dann wie in der
  Liste Status und Reviews (drei Abfragen je Zeile bei 25 Zeilen), je Repo und Ziel-Branch die Pflicht-Zustimmungen
  und einmal `GET /user/orgs` für die Auswahl des Besitzers. Zustände und Schnellfilter sind dieselben reinen
  Funktionen (`src/lib/pull-filters.ts`); die Tastatur (`j`/`k`/`Enter`/`o`/`?`) steckt in
  `src/components/use-list-keys.ts` ([Tastenkürzel](#tastenkürzel)). Gemergtes und Geschlossenes fällt heraus, denn Verzweigt
  speichert nichts.
- **Anlegen** (`/$owner/$repo/compare/{base}...{head}`, URL wie in Forgejo, `routers/web/web.go`; Splat wie
  `CompareDiff` in `routers/web/repo/compare.go` zerlegt von `parseBasehead` in `src/lib/compare.ts`): Basis und Kopf
  wählt die Auswahl der Branches (`RefMenu` in `src/components/RefPicker.tsx`), Commits und Dateien kommen aus
  `GET …/compare/{basehead}` (`loadCompare` in `src/server/compare.ts`). Die API liefert dort keinen Patch, nur die
  Dateien je Commit; `netFiles` fasst sie zusammen (angelegt und wieder gelöscht fällt heraus). Den Diff zeigt der
  Pull Request nach dem Anlegen ([Grenzen der API](ROADMAP.md#grenzen-der-api)). Das Formular schickt Titel und
  Beschreibung an `POST …/pulls` (`createPull` in `src/server/fns/compare.ts`); einen schon offenen Pull Request für
  denselben Kopf meldet Forgejo mit 409 und nennt dessen Nummer in der Meldung (`createPullFailure`). Labels,
  Personen und Reviewer setzt man danach in der Seitenleiste; Reviewer kennt `CreatePullRequestOption` nicht. Köpfe
  aus Forks (`owner:branch`) bietet die Seite nicht an: Auswahl, Links auf Dateien und Commits gehören zum Basis-Repo.
  Einstiege: „Neuer Pull Request“ in der Liste und „Vergleichen“ je Branch.
- **Titel und Beschreibung bearbeiten** wie bei Issues (`editIssue`, `PATCH …/issues/{index}`): Forgejo nimmt den
  Aufruf auch für Pull Requests an und prüft dann das Schreibrecht für Pull Requests (`EditIssue` in
  `routers/api/v1/repo/issue.go`, `CanWriteIssuesOrPulls(issue.IsPull)`).
- Die Ansicht holt den Pull Request, seine Reviews mit den Zeilenkommentaren und den kombinierten Status des
  Head-Commits (`src/server/fns/pulls.ts`); die Timeline teilt sie mit den Issues (`src/server/issue-page.ts`).
- **Zeilenkommentare:** `position` der API ist die Zeile in dem Commit, den Forgejo per Blame findet
  (`services/pull/review.go`), nicht am Kopf. Die Zeile kommt deshalb aus der letzten Zeile des `diff_hunk`
  (`hunkEndLine` in `src/lib/diff.ts`). Ein Faden erscheint im Diff, wenn dort an dieser Zeile derselbe Inhalt steht
  (`threadFits` in `src/lib/review-drafts.ts`); sonst zählt der Tab ihn als „passt nicht mehr“, in der Unterhaltung
  bleibt er mit seinem Ausschnitt.
- **Reviews** sammelt der Browser als Entwürfe in `sessionStorage` (je Pull Request, sie überstehen einen Push) und
  schickt sie mit einem `POST /pulls/{index}/reviews` ab; Entwürfe an Zeilen, die es nicht mehr gibt, bleiben zurück
  und lassen sich verwerfen. Scheitert das Absenden, entfernt Verzweigt die Kommentare, die Forgejo bis dahin im
  ausstehenden Review angelegt hat (`src/server/pending-review.ts`); sonst gingen sie beim nächsten Review doppelt
  hinaus. Die ausstehenden Reviews von Forgejo (`PENDING`) nutzt Verzweigt sonst nicht.
- **Zustimmen mit einem Klick** im Kopf des Pull Requests schickt ein Review `APPROVED` ohne Text über dieselbe
  Server-Funktion. Liegen Entwürfe in `sessionStorage`, führt der Klick zu den Dateien und öffnet den Review-Dialog mit
  vorgewählter Zustimmung (`?review=approve`), damit sie mitgehen. Forgejo lehnt nur die Zustimmung zum eigenen Pull
  Request ab; den Knopf gibt es trotzdem nur mit Schreibrecht am offenen Pull Request, denn ohne Freigabeliste im
  Branch-Schutz zählt die Zustimmung nur mit Schreibrecht offiziell (`IsOfficialReviewer` in
  `models/issues/review.go` von Forgejo). Nach der eigenen, nicht veralteten Zustimmung steht dort ihr Stand
  (`quickApproval` in `src/lib/reviews.ts`).
- **Merge** mit den Varianten, die das Repo erlaubt, und `head_commit_id`, damit ein neuer Push nicht unbemerkt
  mitgemergt wird; die Fehlermeldungen von Forgejo werden auf eigene Texte abgebildet (`mergeFailure` in
  `src/server/merge.ts`). Prüft Forgejo den Pull Request gerade („Please try again later“), versucht der Server es
  bis zu sechsmal im Abstand einer Sekunde.
- **Branch nach dem Merge löschen** ist ein Feld desselben Aufrufs (`delete_branch_after_merge`, vorbelegt mit
  `default_delete_branch_after_merge` des Repos), nur für Branches im selben Repo. Forgejo löscht dann selbst, lässt
  den Branch stehen, solange andere offene Pull Requests ihn nutzen, hängt Pull Requests auf diesen Branch um und
  schreibt den Eintrag in die Timeline (`DeleteBranchAfterMerge` in `services/repository/branch.go`); ein eigener
  Knopf nach dem Merge müsste das nachbauen. Scheitert nur das Löschen (403, geschützt), gilt der Merge als gelungen.
- **Reviews anfordern** (`setReviewRequest` in `src/server/fns/review-requests.ts`): `POST` und `DELETE
  …/pulls/{index}/requested_reviewers` mit einer Person; die Auswahl in der Seitenleiste lädt beim Öffnen
  `GET …/reviewers` (ohne die Autorin, die Forgejo ablehnt). Teams nennt diese Liste nicht (`GetReviewers` in
  `routers/api/v1/repo/collaborators.go`), Verzweigt fragt deshalb nur Personen an. Angeboten mit Schreibrecht und der
  Autorin; Forgejo erlaubt es auch Mitarbeitenden mit Leserecht (`CanDoerChangeReviewRequests` in
  `services/issue/assignee.go`) und meldet Ablehnungen als 422 oder 403 (`reviewRequestFailure` in
  `src/server/branches.ts`).
- **Auto-Merge** ist derselbe Aufruf mit `merge_when_checks_succeed`; Forgejo plant ihn (201) und merged selbst,
  sobald die Pflicht-Prüfungen grün sind. Verzweigt bietet ihn wie Forgejo nur an, solange Prüfungen laufen oder
  fehlschlagen. Ob einer geplant ist, steht nur in der Timeline (`scheduledAutoMerge`); Abbrechen ist
  `DELETE …/pulls/{index}/merge` (`cancelAutoMerge` in `src/server/fns/pull-actions.ts`). Verzweigt hat keinen eigenen
  Dienst, der Pull Requests nacheinander aktualisiert und mergt; das tut Forgejo je Pull Request.
- **Branch aktualisieren** (`POST …/pulls/{index}/update`, Merge oder Rebase nach `allow_rebase_update` und
  `default_update_style` des Repos) erscheint, wenn `merge_base` nicht die Spitze des Ziels ist (`isBehind`). Zu
  sehen für Schreibrechte am Repo und die Autorin; ob sie in den Branch pushen darf, prüft Forgejo.
- **Nachladen:** Solange Prüfungen laufen, ein Auto-Merge wartet oder `mergeable` false ist (das heißt auch „prüft
  gerade“), lädt die Seite alle 5 s nach (`pullRefresh` in `src/lib/pull-refresh.ts`, `pullQuery`); die API hat
  keinen Push-Kanal. Ob Forgejo noch prüft oder ein Konflikt besteht, sagt die API nicht; `mergeable: false` allein
  lädt deshalb höchstens eine Minute nach, neu nach jedem Commit im Branch oder im Ziel.

### Zurücknehmen

Die API kennt kein Revert. `revertPull` (`src/server/fns/revert.ts`) nimmt zurück, was der Merge am Ziel geändert hat,
wie `git revert`. Forgejo nennt nur den letzten Commit des Merges und nicht die Variante; `mergedCommits`
(`src/server/merged-commits.ts`) erkennt an Text und Zeit, ob es einer ist (Merge-Commit, Squash) oder mehrere (Rebase,
Fast-forward). Baute der Pull Request auf einem früher gemergten auf, gehören dessen Commits nicht dazu
(`GET …/commits/{sha}/pull`), ebenso wenig, was deutlich vor dem Rebase ans Ziel kam (Zeit des Committers). Der Diff des Pull Requests taugt dafür nicht: Er zählt mit, was am Ziel schon da war, etwa bei
aufeinander aufbauenden Pull Requests. Nur der Inhalt von Binärdateien kommt aus ihm (`withBinaries`).

Jeder Diff wird umgedreht (`src/lib/reverse-patch.ts`) und geht als eigener Commit an `POST …/diffpatch`, auf einen neuen
Branch `revert-<Nummer>` am Ziel; daraus entsteht der Pull Request. Scheitert ein Commit oder ändern alle zusammen
nichts, verschwindet der Branch wieder; verhindert das eine Schutzregel, sagt es die Meldung. Gibt es den Branch schon,
führt Verzweigt zum offenen Pull Request dazu oder nimmt `revert-<Nummer>-2`. Forgejo wendet Patches mit
`--whitespace=fix` an und änderte wiederhergestellte Zeilen mit Leerzeichen am Ende, einsamem CRLF und Ähnlichem still.
Solche Diffs, Submodule, Text ohne UTF-8 und mehr als 20 Commits lehnt Verzweigt vorher ab und verweist auf die Seite des
Commits in Forgejo.

### Neues Repo

`/repo/create` wie in Forgejo (`src/server/new-repo.ts`): `POST /user/repos` für die Person selbst, sonst
`POST /orgs/{org}/repos`. Zur Auswahl stehen nur Organisationen, in denen sie es darf
(`can_create_repository` aus `GET /users/{username}/orgs/{org}/permissions`, je Organisation eine Abfrage). Ohne ersten
Commit legt Forgejo weder Lizenz noch `.gitignore` ab, deshalb hängen beide am README. Die Höchstzahl an Repos meldet die
API beim Anlegen nur als 500 ohne Text; die Meldung nennt sie deshalb als möglichen Grund.

Der Import (`/repo/migrate`, `src/server/import-repo.ts`) nutzt `POST /repos/migrate` mit `service: git`, also nur Code,
Branches und Tags. Forgejo antwortet erst nach dem Klonen. Damit kein Proxy die Anfrage des Browsers abbricht, läuft sie
auf dem Server weiter (`src/server/import-jobs.ts`, im Speicher, je Person); nach acht Sekunden fragt die Seite nur noch
nach dem Stand. Nach einem Neustart oder auf einem zweiten Server ist er unbekannt, dann verweist die Seite auf das Repo.
Zugangsdaten gehen nur durch; die Meldung von git wird ein Grund (`importFailure`), weil sie die Adresse enthält.
Scheitert das Klonen, lässt Forgejo ein leeres Repo stehen. Verzweigt löscht es nicht, es könnte ein anderes treffen.

### Branches

`/$owner/$repo/branches` listet die Branches seitenweise (`GET …/branches`, 50 je Seite) mit letztem Commit,
Standard und Schutz (`protected`). Anlegen (`POST …/branches`) löst den Ausgangspunkt vorher über `findRef` in
`src/server/refs.ts` zu einem Commit auf, denn auf einen unbekannten `old_ref_name` antwortet Forgejo mit 500
(`CreateBranch` in `routers/api/v1/repo/branch.go`). Löschen (`DELETE …/branches/{branch}`) bietet die Seite mit
Schreibrecht an, nicht für den Standard-Branch und geschützte Branches, die Forgejo mit 403 ablehnt; Forgejo schließt
dabei offene Pull Requests von und in diesen Branch (`CloseBranchPulls` in `services/pull/pull.go`). Ablehnungen bildet
`branchFailure` in `src/server/branches.ts` auf eigene Texte ab.

### Releases

`/$owner/$repo/releases` listet die Releases (`GET …/releases`, 10 je Seite); Entwürfe gibt Forgejo nur an, wer auf
Releases schreiben darf (`IncludeDrafts` in `ListReleases`). Mit Schreibrecht (`permissions.push`, wie bei Branches
und Actions; nicht in archivierten oder leeren Repos) gibt es „New release“, je Release „Edit“ und „Delete“
(`src/server/fns/releases.ts`). Anlegen nimmt einen vorhandenen Tag oder legt einen neuen am Ziel an, bei einem
Entwurf erst beim Veröffentlichen (`createTag` in `services/release/release.go`); danach geht es zur Seite
`/releases/{id}/edit`, wo Titel, Notizen und Vorabversion geändert, ein Entwurf veröffentlicht und die Anhänge
verwaltet werden. Löschen lässt den Tag stehen. Ablehnungen bildet `releaseFailure` in `src/server/releases.ts` ab.

Anhänge laufen wie Rohdateien und Artefakte nur über Verzweigt (`src/server/release-assets.ts`,
Gemeinsames in `src/server/attachments.ts`):

- **Laden** `/$owner/$repo/releases/{id}/assets/{asset}`: Die API liefert nur die Angaben (mit Prüfung von Recht und
  Entwurf, `checkReleaseAccess`), die Datei holt Verzweigt mit dem Token aus `/{owner}/{repo}/attachments/{uuid}`
  im Web-UI, das Tokens annimmt (`buildMixedAuthGroup` in `routers/web/web.go`), und reicht sie gestreamt als
  `application/octet-stream` mit `Content-Disposition: attachment`, `RAW_CSP` und `nosniff` weiter. Externe Anhänge
  verlinkt die Seite direkt.
- **Hochladen** `POST /$owner/$repo/releases/{id}/upload?name=…`: Der Browser schickt die Datei als Körper (kein
  Formular). Verzweigt verlangt `Content-Length`, prüft die Grenze und reicht die Datei Stück für Stück als
  `multipart/form-data` an `POST …/releases/{id}/assets` weiter, ohne sie zu puffern; weicht die Länge ab, bricht der
  Strom ab. Die Grenze ist `[attachment] MAX_SIZE` aus `GET /settings/attachment`, dieselbe wie im UI von Forgejo:
  Die API prüft sie bei Anhängen nicht. Fremde Seiten lehnt `isForeignWrite` ab wie jede schreibende Anfrage.

### Actions

- **Läufe** holt `GET /actions/runs` (Filter nach Zustand und Workflow, `src/server/fns/actions.ts`); die Workflows
  für den Filter sind die YAML-Dateien im ersten vorhandenen Ordner von `.forgejo/workflows`, `.gitea/workflows`,
  `.github/workflows` auf dem Standard-Branch, wie Forgejo sie sucht (`ListWorkflows` in
  `modules/actions/workflows.go`). Die URL eines Laufs trägt wie in Forgejo seine Nummer im Repo, nicht die ID der
  API (`/actions/runs/{nummer}`, aufgelöst über `run_number`), der Job seine Stelle im Lauf (`?job=0`).
- **Jobs** kommen ohne Schritte und Zeiten aus der Liste; Verzweigt holt je Job `GET /actions/jobs/{id}` (bis 50)
  und nimmt Beginn und Ende aus den Schritten (`src/server/actions.ts`).
- **Logs** sind Text aus dem Runner und damit aus dem Repo. Verzweigt holt mit `Range` nur das letzte MB
  (`src/server/action-log.ts`), entfernt die Zeitstempel und Steuerzeichen und macht aus den ANSI-Farben Stücke mit
  einem Token (`added`, `deleted`, `warning`, `muted`); der Browser bekommt Zeilen als Daten und setzt sie als Text,
  nie als HTML. Ab 1.000 Zeilen virtualisiert die Liste. Das Log lädt der Browser über eine Server-Funktion nach,
  damit es nicht im HTML der Seite steckt.
- **Laufendes** lädt alle fünf Sekunden nach (`refetchInterval` in `src/queries/index.ts`), Lauf, Liste und Log,
  solange etwas nicht fertig ist; die API hat keinen Push-Kanal. Ist ein Job fertig, lädt die Seite sein Log einmal
  neu, mit zwei weiteren Versuchen: Direkt nach dem Ende antwortet Forgejo kurz mit 500, solange es das Log ablegt.
- **Neu starten und Abbrechen** (`src/server/fns/action-actions.ts`) gehen im Namen der angemeldeten Person; Forgejo
  verlangt Schreibrecht auf Actions (`reqRepoWriter(unit.TypeActions)`). Die API nennt dieses Recht nicht einzeln,
  Verzweigt zeigt die Knöpfe deshalb bei Schreibrecht auf das Repo (`permissions.push`) und bildet Ablehnungen auf
  eigene Texte ab (`actionFailure`).
- **Artefakte** eines Laufs holt `GET /actions/runs/{id}/artifacts` (bis 50) mit der Seite des Laufs. Geladen wird
  über Verzweigt: `/$owner/$repo/actions/artifacts/{id}` (`src/server/artifacts.ts`) nimmt nur eine Zahl als ID, fragt
  mit dem Token der Person nach Name und Ablauf und reicht `…/artifacts/{id}/zip` gestreamt als Anhang `{name}.zip`
  weiter, mit `RAW_CSP` und `nosniff` wie Rohdateien. Abgelaufene zeigt die Seite ohne Link (Forgejo gibt dann 404).
  Löschen (`DELETE …/artifacts/{id}`) markiert das Artefakt nur; den Platz gibt Forgejo später frei.
- **Von Hand starten** (`/$owner/$repo/actions/dispatch`): Die API nennt die Workflows mit `workflow_dispatch` nicht.
  Verzweigt liest wie das UI von Forgejo die Workflow-Dateien des Standard-Branches mit `Bun.YAML` und nimmt `on` als
  Ereignis, Liste oder Abbildung (`WorkflowDispatchConfig` im Runner, `src/server/action-dispatch.ts`). Eingaben der
  Arten `string`, `number`, `boolean` und `choice` werden zu Feldern wie in `templates/repo/actions/dispatch.tmpl`,
  andere zu Textfeldern; Schalter schicken `true` oder `false`. `POST …/workflows/{datei}/dispatches` mit
  `return_run_info` gibt die Nummer des neuen Laufs zurück, die Seite führt dorthin. Forgejo liest die Datei auf dem
  gewählten Branch; dort können die Eingaben andere sein als auf dem Standard-Branch.

### Einstellungen

- **Nur für Admins.** Der Bereich `/$owner/$repo/settings` prüft im Layout (`settings/route.tsx`) die Anmeldung und
  `permissions.admin` des Repos (`canAdmin`); sonst 404 wie in Forgejo (`RequireRepoAdmin`). Die Unterseiten stehen an
  einer Stelle (`SETTINGS_SECTIONS` in `src/components/settings/sections.ts`): Navigation und Reihenfolge. Eine neue Unterseite ist ein Eintrag dort und eine Route daneben.
- **Allgemein** schreibt über `PATCH /repos/{owner}/{repo}`, ein Formular je Abschnitt. Jedes schickt nur die Felder,
  die sich geändert haben (`changedOptions` in `src/lib/repo-settings.ts`): `has_issues: true` ohne `external_tracker`
  schaltete sonst einen externen Tracker auf den eingebauten um (`updateRepoUnits` in `routers/api/v1/repo/repo.go`).
  Angeboten wird nur, was das Repository in der API auch zurückgibt; `allow_manual_merge` und
  `autodetect_manual_merge` fehlen dort und deshalb in Verzweigt. Nach jedem Speichern in den Einstellungen holt die
  Seite Einstellungen und Repo neu von Forgejo, statt den Stand im Browser nachzubauen (`useSettingsAction`).
- **Übertragen** darf nur, wer das Repo besitzt (`reqOwner`): die Person selbst, Owner der Organisation
  (`GET /users/{username}/orgs/{org}/permissions`) oder Administratoren der Instanz. Forgejo überträgt sofort oder
  lässt das Ziel zustimmen (`StartRepositoryTransfer`). Annehmen und Ablehnen zeigt der Repo-Kopf, wenn das Ziel das Repo
  sehen kann; ohne Lesezugriff antwortet die API dem Ziel mit 404 (`RepoAccess` vor `acceptOrRejectRepoTransfer`).
  Die Person, die überträgt, kann über die API nicht zurücknehmen; ablehnen darf nur das Ziel.
- **Zugriff:** Mitarbeitende mit ihrem Recht (je Person `GET /collaborators/{name}/permission`), Teams nur bei
  Organisationen (`/repos/{owner}/{repo}/teams`; ändern dürfen Repo-Admins nur, wenn die Organisation
  `repo_admin_change_team_access` erlaubt), Deploy Keys, Branch-Schutz (`/branch_protections`, der Regelname lässt sich
  nicht ändern) und Tag-Schutz. In den Listen der Regeln bearbeitet Verzweigt Benutzernamen; Teams und die Listen für
  Merge und Zustimmung lässt es beim Speichern unverändert.
- **Webhooks** (`/settings/hooks`, auch für Organisationen, siehe dort): Forgejo und Gitea legt Verzweigt an und
  bearbeitet sie; andere Arten brauchen
  eigene Felder und öffnen Forgejo. Die API kennt kein „alle Ereignisse“ (`ChooseEvents` ist immer gesetzt,
  `routers/api/v1/utils/hook.go`); „alle“ schickt jedes Ereignis einzeln (`eventsToApi` in `src/lib/webhooks.ts`).
  Einen Hook, der im Forgejo-UI alle Ereignisse bekommt, bearbeitet Forgejo: `editHook` setzt `SendEverything` zurück
  und Paket- und Workflow-Ereignisse nicht, er verlöre sie (`webhookEditable`).
  Secret und Art setzt nur das Anlegen; beim Bearbeiten schickt der Server den gespeicherten Authorization-Header mit,
  weil `editHook` ihn sonst löscht. Die Testzustellung (`POST …/hooks/{id}/tests`) meldet nur die Annahme; den Verlauf
  der Zustellungen liefert die API nicht. Die Ebene beschreibt `HookScope` (`src/lib/webhooks.ts`), den Pfad
  `hooksBase` (`src/server/webhooks.ts`); Liste, Formular und Server-Funktionen sind für Repo und Organisation dieselben.
- **Mirrors** (`/settings/mirrors`, im Forgejo-UI auf der allgemeinen Seite): Push-Mirrors anlegen, löschen und alle
  abgleichen (`push_mirrors-sync` wartet, bis alle durch sind); bearbeiten kann die API sie nicht. Bei einem Pull-Mirror
  der Abstand (`mirror_interval` über `PATCH /repos/{owner}/{repo}`) und „Jetzt abgleichen“ (`mirror-sync`, im
  Hintergrund).
- **Ablehnungen** von Forgejo (400, 401, 403, 404, 409, 422, 423) werden über die Meldung auf eigene Gründe abgebildet
  (`settingsFailure` in `src/server/settings.ts`); die rohe Meldung erscheint nie.

### Actions-Einstellungen für Repo, Organisation und Person

- **Drei Ebenen, eine API.** Secrets, Variablen und Runner liegen unter `/repos/{owner}/{repo}/actions`,
  `/orgs/{org}/actions` und `/user/actions` mit denselben Antworten (`addActionsRoutes` in `routers/api/v1/api.go`).
  Verzweigt beschreibt die Ebene als `ActionsScope` (`src/lib/actions-settings.ts`); die Aufrufe
  (`src/server/actions-settings-calls.ts`) setzen den Anfang des Pfads davor und dieselben Komponenten zeigen alle drei.
- **Rechte:** Am Repo verlangt die API den Owner (`reqOwner(unit.TypeActions)`), nicht nur Admin-Rechte; Admins
  bekommen auf `/$owner/$repo/settings/actions` einen Hinweis mit dem Weg ins Forgejo-UI (`isOwner` in den
  Einstellungen). Organisationen nur für Owner und Administratoren der Instanz (`reqOrgOwnership`, siehe
  „Organisationen“). `/user/settings` zeigt nur die eigenen, erreichbar über das Konto-Menü.
- **Rahmen für Phase 6:** `/org/$org/settings` und `/user/settings` folgen den Pfaden von Forgejo und haben eine
  Navigation aus `ORG_SETTINGS_SECTIONS` und `USER_SETTINGS_SECTIONS` (`sections.ts`) im `SettingsFrame`. Den
  Abschnitt einer Seite findet `useCurrentSection` über den längsten passenden Pfad, damit auch Unterseiten (ein Team)
  ihren Eintrag markieren. Die Person beginnt beim Profil (siehe „Eigenes Konto“).
- **Secrets** zeigen nur Namen; derselbe Name ersetzt den Wert. **Runner** registriert `POST …/runners`
  (`RegisterRunner`, seit Forgejo 15 statt des Registrierungstokens): UUID und Token zeigt die Seite einmal als
  Ausschnitt der Konfiguration von forgejo-runner. Die Liste fragt mit `visible=true` und zeigt auch Runner der
  Organisation und Instanz; löschen lassen sich nur eigene. Name, Beschreibung und Labels ändert nur das Forgejo-UI.

### Eigenes Konto

- **Unter `/user`, nur für sich selbst.** Profil (`/user/settings`), E-Mails (`/emails`, in Forgejo unter
  `account`), SSH- und GPG-Schlüssel (`/keys`), OAuth2-Anwendungen (`/applications`) und Blockierte (`/blocked`, in
  Forgejo `blocked_users`) rufen nur `/user/…` der API auf; Forgejo nimmt die Person aus dem Token. Typen und reine
  Funktionen in `src/lib/account.ts`, Übersetzung in `src/server/account.ts`, Aufrufe in `src/server/account-calls.ts`,
  Server-Funktionen in `src/server/fns/account.ts` und `account-keys.ts`.
- **Profil** schickt nur geänderte Felder an `PATCH /user/settings` (`changedFields`). Sprache, Theme und Diff-Ansicht
  dort gelten fürs Forgejo-UI, Verzweigt hat eigene Einstellungen und lässt sie weg. Der **Avatar** geht als Base64 an
  `POST /user/avatar`, im Browser vorher auf Format und 1 MiB geprüft wie im Forgejo-UI (`AvatarForm`, auch für
  Organisationen). Name und Avatar stehen auch in der Sitzung: Nach dem Speichern liest Verzweigt `GET /user` neu und
  ersetzt die Person im Cookie (`replaceViewer` in `src/server/auth/session.ts`).
- **SSH-Schlüssel** zeigt und löscht Verzweigt; neue nimmt die API ab Forgejo 17.0.5 mit keinem Token an, deshalb führt ein
  Link zu Forgejo
  ([Grenzen der API](ROADMAP.md#grenzen-der-api)).
- **GPG-Schlüssel** nimmt Forgejo ohne Signatur nur, wenn eine Adresse bestätigt zum Konto gehört; sonst zeigt das
  Formular das Token aus `GET /user/gpg_key_token` mit dem Befehl zum Signieren (`AddGPGKey` in
  `models/asymkey/gpg_key_add.go`). Ein so zugeordneter Schlüssel ist noch nicht bestätigt; „Bestätigen“ in seiner Zeile
  schickt eine Signatur mit denselben Feldern an `POST /user/gpg_key_verify` (`VerifyUserGPGKey`, nimmt auch das Token
  der vorigen Minute).
- **OAuth2-Anwendungen:** Client-ID und Secret kommen nur in der Antwort auf das Anlegen. Verzweigt reicht sie einmal
  an den Browser, hält das Secret nur im Zustand der Komponente und schreibt es in kein Log und keine Abfrage.
  Bearbeiten fehlt bewusst (siehe ROADMAP, Grenzen der API).
- **Blockieren** über den Namen; die Liste nennt nur IDs, Name und Avatar kommen aus `GET /users/search?uid=`.

### Organisationen

- **Rollen statt nur Owner.** `/org/$org/settings` gibt es für Mitglieder (`orgRoleQuery`: Owner über
  `GET /users/{username}/orgs/{org}/permissions`, Mitglied über `GET /orgs/{org}/members/{username}`, das nur
  Mitgliedern mit 204 antwortet), allen anderen 404. Mitglieder sehen „Mitglieder“ und „Teams“, Owner dazu Profil, Webhooks und Actions
  (`ownerOnly` in `sections.ts`, `requireOrgOwner` in den Routen). Das Profil der Organisation zeigt Ownern
  „Einstellungen“, Mitgliedern „Mitglieder und Teams“. Typen in `src/lib/org.ts`, Übersetzung in `src/server/org.ts`,
  Aufrufe in `src/server/org-calls.ts`, Server-Funktionen in `src/server/fns/org.ts`.
- **Profil** über `PATCH /orgs/{org}` mit den geänderten Feldern (`changedFields`), Avatar über `/orgs/{org}/avatar`.
- **Gefahrenzone** im Profil: umbenennen (`POST /orgs/{org}/rename`, Feld `new_name`) und löschen (`DELETE /orgs/{org}`),
  beides erst nach Eingabe des bisherigen Namens, auch in der Server-Funktion geprüft. Danach wechselt die Seite (neue
  URL, Startseite) und lädt alle Abfragen neu. Einen vergebenen oder verbotenen Namen meldet Forgejo mit 422. Eine
  Organisation mit Repos oder Paketen löscht Forgejo nicht und antwortet mit 500 ohne Text (`DeleteOrganization` in
  `services/org/org.go`, `APIContext.Error`); Verzweigt zählt dann Repos und Pakete und nennt den Grund
  (`orgDeleteFailure` in `src/server/org.ts`).
- **Webhooks** unter `/org/$org/settings/hooks` mit denselben Komponenten wie am Repo (`HookScope`); Ereignisse und
  Branch-Filter sind dieselben (`addHook` in `routers/api/v1/utils/hook.go`). Eine Test-Zustellung hat die API für
  Organisationen nicht (`routers/api/v1/org/hook.go`), der Knopf fehlt dort (`canTestHooks`).
- **Mitglieder** liegen in Forgejo unter `/org/{org}/members`, nicht in den Einstellungen. Ob jemand öffentlich Mitglied ist, sagt nur `/public_members`; die Liste zeigt Administratoren der Instanz
  alle, für sie fragt Verzweigt je Person. Sichtbar schalten kann jede Person nur sich selbst, entfernen nur Owner.
  Owner erkennt Verzweigt an den Mitgliedern des Teams „Owners“, die nur Owner sehen.
- **Teams** unter `/org/$org/settings/teams/$team` mit dem Namen wie im Forgejo-UI; die API kennt nur IDs, Verzweigt
  sucht den Namen in `GET /orgs/{org}/teams` (die Suche findet für Nicht-Admins nur eigene Teams). Rechte sind
  „Admin“ oder je Bereich (`units_map`); `permission` geht beim Bearbeiten immer mit, sonst übernimmt Forgejo weder
  Recht noch „alle Repos“ (`EditTeam` in `routers/api/v1/org/team.go`). Das Team „Owners“ bearbeitet und löscht Verzweigt
  nicht: Die API ließe es löschen und setzte beim Bearbeiten seine Bereiche auf Admin. Mitglieder sehen die Liste aller
  Teams und öffnen die eigenen (`GET /user/teams`), fremde antworten 403, Verzweigt zeigt 404.

### Agenten verbinden

- **Nur Text, kein Token.** `/user/settings/agents` erzeugt aus `FORGEJO_URL` (`src/lib/agent-setup.ts`) einen Skill
  (`SKILL.md` zum Kopieren oder Herunterladen als `data:`-Link) und die Konfiguration für den MCP-Server
  [forgejo-mcp](https://git.b4mad.industries/agentic-forges/forgejo-mcp) mit einem Platzhalter für das Token. Die
  Seite ruft Forgejo nicht auf, Verzweigt hat keinen eigenen MCP-Server und keine Token-Verwaltung.
- **Token in Forgejo.** Anlegen geht über die API nur mit Basic Auth (`reqBasicOrRevProxyAuth` an
  `POST /users/{username}/tokens`, `routers/api/v1/api.go`), also nicht mit der Anmeldung von Verzweigt. Die Seite
  verlinkt das Formular `/user/settings/applications/tokens/new`, das per Query `name`, `resource` und `scope`
  vorausfüllt (`NewAccessTokenGetForm`); Forgejo zeigt das Token dort einmal.
- **Scopes:** `write:repository` (Pull Requests, Reviews, Merge, Status, Actions), `write:issue` (Issues und alle
  Kommentare, auch an Pull Requests) und `read:user` (`GET /user`), nach `tokenRequiresScopes` in
  `routers/api/v1/api.go`; kein Admin.

### Tastenkürzel

- **Ein Mechanismus:** `useShortcuts` (`src/components/use-shortcuts.ts`) hört auf Tasten ohne Strg, Alt oder ⌘ und
  nie, solange ein Feld oder Dialog den Fokus hat (`shortcutFor` in `src/lib/shortcuts.ts`). Darauf bauen die Liste
  der Inbox (`useListKeys`), die Seiten eines Repos (`RepoKeys` im Layout `src/routes/$owner/$repo/route.tsx`: `t`
  und `?`) und die Ref-Auswahl (`w` in `RefPicker`). `?` öffnet `KeyboardHelp` mit den Kürzeln der Seite.
- **Abschaltbar:** WCAG 2.1.4 verlangt für seitenweite Kürzel aus einem Zeichen, dass man sie abschalten oder
  umbelegen kann, wenn sie nicht nur bei Fokus wirken; der Schalter steht im Menü „Preferences“ und liegt nur im
  Browser (`localStorage`), Verzweigt speichert nichts.
- **Dateisuche (`t`):** `getFileIndex` (`src/server/fns/files.ts`, Laden in `src/server/file-index.ts`) löst den Ref
  zum Commit auf und holt `GET /repos/{owner}/{repo}/git/trees/{sha}?recursive=true` in Seiten zu 1000 Einträgen,
  höchstens 10.000 (`FILE_INDEX_LIMIT`), danach ein Hinweis. Gesucht wird im Browser auf der geladenen Liste
  (`matchFiles` in `src/lib/file-finder.ts`). Der Ref ist der der Ref-Auswahl auf der Seite, sonst der
  Standard-Branch.

### Theming

Alle Farben, Radien, Schatten und Schriften sind CSS-Variablen in `src/styles/themes/`. Ein Theme ist eine Datei mit
Tokens für hell und dunkel; Tailwind liest sie über `@theme inline`. Mitgeliefert wird `neutral`: Zink-Grautöne,
schwarzer Akzent, wie shadcn/ui; die Regeln für weitere Themes stehen in [`DESIGN.md`](DESIGN.md#tokens).

Ausgewählt wird per `THEME`. Hell oder dunkel folgt dem System und lässt sich umschalten (Cookie, damit SSR die
richtige Variante ausliefert).

### Abgrenzung

Was Verzweigt (noch) nicht kann, bleibt im Forgejo-UI. Einen allgemeinen Link „In Forgejo öffnen“ je Seite gibt es
nicht mehr: Vor einer Instanz, deren UI nicht öffentlich ist (etwa ein Spiegel, auf dem Verzweigt unter der Adresse
von Forgejo läuft), führte er ins Leere. Ein Hinweis auf einen Schritt, der allein in Forgejo geht, verlinkt
dorthin und nennt ihn (`OpenInForgejo` mit `label`: „In Forgejo lösen“, „Ganzes Log in Forgejo“, „In Forgejo
bearbeiten“). Daneben bleiben „Forgejo öffnen“ in der Seitenleiste (Startseite der Instanz, `Sidebar.tsx`) und das
Kürzel `o` in der Inbox (`src/routes/pulls.tsx`). Die Abbildung der Routen auf Forgejo-URLs steht an einer Stelle (`src/lib/forgejo-links.ts`).

### Sicherheit

- Strikte Content-Security-Policy mit Nonce für die Skripte von SSR und Hydration, `default-src 'self'`,
  `frame-ancestors 'none'`, keine Inline-Handler.
- Keine externen Ressourcen: Die Schrift Geist ist selbst gehostet (`@fontsource-variable/geist`), Bilder aus Forgejo
  laufen über `/$owner/$repo/raw/…` von Verzweigt, Anhänge von Releases über
  `/$owner/$repo/releases/{id}/assets/…`, die von Issues über `/attachments/{uuid}`, Avatare über `/api/avatar` (nur
  Pfade der konfigurierten Instanz).
- Markdown-HTML immer gesäubert, Rohdateien mit `Content-Disposition` und `X-Content-Type-Options: nosniff`, einer CSP mit
  `sandbox`; HTML und andere ausführbare Typen gehen als Text hinaus, SVG als Bild (Skripte darin sperrt die Sandbox).
- Fehlerseiten ohne interne Details: Die Ursache steht im Server-Log, die Seite sagt nur 404, privat oder „Forgejo
  nicht erreichbar“. Drosselt Forgejo (HTTP 429, etwa die Suche auf Codeberg), zeigt die Seite das; die Repo-Liste
  eines Owners fällt dann auf `/users/{owner}/repos` zurück.

### Betrieb

- Docker-Image `tristanteu/verzweigt` für amd64 und arm64, gebaut mit dem gemeinsamen Docker-Release aus
  `firsttris/workflows`. Laufzeit-Image `oven/bun:…-distroless` mit dem gebauten Server, ohne Build-Werkzeuge und
  Shell, als `nonroot`; `/healthz` für den Healthcheck.
- `deploy/compose.yml` und `deploy/verzweigt.container` (Podman-Quadlet) als Beispiele.

## Verzeichnisse

```text
src/
  routes/           Seiten (TanStack Router, dateibasiert)
  components/ui/    Grundbausteine im shadcn/ui-Stil
  components/       Bausteine der Seiten (Dateiliste, Code, Diff, Palette, Seitenleiste)
  lib/              reine Funktionen: Routen-Parser, Formatierer, Links
  queries/          queryOptions für Loader und Komponenten (TanStack Query)
  server/           Server-Funktionen, Konfiguration, Forgejo-Client, Markdown, Highlighting
  server/auth/      Anmeldung: OAuth2, Sitzungs-Cookie, Verschlüsselung
  styles/themes/    Themes als CSS-Variablen
messages/           Texte de und en (Paraglide)
scripts/            api:generate und Hilfsskripte
e2e/                Playwright gegen ein echtes Forgejo im Container, mit Testdaten aus der API
deploy/             compose.yml und Podman-Quadlet
```

## Tests

- **Vitest** für die reinen Funktionen: Routen-Parser (`ref` und Pfad aus dem Splat), Zeilenbereiche (`#L10-L20`),
  Formatierer, Links nach Forgejo, Content-Types der Rohdateien, CSP, Sanitizer.
- **Playwright** gegen ein echtes Forgejo im Container mit Testdaten aus der API (Ordner, Markdown, Code, Binärdatei,
  Branches, Tags, Releases mit Anhang, ein großer Diff, ein Repo mit großen Pull Requests (50.000 Zeilen, Lockfile, über 8 MB), ein Mirror, Issues mit Labels und Meilensteinen, Pull Requests mit Review, Konflikt und Merge, ein Repo mit Pull Requests in allen Zuständen, Workflows für Actions mit einem Forgejo-Runner, ein Repo mit Einstellungen, Regeln, Webhook und Push-Mirror, Secrets und Variablen auf allen drei Ebenen), keine Mocks;
  angemeldet wird alice einmal über das Formular von Forgejo (`e2e/auth.setup.ts`, OAuth2-App aus `e2e/oauth.ts`); Ablauf in
  [Entwicklung](docs/entwicklung.md#prüfungen). Jede Seite läuft hell und dunkel durch axe.
- **Screenshots** der Hauptseiten hell und dunkel entstehen gegen dieselben Testdaten in `e2e/screenshots.spec.ts` (`bun run screenshots`) und landen in
  `docs/screenshots/`; in der CI nach jedem erfolgreichen Release, wenn sich seit den letzten Bildern etwas geändert hat, das
  sie zeigen (App, Texte, Testdaten, Aufnahmen), sonst von Hand über **Actions → Update screenshots** (macht immer Bilder).
