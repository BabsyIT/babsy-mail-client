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

**Anklickbares Modell mit Beispieldaten.** Oberfläche und Bedienung stehen, die Daten sind erfunden. Die Anbindung ans Cockpit kommt mit Etappe 1.

| Etappe | Inhalt |
|---|---|
| **Modell** ✅ | Outlook-2024-Oberfläche in Babsy-Farben, Beispieldaten, Tastenkürzel, KeyTips, Verfassen, Backstage, Farbschemata |
| 1 | Anmeldung über Entra, Daten aus `/api/mailbox-client`, eigene Fenster für Lesen und Verfassen, Menüband-Überlauf |
| 2 | Mail vollständig: Unterhaltungen, Kennzeichnen und Kategorien serverseitig, Suche mit Filtern, Regeln, Abwesenheitsnotiz |
| 3 | Kalender |
| 4 | Personen und Aufgaben |
| 5 | Offline, Benachrichtigungen, signierte Installer |

## Bauen

```bash
npm install
npm run dev          # im Browser: http://localhost:1420
npm test             # reine Logik, node:test
npm run typecheck
npx tauri dev        # als Desktop-Programm (braucht Rust und unter Linux webkit2gtk)
npx tauri build      # Installer für das eigene System
```

Die Installer für alle drei Systeme baut GitHub Actions bei jedem Push (`.github/workflows/build.yml`); sie hängen als Artefakte am Lauf.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/components/` | Oberfläche: Titelleiste, Menüband, Ordnerbereich, Mailliste, Lesebereich, Verfassen, Backstage |
| `src/data/` | Datentypen (deckungsgleich mit dem Cockpit), Datenquelle, Beispieldaten |
| `src/lib/` | Reine Logik mit Tests daneben |
| `src/theme.ts` | Babsy-Farben als Fluent-Theme |
| `src-tauri/` | Das Desktop-Gerüst (Tauri 2) |
| `assets/` | Programmsymbol |

React mit [Fluent UI](https://react.fluentui.dev) und den [Fluent-Icons](https://github.com/microsoft/fluentui-system-icons) (beide MIT) — dieselben Bausteine, mit denen Microsoft seine Office-Oberflächen baut. Name, Logo und Office-Symbole von Microsoft verwenden wir nicht.

## Lizenz

AGPL-3.0, wie das Management Cockpit. Die mitgelieferte Schrift Carlito steht unter der SIL Open Font License (`src/fonts/OFL.txt`).
