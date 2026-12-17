// Die Installationsanleitung für die Mitarbeitenden als Word-Datei im
// Babsy-CI (wie die Vorlagen in BabsyIT/design, documents/build-docx.js:
// Calibri, Mint/Purpur, Wortmarke mit Herz, Fusszeile des Vereins).
//
// sharepoint.mjs erzeugt sie bei jedem Abgleich neu, mit den aktuellen
// Versionen und den Links auf die Dateien in der SharePoint-Bibliothek.
// Den Text hier pflegen, nicht in SharePoint: Dort wird er überschrieben.

import {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, Footer, LevelFormat, Packer,
  PageOrientation, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, VerticalAlign, WidthType,
} from 'docx'

// Marken-Tokens wie in design/css/babsy.css
const MINT = '009FAD', MINT600 = '00808B', PURPUR = 'A71A80', GRAU = '706F6F'
const GRAULT = 'C9C9C9', INK = '1F2323', SOFT = 'E6F6F7', WARN = 'FDF6E3', WARNTEXT = '8A6400'
const FONT = 'Calibri'
const BREITE = 9638 // A4 minus 2 × 20 mm, in DXA

const OHNE = {
  top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE },
  left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE },
  insideHorizontal: { style: BorderStyle.NONE }, insideVertical: { style: BorderStyle.NONE },
}

/** Die Dateien in der Bibliothek, in der Reihenfolge der Download-Tabelle. */
export const DATEIEN = [
  { name: 'Babsy-Mail-Windows.exe', geraet: 'Windows 10 und 11', art: 'desktop' },
  { name: 'Babsy-Mail-macOS.dmg', geraet: 'Mac (Apple-Chip und Intel)', art: 'desktop' },
  { name: 'Babsy-Mail-Linux.deb', geraet: 'Linux: Ubuntu, Debian', art: 'desktop' },
  { name: 'Babsy-Mail-Linux.rpm', geraet: 'Linux: Fedora', art: 'desktop' },
  { name: 'Babsy-Mail-Linux.AppImage', geraet: 'Linux: andere', art: 'desktop' },
  { name: 'Babsy-Mail-Android.apk', geraet: 'Android-Telefon (ab Android 8)', art: 'android' },
]

export const ANLEITUNG = 'Babsy Mail installieren.docx'

// Kleiner Textsatz: **fett** und *kursiv*, sonst Klartext.
function laeufe(text, o = {}) {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).filter(Boolean).map((s) => {
    if (s.startsWith('**')) return new TextRun({ text: s.slice(2, -2), bold: true, font: FONT, ...o })
    if (s.startsWith('*')) return new TextRun({ text: s.slice(1, -1), italics: true, font: FONT, ...o })
    return new TextRun({ text: s, font: FONT, ...o })
  })
}

const absatz = (text, o = {}) => new Paragraph({ spacing: { after: 120 }, children: laeufe(text), ...o })

function wortmarke(groesse = 44) {
  const r = (text, color) => new TextRun({ text, bold: true, color, size: groesse, font: FONT })
  return new Paragraph({ spacing: { after: 40 }, children: [r('babs', MINT), r('♥', PURPUR), r('y', MINT)] })
}

const linie = () => new Paragraph({
  spacing: { before: 60, after: 200 },
  border: { bottom: { color: MINT, style: BorderStyle.SINGLE, size: 18, space: 1 } },
  children: [],
})

const titel = (text) => new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text, bold: true, size: 44, color: INK, font: FONT })] })

const ueberschrift = (text) => new Paragraph({
  keepNext: true,
  spacing: { before: 320, after: 120 },
  children: [new TextRun({ text, bold: true, size: 30, color: MINT600, font: FONT })],
})

// Hinweiskasten wie .alert: Fläche hell, Linie links.
function kasten(text, { flaeche = SOFT, rand = MINT, farbe = '004047' } = {}) {
  return new Paragraph({
    spacing: { before: 120, after: 160 },
    shading: { type: ShadingType.CLEAR, color: 'auto', fill: flaeche },
    border: { left: { color: rand, style: BorderStyle.SINGLE, size: 24, space: 8 } },
    indent: { left: 160, right: 160 },
    children: laeufe(text, { color: farbe }),
  })
}

// Jede Schrittliste beginnt wieder bei 1 (eigene Instanz der Nummerierung).
let liste = 0
function schritte(zeilen) {
  liste += 1
  return zeilen.map((z) => new Paragraph({
    numbering: { reference: 'schritte', level: 0, instance: liste },
    spacing: { after: 80 },
    children: laeufe(z),
  }))
}

const punkte = (zeilen) => zeilen.map((z) => new Paragraph({
  numbering: { reference: 'punkte', level: 0 }, spacing: { after: 80 }, children: laeufe(z),
}))

function zelle(kinder, breite, fuellung) {
  return new TableCell({
    width: { size: breite, type: WidthType.DXA },
    verticalAlign: VerticalAlign.CENTER,
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    shading: fuellung ? { type: ShadingType.CLEAR, color: 'auto', fill: fuellung } : undefined,
    borders: { top: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE },
      bottom: { color: 'E9E9E9', style: BorderStyle.SINGLE, size: 4 } },
    children: kinder,
  })
}

function downloadTabelle(links) {
  const b1 = 4200, b2 = BREITE - b1
  const kopf = new TableRow({
    tableHeader: true,
    children: ['Gerät', 'Datei'].map((k, i) => zelle([new Paragraph({ children: [new TextRun({ text: k, bold: true, color: 'FFFFFF', font: FONT })] })], i ? b2 : b1, MINT600)),
  })
  const zeilen = DATEIEN.map((d) => {
    const url = links[d.name]
    const datei = url
      ? new Paragraph({ children: [new ExternalHyperlink({ link: url, children: [new TextRun({ text: d.name, style: 'Hyperlink', font: FONT })] })] })
      : new Paragraph({ children: [new TextRun({ text: 'folgt', italics: true, color: GRAU, font: FONT })] })
    return new TableRow({ children: [zelle([absatz(d.geraet, { spacing: { after: 0 } })], b1), zelle([datei], b2)] })
  })
  return new Table({ width: { size: BREITE, type: WidthType.DXA }, columnWidths: [b1, b2], rows: [kopf, ...zeilen] })
}

function fusszeile(stand) {
  const spalte = (kopf, zeilen) => new TableCell({
    width: { size: BREITE / 3, type: WidthType.DXA }, borders: OHNE,
    children: [
      new Paragraph({ spacing: { after: 20 }, children: [new TextRun({ text: kopf, bold: true, size: 13, color: '565656', font: FONT })] }),
      ...zeilen.map((l) => new Paragraph({ spacing: { after: 10 }, children: [new TextRun({ text: l, size: 13, color: GRAU, font: FONT })] })),
    ],
  })
  return new Footer({
    children: [
      new Paragraph({ border: { top: { color: GRAULT, style: BorderStyle.SINGLE, size: 6, space: 1 } }, spacing: { after: 60 }, children: [] }),
      new Table({
        width: { size: BREITE, type: WidthType.DXA }, columnWidths: [BREITE / 3, BREITE / 3, BREITE / 3], borders: OHNE,
        rows: [new TableRow({ children: [
          spalte('Verein Babsy', ['Weidenweg 28', '4303 Kaiseraugst']),
          spalte('Kontakt', ['hallo@babsy.ch', 'www.babsy.ch']),
          spalte('Babsy Mail', [`Stand ${stand}`, 'Wird automatisch erzeugt']),
        ] })],
      }),
    ],
  })
}

/**
 * Baut die Anleitung.
 * @param {{desktop?: string, android?: string, stand: string, links: Record<string,string>}} p
 *   desktop/android: Versionen (fehlt android, steht «folgt»), stand: Datum
 *   «17.12.2026», links: Dateiname → URL in SharePoint.
 */
export function anleitung({ desktop, android, stand, links }) {
  liste = 0
  const inhalt = [
    wortmarke(),
    linie(),
    new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: 'Anleitung für Mitarbeitende', bold: true, size: 18, color: PURPUR, font: FONT })] }),
    titel('Babsy Mail installieren'),
    absatz('Babsy Mail ist unser eigenes Mailprogramm für Computer und Android-Telefon. Weil es (noch) nicht über einen App-Store kommt, warnt das System beim ersten Öffnen. Das ist bei Babsy Mail erwartet und unbedenklich, solange die Datei aus diesem SharePoint-Ordner stammt.'),
    absatz(`**Aktuelle Fassung:** Computer ${desktop ?? '–'} · Android ${android ?? 'folgt'} · Stand ${stand}`),

    ueberschrift('Herunterladen'),
    absatz('Die Dateien liegen im selben Ordner wie diese Anleitung und werden bei jeder neuen Fassung automatisch ersetzt. Bitte Babsy Mail nur von hier laden, nicht aus Mails oder von anderen Seiten.'),
    downloadTabelle(links),

    ueberschrift('Windows'),
    absatz('Windows kennt Babsy Mail noch nicht und zeigt beim ersten Start ein blaues Fenster. Das kommt nur bei der Installation, nicht bei jedem Start.'),
    ...schritte([
      '**Babsy-Mail-Windows.exe** herunterladen. Fragt der Browser nach (Edge: «wird nicht häufig heruntergeladen»), auf **…** → **Behalten** → **Trotzdem behalten** klicken.',
      'Die Datei im Ordner *Downloads* doppelklicken.',
      'Es erscheint **«Der Computer wurde durch Windows geschützt»**. Auf **Weitere Informationen** klicken (kleiner Link unter dem Text).',
      'Darunter steht jetzt *Herausgeber: Unbekannter Herausgeber*. Auf **Trotzdem ausführen** klicken.',
      'Fragt Windows «Möchten Sie zulassen, dass durch diese App Änderungen an Ihrem Gerät vorgenommen werden?»: **Ja**.',
      'Der Installer läuft durch. Babsy Mail steht danach im Startmenü.',
    ]),
    kasten('Fehlt der Knopf *Trotzdem ausführen*, sperrt eine Firmenrichtlinie unbekannte Programme. Dann bitte bei der IT melden.'),

    ueberschrift('Mac'),
    absatz('macOS öffnet Programme ausserhalb des App Store erst, wenn man es einmal ausdrücklich erlaubt.'),
    ...schritte([
      '**Babsy-Mail-macOS.dmg** herunterladen und doppelklicken.',
      'Im Fenster das Babsy-Mail-Symbol auf den Ordner **Programme** ziehen.',
      'Im Ordner *Programme* **Babsy Mail** doppelklicken. Es erscheint «… kann nicht geöffnet werden, da Apple es nicht auf schädliche Software überprüfen kann». **Fertig** (bzw. **OK**) klicken.',
      '**Apple-Menü** → **Systemeinstellungen** → **Datenschutz & Sicherheit** öffnen und nach unten scrollen bis *Sicherheit*.',
      'Bei «Babsy Mail wurde blockiert» auf **Dennoch öffnen** klicken und mit Passwort oder Touch ID bestätigen.',
      'Im nächsten Fenster nochmals **Öffnen** (bzw. **Dennoch öffnen**).',
    ]),
    absatz('Auf älteren Macs (bis macOS 14) geht es kürzer: im Ordner *Programme* mit **Rechtsklick** auf Babsy Mail → **Öffnen** → nochmals **Öffnen**.'),
    kasten('Meldet der Mac «Babsy Mail ist beschädigt und kann nicht geöffnet werden», ist die Datei nicht kaputt: macOS sperrt nur das unsignierte Programm. Bitte bei der IT melden.'),

    ueberschrift('Linux'),
    absatz('Unter Linux gibt es keine Warnung; installiert wird wie jedes andere Paket.'),
    ...punkte([
      '**Ubuntu, Debian:** die .deb-Datei doppelklicken oder im Terminal *sudo apt install ./Babsy-Mail-Linux.deb*.',
      '**Fedora:** die .rpm-Datei doppelklicken oder *sudo dnf install ./Babsy-Mail-Linux.rpm*.',
      '**Andere:** die .AppImage-Datei ausführbar machen (Rechtsklick → *Eigenschaften* → *Als Programm ausführen*) und starten.',
    ]),

    ueberschrift('Android-Telefon'),
    absatz('Die App kommt nicht aus dem Play Store. Android fragt darum einmal, ob der Browser Apps installieren darf. Die Menünamen unterscheiden sich je nach Hersteller leicht.'),
    ...schritte([
      'Diesen Ordner auf dem Telefon öffnen (SharePoint-App oder Browser) und **Babsy-Mail-Android.apk** herunterladen. Warnt Chrome «Diese Art von Datei kann schädlich sein»: **Trotzdem herunterladen**.',
      'Wenn der Download fertig ist: **Öffnen** antippen (oder in der App *Dateien* → *Downloads*).',
      'Erscheint «… nicht erlaubt, unbekannte Apps aus dieser Quelle zu installieren»: **Einstellungen** antippen, **Dieser Quelle vertrauen** einschalten und zurückgehen.',
      '**Installieren** antippen.',
      'Meldet Google Play Protect «App blockiert» oder «Unsichere App»: **Weitere Details** → **Trotzdem installieren**.',
      '**Öffnen** und mit dem Babsy-Konto anmelden.',
    ]),
    absatz('Tipp: Danach die Erlaubnis aus Schritt 3 wieder ausschalten (*Einstellungen* → *Apps* → *Chrome* → *Unbekannte Apps installieren*).'),
    kasten('**Neue Fassung:** Die App aktualisiert sich noch nicht selbst. Für ein Update die Datei aus diesem Ordner erneut laden und installieren; die Anmeldung bleibt erhalten.', { flaeche: WARN, rand: 'E0A300', farbe: WARNTEXT }),

    ueberschrift('iPhone und iPad'),
    absatz('Für iPhone und iPad gibt es Babsy Mail noch nicht. Apple erlaubt Apps nur über den App Store oder TestFlight; sobald es so weit ist, steht es hier.'),

    ueberschrift('Anmelden und Updates'),
    ...punkte([
      'Beim ersten Start **Anmelden** wählen und das Babsy-Konto verwenden, wie im Cockpit.',
      'Am Computer aktualisiert sich Babsy Mail selbst: Gibt es eine neue Fassung, fragt das Programm nach. Dabei kommt keine Warnung mehr.',
      'Abmelden beendet nur die Sitzung von Babsy Mail; die Cockpit-App auf dem Telefon bleibt angemeldet.',
    ]),

    ueberschrift('Hilfe'),
    kasten('Warnungen, die hier nicht beschrieben sind, oder ein anderer Dateiname als in der Tabelle: nicht weiterklicken, sondern bei der IT melden.', { flaeche: 'F6E8F2', rand: PURPUR, farbe: '64104D' }),
  ]

  return new Document({
    creator: 'Verein Babsy',
    title: 'Babsy Mail installieren',
    styles: {
      default: { document: { run: { font: FONT, size: 22, color: INK } } },
      characterStyles: [{ id: 'Hyperlink', name: 'Hyperlink', run: { color: MINT600, underline: {} } }],
    },
    numbering: {
      config: [
        { reference: 'schritte', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.START,
          style: { run: { bold: true, color: MINT600 }, paragraph: { indent: { left: 400, hanging: 400 } } } }] },
        { reference: 'punkte', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.START,
          style: { run: { color: MINT }, paragraph: { indent: { left: 360, hanging: 260 } } } }] },
      ],
    },
    sections: [{
      properties: { page: { size: { orientation: PageOrientation.PORTRAIT }, margin: { top: 850, bottom: 900, left: 1134, right: 1134 } } },
      footers: { default: fusszeile(stand) },
      children: inhalt,
    }],
  })
}

/** Die Anleitung als Datei-Inhalt (Buffer). */
export function anleitungDocx(p) {
  return Packer.toBuffer(anleitung(p))
}
