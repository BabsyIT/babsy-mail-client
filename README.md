<p align="center">
  <img src="assets/icon.svg" alt="Babsy Mail" width="112">
</p>

<h1 align="center">Babsy Mail Client</h1>

<p align="center">E-Mail-Programm für Windows, macOS und Linux — bedient sich wie Outlook 2024,<br>
arbeitet mit dem eigenen Postfach und den geteilten Postfächern aus dem Babsy Management Cockpit.</p>

---

![Hauptfenster](docs/bilder/hauptfenster.png)

<details>
<summary>Weitere Ansichten: Allen antworten, Farbschema Dunkelgrau</summary>

![Allen antworten im eigenen Fenster](docs/bilder/antworten.png)

![Farbschema Dunkelgrau mit dem geteilten Postfach administration@](docs/bilder/dunkelgrau.png)

</details>

## Worum es geht

Im Verein arbeiten viele Menschen mit mehreren geteilten Postfächern (`administration@`, `finanzen@`, `hr@` …). Ins echte Outlook lassen sich die nicht zuverlässig per Skript einhängen, und unter Linux und auf dem Mac gar nicht (siehe `memory/shared-mailboxes-endanwender.md` im Cockpit). Babsy Mail zeigt alle Postfächer, auf die jemand im Cockpit Vollzugriff hat, in einem Programm — mit der Bedienung, die alle aus Outlook kennen: Menüband, Ordnerbereich, Mailliste, Lesebereich, Tastenkürzel.

Die Kontoeinrichtung von Outlook fällt weg. Angemeldet wird über das Cockpit (Microsoft 365); welche Postfächer jemand sieht, regelt das Cockpit.

## Stand

**Etappe 1: echte Postfächer.** Das Desktopprogramm meldet sich an und arbeitet mit den Daten aus dem Cockpit. Im Browser (`npm run dev`) läuft weiter das Modell mit Beispieldaten.

| Etappe | Inhalt |
|---|---|
| **Modell** ✅ | Outlook-2024-Oberfläche in Babsy-Farben, Beispieldaten, Tastenkürzel, KeyTips, Verfassen, Backstage, Farbschemata |
| **1** ✅ | Anmeldung (Passkey, Sicherheitsschlüssel), Daten aus `/api/mailbox-client`, Verfassen über Entwürfe mit automatischem Sichern, Anlagen öffnen, speichern und anfügen, eigene Fenster für Lesen und Verfassen, Menüband-Überlauf |
| 2 ✅ | Mail vollständig: Unterhaltungen, Kategorien (Liste im Postfach), Filter, Regeln, Abwesenheitsnotiz — braucht Cockpit-PRs #532 und #533 |
| 3 ✅ | Kalender: Tag, Arbeitswoche, Woche, Monat, Datumsnavigator, eigene und geteilte Kalender übereinander, Termine anlegen, ändern, verschieben (Ziehen) und löschen, Besprechungen mit Teams, Zusagen/Ablehnen auch aus der Einladungsmail, Serien, Erinnerungen, Terminplanung mit Frei/Gebucht — braucht Cockpit-PR #538 |
| 4 ✅ | Personen: eigene Kontakte und die der geteilten Postfächer, Babsy-Verzeichnis aus dem Cockpit, Visitenkarte, Kontakte bearbeiten, Adressvorschläge, Adressbuch und «Namen überprüfen» beim Verfassen. Aufgaben: Microsoft To Do mit Listen, Fälligkeit, Erinnerung, Wichtigkeit, gekennzeichnete E-Mails und die offenen Bewilligungen aus dem Cockpit — braucht Cockpit-PR #539 |
| 5 | Offline, Benachrichtigungen, signierte Installer |

## Kalender

Der eigene Kalender läuft im Cockpit mit dem Token der Person, die Kalender der geteilten Postfächer mit dem Anwendungsrecht `Calendars.ReadWrite` des Cockpits, nach der Prüfung des Vollzugriffs. Zeiten gehen als Schweizer Wandzeit (`W. Europe Standard Time`) hin und her, damit Serien die Sommerzeit überstehen.

Erinnerungen kommen aus dem Standardkalender des eigenen Postfachs, solange Babsy Mail läuft — auch wenn gerade die E-Mail offen ist. «Schliessen» und «Erneut erinnern» merkt sich das Programm lokal.

## Personen und Aufgaben

**Kontakte** kommen aus Microsoft 365: die eigenen mit dem Token der Person (`Contacts.ReadWrite`), die der geteilten Postfächer mit dem Anwendungsrecht `Contacts.ReadWrite` des Cockpits, nach der Prüfung des Vollzugriffs. Das **Babsy-Verzeichnis** ist das Kontaktverzeichnis des Cockpits und erscheint nur bei Personen, die es dort lesen dürfen; ändern lässt es sich nur im Cockpit, aber jede Person lässt sich in die eigenen Kontakte übernehmen.

**Aufgaben** sind Microsoft To Do (`Tasks.ReadWrite`), immer die eigenen. Gekennzeichnete E-Mails legt Exchange selbst in der Liste «Gekennzeichnete E-Mail» ab. Darunter steht, was im Cockpit auf eine Bewilligung wartet; der Link öffnet die Seite im Browser.

Wer sich vor der Erweiterung angemeldet hat, muss sich einmal ab- und wieder anmelden, damit das Token die neuen Rechte trägt.

## Anmeldung

Babsy Mail arbeitet nur mit dem produktiven Cockpit (`cockpit.babsy.ch`). Das Testsystem wechselt mit jedem Push auf `dev` und taugt nicht für den Mailalltag; neue Routen müssen darum erst in `main` sein, bevor das Programm sie nutzt.

Microsoft Entra mit PKCE unter der produktiven App-Registrierung **«cockpit.babsy.ch»** (`8701ce18-…`). Das Programm holt nur den Anmeldecode und schickt ihn an `POST /api/mobile/code`; das Cockpit löst ihn mit seinem Geheimnis ein, legt bei der ersten Anmeldung Benutzer und Person an und behält das Refresh-Token für die Postfächer. Zurück kommt eine Cockpit-Sitzung (30 Tage), die im Schlüsselbund des Systems liegt. Eine vorherige Anmeldung im Cockpit im Browser ist nicht nötig.

| Weg | Wo | Rückleitung |
|---|---|---|
| **Anmelden** (Standard) | eigenes Fenster; unter Windows mit Passkey und Sicherheitsschlüssel (WebView2, Windows Hello), unter macOS und Linux mit Passwort und Authenticator-App | `https://login.microsoftonline.com/common/oauth2/nativeclient` |
| **Im Browser anmelden** | Standardbrowser, für Passkeys unter macOS und Linux | `http://localhost:<zufälliger Port>` |

Beide Rückleitungen stehen in der Registrierung «cockpit.babsy.ch» unter *Authentifizierung → **Web***: `https://login.microsoftonline.com/common/oauth2/nativeclient` und `http://localhost` ohne Port. Nicht unter «Mobile- und Desktopanwendungen»: Das Cockpit löst den Code mit dem Client-Geheimnis ein, und Codes für öffentliche Clients lehnt Entra dann ab (AADSTS700025). Das Geheimnis bleibt auf dem Server, das Programm sieht es nie.

Bis 0.3.0 stand im Programm die Client-ID des Test-Cockpits — daher die Meldungen `AADSTS50011 … redirect URI … does not match`.

## Bauen

```bash
npm install
npm run dev          # im Browser: http://localhost:1420
npm test             # reine Logik, node:test
npm run typecheck
npx tauri dev        # als Desktop-Programm (braucht Rust und unter Linux webkit2gtk, libdbus)
cd src-tauri && cargo test
npx tauri build      # Installer für das eigene System
```

## Herunterladen und Releases

Die Installer für Windows, macOS und Linux stehen unter [Releases](https://github.com/BabsyIT/babsy-mail-client/releases). Jeder Stand auf `main` wird ein Release `vX.Y.Z` (`.github/workflows/release.yml`).

Die Versionsnummer steht in `src-tauri/tauri.conf.json`, `package.json` und `src-tauri/Cargo.toml` — alle drei gleich, das prüft `node scripts/version.mjs`. **Vor dem Überführen nach `main` die Version erhöhen**; eine schon veröffentlichte Nummer wird nicht überschrieben, der Lauf bricht dann ab.

PRs und Pushes auf `dev` bauen die Installer ebenfalls (`.github/workflows/build.yml`); dort hängen sie nur als Artefakte am Lauf.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/components/` | Oberfläche: Titelleiste, Menüband, Ordnerbereich, Mailliste, Lesebereich, Verfassen, Backstage |
| `src/Nebenfenster.tsx` | Die eigenen Fenster für Lesen und Verfassen (`index.html?fenster=…`) |
| `src/data/` | Datentypen (deckungsgleich mit dem Cockpit), Datenquelle, Beispieldaten |
| `src/lib/` | Reine Logik mit Tests daneben |
| `src/theme.ts` | Babsy-Farben als Fluent-Theme |
| `src-tauri/src/anmeldung.rs` | Anmeldung bei Entra, Tausch gegen die Cockpit-Sitzung |
| `src-tauri/src/cockpit.rs` | Alle Anfragen ans Cockpit, Anlagen öffnen, speichern, anfügen |
| `src-tauri/src/sitzung.rs` | Sitzungstoken im Schlüsselbund |
| `assets/` | Programmsymbol |

React mit [Fluent UI](https://react.fluentui.dev) und den [Fluent-Icons](https://github.com/microsoft/fluentui-system-icons) (beide MIT) — dieselben Bausteine, mit denen Microsoft seine Office-Oberflächen baut. Name, Logo und Office-Symbole von Microsoft verwenden wir nicht.

## Lizenz

AGPL-3.0, wie das Management Cockpit. Die mitgelieferte Schrift Carlito steht unter der SIL Open Font License (`src/fonts/OFL.txt`).
