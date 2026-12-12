import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { Aufgabe, Kontakt, Verzeichnisperson } from '../data/types.ts'
import {
  ablagename,
  adressbuch,
  aufgabengruppe,
  aufgabenGruppieren,
  buchstabe,
  eingabeAusVerzeichnis,
  ersetzeLetzten,
  faelligText,
  initialen,
  kontaktFehler,
  leererKontakt,
  letzterTeil,
  nachBuchstaben,
  namenPruefen,
  passt,
  schnellfaellig,
  vorschlaege,
} from './personen.ts'

const kontakt = (anzeigename: string, adresse: string, mehr: Partial<Kontakt> = {}): Kontakt => ({
  ...leererKontakt(),
  id: anzeigename,
  ordnerId: '',
  anzeigename,
  emails: adresse ? [{ name: anzeigename, adresse }] : [],
  ...mehr,
})

const person = (name: string, email: string): Verzeichnisperson => ({
  id: name,
  name,
  vorname: name.split(' ')[0],
  nachname: name.split(' ')[1] ?? '',
  email,
  telefon: '',
  mobil: '',
  funktion: '',
  abteilung: '',
  arten: ['staff'],
})

describe('Namen', () => {
  it('bildet Initialen und Ablagenamen', () => {
    assert.equal(initialen('Anna Keller'), 'AK')
    assert.equal(initialen('Anna Maria Keller'), 'AK')
    assert.equal(initialen('gemeinde'), 'G')
    assert.equal(initialen(''), '?')
    assert.equal(ablagename({ vorname: 'Anna', nachname: 'Keller', anzeigename: 'Anna Keller', firma: '' }), 'Keller, Anna')
    assert.equal(ablagename({ vorname: '', nachname: '', anzeigename: '', firma: 'Gemeinde' }), 'Gemeinde')
  })

  it('ordnet Umlaute dem Grundbuchstaben zu und anderes unter #', () => {
    assert.equal(buchstabe('Öztürk'), 'O')
    assert.equal(buchstabe('3D-Druck'), '#')
    const g = nachBuchstaben(['Zora', 'anna', '1A', 'Ärzte', 'Ben'], (x) => x)
    assert.deepEqual(g.map((x) => x.titel), ['A', 'B', 'Z', '#'])
    assert.deepEqual(g[0].eintraege, ['anna', 'Ärzte'])
  })

  it('sucht wortweise und ohne Akzente', () => {
    assert.ok(passt('mul kai', 'Peter Müller', 'Kaiseraugst'))
    assert.ok(!passt('mul basel', 'Peter Müller', 'Kaiseraugst'))
    assert.ok(passt('', 'egal'))
  })
})

describe('kontaktFehler', () => {
  it('verlangt einen Namen und gültige Adressen', () => {
    assert.match(kontaktFehler(leererKontakt())!, /Namen/)
    assert.equal(kontaktFehler({ ...leererKontakt(), firma: 'Gemeinde' }), null)
    assert.match(kontaktFehler({ ...leererKontakt(), vorname: 'A', emails: [{ name: '', adresse: 'x@' }] })!, /keine gültige/)
    const vier = ['a@b.ch', 'c@d.ch', 'e@f.ch', 'g@h.ch'].map((adresse) => ({ name: '', adresse }))
    assert.match(kontaktFehler({ ...leererKontakt(), vorname: 'A', emails: vier })!, /drei/)
  })

  it('übernimmt eine Person aus dem Verzeichnis', () => {
    const e = eingabeAusVerzeichnis({ ...person('Eva Meier', 'eva@babsy.ch'), mobil: '079' })
    assert.equal(e.anzeigename, 'Eva Meier')
    assert.equal(e.firma, 'Babsy')
    assert.deepEqual(e.emails, [{ name: 'Eva Meier', adresse: 'eva@babsy.ch' }])
    assert.equal(e.telefonMobil, '079')
  })
})

describe('Adressbuch', () => {
  const buch = adressbuch(
    [kontakt('Anna Keller (privat)', 'Anna@example.ch'), kontakt('Ohne Mail', '')],
    [person('Anna Keller', 'anna@example.ch'), person('Johanna Frei', 'johanna@babsy.ch')],
    [{ name: 'Ben Roth', email: 'ben@babsy.ch' }, { name: 'Johanna Frei', email: 'JOHANNA@babsy.ch' }],
  )

  it('führt die Quellen zusammen, jede Adresse einmal, Kontakte zuerst', () => {
    assert.equal(buch.length, 3)
    assert.equal(buch.find((e) => e.adresse.toLowerCase() === 'anna@example.ch')!.quelle, 'kontakte')
    assert.equal(buch.find((e) => e.name === 'Johanna Frei')!.quelle, 'verzeichnis')
  })

  it('schlägt Wortanfänge vor Treffern mitten im Wort vor', () => {
    assert.deepEqual(vorschlaege(buch, 'an').map((e) => e.name), ['Anna Keller (privat)', 'Johanna Frei'])
    assert.deepEqual(vorschlaege(buch, 'ben').map((e) => e.adresse), ['ben@babsy.ch'])
    assert.deepEqual(vorschlaege(buch, ' '), [])
  })

  it('ersetzt den angefangenen Teil im Feld', () => {
    assert.equal(letzterTeil('a@b.ch; Jo'), 'Jo')
    assert.equal(ersetzeLetzten('a@b.ch; Jo', 'johanna@babsy.ch'), 'a@b.ch; johanna@babsy.ch; ')
    assert.equal(ersetzeLetzten('Jo', 'johanna@babsy.ch'), 'johanna@babsy.ch; ')
  })

  it('löst eindeutige Namen auf und meldet die übrigen', () => {
    const r = namenPruefen('Ben Roth; x@y.ch, Niemand', buch)
    assert.equal(r.feld, 'ben@babsy.ch; x@y.ch; Niemand; ')
    assert.deepEqual(r.unklar, ['Niemand'])
  })
})

describe('Aufgaben', () => {
  // Mittwoch, 16. Dezember 2026
  const jetzt = new Date(2026, 11, 16, 10, 0)
  const a = (titel: string, faellig: string | null, mehr: Partial<Aufgabe> = {}): Aufgabe => ({
    id: titel,
    listeId: 'l',
    titel,
    status: 'notStarted',
    wichtigkeit: 'normal',
    faellig,
    erinnerung: null,
    erledigtAm: null,
    notiz: '',
    kategorien: [],
    erstellt: null,
    verknuepfung: null,
    ...mehr,
  })

  it('teilt in die Gruppen von Outlook', () => {
    assert.equal(aufgabengruppe(a('x', '2026-12-15'), jetzt), 'ueberfaellig')
    assert.equal(aufgabengruppe(a('x', '2026-12-16'), jetzt), 'heute')
    assert.equal(aufgabengruppe(a('x', '2026-12-17'), jetzt), 'morgen')
    assert.equal(aufgabengruppe(a('x', '2026-12-20'), jetzt), 'woche')
    assert.equal(aufgabengruppe(a('x', '2026-12-21'), jetzt), 'spaeter')
    assert.equal(aufgabengruppe(a('x', null), jetzt), 'ohne')
    assert.equal(aufgabengruppe(a('x', '2026-12-01', { status: 'completed' }), jetzt), 'erledigt')
  })

  it('ordnet Gruppen und darin Wichtiges zuerst', () => {
    const g = aufgabenGruppieren(
      [a('b', null), a('a', null, { wichtigkeit: 'high' }), a('c', '2026-12-16'), a('d', '2026-12-10')],
      jetzt,
    )
    assert.deepEqual(g.map((x) => x.titel), ['Überfällig', 'Heute', 'Kein Datum'])
    assert.deepEqual(g[2].eintraege.map((x) => x.titel), ['a', 'b'])
  })

  it('schreibt Fälligkeiten kurz', () => {
    assert.equal(faelligText('2026-12-16', jetzt), 'Heute')
    assert.equal(faelligText('2026-12-17', jetzt), 'Morgen')
    assert.equal(faelligText('2026-12-15', jetzt), 'Gestern')
    assert.equal(faelligText('2026-12-18', jetzt), 'Fr, 18.12.')
    assert.equal(faelligText('2027-01-04', jetzt), 'Mo, 4.1.2027')
  })

  it('kennt die schnellen Fälligkeiten', () => {
    assert.equal(schnellfaellig('heute', jetzt), '2026-12-16')
    assert.equal(schnellfaellig('morgen', jetzt), '2026-12-17')
    assert.equal(schnellfaellig('woche', jetzt), '2026-12-18')
    assert.equal(schnellfaellig('naechste', jetzt), '2026-12-21')
    // Samstag: «Diese Woche» liegt nicht in der Vergangenheit
    assert.equal(schnellfaellig('woche', new Date(2026, 11, 19)), '2026-12-19')
  })
})
