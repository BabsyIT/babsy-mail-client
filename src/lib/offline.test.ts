import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { MessageDetail, MessageSummary } from '../data/types.ts'
import { betreffFuer, hinweisAn, hinweisTexte, istLokal, juengster, lokaleId, lokalerEntwurf, neueNachrichten, standText } from './offline.ts'

const msg = (id: string, receivedAt: string, isRead = false, von = 'Nina Weber'): MessageSummary => ({
  id,
  subject: `Betreff ${id}`,
  from: { name: von, address: 'nina.weber@babsy.ch' },
  toRecipients: ['max.muster@babsy.ch'],
  receivedAt,
  isRead,
  hasAttachments: false,
  preview: 'Hallo Max',
  importance: 'normal',
})

test('Stand: heute nur Uhrzeit, sonst mit Datum', () => {
  const jetzt = new Date('2026-12-11T15:00:00Z')
  assert.equal(standText('2026-12-11T13:32:00Z', jetzt), 'Offline – Stand 14:32')
  assert.equal(standText('2026-12-10T13:32:00Z', jetzt), 'Offline – Stand 10.12. 14:32')
  assert.equal(standText('kaputt', jetzt), 'Offline')
})

test('Lokale Kennungen', () => {
  const id = lokaleId()
  assert.ok(istLokal(id))
  assert.notEqual(id, lokaleId())
  assert.ok(!istLokal('AAMkAD='))
})

test('Betreff bekommt AW/WG nur einmal', () => {
  assert.equal(betreffFuer('reply', 'Sitzung'), 'AW: Sitzung')
  assert.equal(betreffFuer('replyAll', 'aw: Sitzung'), 'aw: Sitzung')
  assert.equal(betreffFuer('forward', 'Sitzung'), 'WG: Sitzung')
  assert.equal(betreffFuer('new', 'Sitzung'), 'Sitzung')
})

test('Antwort ohne Verbindung: Empfänger und Zitat', () => {
  const n: MessageDetail = {
    ...msg('1', '2026-12-11T08:00:00Z'),
    subject: 'Budget <2027>',
    toRecipients: ['max.muster@babsy.ch', 'eva@babsy.ch'],
    ccRecipients: ['hr@babsy.ch', 'Max.Muster@babsy.ch'],
    html: '<html><body><p>Text</p></body></html>',
    css: '',
    blockedImages: 0,
    attachments: [],
    webLink: null,
  }
  const a = lokalerEntwurf('lokal:x', 'replyAll', n, 'max.muster@babsy.ch')
  assert.deepEqual(a.to, ['nina.weber@babsy.ch', 'eva@babsy.ch'])
  assert.deepEqual(a.cc, ['hr@babsy.ch'])
  assert.equal(a.subject, 'AW: Budget <2027>')
  assert.match(a.html, /Betreff:<\/b> Budget &lt;2027&gt;/)
  assert.match(a.html, /<p>Text<\/p>$/)
  assert.ok(!a.html.includes('<body'))
  const w = lokalerEntwurf('lokal:y', 'forward', n, 'max.muster@babsy.ch')
  assert.deepEqual(w.to, [])
  assert.equal(lokalerEntwurf('lokal:z', 'new', null, 'x').subject, '')
})

test('Hinweise: eigenes an, geteilte erst eingeschaltet', () => {
  assert.equal(hinweisAn({ address: 'max@babsy.ch', eigenes: true }, {}), true)
  assert.equal(hinweisAn({ address: 'hr@babsy.ch', eigenes: false }, {}), false)
  assert.equal(hinweisAn({ address: 'HR@babsy.ch', eigenes: false }, { 'hr@babsy.ch': true }), true)
  assert.equal(hinweisAn({ address: 'max@babsy.ch', eigenes: true }, { 'max@babsy.ch': false }), false)
})

test('Neu ist nur Ungelesenes nach dem letzten Blick', () => {
  const l = [msg('a', '2026-12-11T10:00:00Z'), msg('b', '2026-12-11T09:00:00Z'), msg('c', '2026-12-11T11:00:00Z', true), msg('d', '2026-12-11T10:30:00Z')]
  assert.deepEqual(neueNachrichten(l, undefined), [])
  assert.deepEqual(neueNachrichten(l, '2026-12-11T09:30:00Z').map((n) => n.id), ['a', 'd'])
  assert.equal(juengster(l, undefined), '2026-12-11T11:00:00Z')
  assert.equal(juengster([], '2026-12-01T00:00:00Z'), '2026-12-01T00:00:00Z')
})

test('Hinweistexte: einzeln oder zusammengefasst', () => {
  const eins = hinweisTexte([msg('a', 'x')], { name: 'Max', eigenes: true })
  assert.deepEqual(eins, [{ titel: 'Nina Weber', text: 'Betreff a\nHallo Max' }])
  const geteilt = hinweisTexte([msg('a', 'x')], { name: 'HR', eigenes: false })
  assert.equal(geteilt[0].titel, 'Nina Weber · HR')
  const viele = hinweisTexte(['a', 'b', 'c', 'd', 'e'].map((i) => msg(i, i)), { name: 'HR', eigenes: false })
  assert.equal(viele.length, 1)
  assert.equal(viele[0].titel, '5 neue Nachrichten · HR')
})

test('hinweisTexte ohne Inhalt: weder Absender noch Betreff noch Postfach', () => {
  assert.deepEqual(hinweisTexte([], { name: 'HR', eigenes: false }, true), [])
  const eins = hinweisTexte([msg('a', 'x')], { name: 'HR', eigenes: false }, true)
  assert.deepEqual(eins, [{ titel: 'Neue Nachricht', text: '' }])
  const zwei = hinweisTexte([msg('a', 'x'), msg('b', 'y')], { name: 'HR', eigenes: false }, true)
  assert.deepEqual(zwei, [{ titel: '2 neue Nachrichten', text: '' }])
  assert.doesNotMatch(JSON.stringify(zwei), /Nina|Betreff|HR|Hallo/)
})
