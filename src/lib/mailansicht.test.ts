import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { MessageSummary } from '../data/types.ts'
import {
  alleKategorien,
  erfuelltFilter,
  fadenErgaenzen,
  faedenBilden,
  kategorieFarbe,
  kategorieUmschalten,
  mailCsp,
  STANDARDKATEGORIEN,
} from './mailansicht.ts'

const n = (id: string, zeit: string, mehr: Partial<MessageSummary> = {}): MessageSummary => ({
  id,
  subject: id,
  from: null,
  toRecipients: [],
  receivedAt: `2026-12-${zeit}T10:00:00Z`,
  isRead: true,
  hasAttachments: false,
  preview: '',
  importance: 'normal',
  flag: 'notFlagged',
  ...mehr,
})

test('Filter wie im Cockpit', () => {
  assert.ok(erfuelltFilter(n('a', '01', { isRead: false }), 'ungelesen'))
  assert.ok(!erfuelltFilter(n('a', '01'), 'ungelesen'))
  assert.ok(erfuelltFilter(n('a', '01', { flag: 'flagged' }), 'gekennzeichnet'))
  assert.ok(!erfuelltFilter(n('a', '01', { flag: 'complete' }), 'gekennzeichnet'))
  assert.ok(erfuelltFilter(n('a', '01', { hasAttachments: true }), 'anlagen'))
  assert.ok(erfuelltFilter(n('a', '01', { importance: 'high' }), 'wichtig'))
  assert.ok(erfuelltFilter(n('a', '01'), null))
})

test('Fäden: neueste Nachricht steht für den Faden, Reihenfolge nach ihr', () => {
  const f = faedenBilden([
    n('x2', '05', { conversationId: 'X', isRead: false }),
    n('y1', '04', { conversationId: 'Y' }),
    n('x1', '02', { conversationId: 'X' }),
    n('ohne', '01'),
  ])
  assert.deepEqual(f.map((x) => x.kopf.id), ['x2', 'y1', 'ohne'])
  assert.deepEqual(f[0].alle.map((x) => x.id), ['x2', 'x1'])
  assert.equal(f[0].ungelesen, 1)
  assert.equal(f[2].schluessel, 'id:ohne')
})

test('Faden ergänzen: Liste gewinnt, Postfach ergänzt', () => {
  const liste = [n('a', '03', { isRead: true })]
  const postfach = [n('a', '03', { isRead: false }), n('b', '04'), n('c', '01')]
  const r = fadenErgaenzen(liste, postfach)
  assert.deepEqual(r.map((x) => x.id), ['b', 'a', 'c'])
  assert.equal(r.find((x) => x.id === 'a')!.isRead, true)
})

test('Kategoriefarbe: aus der Liste, sonst fest aus dem Namen', () => {
  assert.equal(kategorieFarbe('rote kategorie', STANDARDKATEGORIEN), '#e74856')
  assert.equal(kategorieFarbe('Vorstand', []), kategorieFarbe('Vorstand', []))
  assert.match(kategorieFarbe('Vorstand', []), /^#[0-9a-f]{6}$/)
})

test('alle Kategorien: eigene zuerst, fremde einmal und sortiert', () => {
  const r = alleKategorien(STANDARDKATEGORIEN.slice(0, 1), [
    n('a', '01', { categories: ['Zahlungen', 'Rote Kategorie'] }),
    n('b', '01', { categories: ['Anfragen', 'zahlungen'] }),
  ])
  assert.deepEqual(r.map((k) => k.name), ['Rote Kategorie', 'Anfragen', 'Zahlungen'])
})

test('Kategorie umschalten', () => {
  assert.deepEqual(kategorieUmschalten(['A'], 'B'), ['A', 'B'])
  assert.deepEqual(kategorieUmschalten(['A', 'B'], 'a'), ['B'])
})

test('mailCsp: ohne Freigabe nichts aus dem Netz, mit Freigabe nur https-Bilder', () => {
  const zu = mailCsp(false)
  assert.match(zu, /default-src 'none'/)
  assert.match(zu, /img-src data: cid: blob:;/)
  assert.doesNotMatch(zu, /https:|http:/)
  const auf = mailCsp(true)
  assert.match(auf, /img-src data: cid: blob: https:;/)
  assert.doesNotMatch(auf, /http:|script-src|\*/)
})
