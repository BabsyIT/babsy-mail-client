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
  `api/src/lib/services/mailbox.service.ts` im Cockpit.
- **Fremdes HTML** (Mailtexte, Zitate) nur in einem `iframe` mit `sandbox`
  ohne `allow-scripts` — nie mit `dangerouslySetInnerHTML`.

## Befehle

```bash
npm test          # node:test, reine Logik in src/lib
npm run typecheck
npm run dev       # Modell im Browser, Port 1420
npx tauri build   # braucht Rust; unter Linux libwebkit2gtk-4.1-dev
```

Vor jedem Commit: Typprüfung und Tests.

## Sprache, Commits, Zweige

Wie im Cockpit: Deutsch, Schweizer Rechtschreibung (ss statt ß),
Commit-Titel `typ(bereich): was sich ändert`, Kommentare erklären das Warum.
Arbeit auf eigenem Zweig, PR nach `dev`, Stefan prüft und führt zusammen.
