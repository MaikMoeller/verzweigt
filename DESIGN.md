# Gestaltung

Maßstab für neue Seiten und für den Skill `design-pruefen`. Vorlage war das Mockup
im Stil von shadcn/ui (Zink, Geist, Seitenleiste links); die Umsetzung steht in `src/styles/` und
`src/components/ui/`, die Screenshots in `docs/screenshots/`.

## Ton

Ein Werkzeug zum Lesen von Code (Modus **Read**, mit etwas **Operate**): ruhig, dicht, gut zu überfliegen. Der Code
und die Dateien stehen im Vordergrund, die Oberfläche tritt zurück. Keine Dekoration, keine Verläufe, keine
Illustrationen; Farbe nur für Zustand (Akzent, hinzugefügt, gelöscht, Warnung). Wer Forgejo oder GitHub kennt, findet
sich ohne Erklärung zurecht: Dateiliste, Breadcrumbs, Branch-Auswahl, Tabs am Repo stehen dort, wo man sie erwartet.

## Tokens

Farben nur als Tokens aus `src/styles/themes/`, nie als Wert in einer Komponente. Ein Theme ist eine Datei, die alle
Tokens setzt, jedes als `light-dark(hell, dunkel)`:

| Token | Wofür |
| --- | --- |
| `background`, `surface`, `sidebar` | Seite, Karten und Tabellen, Seitenleiste |
| `foreground`, `subtle-foreground`, `muted-foreground` | Text in drei Stufen: Inhalt, Navigation, Nebensache |
| `muted`, `border`, `border-subtle`, `ring` | Flächen für Hover und Code, Linien, Fokus |
| `accent`, `accent-foreground`, `accent-soft` | Hauptaktion (Klonen, Mergen), aktiver Tab, Auswahl, „gemergt“ |
| `selection`, `overlay` | Markierte Zeilen einer Datei (`#L10-L20`), Fläche hinter Dialogen |
| `radius`, `font-ui`, `font-code` | Radius und Schriften; für alle Themes in `src/styles/app.css`, ein Theme darf sie überschreiben |
| `added*`, `deleted*`, `warning*` | Diffs und Zeilenzahlen, Hinweise (gedrosselt, archiviert, Vorabversion, gekürzter Diff, umbenannt, Konflikt, Entwurf eines Reviews); `added` auch für „offen“ (Issues, Pull Requests, Fortschritt der Meilensteine), für Zustimmung und erfolgreiche Prüfungen, `deleted` für einen geschlossenen Pull Request, angeforderte Änderungen und fehlgeschlagene Prüfungen, `deleted-foreground` für Fehlermeldungen nach einem Schreibvorgang |

- **`neutral`** (Standard): Zink wie shadcn/ui, schwarzer bzw. weißer Akzent.
- **Ausnahme Labels:** Sie tragen die Farbe aus Forgejo als Inline-Style, die Schrift schwarz oder weiß nach Kontrast
  (`src/lib/label.ts`); Geschlossenes ist `muted`.
- Hell, dunkel und „wie das System“ über `color-scheme` am `<html>`, ohne Inline-Skript (strikte CSP).
- Die Leiste mobiler Browser (`<meta name="theme-color">`) hat die Farbe von `sidebar`, je Modus; Meta-Tags kennen
  keine Tokens, die Werte stehen deshalb in `src/lib/theme-color.ts`, ein Test gleicht sie mit den Themes ab.
- Code nutzt `github-light-default` und `github-dark-default`, weil die Kommentare der übrigen Shiki-Themes zu blass
  sind.

## Typografie

- Geist für die Oberfläche, Geist Mono für Code, SHAs, Pfade und Klon-Adressen; beide selbst gehostet.
- Grundgröße 14 px am `body` bei 16 px `rem`, damit die Maße von Tailwind stimmen; Nebentexte 12 px (`text-xs`); Überschriften nur so groß wie nötig (Repo-Name `text-xl`).
- Zeiten relativ („vor 3 Tagen“), das genaue Datum im `title` und im `<time>` (`RelativeTime`).

## Layout

- Seitenleiste links, 248 px, ab `md`; darunter eine Kopfzeile mit Logo, Suche und Menü, die Seitenleiste im Dialog.
- Inhalt mit `px-6` (ab `md` `px-9`), ohne feste Maximalbreite: Code und Diffs brauchen die Breite. Die
  Repo-Übersicht hat ab `lg` eine Seitenleiste von 280 px („Über“, letzte Commits).
- Radius `0.5rem`, Karten und Listen `rounded-xl`, Linien statt Schatten; Schatten nur an Popovers und Dialogen.
- Dicht, aber klickbar: Zeilen der Dateiliste 40 px, Icon-Buttons 32 px (`icon-sm`) oder 36 px.

## Bausteine

- Grundbausteine in `src/components/ui/` im Stil von shadcn/ui auf Radix (Button, Badge, Dialog, Popover, Menü,
  Command, Input, Skeleton). Neue Bausteine zuerst dort, mit Varianten über `class-variance-authority`.
- Icons aus `lucide-react`, 16 px, immer `aria-hidden` mit sichtbarem Text oder `aria-label` am Button.
- Repo-Kopf auf dem Telefon: Beobachten, Stern, Forks und Klonen nur auf der Startseite des Repos; die Tabs scrollen
  waagerecht und rücken den aktiven ins Bild.
- Umschalter zwischen Ansichten einer Liste (offen/geschlossen, ungelesen/alle) überall gleich: `segmentClass` aus
  `src/components/ui/segmented.ts`, aktiv auf `muted`.
- Listen mit Tastatur (Inbox, `useListKeys`): `j`/`k` setzen den echten Fokus auf den Titel der Zeile, die Zeile
  zeigt ihn als `muted`-Fläche; ein Knopf „Tastenkürzel“ mit `<kbd>?</kbd>` öffnet die Liste der Kürzel
  (`KeyboardHelp`). Kürzel ohne Strg, Alt oder ⌘ und nie, solange ein Feld oder Dialog den Fokus hat; alle über
  `useShortcuts`, abschaltbar unter „Preferences“ (WCAG 2.1.4).
- Kürzel, die einen Knopf ersetzen, zeigen ihn mit `<kbd>` im Knopf, ab `md` („Go to file“ mit `t` neben der
  Ref-Auswahl); auf dem Telefon bleibt der Knopf allein.
- Kein allgemeines „In Forgejo öffnen“ im Kopf einer Seite. Ein Hinweis auf einen Schritt, der nur in Forgejo geht,
  verlinkt am Hinweis und nennt den Schritt („In Forgejo lösen“, „Ganzes Log in Forgejo“, „In Forgejo bearbeiten“).
- Schreiben: Strg+Enter sendet, Esc bricht das Bearbeiten ab; ungespeicherter Text fragt vor dem Verlassen nach.
- Befehlspalette (⌘K / Strg+K) und die Suche in der Seitenleiste sind derselbe Dialog.
- Stand eines Pull Requests in der Liste als Zeile unter der Meta-Zeile: je Merkmal Symbol und sichtbarer Kurztext
  (Prüfungen, Konflikt, Entwurf, Review, eigenes Review angefragt, Größe) in den Farben der Prüfungen
  (`CheckBits.tsx`), damit nichts nur an der Farbe hängt. Schnellfilter, die nur auf die geladene Seite wirken, stehen
  als Umschalter unter dem Kopf der Liste, mit der Zahl je Filter und einem Satz, dass sie nur die Seite betrachten.
- Syntaxfarben im Diff wie in der Dateiansicht, zu 15 % mit der Textfarbe gemischt, damit sie auf `added` und
  `deleted` 4,5:1 halten; die Markierung innerhalb einer Zeile steht in der Textfarbe.
- Baum der Dateien links neben dem Diff (260 px, ab `xl`, nebeneinander ab `2xl`, klebt beim Scrollen); darunter
  hinter dem Knopf „Dateien“ im Dialog. Bei einer einzigen Datei entfällt er.
- Merge-Panel unter der Unterhaltung eines Pull Requests: eine Zeile je Zustand (`PanelRow`: Prüfungen, Reviews,
  geplanter Auto-Merge im Akzent, Branch hinter dem Ziel, ob und wie sich mergen lässt), Symbol in der Farbe des
  Zustands. Mergen fragt mit einem zweiten Klick nach; was sich zurücknehmen lässt (Auto-Merge planen, Branch
  aktualisieren), geht ohne Nachfrage.
- Kopf eines offenen Pull Requests: Prüfungen, Konflikt und Reviews wie in der Liste (`StatusBits.tsx`) und ob ein
  Issue blockiert, auf jedem Tab, mit einem Link zum Merge-Panel.
- Zustände von Actions als Symbol mit Text für Screenreader (`RunStatusIcon`): Erfolg `added`, Fehler `deleted`,
  laufend und blockiert `warning`, wartend, abgebrochen und übersprungen `muted`; nichts dreht sich oder pulsiert,
  auch nicht beim Laufen. Logs in Geist Mono mit Zeilennummern; ANSI-Farben werden zu denselben Tokens, alles andere
  bleibt Text.
- Formulare (Einstellungen): ein Abschnitt als Karte (`SettingsPanel`) mit einem Formular und „Speichern“, das erst bei
  einer Änderung aktiv wird; danach „Gespeichert.“ als Status, Fehler als eigener Text in `deleted-foreground`.
  Beschriftung über dem Feld, Hinweis darunter, native Elemente (`src/components/ui/field.tsx`). Eine Seiten-Navigation
  steht ab `md` als Spalte links, darunter als Zeile, die waagerecht scrollt.
- Gefahrenzone: eine Karte mit Rahmen und Titel in `deleted-foreground`, je Aktion ein Block mit Erklärung; Knöpfe in
  der Variante `danger`. Entfernen und Archivieren fragen in einem Dialog nach (`ConfirmButton`), Übertragen verlangt
  den Namen des Repos.
- Werte, die Forgejo nur einmal zeigt (Token eines neuen Runners), stehen in einem Kasten mit `muted`-Fläche unter dem
  Kopf der Karte, als Ausschnitt in Geist Mono, der umbricht statt zu scrollen. Secrets zeigen nie einen Wert, nur den
  Namen; was über die API nicht geht, ersetzt ein Hinweis in einer Karte mit „In Forgejo bearbeiten“.
- Badges für Sichtbarkeit, Mirror (im Repo-Kopf im Akzent), Fork und Archiviert (`warning`); ein Mirror oder Fork
  nennt seine Quelle als Link.

## Barrierefreiheit

- Kontrast nach WCAG AA (4,5:1 für Text, 3:1 für Bedienelemente) in beiden Themes und Modi; axe prüft jede Seite hell
  und dunkel (`e2e/accessibility.spec.ts`).
- Zeilenanker in der Codeansicht liegen zugunsten der Dichte bewusst unter 24 px Höhe (WCAG 2.2, 2.5.8), wie bei
  GitHub und Forgejo; sie füllen die Nummernspalte in voller Breite, und jede Zeile ist per URL `#L…` erreichbar.

## Zustände

Jede Seite hat alle: laden (`PageSkeleton`, gleiche Form wie die Seite, damit nichts springt), leer (`EmptyState`
mit Icon, einem Satz und, wo es passt, dem Weg weiter), Fehler (`ErrorState`: nicht gefunden, privat, Forgejo nicht
erreichbar, gedrosselt; ohne interne Details), zu groß oder binär (Download statt Anzeige).

## Bewusst nicht

- Keine Ressourcen von fremden Servern (Schriften, Bilder, Skripte); Bilder und Avatare laufen über Verzweigt.
- Keine Animationen außer Farbübergängen, dem Pulsieren der Skeletons und den Übergängen von Radix; mit
  `prefers-reduced-motion: reduce` pulsiert nichts (`motion-reduce:animate-none`).
- Keine eigene Farbe je Sprache oder Status außer den Tokens oben.
