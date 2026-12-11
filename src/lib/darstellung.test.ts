import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  betreffMitPraefix,
  datumsgruppe,
  groesse,
  gruppiereNachDatum,
  initialen,
  listenzeit,
  ordnerbaum,
} from './darstellung.ts'
import type { MailFolder } from '../data/types.ts'

// Freitag, 11. Dezember 2026, 10:00 Ortszeit
const jetzt = new Date(2026, 11, 11, 10, 0)
const am = (tag: number, std = 9, min = 0) => new Date(2026, 11, tag, std, min)

test('Datumsgruppen mit Montag als Wochenbeginn', () => {
  assert.equal(datumsgruppe(am(11, 0, 1), jetzt), 'Heute')
  assert.equal(datumsgruppe(am(10, 23, 59), jetzt), 'Gestern')
  assert.equal(datumsgruppe(am(7, 0, 1), jetzt), 'Diese Woche') // Montag
  assert.equal(datumsgruppe(am(6, 23), jetzt), 'Letzte Woche') // Sonntag davor
  assert.equal(datumsgruppe(new Date(2026, 10, 30, 9), jetzt), 'Letzte Woche') // Montag der Vorwoche
  assert.equal(datumsgruppe(new Date(2026, 10, 29, 23), jetzt), 'Älter')
})

test('Diesen Monat greift erst vor der Vorwoche', () => {
  const ende = new Date(2026, 11, 30, 10)
  assert.equal(datumsgruppe(am(3), ende), 'Diesen Monat')
})

test('Gruppierung sortiert absteigend und fasst zusammen', () => {
  const gruppen = gruppiereNachDatum(
    [
      { receivedAt: am(8).toISOString() },
      { receivedAt: am(11, 8).toISOString() },
      { receivedAt: am(11, 9).toISOString() },
    ],
    jetzt,
  )
  assert.deepEqual(
    gruppen.map((g) => [g.titel, g.eintraege.length]),
    [
      ['Heute', 2],
      ['Diese Woche', 1],
    ],
  )
  assert.equal(gruppen[0].eintraege[0].receivedAt, am(11, 9).toISOString())
})

test('Listenzeit wie in Outlook', () => {
  assert.equal(listenzeit(am(11, 8, 5), jetzt), '08:05')
  assert.equal(listenzeit(am(9, 14, 30), jetzt), 'Mi 14:30')
  assert.equal(listenzeit(new Date(2026, 10, 3, 7), jetzt), '03.11.2026')
})

test('Grösse', () => {
  assert.equal(groesse(500), '500 B')
  assert.equal(groesse(184_320), '180 KB')
  assert.equal(groesse(1_258_291), '1,2 MB')
})

const ordner = (id: string, extra: Partial<MailFolder> = {}): MailFolder => ({
  id,
  displayName: id,
  unreadItemCount: 0,
  totalItemCount: 0,
  isInbox: false,
  bearbeitbar: true,
  parentId: null,
  ebene: 0,
  ...extra,
})

test('Ordnerbaum: Standardordner in Outlook-Reihenfolge, eigene alphabetisch', () => {
  const baum = ordnerbaum([
    ordner('Zeta'),
    ordner('Gesendet', { wellKnown: 'sentitems' }),
    ordner('Alpha'),
    ordner('Posteingang', { wellKnown: 'inbox' }),
    ordner('Kind', { parentId: 'Alpha', ebene: 1 }),
  ])
  assert.deepEqual(
    baum.map((k) => k.ordner.id),
    ['Posteingang', 'Gesendet', 'Alpha', 'Zeta'],
  )
  assert.deepEqual(baum[2].kinder.map((k) => k.ordner.id), ['Kind'])
})

test('Ordnerbaum: verwaister Unterordner bleibt sichtbar', () => {
  const baum = ordnerbaum([ordner('Waise', { parentId: 'fehlt', ebene: 1 })])
  assert.equal(baum.length, 1)
})

test('Initialen', () => {
  assert.equal(initialen('Andrea Keller'), 'AK')
  assert.equal(initialen('Gemeinde Kaiseraugst Kanzlei'), 'GK')
  assert.equal(initialen('GitHub'), 'GI')
  assert.equal(initialen('✅ '), '?')
})

test('Betreff für Antwort und Weiterleitung stapelt keine Präfixe', () => {
  assert.equal(betreffMitPraefix('Budget', 'antwort'), 'AW: Budget')
  assert.equal(betreffMitPraefix('AW: Budget', 'antwort'), 'AW: Budget')
  assert.equal(betreffMitPraefix('RE: Fw: Budget', 'weiterleitung'), 'WG: Budget')
})
