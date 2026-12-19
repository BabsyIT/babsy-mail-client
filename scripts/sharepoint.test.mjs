import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inflateRawSync } from 'node:zlib'
import { abschnitte, androidVersion, bibliothekPfad, BILD, standText, STUECK } from './sharepoint.mjs'
import { BILD_WEBPART, seitenRumpf } from './seite.mjs'
import { readFileSync } from 'node:fs'
import { anleitungDocx, DATEIEN } from './anleitung.mjs'

test('abschnitte: Vielfache von 320 KiB, letzter Rest, nichts doppelt', () => {
  assert.equal(STUECK % (320 * 1024), 0)
  assert.deepEqual(abschnitte(10), [[0, 9]])
  const g = STUECK * 2 + 5
  assert.deepEqual(abschnitte(g), [[0, STUECK - 1], [STUECK, 2 * STUECK - 1], [2 * STUECK, g - 1]])
  assert.deepEqual(abschnitte(STUECK), [[0, STUECK - 1]])
})

test('androidVersion aus dem Release-Titel', () => {
  assert.equal(androidVersion('Babsy Mail Android 1.0.0 (12)'), '1.0.0 (12)')
  assert.equal(androidVersion('etwas anderes'), undefined)
  assert.equal(androidVersion(undefined), undefined)
})

test('bibliothekPfad kodiert jedes Segment', () => {
  assert.equal(bibliothekPfad('Babsy Mail', 'Babsy Mail installieren.docx'), 'Babsy%20Mail/Babsy%20Mail%20installieren.docx')
  assert.equal(bibliothekPfad('/IT/Programme/', 'a.exe'), 'IT/Programme/a.exe')
})

test('standText ist Schweizer Datum in Schweizer Zeit', () => {
  // 23:30 UTC am 31.12. ist in Zürich schon der 1.1.
  assert.equal(standText(new Date('2026-12-31T23:30:00Z')), '01.01.2027')
})

// document.xml aus der .docx (Zip) holen, ohne Zusatzpaket.
function dokumentXml(buf) {
  let i = buf.indexOf(Buffer.from('word/document.xml'))
  i -= 30
  const art = buf.readUInt16LE(i + 8), groesse = buf.readUInt32LE(i + 18)
  const start = i + 30 + buf.readUInt16LE(i + 26) + buf.readUInt16LE(i + 28)
  const roh = buf.subarray(start, start + groesse)
  return (art === 8 ? inflateRawSync(roh) : roh).toString('utf8')
}

test('Anleitung: Versionen, Links, «folgt» ohne Android', async () => {
  const links = Object.fromEntries(DATEIEN.filter((d) => d.art === 'desktop').map((d) => [d.name, `https://x.sharepoint.com/${d.name}`]))
  const xml = dokumentXml(await anleitungDocx({ desktop: '0.7.3', stand: '17.12.2026', links }))
  assert.match(xml, /Computer 0\.7\.3 · Android folgt · Stand 17\.12\.2026/)
  assert.match(xml, /Babsy-Mail-Windows\.exe/)
  assert.match(xml, /Trotzdem ausführen/)
})

test('seitenRumpf: Links, Versionen und Kontakt auf der Unterseite', async () => {
  const { seitenRumpf, SEITE } = await import('./seite.mjs')
  const links = Object.fromEntries(DATEIEN.map((d) => [d.name, `https://x/${d.name}`]))
  links['Babsy Mail installieren.docx'] = 'https://x/anleitung'
  const r = seitenRumpf({ desktop: '0.7.1', android: '1.0.0 (12)', stand: '18.12.2026', links, ordnerUrl: 'https://x/ordner' })
  assert.equal(r.name, SEITE)
  assert.equal(r.titleArea.layout, 'plain')
  const html = r.canvasLayout.horizontalSections.flatMap((s) => s.columns.flatMap((c) => c.webparts.map((w) => w.innerHtml))).join('')
  for (const d of DATEIEN) assert.ok(html.includes(`href="https://x/${d.name}"`), d.name)
  assert.ok(html.includes('Computer 0.7.1 · Android 1.0.0 (12)'))
  assert.ok(html.includes('href="https://x/anleitung"'))
  assert.ok(html.includes('mailto:it@babsy.ch'))
  assert.ok(!html.includes('hallo@'))
})

test('seitenRumpf: ohne Android und ohne Links kein kaputtes HTML', async () => {
  const { seitenRumpf } = await import('./seite.mjs')
  const r = seitenRumpf({ desktop: '0.7.1', stand: '18.12.2026', links: {} })
  const html = JSON.stringify(r)
  assert.ok(html.includes('Android folgt'))
  assert.ok(!html.includes('href="undefined"'))
})

test('Seite: schlichter Titel, Bild des Programms nur mit hochgeladenem Bild', () => {
  const basis = { desktop: '0.7.3', stand: '19.12.2026', links: {} }
  const ohne = seitenRumpf(basis)
  assert.equal(ohne.titleArea.layout, 'plain')
  const typen = (r) => r.canvasLayout.horizontalSections.flatMap((s) => s.columns.flatMap((c) => c.webparts.map((w) => w.webPartType)))
  assert.ok(!typen(ohne).includes(BILD_WEBPART))

  const bild = { pfad: '/sites/Crew/Dokumente/Babsy Mail/Bilder/x.png', siteId: 's', webId: 'w', listId: 'l', uniqueId: 'u', breite: 2880, hoehe: 1800 }
  const mit = seitenRumpf({ ...basis, bild })
  assert.ok(typen(mit).includes(BILD_WEBPART))
  const wp = mit.canvasLayout.horizontalSections.flatMap((s) => s.columns.flatMap((c) => c.webparts)).find((w) => w.webPartType === BILD_WEBPART)
  assert.equal(wp.data.serverProcessedContent.imageSources[0].value, bild.pfad)
  assert.equal(wp.data.properties.uniqueid, 'u')
  // Abschnitts-IDs eindeutig
  const ids = mit.canvasLayout.horizontalSections.map((s) => s.id)
  assert.equal(new Set(ids).size, ids.length)
})

test('Bild: Datei liegt im Repo und hat die angegebene Grösse', () => {
  const png = readFileSync(new URL(`../${BILD.quelle}`, import.meta.url))
  assert.equal(png.readUInt32BE(16), BILD.breite)
  assert.equal(png.readUInt32BE(20), BILD.hoehe)
})
