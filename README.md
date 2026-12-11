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
| 3 | Kalender |
| 4 | Personen und Aufgaben |
| 5 | Offline, Benachrichtigungen, signierte Installer |

## Anmeldung

Babsy Mail arbeitet nur mit dem produktiven Cockpit (`cockpit.babsy.ch`). Das Testsystem wechselt mit jedem Push auf `dev` und taugt nicht für den Mailalltag; neue Routen müssen darum erst in `main` sein, bevor das Programm sie nutzt.

Wie die Cockpit-App: Microsoft Entra mit PKCE, das Token geht einmal an `POST /api/mobile/auth`, danach arbeitet das Programm mit einer Cockpit-Sitzung (30 Tage). Die liegt im Schlüsselbund des Systems; das Entra-Token wird nicht gespeichert.

| Weg | Wo | Rückleitung |
|---|---|---|
| **Anmelden** (Standard) | eigenes Fenster; unter Windows mit Passkey und Sicherheitsschlüssel (WebView2, Windows Hello), unter macOS und Linux mit Passwort und Authenticator-App | `https://login.microsoftonline.com/common/oauth2/nativeclient` |
| **Im Browser anmelden** | Standardbrowser, für Passkeys unter macOS und Linux | `http://localhost:<zufälliger Port>` |

Beide Rückleitungen stehen in der App-Registrierung des Cockpits unter *Authentifizierung → Mobile- und Desktopanwendungen*: `nativeclient` angehakt, `http://localhost` ohne Port. Nicht unter *Web*: Dort verlangt Entra beim Einlösen des Codes das Client-Geheimnis, das ein Desktopprogramm nicht haben darf.

**Offen:** Der Browser-Weg scheitert zurzeit mit `AADSTS50011 … redirect URI 'http://localhost:<port>' … does not match`, obwohl `http://localhost` so eingetragen ist und Entra bei `localhost` laut Microsoft den Port nicht vergleicht. Darum ist seit 0.3.0 das Fenster überall der Standard.

Wer sich zum ersten Mal anmeldet, muss vorher einmal im Cockpit im Browser angemeldet gewesen sein — erst dann hat das Cockpit das Token, mit dem es die Postfächer liest.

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
