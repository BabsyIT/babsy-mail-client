import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Termin, Verfuegbarkeit } from '../data/types.ts'
import {
  adressenLesen,
  ausWandzeit,
  balken,
  beginnSetzen,
  blaettern,
  datum,
  eingabeFehler,
  faelligeErinnerungen,
  ganztaegigSetzen,
  imKopf,
  kalenderwoche,
  leereEingabe,
  monatsraster,
  naechsteHalbeStunde,
  naechsterFreierZeitraum,
  plusTage,
  serienTage,
  serieText,
  tageDerAnsicht,
  tageslayout,
  titelDerAnsicht,
  wandzeit,
  wochenbeginn,
  wochentagImMonat,
  zeitraum,
  zeitspanne,
  zurueckgestelltAufraeumen,
} from './kalender.ts'

const t = (id: string, beginn: string, ende: string, mehr: Partial<Termin> = {}): Termin => ({
  id,
  betreff: id,
  beginn,
  ende,
  ganztaegig: false,
  ort: '',
  organisator: null,
  istOrganisator: true,
  teilnehmende: [],
  anzeigenAls: 'busy',
  privat: false,
  kategorien: [],
  onlineBesprechung: false,
  teamsLink: null,
  art: 'singleInstance',
  serieId: null,
  serie: null,
  meineAntwort: 'organizer',
  erinnerung: 15,
  vorschau: '',
  abgesagt: false,
  ...mehr,
})

const tag = (s: string) => ausWandzeit(`${s}T00:00:00`)

test('Wandzeit hin und zurück', () => {
  assert.equal(wandzeit(ausWandzeit('2026-12-14T09:05:00')), '2026-12-14T09:05:00')
  assert.equal(datum(ausWandzeit('2026-03-29')), '2026-03-29')
})

test('plusTage übersteht die Zeitumstellung', () => {
  // In der Schweiz springt die Uhr am 29.03.2026 von 2 auf 3 Uhr.
  assert.equal(wandzeit(plusTage(ausWandzeit('2026-03-28T09:00:00'), 1)), '2026-03-29T09:00:00')
  assert.equal(wandzeit(plusTage(ausWandzeit('2026-10-24T09:00:00'), 1)), '2026-10-25T09:00:00')
})

test('Woche beginnt am Montag, Kalenderwoche nach ISO', () => {
  assert.equal(datum(wochenbeginn(tag('2026-12-13'))), '2026-12-07', 'Sonntag gehört zur Woche davor')
  assert.equal(datum(wochenbeginn(tag('2026-12-14'))), '2026-12-14')
  assert.equal(kalenderwoche(tag('2026-12-14')), 51)
  assert.equal(kalenderwoche(tag('2027-01-01')), 53)
  assert.equal(kalenderwoche(tag('2026-01-01')), 1)
})

test('Ansichten und ihre Zeiträume', () => {
  const d = tag('2026-12-16')
  assert.deepEqual(tageDerAnsicht('arbeitswoche', d).map(datum), ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'])
  assert.equal(tageDerAnsicht('woche', d).length, 7)
  assert.deepEqual(zeitraum('tag', d), { start: '2026-12-16', ende: '2026-12-17' })
  assert.deepEqual(zeitraum('monat', d), { start: '2026-11-30', ende: '2027-01-11' })
  assert.equal(monatsraster(d).length, 42)
  assert.equal(datum(blaettern('monat', tag('2026-01-31'), 1)), '2026-02-01', 'kein Sprung in den März')
  assert.equal(datum(blaettern('woche', d, -1)), '2026-12-09')
})

test('Titel wie in Outlook', () => {
  assert.equal(titelDerAnsicht('arbeitswoche', tag('2026-12-16')), '14.–18. Dezember 2026')
  assert.equal(titelDerAnsicht('woche', tag('2026-12-02')), '30. November – 6. Dezember 2026')
  assert.equal(titelDerAnsicht('woche', tag('2026-12-30')), '28. Dezember 2026 – 3. Januar 2027')
  assert.equal(titelDerAnsicht('monat', tag('2026-12-30')), 'Dezember 2026')
  assert.equal(titelDerAnsicht('tag', tag('2026-12-14')), 'Montag, 14. Dezember 2026')
})

test('Zeitspanne', () => {
  assert.equal(zeitspanne(t('a', '2026-12-14T09:00:00', '2026-12-14T10:30:00')), 'Mo 14.12.2026 09:00 – 10:30')
  assert.equal(zeitspanne({ beginn: '2026-12-14T00:00:00', ende: '2026-12-15T00:00:00', ganztaegig: true }), 'Mo 14.12.2026 (ganztägig)')
  assert.equal(
    zeitspanne({ beginn: '2026-12-14T00:00:00', ende: '2026-12-17T00:00:00', ganztaegig: true }),
    'Mo 14.12.2026 – Mi 16.12.2026 (ganztägig)',
  )
})

test('Überschneidende Termine teilen sich die Breite', () => {
  const l = tageslayout(
    [
      t('a', '2026-12-14T09:00:00', '2026-12-14T10:00:00'),
      t('b', '2026-12-14T09:30:00', '2026-12-14T11:00:00'),
      t('c', '2026-12-14T10:00:00', '2026-12-14T10:30:00'),
      t('d', '2026-12-14T13:00:00', '2026-12-14T14:00:00'),
      t('ganz', '2026-12-14T00:00:00', '2026-12-15T00:00:00', { ganztaegig: true }),
    ],
    tag('2026-12-14'),
  )
  const p = Object.fromEntries(l.map((x) => [x.termin.id, x]))
  assert.equal(p.ganz, undefined, 'ganztägig steht im Kopf')
  assert.deepEqual([p.a.spalte, p.b.spalte, p.c.spalte], [0, 1, 0], 'c rückt in die frei gewordene Spalte')
  assert.equal(p.a.spalten, 2)
  assert.equal(p.d.spalten, 1, 'neue Gruppe nach der Lücke')
  assert.equal(p.a.oben, 9 * 60)
  assert.equal(p.b.hoehe, 90)
})

test('Termine über Mitternacht werden beschnitten', () => {
  const nacht = t('n', '2026-12-14T22:00:00', '2026-12-15T02:00:00')
  const [heute] = tageslayout([nacht], tag('2026-12-14'))
  const [morgen] = tageslayout([nacht], tag('2026-12-15'))
  assert.deepEqual([heute.oben, heute.hoehe], [22 * 60, 120])
  assert.deepEqual([morgen.oben, morgen.hoehe], [0, 120])
})

test('Mehrtägiges in den Kopf, als Balken ohne Überdeckung', () => {
  assert.equal(imKopf(t('x', '2026-12-14T09:00:00', '2026-12-15T09:00:00')), true)
  assert.equal(imKopf(t('x', '2026-12-14T09:00:00', '2026-12-14T19:00:00')), false)
  const woche = tageDerAnsicht('woche', tag('2026-12-14'))
  const b = balken(
    [
      t('ferien', '2026-12-14T00:00:00', '2026-12-19T00:00:00', { ganztaegig: true }),
      t('geburtstag', '2026-12-16T00:00:00', '2026-12-17T00:00:00', { ganztaegig: true }),
      t('wochenende', '2026-12-19T00:00:00', '2026-12-21T00:00:00', { ganztaegig: true }),
    ],
    woche,
  )
  const z = Object.fromEntries(b.map((x) => [x.termin.id, x]))
  assert.deepEqual([z.ferien.von, z.ferien.bis, z.ferien.zeile], [0, 4, 0])
  assert.equal(z.geburtstag.zeile, 1)
  assert.deepEqual([z.wochenende.von, z.wochenende.bis, z.wochenende.zeile], [5, 6, 0])
})

test('Formular: neue Termine, ganztägig, Beginn verschieben', () => {
  assert.equal(wandzeit(naechsteHalbeStunde(ausWandzeit('2026-12-14T09:10:00'))), '2026-12-14T09:30:00')
  assert.equal(wandzeit(naechsteHalbeStunde(ausWandzeit('2026-12-14T09:40:00'))), '2026-12-14T10:00:00')
  const e = leereEingabe(ausWandzeit('2026-12-14T09:00:00'), 60)
  assert.equal(e.ende, '2026-12-14T10:00:00')
  const g = ganztaegigSetzen(e, true)
  assert.deepEqual([g.beginn, g.ende, g.anzeigenAls], ['2026-12-14T00:00:00', '2026-12-15T00:00:00', 'free'])
  assert.equal(ganztaegigSetzen(g, false).beginn, '2026-12-14T08:00:00')
  assert.equal(beginnSetzen(e, '2026-12-15T14:00:00').ende, '2026-12-15T15:00:00')
  assert.equal(eingabeFehler({ ...e, ende: e.beginn }), 'Das Ende liegt vor dem Beginn.')
  assert.match(eingabeFehler({ ...e, teilnehmende: [{ address: 'nix', art: 'required' }] }) ?? '', /nix/)
  assert.equal(eingabeFehler(e), null)
})

test('Adressen lesen', () => {
  assert.deepEqual(adressenLesen('Anna Muster <anna@babsy.ch>; beat@babsy.ch,\n"Chef" <c@babsy.ch>'), [
    { address: 'anna@babsy.ch', name: 'Anna Muster' },
    { address: 'beat@babsy.ch' },
    { address: 'c@babsy.ch', name: 'Chef' },
  ])
})

test('Serien in Worten', () => {
  assert.equal(
    serieText({
      pattern: { type: 'weekly', interval: 1, daysOfWeek: ['thursday', 'monday'] },
      range: { type: 'endDate', startDate: '2026-12-14', endDate: '2027-03-31' },
    }),
    'Jede Woche am Montag und Donnerstag, gültig ab 14.12.2026 bis 31.03.2027',
  )
  assert.equal(
    serieText({
      pattern: { type: 'relativeMonthly', interval: 1, daysOfWeek: ['tuesday'], index: 'second' },
      range: { type: 'numbered', startDate: '2026-12-08', numberOfOccurrences: 10 },
    }),
    'Am zweiten Dienstag jedes Monats, gültig ab 08.12.2026, 10-mal',
  )
  assert.equal(wochentagImMonat(tag('2026-12-29')), 'last')
  assert.equal(wochentagImMonat(tag('2026-12-08')), 'second')
})

test('Serien auflösen (Modell)', () => {
  const woechentlich = serienTage(
    { pattern: { type: 'weekly', interval: 2, daysOfWeek: ['monday', 'thursday'] }, range: { type: 'noEnd', startDate: '2026-12-03' } },
    tag('2026-12-01'),
    tag('2027-01-01'),
  )
  assert.deepEqual(woechentlich.map(datum), ['2026-12-03', '2026-12-14', '2026-12-17', '2026-12-28', '2026-12-31'])

  const gezaehlt = serienTage(
    { pattern: { type: 'daily', interval: 1 }, range: { type: 'numbered', startDate: '2026-12-14', numberOfOccurrences: 3 } },
    tag('2026-12-01'),
    tag('2027-01-01'),
  )
  assert.deepEqual(gezaehlt.map(datum), ['2026-12-14', '2026-12-15', '2026-12-16'])

  const monatsende = serienTage(
    { pattern: { type: 'absoluteMonthly', interval: 1, dayOfMonth: 31 }, range: { type: 'endDate', startDate: '2026-01-31', endDate: '2026-04-30' } },
    tag('2026-01-01'),
    tag('2026-12-31'),
  )
  assert.deepEqual(monatsende.map(datum), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'])

  const letzterFreitag = serienTage(
    { pattern: { type: 'relativeMonthly', interval: 1, daysOfWeek: ['friday'], index: 'last' }, range: { type: 'noEnd', startDate: '2026-11-01' } },
    tag('2026-11-01'),
    tag('2027-01-01'),
  )
  assert.deepEqual(letzterFreitag.map(datum), ['2026-11-27', '2026-12-25'])
})

test('Erinnerungen', () => {
  const jetzt = ausWandzeit('2026-12-14T08:50:00')
  const termine = [
    t('gleich', '2026-12-14T09:00:00', '2026-12-14T10:00:00', { erinnerung: 15 }),
    t('spaeter', '2026-12-14T11:00:00', '2026-12-14T12:00:00', { erinnerung: 15 }),
    t('ohne', '2026-12-14T09:00:00', '2026-12-14T10:00:00', { erinnerung: null }),
    t('abgelehnt', '2026-12-14T09:00:00', '2026-12-14T10:00:00', { meineAntwort: 'declined' }),
    t('vorbei', '2026-12-14T07:00:00', '2026-12-14T08:00:00'),
  ]
  assert.deepEqual(faelligeErinnerungen(termine, jetzt, {}).map((e) => e.termin.id), ['gleich'])
  assert.deepEqual(faelligeErinnerungen(termine, jetzt, { 'gleich|2026-12-14T09:00:00': 'aus' }), [])
  assert.deepEqual(faelligeErinnerungen(termine, jetzt, { 'gleich|2026-12-14T09:00:00': '2026-12-14T08:55:00' }), [], 'zurückgestellt')
  const aufgeraeumt = zurueckgestelltAufraeumen({ 'a|2026-12-01T09:00:00': 'aus', 'b|2026-12-14T09:00:00': 'aus' }, jetzt)
  assert.deepEqual(Object.keys(aufgeraeumt), ['b|2026-12-14T09:00:00'])
})

test('Terminplanung findet den ersten gemeinsamen freien Platz', () => {
  // Ab Montag 8 Uhr, halbstündlich: Anna 8–10 gebucht, Beat 10–11 gebucht.
  const start = ausWandzeit('2026-12-14T08:00:00')
  const v: Verfuegbarkeit[] = [
    { adresse: 'anna', ansicht: '2222000000', fehler: null },
    { adresse: 'beat', ansicht: '0000220000', fehler: null },
  ]
  assert.equal(wandzeit(naechsterFreierZeitraum(v, start, start, 60)!), '2026-12-14T11:00:00')
  assert.equal(naechsterFreierZeitraum(v, start, start, 300), null)
})
