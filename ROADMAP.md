# Roadmap

Jede Phase ist in sich nutzbar. Was eine Phase noch nicht kann, bleibt im Forgejo-UI.

Gebaut wird nur, was die API der Forgejo-Version in `e2e/forgejo-version.ts` kann, denn dagegen laufen die Tests.
Punkte mit „ab Forgejo v18“ kommen erst nach dem Update auf v18 (Renovate). Sie prüfen dann die Version der Instanz
(`GET /api/v1/version`) und verlinken auf älteren Instanzen weiter nach Forgejo.

## Phase 1: nur lesen, ohne Login (öffentliche Repos)

- Startseite „Erkunden“: Repos der Instanz mit Suche und Sortierung
- Seiten für Organisationen und Benutzer mit ihren Repos
- Repo anlegen, für sich oder eine Organisation, leer oder mit README, Lizenz und .gitignore (mit Login); Vorlagen-Repos,
  Label-Sätze und das Objektformat bleiben in Forgejo
- Repo von einer Git-Adresse importieren, auf Wunsch als Mirror; Issues und Pull Requests von GitHub, GitLab und anderen
  holt nur das Forgejo-UI
- Repo-Übersicht mit Dateiliste, letztem Commit, README und Seitenleiste „Über“ und „Letzte Commits“
- Datei-Browser mit Highlighting, verlinkbaren Zeilen, Rohansicht, Download und Kopieren
- Auswahl von Branch und Tag; Branches anlegen und löschen (mit Login), umgesetzt
- Liste der Forks; Fork anlegen und synchronisieren (mit Login, Phase 7, Punkt 10)
- Commit-Liste, auch für eine Datei oder einen Ordner
- Commit-Ansicht mit Diff (Split und Unified, virtualisiert)
- Releases mit Markdown-Notizen und Anhängen; anlegen, bearbeiten und löschen, Anhänge hochladen, umbenennen und
  löschen (mit Schreibrecht, Phase 7, Punkt 6)
- Dateien bearbeiten, anlegen, umbenennen und löschen, direkt auf den Branch oder auf einen neuen mit Pull Request (mit
  Schreibrecht, Phase 7, Punkt 9)
- Mirror-Repos mit Kennzeichnung und Link zur Quelle
- Befehlspalette (⌘K / Strg+K) für Navigation und Repo-Suche
- Hell und dunkel, Deutsch und Englisch, Themes

## Phase 2: Login und Issues

Umgesetzt.

- Anmelden mit OAuth2 über Forgejo, Sitzung im verschlüsselten Cookie
- Private Repos
- Issues lesen, anlegen (auch mit Vorlagen) und kommentieren, Zuständige und Frist, sperren und anpinnen,
  Abhängigkeiten, Dateien anhängen, Labels und Meilensteine; beide auch anlegen, bearbeiten und löschen, Labels auch an
  der Organisation
  (Phase 7, Punkt 7)
- Reaktionen an Issues, Pull Requests und Kommentaren, Kommentare löschen, auch Zeilenkommentare (Phase 7, Punkt 3);
  Reaktionen lädt die Seite für die letzten 50 Kommentare, an Zeilenkommentaren zeigt sie keine
- Benachrichtigungen; einzeln, je Repo oder alle als gelesen markieren (Phase 7, Punkt 10)
- Favoriten (Sterne) und Beobachten, Liste der eigenen Sterne (Phase 7, Punkt 10)
- Dashboard mit „Wartet auf dich“ (angeforderte Reviews, eigene Pull Requests, die hängen, zugewiesene Issues) und
  Aktivität der eigenen Repos und Organisationen

## Phase 3: Pull Requests

Umgesetzt; bis Forgejo v18 ist eine Antwort ein neuer Zeilenkommentar an derselben Stelle, Entwürfe von Reviews hält der
Browser ([Architektur](ARCHITECTURE.md#pull-requests)).

- Liste der Pull Requests mit Filtern
- Ansicht eines Pull Requests mit Diff, Commits und Prüfungen
- Review-Kommentare an Zeilen
- Reviews absenden (kommentieren, zustimmen, Änderungen anfordern, Entwurf)
- Antworten in Threads, Diskussionen als erledigt markieren (ab Forgejo v18)
- Merge-Varianten (Merge, Rebase, Squash, Fast-forward), Branch danach löschen
- Reviews anfordern und Anfragen zurücknehmen, umgesetzt für Personen; Teams nennt `GET …/reviewers` nicht
- Hinweise auf Konflikte
- Vorschläge für `@Personen` und `#Issues` im Editor
- Gemergte Pull Requests zurücknehmen: ein neuer Pull Request mit den umgekehrten Änderungen
- Pull Requests anlegen aus dem Vergleich zweier Branches, Titel und Beschreibung bearbeiten (Phase 7, Punkt 2); Köpfe
  aus Forks noch nicht

## Phase 4: Betrieb

Umgesetzt; was die API nicht kann, öffnet Forgejo (unten unter „Grenzen der API“). Bewusst weggelassen: Webhooks
anderer Arten als Forgejo und Gitea (Slack, Matrix und Co. brauchen eigene Felder; die Liste zeigt sie, bearbeitet
werden sie in Forgejo), der Authorization-Header eines Webhooks, Push-Mirrors über SSH und mit Branch-Filter, das
seit Forgejo 15 veraltete Registrierungstoken für Runner.

- Forgejo Actions: Läufe, Jobs und Logs, neu starten und abbrechen
- Artefakte laden und löschen, Workflows mit `workflow_dispatch` von Hand starten (Phase 7, Punkt 5); welche Workflows
  das können, liest Verzweigt wie Forgejo aus den Dateien des Standard-Branches
- Secrets, Variablen und Runner für Repo, Organisation und Nutzer
- Repo-Einstellungen: Allgemeines, Bereiche, Merge-Varianten, Archivieren, Übertragen
- Zugriff: Mitarbeitende, Deploy Keys, Branch- und Tag-Schutz
- Webhooks und Push-Mirrors

## Phase 5: Agenten-Workflow

Pull Requests kommen zunehmend von Coding-Agenten, viele gleichzeitig. Diese Phase macht schneller, wer sie prüft und
mergt; nur mit der API von Forgejo, ohne eigenen Dienst und ohne Speicher. Klein anfangen: erst das, was beim
Abarbeiten sofort Zeit spart.

- Liste der Pull Requests mit Prüfungen, Konflikten und Filtern „bereit“ und „kaputt“ ([#11](https://github.com/Speicherstadt/verzweigt/issues/11)), umgesetzt, dazu „wartet auf mich“
- Auto-Merge nach grüner CI (`merge_when_checks_succeed`) und Branch aktualisieren ([#13](https://github.com/Speicherstadt/verzweigt/issues/13)), umgesetzt; Verzweigt rebased nicht selbst nacheinander, scheitert ein Merge, zeigt die Liste den Konflikt
- Zustimmen mit einem Klick ([#18](https://github.com/Speicherstadt/verzweigt/issues/18)), umgesetzt
- Große Diffs flüssig: Patches nachladen, in Stücken zeichnen, erzeugte Dateien einklappen ([#19](https://github.com/Speicherstadt/verzweigt/issues/19)), umgesetzt; `.gitattributes` nur im Wurzelverzeichnis
- Inbox für Pull Requests über alle Repos, mit Tastatur ([#12](https://github.com/Speicherstadt/verzweigt/issues/12)), umgesetzt: Gruppen „Review angefordert“, „von mir“ und alle offenen, Besitzer und Schnellfilter in der URL; ohne Liste „erledigt“, Verzweigt speichert nichts
- Tastenkürzel für Dateisuche (`t`) und Branch-Auswahl (`w`), Übersicht mit `?` ([#3](https://github.com/Speicherstadt/verzweigt/issues/3)), umgesetzt; Kürzel mit einer Taste lassen sich unter „Preferences“ abschalten (WCAG 2.1.4), die Suche lädt höchstens 10.000 Einträge
- Seite „Agenten verbinden“: Token-Scopes, Skill und MCP-Konfiguration ([#20](https://github.com/Speicherstadt/verzweigt/issues/20)), umgesetzt unter `/user/settings/agents`; ohne eigenen MCP-Server und ohne Token in Verzweigt, angelegt wird es im Formular von Forgejo

Erst wenn es im Alltag fehlt:

- Agent und Sitzung am Pull Request anzeigen ([#15](https://github.com/Speicherstadt/verzweigt/issues/15))
- Überschneidungen offener Pull Requests ([#14](https://github.com/Speicherstadt/verzweigt/issues/14))
- Review „An Agent zurückgeben“ ([#16](https://github.com/Speicherstadt/verzweigt/issues/16))

## Phase 6: Konten und Organisationen

- Eigenes Profil und Einstellungen, SSH- und GPG-Schlüssel, E-Mails, OAuth-Apps, Blockieren, umgesetzt unter
  `/user/settings`: Profil, Privatsphäre und Avatar; SSH-Schlüssel auflisten und löschen; GPG-Schlüssel hinzufügen,
  auch mit Signatur, nachträglich bestätigen und löschen; Adressen
  hinzufügen und löschen; OAuth2-Anwendungen anlegen (Secret einmal) und löschen; blockieren und freigeben
- Organisationen: Teams, Mitglieder, Avatar, Webhooks; umgesetzt unter `/org/{org}/settings`: Profil mit
  Sichtbarkeit und Avatar; Mitglieder (sich selbst sichtbar schalten, entfernen); Teams anlegen, bearbeiten (Admin oder
  Rechte je Bereich, alle Repos) und löschen, ihre Mitglieder und Repos. Mitglieder sehen Mitglieder und Teams lesend.
  Webhooks der Organisation (ohne Test-Zustellung, die API hat keine), Umbenennen und Löschen der Organisation
  (Phase 7, Punkt 4)
- Projekte für Repos, Organisationen und Nutzer mit ihren Issues (ab Forgejo v18), als Kanban erst mit Spalten in der API
- Administration: Nutzer, Organisationen, Cron-Aufgaben, Runner, Quota; zurückgestellt, Phase 7 Punkt 11

## Phase 7: Lücken der API, nach Nutzen

Aus dem Abgleich mit der Spezifikation von Forgejo 17.0.2 (`templates/swagger/v1_json.tmpl`): was die API kann und
Verzweigt noch nicht. Nach Nutzen geordnet, je Punkt ein Pull Request.

1. Branches anlegen und löschen, auch nach dem Merge; Reviewer anfordern und entfernen (umgesetzt, siehe Phase 1 und 3)
2. Pull Request anlegen mit Vergleichsansicht (`compare/{basehead}`), Titel und Beschreibung bearbeiten (umgesetzt, siehe Phase 3 und Grenzen der API)
3. Reaktionen an Issues und Kommentaren, Kommentare löschen (umgesetzt, siehe Phase 2)
4. Organisation: Webhooks, umbenennen und löschen; einen vorhandenen GPG-Schlüssel bestätigen (umgesetzt, siehe Phase 6)
5. Actions: Artefakte, Workflow von Hand starten (umgesetzt, siehe Phase 4)
6. Releases anlegen, bearbeiten und löschen, mit Anhängen (umgesetzt, siehe Phase 1 und Grenzen der API)
7. Labels und Meilensteine verwalten, im Repo und in der Organisation (umgesetzt, siehe Phase 2)
8. Issues: Zuständige, Frist, sperren, anpinnen, Abhängigkeiten, Vorlagen und Anhänge (umgesetzt, siehe Phase 2)
9. Dateien im Browser bearbeiten, anlegen und löschen (umgesetzt, siehe Phase 1)
10. Forks und „Fork synchronisieren“, Liste der eigenen Sterne, Benachrichtigungen eines Repos als gelesen markieren
    (umgesetzt, siehe Phase 1 und 2 und Grenzen der API)
11. Administration der Instanz: Nutzer, Organisationen, Cron-Aufgaben, Runner, Quota (nur für Admins)
12. Wenig gefragt: Wiki, Pakete, Zeiterfassung, Git-Notizen, Topics, Avatar eines Repos

Nicht geplant: ActivityPub und Federation, Interna für Admins (`flags`, `hooks/git`, `unadopted`) und alles, was nur mit
Basic Auth geht.

## Grenzen der API

Gegen Forgejo 17.0.2 geprüft, mit einem Skript gegen das Forgejo der E2E-Tests und am Quelltext. Alles oben Genannte
geht über die API, außer:

- **Diskussion als erledigt markieren** gibt es in v17 nur im Web-UI (`POST …/resolve_conversation`,
  `routers/web/web.go`); die API liefert den Zustand nur lesend (`resolver` am Review-Kommentar). Ab v18 kann die API
  markieren ([forgejo#14873](https://codeberg.org/forgejo/forgejo/pulls/14873)) und auf Threads antworten
  ([forgejo#14850](https://codeberg.org/forgejo/forgejo/pulls/14850)).
- **Threads** kennt die API in v17 nicht: Verzweigt gruppiert Zeilenkommentare wie Forgejo nach Review, Datei und
  Zeile (`models/issues/comment_code.go`); ein Kommentar über die API ist immer ein neues Review. Die Timeline
  enthält Zeilenkommentare nicht, sie kommen je Review aus `…/reviews/{id}/comments`. Bearbeiten über
  `PATCH /repos/{owner}/{repo}/issues/comments/{id}`.
- **Konflikte:** nur `mergeable: false` am Pull Request, keine Liste der Dateien. Ein Merge, der nicht geht, antwortet
  mit 405 und je nach Grund verschiedenen Texten, bei Konflikten „Please try again later“ (`routers/api/v1/repo/pull.go`);
  Verzweigt zeigt eine eigene Meldung.
- **Liste der Pull Requests:** `GET …/pulls` filtert nicht nach Prüfungen, Konflikten oder Reviews und kennt keine
  Textsuche, Labels und Meilensteine nur als ID (`ListPullRequests` in `routers/api/v1/repo/pull.go`); Status und
  Reviews kommen je Zeile einzeln, die Schnellfilter wirken nur auf die geladene Seite. `mergeable: false` heißt
  Konflikt, Fehler, laufende Konfliktprüfung oder Entwurf (`Mergeable` in `models/issues/pull.go`); Verzweigt zeigt es
  außer bei Entwürfen als Konflikt. `requested_reviewers` enthält auch, wer schon zugestimmt oder abgelehnt hat
  (`GetReviewsByIssueID` in `models/issues/review_list.go`). Die Regeln des Branch-Schutzes liest nur, wer Admin ist
  (`/branch_protections` hinter `reqAdmin()` in `routers/api/v1/api.go`); die Zahl der Pflicht-Zustimmungen steht aber
  für alle mit Leserecht in `GET …/branches/{branch}` (`required_approvals`, `ToBranch` in
  `services/convert/convert.go`), ob veraltete Zustimmungen zählen und ob Ablehnungen sperren, nicht. Verzweigt zählt
  deshalb alle offiziellen Zustimmungen und nimmt jede angeforderte Änderung als Hindernis.
- **Auto-Merge:** Ob einer geplant ist, zeigt die API nur in der Timeline (`pull_scheduled_merge` und
  `pull_cancel_scheduled_merge`, `models/issues/comment.go`), nicht am Pull Request, und ohne die gewählte Variante.
  Verzweigt nimmt den letzten Eintrag; bei mehr als 200 Einträgen sieht es ihn nicht. Merged Forgejo, löscht es den
  Plan ohne Eintrag; scheitert dieser Merge, steht der Grund nur im Log von Forgejo
  (`handlePullRequestAutoMerge` in `services/automerge/automerge.go`), und die Timeline zeigt den Plan weiter.
  Abbrechen antwortet dann 404, Verzweigt sagt das. Gemergt wird, sobald die Pflicht-Prüfungen des Branch-Schutzes
  grün sind (`IsPullCommitStatusPass` in `services/pull/commit_status.go`); ohne Schutz mit Prüfungen genügt die
  nächste erfolgreiche Prüfung. Commits, die bis dahin kommen, gehen mit (`head_commit_id` wirkt nur beim sofortigen
  Merge).
- **Branch aktualisieren:** Ob ein Branch hinter dem Ziel liegt (`commits_behind` in der Datenbank), gibt die API
  nicht heraus. Verzweigt vergleicht `merge_base` mit `base.sha`; die Merge-Basis setzt erst die Prüfung von Forgejo
  (`testPatch` in `services/pull/patch.go`), nach dem Aktualisieren steht der Hinweis also, bis sie gelaufen ist. Ob
  Rebase erlaubt ist, entscheidet das Repo, in dem der Branch liegt, und dessen Schutz (`IsUserAllowedToUpdate` in
  `services/pull/update.go`); Verzweigt bietet Rebase nur für Branches im selben Repo an.
- **Review als Entwurf** (`PENDING`) braucht wie `REQUEST_CHANGES` einen Text, sonst 422 („requires a body“,
  `routers/api/v1/repo/pull_review.go`); `APPROVED` geht ohne Text, `COMMENT` mit Zeilenkommentaren allein.
- **Releases:** Leere Felder übergeht `PATCH …/releases/{id}` (`len(form.Note) > 0` in `EditRelease`,
  `routers/api/v1/repo/release.go`); Notizen leeren geht nur über ein Leerzeichen, das Verzweigt dann schickt. Ein
  ungültiger Tag-Name ergibt beim Anlegen 500 statt eines Grundes, Verzweigt prüft ihn vorher selbst; Fehler beim
  Bearbeiten (etwa ein geschützter Tag beim Veröffentlichen eines Entwurfs) kommen immer als 500. Die Datei eines
  Anhangs liefert nur das Web-UI (`/{owner}/{repo}/attachments/{uuid}`, das auch Tokens annimmt), und die Grenze
  `[attachment] MAX_SIZE` prüft die API bei Anhängen nicht; Verzweigt setzt sie selbst. Tag und Ziel bleiben beim
  Bearbeiten, wie im UI von Forgejo; Anhänge als externe Links zeigt Verzweigt, legt sie aber nicht an.
- **Dateien eines Pull Requests** ohne Patch; den Diff liefert `…/pulls/{index}.diff` wie bei Commits.
- **SSH-Schlüssel hinzufügen** lehnt die API ab Forgejo 17.0.5 mit jedem Token ab (`POST /user/keys`: 401 „auth method
  not allowed“, gemessen gegen 17.0.3 und 17.0.5); Verzweigt verlinkt auf `/user/settings/keys` in Forgejo. Deploy Keys
  und GPG-Schlüssel gehen weiter.
- **Eigenes Konto:** Passwort, Benutzername, Zwei-Faktor, WebAuthn, OpenID, Konto löschen, Hauptadresse wechseln und
  Bestätigungsmails gibt es nur im Web-UI (`/user/settings/account` und `/security` in `routers/web/web.go`), Tokens
  legt die API nur mit Basic Auth an (`reqBasicOrRevProxyAuth`). OAuth2-Anwendungen bearbeiten erzeugt über die API
  jedes Mal ein neues Secret (`UpdateOauth2Application` in `routers/api/v1/user/app.go`); Verzweigt lässt das dem
  Web-UI. Die Liste der Blockierten nennt nur IDs (`routers/api/v1/utils/block.go`), die Namen kommen aus
  `GET /users/search?uid=`. Über die API hinzugefügte Adressen bekommen keine
  Bestätigungsmail (nur `EmailPost` in `routers/web/user/setting/account.go` sendet sie).
- **Organisationen:** Austreten (`/org/{org}/members/action/leave`) und ein Team verlassen
  (`…/teams/{team}/action/leave`) gibt es nur im Web-UI (`routers/web/web.go`); `DELETE /orgs/{org}/members/{username}` und
  `DELETE /teams/{id}/members/{username}` verlangen den Owner (`routers/api/v1/api.go`). Die Sichtbarkeit fremder
  Mitgliedschaften ändert niemand, auch kein Owner (`PublicizeMember` in `routers/api/v1/org/member.go`). Einladungen in
  Teams (mit `ADD_MEMBERS_BY_INVITATIONS`) legt `PUT /teams/{id}/members/{username}` an, auflisten und zurückziehen
  geht nur im Web-UI. „Alle Repos hinzufügen/entfernen“ eines Teams kennt die API nicht, nur einzeln. Den letzten Owner
  und einen vergebenen Teamnamen beim Umbenennen meldet die API als 500 mit Text (`ErrLastOrgOwner`,
  `UpdateTeam` in `models/org_team.go`); Verzweigt erkennt den Text. Das Team „Owners“ ließe sich über die API löschen
  (`DeleteTeam` in `routers/api/v1/org/team.go` prüft es nicht), Verzweigt bietet es wie das Web-UI nicht an.
- **Forks:** `…/sync_fork` kennt nur Fast-forward. Hat der Branch eigene Commits, meldet es `allowed: false` und 0
  Commits Rückstand, auch wenn die Quelle weiter ist (`GetSyncForkInfo` in `services/repository/sync_fork.go`);
  Verzweigt prüft dann selbst, ob dem Branch Commits der Quelle fehlen, und verweist auf Git. Auf einem geschützten
  Branch, auf den die Person nicht pushen darf, scheitert der Abgleich mit 500 ohne Grund, ebenso das Forken unter
  einem ungültigen oder reservierten Namen; Verzweigt prüft beides vorher.
- **Vergleich zweier Branches:** `GET …/compare/{basehead}` liefert Commits und je Commit die Namen der Dateien,
  keinen Patch und keinen Merge-Base (`CompareDiff` in `routers/api/v1/repo/compare.go`). Den zusammengefassten Diff
  (`/compare/{base}...{head}.diff`) gibt es nur im Web-UI, und das nimmt nur die Sitzung im Browser an, kein Token
  (`/compare/*` liegt unter `buildAuthGroup` in `routers/web/web.go`). Vor dem Anlegen zeigt Verzweigt deshalb
  Commits und geänderte Dateien; den Diff zeigt der Pull Request danach.
- **Logs von Actions** nur als Ganzes, ohne Stream: Laufende Jobs werden abgefragt.
- **Webhooks:** Den Verlauf der Zustellungen und das erneute Senden gibt es nur im Web-UI (`/settings/hooks/{id}`,
  `…/replay/{uuid}` in `routers/web/web.go`); die Testzustellung meldet nur, dass Forgejo sie angenommen hat. Die API
  setzt immer „ausgewählte Ereignisse“ (`ChooseEvents` in `routers/api/v1/utils/hook.go`), „alle“ heißt jedes einzeln;
  das Secret setzt nur das Anlegen, Paket- und Workflow-Ereignisse ändert das Bearbeiten nicht. Einen Hook für alle
  Ereignisse (im Web-UI angelegt) setzt das Bearbeiten auf eine Auswahl ohne diese Ereignisse zurück; Verzweigt lässt
  ihn deshalb dem Web-UI.
- **Mirrors:** Push-Mirrors lassen sich nur anlegen und löschen (kein `PATCH` unter `/push_mirrors`). An einem
  Pull-Mirror ändert die API nur den Abstand und `enable_prune`; Letzteres gibt das Repository nicht zurück, deshalb
  bietet Verzweigt es nicht an. Die Zugangsdaten der Quelle ändert nur das Web-UI.
- **Actions-Einstellungen eines Repos** verlangen in der API den Owner (`reqOwner(unit.TypeActions)`), im Web-UI
  genügen Admin-Rechte. Runner lassen sich über die API registrieren, auflisten und löschen, aber nicht bearbeiten
  (`/settings/actions/runners/{id}/edit` nur im Web-UI).
- **Projekte** haben in v17 keine API. In v18 kommen Projekte selbst; die Spalten sind bei Forgejo in Arbeit
  ([forgejo#15458](https://codeberg.org/forgejo/forgejo/pulls/15458),
  [forgejo#15457](https://codeberg.org/forgejo/forgejo/pulls/15457)).
- **Nur im Web-UI**, vermutlich mit Absicht, damit ein Token keine weiteren Zugänge schafft: Access Tokens anlegen
  (braucht Login mit Passwort, `reqBasicOrRevProxyAuth` in `routers/api/v1/api.go`), Zwei-Faktor, Passkeys und
  Passwort. Die Einstellungen der Instanz liest die API nur (`/settings/…`); sie stehen in `app.ini`.

Was fehlt, bleibt im Forgejo-UI. Eine Lücke schließt ein Beitrag zur API von Forgejo,
kein eigener Dienst neben Forgejo: Der müsste an den Rechten vorbei in die Datenbank schreiben, bräche mit jedem
Schema und liefe nicht vor fremden Instanzen wie Codeberg ([Ziel](ARCHITECTURE.md#ziel)).
