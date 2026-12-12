# Babsy Mail Client — Anleitung für Claude

Desktop-Mailprogramm (Windows, macOS, Linux) im Stil von **Outlook 2024**
(klassisches Outlook mit Menüband, Fluent-Optik) in den Farben der Babsy
Guidelines. Daten kommen aus dem Management Cockpit
(`BabsyIT/Managment-Cockpit`, Route `/api/mailbox-client`).

## Leitlinien

- **Bedienung wie Outlook 2024**, ausser der Kontoeinrichtung. Im Zweifel
  nachsehen, wie Outlook es macht — Beschriftungen auf Deutsch wie im
  deutschen Outlook, Tastenkürzel gleich.
- **Kein Microsoft-Branding**: kein Outlook-Name, kein Outlook-Logo, keine
  Office-Symbole. Fluent UI und die Fluent-Icons (MIT) sind erlaubt.
- **Farben** aus `BabsyIT/design/css/babsy.css`: Mint `#009fad`, Purpur
  `#a71a80`, Hellmint `#89cdd3`. Text auf Mint immer auf Mint-600 `#00808b`
  (Kontrast). Schrift Calibri, Ersatz Carlito (mitgeliefert).
- **Datentypen** in `src/data/types.ts` bleiben deckungsgleich mit
  `api/src/lib/services/mailbox.service.ts` im Cockpit, die Kalendertypen mit
  `api/src/lib/services/postfach-kalender.ts`. Kalenderzeiten sind Schweizer
  Wandzeit ohne Versatz (`2026-12-14T09:00:00`), nie UTC.
- **Fremdes HTML** (Mailtexte, Zitate) nur in einem `iframe` mit `sandbox`
  ohne `allow-scripts` — nie mit `dangerouslySetInnerHTML`. Der Schreibbereich
  im Verfassen-Fenster hat zusätzlich `allow-same-origin` (zum Formatieren und
  Auslesen), aber nie beides zusammen mit `allow-scripts`.
- **Das Sitzungstoken bleibt in Rust.** Alle Anfragen ans Cockpit gehen über
  den Befehl `cockpit` (`src-tauri/src/cockpit.rs`), der nur
  `/api/mailbox-client/…` und `/api/mobile/sitzung` durchlässt. Kein `fetch`
  aus dem Webview ans Cockpit.
- **Eigene Fenster** (Lesen, Verfassen) laden dieselbe Seite mit
  `?fenster=lesen|verfassen`, haben eine eigene Datenquelle und melden
  Änderungen mit `meldeAenderung` ans Hauptfenster. Ihre Namen folgen den
  Mustern `lesen-*` / `verfassen-*` aus `capabilities/default.json`.
- **Nur das produktive Cockpit** (`cockpit.babsy.ch`), kein Testsystem.
  Braucht das Programm eine neue Cockpit-Route, muss sie erst in `main`
  sein — bis dahin mit verständlichem Hinweis zurückfallen (siehe 404 in
  `src/data/cockpit.ts`).
- **Abmelden löscht nur das lokale Token** (und die Offline-Ablage), nicht
  die Sitzung im Cockpit — die teilt sich das Programm mit der Cockpit-App
  auf dem Telefon.
  Liegt noch etwas im Postausgang, fragt das Programm vorher nach (der
  Befehl `abmelden` verweigert ohne `trotzdem` mit `postausgang:<Anzahl>`).
- **Desktopbenachrichtigungen** zeigen standardmässig keinen Inhalt
  (Einstellung `hinweise.ohneInhalt`): Sie stehen auch auf dem Sperrbildschirm.
- **CI:** Für `pull_request` nie eigene Läufer; fremde Actions immer auf den
  vollen Commit gepinnt; `contents: write` nur in Release-Jobs.
- **Offline:** `cockpit` merkt sich jede erfolgreiche GET-Antwort
  verschlüsselt (`src-tauri/src/ablage.rs`) und liefert sie ohne Verbindung
  mit `offline: <Zeit>`. Ohne Verbindung und ohne Ablage kommt der Fehler
  `offline` (im Webview `Offline`). Schreibendes geht offline nie still
  verloren: Mails in den Postausgang, alles andere zeigt den Fehler.
- **Update-Schlüssel:** nur als GitHub-Secret, keine Kopie. Den öffentlichen
  Schlüssel in `tauri.conf.json` nie ändern, ohne dass Stefan es will — sonst
  nehmen installierte Programme keine Updates mehr an.

## Befehle

```bash
npm test          # node:test, reine Logik in src/lib
npm run typecheck
npm run dev       # Modell im Browser, Port 1420
npx tauri build   # braucht Rust; unter Linux libwebkit2gtk-4.1-dev, libdbus-1-dev
cd src-tauri && cargo test   # Rust-Logik (PKCE, Pfadprüfung, Dateinamen)
```

Vor jedem Commit: Typprüfung und Tests.

## Sprache, Commits, Zweige

Wie im Cockpit: Deutsch, Schweizer Rechtschreibung (ss statt ß),
Commit-Titel `typ(bereich): was sich ändert`, Kommentare erklären das Warum.
Arbeit auf eigenem Zweig, PR nach `dev`, Stefan prüft und führt zusammen.
