import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { MessageSummary } from '../data/types.ts'
import {
  ausEingabezeit,
  htmlZuText,
  leereRegel,
  listeAus,
  presetFuer,
  regelAusNachricht,
  regelBeschreibung,
  regelFehler,
  textZuHtml,
  zuEingabezeit,
} from './postfachEinstellungen.ts'

test('Text und HTML hin und zurück', () => {
  const html = textZuHtml('Guten Tag\nich bin weg.\n\nAb <5.> Januar & später zurück.')
  assert.equal(html, '<p>Guten Tag<br>ich bin weg.</p><p>Ab &lt;5.&gt; Januar &amp; später zurück.</p>')
  assert.equal(htmlZuText(html), 'Guten Tag\nich bin weg.\n\nAb <5.> Januar & später zurück.')
  assert.equal(textZuHtml('   '), '')
})

test('HTML aus Outlook wird lesbar', () => {
  assert.equal(htmlZuText('<html><head><style>p{}</style></head><body><div>Hallo&nbsp;zusammen</div><div><br></div></body></html>'), 'Hallo zusammen')
})

test('Eingabezeit: Ortszeit hin und zurück', () => {
  const iso = '2026-12-20T07:00:00.000Z'
  assert.equal(ausEingabezeit(zuEingabezeit(iso)), iso)
  assert.equal(zuEingabezeit(null), '')
  assert.equal(ausEingabezeit(''), null)
})

test('Preset zur Farbe', () => {
  assert.equal(presetFuer('#e74856'), 'preset0')
  assert.equal(presetFuer('#0077d0'), 'preset7')
})

test('Regel aus Nachricht', () => {
  const n = { id: 'x', subject: 'AW: Rechnung', from: { name: 'Erika', address: 'e@b.ch' } } as MessageSummary
  const r = regelAusNachricht(n)
  assert.equal(r.name, 'Von Erika')
  assert.deepEqual(r.bedingungen.von, ['e@b.ch'])
  const ohne = regelAusNachricht({ ...n, from: null })
  assert.deepEqual(ohne.bedingungen.betreffEnthaelt, ['Rechnung'])
})

test('Liste aus Eingabe', () => {
  assert.deepEqual(listeAus('a@b.ch, c@d.ch;\na@b.ch ,'), ['a@b.ch', 'c@d.ch'])
})

test('Beschreibung in einem Satz', () => {
  const r = leereRegel()
  r.bedingungen.von = ['a@b.ch']
  r.bedingungen.mitAnlagen = true
  r.aktionen.verschiebenNach = 'F1'
  r.aktionen.alsGelesen = true
  assert.equal(
    regelBeschreibung(r, (id) => (id === 'F1' ? 'Rechnungen' : null)),
    'Wenn von a@b.ch und mit Anlage: verschieben nach «Rechnungen», als gelesen markieren',
  )
})

test('Fehler wie im Cockpit', () => {
  const r = leereRegel()
  assert.match(regelFehler(r)!, /Namen/)
  r.name = 'x'
  assert.match(regelFehler(r)!, /Bedingung/)
  r.bedingungen.von = ['a@b.ch']
  assert.match(regelFehler(r)!, /Aktion/)
  r.aktionen.loeschen = true
  assert.equal(regelFehler(r), null)
  r.aktionen.verschiebenNach = 'F'
  assert.match(regelFehler(r)!, /Löschen/)
})
