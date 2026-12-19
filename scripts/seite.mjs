// Die Unterseite «Babsy Mail» auf der SharePoint-Website (Crew): kurze
// Einführung, Download-Links mit Versionen, die wichtigsten Hinweise und der
// Verweis auf die ausführliche Anleitung (anleitung.mjs).
//
// sharepoint.mjs schreibt sie bei jedem Abgleich neu. Den Text hier pflegen,
// nicht in SharePoint: Dort wird er überschrieben.
//
// Farben kommen nicht aus der Seite (SharePoint lässt kein eigenes CSS zu),
// sondern aus dem Design der Website: Die Abschnitts-Hervorhebungen nehmen
// die Hauptfarbe. Mit dem Babsy-Design (docs/sharepoint.md) ist das Mint-600,
// Hellmint und Purpur.
//
// Titelbereich schlicht statt «Farbblock»: Der Farbblock legte eine farbige
// Fläche über ein Stockbild, das fand Stefan hässlich (19.12.2026). Statt
// dessen zeigt die Seite das Programm selbst (docs/bilder/hauptfenster.png).

import { ANLEITUNG, DATEIEN } from './anleitung.mjs'

export const SEITE = 'Babsy-Mail.aspx'
export const SEITEN_TITEL = 'Babsy Mail'

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const link = (url, text) => (url ? `<a href="${esc(url)}">${esc(text)}</a>` : esc(text))

// Die Text-Webpart verlangt pro Webpart eine GUID. Fest statt zufällig:
// Gleiche Eingabe gibt die gleiche Seite.
const ID = {
  einleitung: '3b8a2d61-6f0e-4c1d-9a51-0b1e7c2f4a01',
  computer: '3b8a2d61-6f0e-4c1d-9a51-0b1e7c2f4a02',
  telefon: '3b8a2d61-6f0e-4c1d-9a51-0b1e7c2f4a03',
  hinweise: '3b8a2d61-6f0e-4c1d-9a51-0b1e7c2f4a04',
  hilfe: '3b8a2d61-6f0e-4c1d-9a51-0b1e7c2f4a05',
  bild: '3b8a2d61-6f0e-4c1d-9a51-0b1e7c2f4a06',
}

/** Das Bild-Webpart von SharePoint; die Datei muss in der Website liegen. */
export const BILD_WEBPART = 'd1d91016-032f-456d-98a4-721247c305e8'

/**
 * @param {{ pfad: string, siteId: string, webId: string, listId: string, uniqueId: string, breite: number, hoehe: number }} b
 *   pfad: serverrelativ, z. B. /sites/Crew/Freigegebene Dokumente/Babsy Mail/Bilder/x.png
 */
export function bildWebpart(b) {
  const ids = { siteid: b.siteId, webid: b.webId, listid: b.listId, uniqueid: b.uniqueId }
  return {
    id: ID.bild,
    webPartType: BILD_WEBPART,
    data: {
      dataVersion: '1.9',
      description: 'Babsy Mail auf dem Computer',
      title: 'Image',
      properties: {
        imageSourceType: 2,
        altText: 'Babsy Mail auf dem Computer: Ordner links, Mails in der Mitte, Lesebereich rechts',
        overlayText: '',
        ...ids,
        imgWidth: b.breite,
        imgHeight: b.hoehe,
        fixAspectRatio: false,
        captionText: 'So sieht Babsy Mail auf dem Computer aus (Beispieldaten).',
        alignment: 'Center',
      },
      serverProcessedContent: {
        imageSources: [{ key: 'imageSource', value: b.pfad }],
        customMetadata: [{ key: 'imageSource', value: { ...ids, width: String(b.breite), height: String(b.hoehe) } }],
      },
    },
  }
}

function liste(dateien, links) {
  return '<ul>' + dateien.map((d) => `<li><strong>${esc(d.geraet)}:</strong> ${link(links[d.name], d.name)}</li>`).join('') + '</ul>'
}

const text = (id, innerHtml) => ({ id, innerHtml })

/**
 * Der Rumpf für POST /sites/{id}/pages.
 * @param {{ desktop: string, android?: string, stand: string, links: Record<string, string>, ordnerUrl?: string, bild?: Parameters<typeof bildWebpart>[0] }} a
 */
export function seitenRumpf({ desktop, android, stand, links, ordnerUrl, bild }) {
  const computer = DATEIEN.filter((d) => d.art === 'desktop')
  const telefon = DATEIEN.filter((d) => d.art === 'android')
  const anleitung = links[ANLEITUNG]

  return {
    '@odata.type': '#microsoft.graph.sitePage',
    name: SEITE,
    title: SEITEN_TITEL,
    pageLayout: 'article',
    showComments: false,
    showRecommendedPages: false,
    titleArea: {
      layout: 'plain',
      textAlignment: 'left',
      showAuthor: false,
      showPublishedDate: false,
      showTextBlockAboveTitle: true,
      textAboveTitle: 'Unser Mailprogramm',
      enableGradientEffect: false,
    },
    canvasLayout: {
      horizontalSections: [
        {
          id: '1', layout: 'oneColumn', emphasis: 'none',
          columns: [{ id: '1', width: 12, webparts: [text(ID.einleitung,
            '<h2>Babsy Mail für Computer und Android</h2>' +
            '<p>Babsy Mail ist unser eigenes Mailprogramm für dein Babsy-Postfach und die geteilten Postfächer, ' +
            'mit den Daten aus dem Cockpit.</p>' +
            `<p><strong>Aktuelle Fassung:</strong> Computer ${esc(desktop)} · Android ${esc(android ?? 'folgt')} · Stand ${esc(stand)}</p>` +
            `<p>Bitte zuerst die ${link(anleitung, 'Anleitung «Babsy Mail installieren»')} lesen: Windows, Mac und ` +
            'Android warnen beim ersten Öffnen, weil Babsy Mail nicht aus einem App-Store kommt. Das ist erwartet.</p>')] }],
        },
        // Ohne Bild (Hochladen gescheitert) einfach ohne diesen Abschnitt.
        ...(bild
          ? [{ id: '5', layout: 'oneColumn', emphasis: 'none', columns: [{ id: '1', width: 12, webparts: [bildWebpart(bild)] }] }]
          : []),
        {
          id: '2', layout: 'twoColumns', emphasis: 'soft',
          columns: [
            { id: '1', width: 6, webparts: [text(ID.computer, '<h3>Computer</h3>' + liste(computer, links))] },
            { id: '2', width: 6, webparts: [text(ID.telefon,
              '<h3>Telefon</h3>' + liste(telefon, links) +
              '<p>iPhone und iPad: noch nicht verfügbar. Sobald es Babsy Mail im App Store gibt, steht es hier.</p>')] },
          ],
        },
        {
          id: '3', layout: 'oneColumn', emphasis: 'none',
          columns: [{ id: '1', width: 12, webparts: [text(ID.hinweise,
            '<h3>Gut zu wissen</h3><ul>' +
            '<li><strong>Nur von hier laden</strong>, nicht aus Mails oder von anderen Seiten. Die Dateien werden bei jeder neuen Fassung automatisch ersetzt.</li>' +
            '<li><strong>Windows:</strong> Beim ersten Start «Weitere Informationen» → «Trotzdem ausführen».</li>' +
            '<li><strong>Mac:</strong> Systemeinstellungen → Datenschutz &amp; Sicherheit → «Dennoch öffnen».</li>' +
            '<li><strong>Android:</strong> Einmal «Dieser Quelle vertrauen» erlauben. Updates: die neue Datei laden und darüber installieren, die Anmeldung bleibt.</li>' +
            '<li><strong>Computer</strong> aktualisieren sich selbst.</li>' +
            '</ul>')] }],
        },
        {
          id: '4', layout: 'oneColumn', emphasis: 'strong',
          columns: [{ id: '1', width: 12, webparts: [text(ID.hilfe,
            '<h3>Hilfe</h3>' +
            `<p>Klappt etwas nicht? Schreib an <a href="mailto:it@babsy.ch">it@babsy.ch</a>. ` +
            `${ordnerUrl ? link(ordnerUrl, 'Alle Dateien im Ordner') + ' · ' : ''}` +
            '<em>Diese Seite wird automatisch erzeugt, Änderungen von Hand gehen beim nächsten Release verloren.</em></p>')] }],
        },
      ],
    },
  }
}
