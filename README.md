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
| 5 ✅ | Offline lesen (Mail, Kalender, Kontakte, Aufgaben, verschlüsselt), Postausgang, Desktopbenachrichtigungen für neue Mail (je Postfach) und Erinnerungen, automatische Updates, Linux ARM64, Signieren für macOS vorbereitet |
| 6 ✅ | Ordner anlegen, umbenennen und löschen, Drucken im Memoformat (auch als PDF), QuickSteps, Signaturen je Postfach, Laut vorlesen, «Offline arbeiten», Hilfe und Feedback |

## Kalender

Der eigene Kalender läuft im Cockpit mit dem Token der Person, die Kalender der geteilten Postfächer mit dem Anwendungsrecht `Calendars.ReadWrite` des Cockpits, nach der Prüfung des Vollzugriffs. Zeiten gehen als Schweizer Wandzeit (`W. Europe Standard Time`) hin und her, damit Serien die Sommerzeit überstehen.

Erinnerungen kommen aus dem Standardkalender des eigenen Postfachs, solange Babsy Mail läuft — auch wenn gerade die E-Mail offen ist. «Schliessen» und «Erneut erinnern» merkt sich das Programm lokal.

## Personen und Aufgaben

**Kontakte** kommen aus Microsoft 365: die eigenen mit dem Token der Person (`Contacts.ReadWrite`), die der geteilten Postfächer mit dem Anwendungsrecht `Contacts.ReadWrite` des Cockpits, nach der Prüfung des Vollzugriffs. Das **Babsy-Verzeichnis** ist das Kontaktverzeichnis des Cockpits und erscheint nur bei Personen, die es dort lesen dürfen; ändern lässt es sich nur im Cockpit, aber jede Person lässt sich in die eigenen Kontakte übernehmen.

**Aufgaben** sind Microsoft To Do (`Tasks.ReadWrite`), immer die eigenen. Gekennzeichnete E-Mails legt Exchange selbst in der Liste «Gekennzeichnete E-Mail» ab. Darunter steht, was im Cockpit auf eine Bewilligung wartet; der Link öffnet die Seite im Browser.

Wer sich vor der Erweiterung angemeldet hat, muss sich einmal ab- und wieder anmelden, damit das Token die neuen Rechte trägt.

## Offline und Postausgang

Was Babsy Mail einmal vom Cockpit gelesen hat — Ordner, Mailliste, geöffnete Nachrichten, Kalender, Kontakte, Aufgaben —, liegt in einer Ablage auf dem Gerät. Antwortet das Cockpit nicht, zeigt das Programm diesen Stand und in der Statusleiste «Offline – Stand 14:32».

Die Ablage ist verschlüsselt (XChaCha20-Poly1305); der Schlüssel liegt wie das Sitzungstoken im Schlüsselbund des Systems. Sie ist je Konto getrennt, hält höchstens 200 MB (das Älteste fällt zuerst heraus) und verschwindet beim Abmelden ganz (`src-tauri/src/ablage.rs`).

Ohne Verbindung lassen sich Mails schreiben, beantworten und weiterleiten (das Zitat kommt aus der gemerkten Nachricht). «Senden» legt sie in den **Postausgang**; das Hauptfenster schickt sie los, sobald das Cockpit wieder antwortet, spätestens nach einer Minute — oder sofort mit **F9**. Anlagen anfügen geht erst wieder mit Verbindung. Termine, Kontakte und Aufgaben sind offline nur lesbar.

Mit **Offline arbeiten** (*Senden/Empfangen*) bleibt das Programm auch mit Verbindung beim gemerkten Stand: Gelesenes kommt aus der Ablage, Mails warten im Postausgang. Die Einstellung gilt für alle Fenster und bleibt über einen Neustart erhalten.

## Ordner, Drucken, QuickSteps und Signaturen

**Ordner** legt man über *Ordner → Neuer Ordner* oder das Kontextmenü im Ordnerbereich an — als Unterordner des gewählten Ordners. Eigene Ordner lassen sich umbenennen und löschen; wie in Outlook wandert ein gelöschter Ordner samt Inhalt in «Gelöschte Elemente». Standardordner bleiben, wie sie sind.

**Drucken** (Strg+P, im Hauptfenster und im Lesefenster, oder *Datei → Drucken*) öffnet die Nachricht im Memoformat mit Absender, Empfängern und Anlagen und gleich den Druckdialog des Systems; dort lässt sie sich auch als PDF speichern.

**QuickSteps** (*Start → QuickSteps*) erledigen mehrere Handgriffe auf einen Klick: als gelesen markieren, kennzeichnen, kategorisieren, verschieben, löschen, antworten, weiterleiten, neue Nachricht. «An Vorgesetzte(n)» und «Teamnachricht» fragen beim ersten Mal nach den Empfängern. Ordner stehen als Standardordner oder Name im QuickStep, darum wirkt derselbe QuickStep in jedem Postfach. QuickSteps liegen wie in Outlook nur auf dem Gerät.

**Signaturen** (*Datei → Optionen → Signaturen…* oder im Verfassen-Fenster) lassen sich je Postfach als Standard für neue Nachrichten und für Antworten festlegen. Beim Wechsel des Absenders tauscht das Verfassen-Fenster die Signatur aus. Auch sie liegen nur auf dem Gerät.

**Laut vorlesen** nutzt die Sprachausgabe des Systems; ist dort keine deutsche Stimme eingerichtet, liest die Standardstimme.

## Benachrichtigungen

Neue ungelesene Mail im Posteingang meldet Babsy Mail als Desktopbenachrichtigung des Systems — für das eigene Postfach von Anfang an, für geteilte Postfächer nach Wahl unter *Datei → Optionen → Nachrichteneingang*. Nachgesehen wird alle zwei Minuten, solange das Programm läuft; mehr als drei auf einmal fasst es zusammen. Fällige Erinnerungen kommen zusätzlich als Desktopbenachrichtigung (abschaltbar).

Ein Klick auf die Benachrichtigung öffnet die Mail nicht — das Benachrichtigungs-Plugin von Tauri meldet Klicks auf dem Desktop nicht ans Programm zurück.

## Updates

Unter Windows und Linux sucht Babsy Mail 20 Sekunden nach dem Start und danach alle sechs Stunden ein neueres Release (`latest.json` im neuesten GitHub-Release) und fragt dann in einer Leiste: *Jetzt aktualisieren* oder *Später*. *Datei → Kontoinformationen → Updateoptionen* sucht sofort. Dafür muss das Repo öffentlich sein.

Jedes Update ist mit dem Update-Schlüssel signiert; das Programm prüft die Signatur gegen den öffentlichen Schlüssel in `src-tauri/tauri.conf.json` und nimmt nichts anderes an. Der private Schlüssel liegt nur als GitHub-Secret `TAURI_SIGNING_PRIVATE_KEY` (mit `…_PASSWORD`) — es gibt keine Kopie. Geht er verloren: neuen erzeugen (`npx tauri signer generate`), öffentlichen Schlüssel ersetzen, und alle Installationen einmal von Hand neu installieren.

Unter Linux aktualisieren sich AppImage, deb und rpm selbst; deb und rpm fragen dabei nach dem Administratorpasswort.

Auf dem Mac aktualisiert der App Store. Das Update-Plugin ist dort gar nicht eingebaut, weil Apple im App Store keinen eigenen Update-Weg zulässt. Mac-Installationen aus GitHub-Releases bis 0.7.x bekommen keine Updates mehr; sie werden einmal durch die Fassung aus dem App Store ersetzt.

## Signieren

| System | Stand |
|---|---|
| **macOS** | Nur über den **Mac App Store**, nicht gelistet (Entscheid 15.12.2026), mit dem Apple-Konto von Apptive. Siehe «Mac App Store» unten. |
| **Windows** | Vorerst unsigniert — SmartScreen warnt beim ersten Start. Mögliche Wege später: Azure Artifact Signing oder ein OV-Zertifikat mit Cloud-Schlüssel (z. B. SSL.com eSigner). |
| **Linux** | Keine Signatur üblich; die Updates sind über den Update-Schlüssel geschützt. |

## Mac App Store

Babsy Mail läuft auf dem Mac in der Sandbox des App Store. Die Rechte stehen in `src-tauri/macos/AppStore.entitlements.vorlage`: Netz als Client, ein lokaler Port für «Im Browser anmelden», Dateien nur über den Dateidialog, Drucken. Der Job `mac-app-store` in `release.yml` signiert, baut ein `.pkg` und lädt es zu App Store Connect hoch. Ins GitHub-Release kommt keine Mac-Datei.

**Einmal einrichten** (bei Apple, Team Apptive):

1. **Zertifikate** am Mac in Xcode: *Einstellungen → Accounts → Team Apptive → Manage Certificates → +*. Einmal **Apple Distribution** anlegen, einmal **Mac Installer Distribution**. Danach beide in der Schlüsselbundverwaltung unter *Meine Zertifikate* je als `.p12` mit Passwort exportieren.
2. **App-ID** auf developer.apple.com unter *Identifiers → +*: Typ *App IDs* → *App*, Bundle ID **explizit** `ch.babsy.mail`, keine Zusatzfunktionen.
3. **Profil** unter *Profiles → +*: **Mac App Store Connect**, App-ID `ch.babsy.mail`, das Apple-Distribution-Zertifikat. Die `.provisionprofile`-Datei herunterladen.
4. **App anlegen** in App Store Connect: *Apps → + → Neue App*, Plattform macOS, Name «Babsy Mail», Bundle-ID `ch.babsy.mail`, SKU z. B. `babsy-mail`.
5. **Nicht gelistet** beantragen: developer.apple.com/contact/request/unlisted-app. Erst nach der Zusage einreichen.
6. **Secrets** setzen, siehe unten.
7. **Prüf-Konto:** ein Babsy-Konto nur für Apple, mit einem Test-Postfach ohne echte Daten. Die Zugangsdaten kommen in App Store Connect unter *App-Review-Informationen*. Apple muss sich ohne Authenticator-App anmelden können.

**Secrets** (Repo → Settings → Secrets and variables → Actions):

| Secret | Inhalt |
|---|---|
| `APPLE_DIST_CERTIFICATE` | `.p12` von «Apple Distribution», als Base64 |
| `APPLE_DIST_CERTIFICATE_PASSWORD` | Passwort dieser `.p12` |
| `APPLE_INSTALLER_CERTIFICATE` | `.p12` von «Mac Installer Distribution», als Base64 |
| `APPLE_INSTALLER_CERTIFICATE_PASSWORD` | Passwort dieser `.p12` |
| `APPLE_PROVISIONING_PROFILE` | `.provisionprofile` als Base64 |
| `APPLE_TEAM_ID` | Team-ID von Apptive (10 Zeichen) |
| `APPLE_ID`, `APPLE_PASSWORD` | Apple-ID und App-spezifisches Passwort (appleid.apple.com) zum Hochladen |
| `APPLE_API_KEY`, `APPLE_API_ISSUER`, `APPLE_API_PRIVATE_KEY` | statt Apple-ID, sobald der Account Holder den API-Zugang freigeschaltet hat: Schlüssel-ID, Issuer-ID, Inhalt der `AuthKey_….p8` |

Base64 am Mac: `base64 -i Datei.p12 | gh secret set APPLE_DIST_CERTIFICATE -R BabsyIT/babsy-mail-client`. Fehlt `APPLE_DIST_CERTIFICATE`, überspringt der Job die Mac-Fassung, und das Release für Windows und Linux läuft trotzdem.

Nach jedem Release erscheint der Build in App Store Connect unter *TestFlight* bzw. bei der Version. Dort zur Prüfung einreichen.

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

Die Installer für Windows, Linux und Linux ARM64 stehen unter [Releases](https://github.com/BabsyIT/babsy-mail-client/releases). Jeder Stand auf `main` wird ein Release `vX.Y.Z` (`.github/workflows/release.yml`).

Für die Mitarbeiterseite gibt es dieselben Installer zusätzlich unter festem Namen, die immer auf die neueste Fassung zeigen:

| System | Link |
|---|---|
| Windows | https://github.com/BabsyIT/babsy-mail-client/releases/latest/download/Babsy-Mail-Windows.exe |
| macOS | https://github.com/BabsyIT/babsy-mail-client/releases/latest/download/Babsy-Mail-macOS.dmg |
| Linux (Debian, Ubuntu) | https://github.com/BabsyIT/babsy-mail-client/releases/latest/download/Babsy-Mail-Linux.deb |
| Linux (Fedora) | https://github.com/BabsyIT/babsy-mail-client/releases/latest/download/Babsy-Mail-Linux.rpm |
| Linux (andere) | https://github.com/BabsyIT/babsy-mail-client/releases/latest/download/Babsy-Mail-Linux.AppImage |

Diese Links nicht ändern. Nach jedem Release legt `.github/workflows/sharepoint.yml` dieselben Dateien und die Anleitung für Mitarbeitende (Word, Babsy-CI) in die SharePoint-Bibliothek; Einrichtung in [docs/sharepoint.md](docs/sharepoint.md).

Die Versionsnummer steht in `src-tauri/tauri.conf.json`, `package.json` und `src-tauri/Cargo.toml` — alle drei gleich, das prüft `node scripts/version.mjs`. **Vor dem Überführen nach `main` die Version erhöhen**; eine schon veröffentlichte Nummer wird nicht überschrieben, der Lauf bricht dann ab.

PRs und Pushes auf `dev` bauen die Installer ebenfalls (`.github/workflows/build.yml`); dort hängen sie nur als Artefakte am Lauf.

**Eigene Läufer:** Mit der Repo-Variable `EIGENE_LAEUFER=ja` baut die App-Store-Fassung für macOS auf dem Babsy-Mac-mini (`self-hosted, macOS, mac-mini`) und Linux ARM64 auf den eigenen ARM-Läufern (`self-hosted, Linux, ARM64`). Ohne die Variable baut macOS bei GitHub, und Linux ARM64 fällt weg — erst setzen, wenn das Repo in der Läufergruppe der Organisation freigegeben ist, sonst warten die Jobs endlos. Für Pull Requests (auch aus dem eigenen Repo) laufen die Workflows nur bei GitHub, nie auf eigenen Läufern — eigene Läufer bauen nur bei Pushes auf `dev`/`main` und beim Start von Hand. Weil ein PR seine eigene Fassung der Workflow-Datei mitbringt, hängt der Schutz vor fremdem Code an den Repo-Einstellungen: Freigabe für Läufe von Personen ausserhalb der Organisation, die Läufergruppe nur für ausgewählte Workflows auf `dev`/`main`, Läufer nur für einen Job (ephemer). Auf dem ARM-Läufer müssen `libwebkit2gtk-4.1-dev librsvg2-dev patchelf libdbus-1-dev` installiert sein (oder `sudo` ohne Passwort erlaubt).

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
| `src-tauri/src/ablage.rs` | Verschlüsselte Offline-Ablage und Postausgang |
| `src/components/hintergrund.ts` | Postausgang leeren, neue Mail melden, Erinnerungen, Updates |
| `scripts/latest-json.mjs` | `latest.json` für die Updates, nach dem Bau aller Systeme |
| `assets/` | Programmsymbol |

React mit [Fluent UI](https://react.fluentui.dev) und den [Fluent-Icons](https://github.com/microsoft/fluentui-system-icons) (beide MIT) — dieselben Bausteine, mit denen Microsoft seine Office-Oberflächen baut. Name, Logo und Office-Symbole von Microsoft verwenden wir nicht.

## Lizenz

AGPL-3.0, wie das Management Cockpit. Die mitgelieferte Schrift Carlito steht unter der SIL Open Font License (`src/fonts/OFL.txt`).
