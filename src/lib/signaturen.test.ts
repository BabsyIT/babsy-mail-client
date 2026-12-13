import assert from 'node:assert/strict'
import { test } from 'node:test'
import { istUnberuehrt, ohneSignatur, signaturBlock, signaturFehler, signaturFuer, type Signaturen } from './signaturen.ts'

const s: Signaturen = {
  liste: [
    { id: 'a', name: 'Lang', html: '<p>Max Muster<br>Verein Babsy</p>' },
    { id: 'b', name: 'Kurz', html: '<p>Max</p>' },
  ],
  neu: { 'max@babsy.ch': 'a' },
  antwort: { 'max@babsy.ch': 'b', 'hr@babsy.ch': '' },
}

test('Standard je Postfach und Art', () => {
  assert.equal(signaturFuer(s, 'Max@babsy.ch', 'new')?.name, 'Lang')
  assert.equal(signaturFuer(s, 'max@babsy.ch', 'replyAll')?.name, 'Kurz')
  assert.equal(signaturFuer(s, 'hr@babsy.ch', 'reply'), null)
  assert.equal(signaturFuer(s, 'it@babsy.ch', 'new'), null)
})

test('Block ist markiert', () => {
  assert.equal(signaturBlock(s.liste[1]), '<div data-babsy-signatur="1"><p>Max</p></div>')
})

test('Unberührt: leer oder nur das Zitat', () => {
  assert.ok(istUnberuehrt(''))
  assert.ok(istUnberuehrt('<html><body><p><br></p></body></html>'))
  assert.ok(istUnberuehrt('<html><body><p>&nbsp;</p><hr><b>Von:</b> Nina<p>Text</p></body></html>'))
  assert.ok(istUnberuehrt('<body><div id="divRplyFwdMsg">Von: x</div><p>alt</p><div data-babsy-signatur="1">alte Sig</div></body>'))
  assert.ok(!istUnberuehrt('<body><p>Hallo Nina</p><hr><p>alt</p></body>'))
  assert.ok(!istUnberuehrt('<body><p><br></p><div data-babsy-signatur="1"></div><hr></body>'))
})

test('Prüfen und Löschen', () => {
  assert.equal(signaturFehler({ id: 'c', name: 'kurz', html: '' }, s.liste), 'Es gibt schon eine Signatur «kurz».')
  assert.equal(signaturFehler({ id: 'b', name: 'Kurz', html: '' }, s.liste), null)
  assert.equal(signaturFehler({ id: 'c', name: '', html: '' }, s.liste), 'Geben Sie einen Namen ein.')
  const o = ohneSignatur(s, 'b')
  assert.deepEqual(o.liste.map((x) => x.id), ['a'])
  assert.deepEqual(o.antwort, { 'hr@babsy.ch': '' })
})
