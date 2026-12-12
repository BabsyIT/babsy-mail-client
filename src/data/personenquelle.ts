import { datum, plusTage, tagesbeginn, wandzeit } from '../lib/kalender.ts'
import type { CockpitQuelle } from './cockpit.ts'
import type {
  Aufgabe,
  AufgabeEingabe,
  Aufgabenliste,
  CockpitAufgabe,
  Kontakt,
  KontaktEingabe,
  Kontaktordner,
  Verzeichnis,
} from './types.ts'

/**
 * Personen und Aufgaben — aus dem Cockpit (`/api/mailbox-client/contacts…`,
 * `/todo…`, `/directory`, `/cockpit-tasks`, PR #539) oder aus Beispielen für
 * das Modell im Browser.
 */
export interface PersonenQuelle {
  kontaktordner(mailbox: string): Promise<Kontaktordner[]>
  kontakte(mailbox: string, ordnerId: string): Promise<Kontakt[]>
  kontaktAnlegen(mailbox: string, ordnerId: string, e: KontaktEingabe): Promise<Kontakt>
  kontaktAendern(mailbox: string, id: string, e: KontaktEingabe): Promise<Kontakt>
  kontaktLoeschen(mailbox: string, id: string): Promise<void>

  listen(): Promise<Aufgabenliste[]>
  listeAnlegen(name: string): Promise<Aufgabenliste>
  listeUmbenennen(id: string, name: string): Promise<Aufgabenliste>
  listeLoeschen(id: string): Promise<void>
  aufgaben(listeId: string, erledigte: boolean): Promise<Aufgabe[]>
  aufgabeAnlegen(listeId: string, e: AufgabeEingabe & { titel: string }): Promise<Aufgabe>
  aufgabeAendern(listeId: string, id: string, e: AufgabeEingabe): Promise<Aufgabe>
  aufgabeLoeschen(listeId: string, id: string): Promise<void>

  verzeichnis(): Promise<Verzeichnis>
  cockpitAufgaben(): Promise<CockpitAufgabe[]>
  /** Cockpit-Benutzer — die Adressen, die das Cockpit fürs «An»-Feld anbietet. */
  benutzer(): Promise<{ name: string; email: string }[]>
}

const id = (s: string) => encodeURIComponent(s)

export class CockpitPersonen implements PersonenQuelle {
  constructor(private cockpit: CockpitQuelle) {}

  kontaktordner(mailbox: string) {
    return this.cockpit.anfrage<Kontaktordner[]>('GET', '/contact-folders', { mailbox })
  }
  kontakte(mailbox: string, ordnerId: string) {
    return this.cockpit.anfrage<Kontakt[]>('GET', '/contacts', { mailbox, folderId: ordnerId })
  }
  kontaktAnlegen(mailbox: string, ordnerId: string, kontakt: KontaktEingabe) {
    return this.cockpit.anfrage<Kontakt>('POST', '/contacts', {}, { mailbox, folderId: ordnerId, kontakt })
  }
  kontaktAendern(mailbox: string, kontaktId: string, kontakt: KontaktEingabe) {
    return this.cockpit.anfrage<Kontakt>('PATCH', `/contacts/${id(kontaktId)}`, {}, { mailbox, kontakt })
  }
  async kontaktLoeschen(mailbox: string, kontaktId: string) {
    await this.cockpit.anfrage('DELETE', `/contacts/${id(kontaktId)}`, { mailbox })
  }

  listen() {
    return this.cockpit.anfrage<Aufgabenliste[]>('GET', '/todo/lists')
  }
  listeAnlegen(name: string) {
    return this.cockpit.anfrage<Aufgabenliste>('POST', '/todo/lists', {}, { name })
  }
  listeUmbenennen(listeId: string, name: string) {
    return this.cockpit.anfrage<Aufgabenliste>('PATCH', `/todo/lists/${id(listeId)}`, {}, { name })
  }
  async listeLoeschen(listeId: string) {
    await this.cockpit.anfrage('DELETE', `/todo/lists/${id(listeId)}`)
  }
  aufgaben(listeId: string, erledigte: boolean) {
    return this.cockpit.anfrage<Aufgabe[]>('GET', `/todo/lists/${id(listeId)}/tasks`, { erledigte: erledigte ? 1 : undefined })
  }
  aufgabeAnlegen(listeId: string, aufgabe: AufgabeEingabe & { titel: string }) {
    return this.cockpit.anfrage<Aufgabe>('POST', `/todo/lists/${id(listeId)}/tasks`, {}, { aufgabe })
  }
  aufgabeAendern(listeId: string, aufgabeId: string, aufgabe: AufgabeEingabe) {
    return this.cockpit.anfrage<Aufgabe>('PATCH', `/todo/lists/${id(listeId)}/tasks/${id(aufgabeId)}`, {}, { aufgabe })
  }
  async aufgabeLoeschen(listeId: string, aufgabeId: string) {
    await this.cockpit.anfrage('DELETE', `/todo/lists/${id(listeId)}/tasks/${id(aufgabeId)}`)
  }

  verzeichnis() {
    return this.cockpit.anfrage<Verzeichnis>('GET', '/directory')
  }
  cockpitAufgaben() {
    return this.cockpit.anfrage<CockpitAufgabe[]>('GET', '/cockpit-tasks')
  }
  benutzer() {
    return this.cockpit.anfrage<{ name: string; email: string }[]>('GET', '/empfaenger')
  }
}

// ── Beispiele ──────────────────────────────────────────────────

const adresse = (strasse = '', plz = '', ort = '', land = '') => ({ strasse, plz, ort, land })

function beispielkontakt(nr: number, mailbox: string, ordnerId: string, k: Partial<Kontakt> & { anzeigename: string }): [string, Kontakt] {
  const [vorname = '', ...rest] = k.anzeigename.split(' ')
  return [
    mailbox,
    {
      id: `kontakt-${nr}`,
      ordnerId,
      vorname,
      nachname: rest.join(' '),
      firma: '',
      position: '',
      abteilung: '',
      emails: [],
      telefonGeschaeftlich: '',
      telefonMobil: '',
      telefonPrivat: '',
      adresseGeschaeftlich: adresse(),
      adressePrivat: adresse(),
      notizen: '',
      geburtstag: null,
      kategorien: [],
      ...k,
    },
  ]
}

function aufgabe(nr: number, listeId: string, titel: string, mehr: Partial<Aufgabe> = {}): Aufgabe {
  return {
    id: `aufgabe-${nr}`,
    listeId,
    titel,
    status: 'notStarted',
    wichtigkeit: 'normal',
    faellig: null,
    erinnerung: null,
    erledigtAm: null,
    notiz: '',
    kategorien: [],
    erstellt: wandzeit(new Date()),
    verknuepfung: null,
    ...mehr,
  }
}

const warte = () => new Promise((r) => setTimeout(r, 120))

/** Im Speicher, damit das Modell im Browser etwas zeigt und Änderungen behält. */
export class Beispielpersonen implements PersonenQuelle {
  private kontakteJe: [string, Kontakt][]
  private ordnerJe: Record<string, Kontaktordner[]> = {
    'max.muster@babsy.ch': [
      { id: '', name: 'Kontakte', standard: true },
      { id: 'ordner-vorstand', name: 'Vorstand', standard: false },
    ],
    'administration@babsy.ch': [{ id: '', name: 'Kontakte', standard: true }],
  }
  private listenListe: Aufgabenliste[] = [
    { id: 'liste-aufgaben', name: 'Aufgaben', art: 'defaultList', eigene: true, geteilt: false },
    { id: 'liste-gekennzeichnet', name: 'Gekennzeichnete E-Mail', art: 'flaggedEmails', eigene: true, geteilt: false },
    { id: 'liste-anlass', name: 'Sommerfest 2027', art: 'none', eigene: true, geteilt: true },
  ]
  private aufgabenListe: Aufgabe[]
  private zaehler = 100

  constructor() {
    const max = 'max.muster@babsy.ch'
    const admin = 'administration@babsy.ch'
    this.kontakteJe = [
      beispielkontakt(1, max, '', {
        anzeigename: 'Anna Keller',
        firma: 'Stiftung Kinderbetreuung',
        position: 'Geschäftsführerin',
        emails: [{ name: 'Anna Keller', adresse: 'anna.keller@example.ch' }],
        telefonGeschaeftlich: '061 811 22 33',
        telefonMobil: '079 123 45 67',
        adresseGeschaeftlich: adresse('Hauptstrasse 12', '4303', 'Kaiseraugst', 'Schweiz'),
        geburtstag: '1979-04-23',
        notizen: 'Ansprechperson für die Jahresberichte.',
      }),
      beispielkontakt(2, max, '', {
        anzeigename: 'Peter Müller',
        firma: 'Gemeinde Kaiseraugst',
        position: 'Sozialdienst',
        emails: [{ name: 'Peter Müller', adresse: 'peter.mueller@example.ch' }],
        telefonGeschaeftlich: '061 815 00 00',
      }),
      beispielkontakt(3, max, '', {
        anzeigename: 'Sandra Ögüt',
        emails: [{ name: 'Sandra Ögüt', adresse: 'sandra.oegut@example.ch' }],
        telefonMobil: '076 555 44 33',
        adressePrivat: adresse('Dorfstrasse 3', '4310', 'Rheinfelden', ''),
      }),
      beispielkontakt(4, max, '', { anzeigename: 'Druckerei Rheintal', vorname: '', nachname: '', firma: 'Druckerei Rheintal AG', telefonGeschaeftlich: '061 831 11 11' }),
      beispielkontakt(5, max, 'ordner-vorstand', {
        anzeigename: 'Beat Gerber',
        position: 'Präsident',
        emails: [{ name: 'Beat Gerber', adresse: 'beat.gerber@example.ch' }],
        telefonMobil: '078 222 33 44',
      }),
      beispielkontakt(6, admin, '', {
        anzeigename: 'Treuhand Fischer',
        vorname: '',
        nachname: '',
        firma: 'Treuhand Fischer GmbH',
        emails: [{ name: 'Treuhand Fischer', adresse: 'info@treuhand-fischer.example.ch' }],
        telefonGeschaeftlich: '061 900 10 10',
      }),
    ]

    const heute = tagesbeginn(new Date())
    const tag = (n: number) => datum(plusTage(heute, n))
    this.aufgabenListe = [
      aufgabe(1, 'liste-aufgaben', 'Jahresbericht Entwurf an den Vorstand', { faellig: tag(-1), wichtigkeit: 'high' }),
      aufgabe(2, 'liste-aufgaben', 'Offerte Druckerei einholen', { faellig: tag(0), erinnerung: `${tag(0)}T14:00:00`, status: 'inProgress' }),
      aufgabe(3, 'liste-aufgaben', 'Babysitter-Kurs Januar ausschreiben', { faellig: tag(3), notiz: 'Raum im Gemeindehaus reservieren.' }),
      aufgabe(4, 'liste-aufgaben', 'Spendenquittungen verschicken', { faellig: tag(12) }),
      aufgabe(5, 'liste-aufgaben', 'Adressliste bereinigen'),
      aufgabe(6, 'liste-aufgaben', 'Protokoll Vorstandssitzung ablegen', { status: 'completed', erledigtAm: tag(-2) }),
      aufgabe(7, 'liste-gekennzeichnet', 'Budget 2027 besprechen', {
        faellig: tag(1),
        verknuepfung: { titel: 'Budget 2027 besprechen', url: 'https://outlook.office.com/mail/', mailId: null },
        notiz: 'Liebe Kolleginnen und Kollegen, ich lade euch zur Besprechung des Budgets 2027 ein …',
      }),
      aufgabe(8, 'liste-anlass', 'Festwirtschaft anfragen', { faellig: tag(20) }),
      aufgabe(9, 'liste-anlass', 'Plakat gestalten'),
    ]
  }

  async kontaktordner(mailbox: string) {
    await warte()
    return this.ordnerJe[mailbox] ?? [{ id: '', name: 'Kontakte', standard: true }]
  }
  async kontakte(mailbox: string, ordnerId: string) {
    await warte()
    return this.kontakteJe.filter(([m, k]) => m === mailbox && k.ordnerId === ordnerId).map(([, k]) => structuredClone(k))
  }
  async kontaktAnlegen(mailbox: string, ordnerId: string, e: KontaktEingabe) {
    await warte()
    const k: Kontakt = { ...structuredClone(e), id: `kontakt-${++this.zaehler}`, ordnerId }
    this.kontakteJe.push([mailbox, k])
    return structuredClone(k)
  }
  async kontaktAendern(mailbox: string, kontaktId: string, e: KontaktEingabe) {
    await warte()
    const eintrag = this.kontakteJe.find(([m, k]) => m === mailbox && k.id === kontaktId)
    if (!eintrag) throw new Error('Nicht gefunden — vielleicht schon gelöscht.')
    eintrag[1] = { ...structuredClone(e), id: kontaktId, ordnerId: eintrag[1].ordnerId }
    return structuredClone(eintrag[1])
  }
  async kontaktLoeschen(mailbox: string, kontaktId: string) {
    await warte()
    this.kontakteJe = this.kontakteJe.filter(([m, k]) => !(m === mailbox && k.id === kontaktId))
  }

  async listen() {
    await warte()
    return structuredClone(this.listenListe)
  }
  async listeAnlegen(name: string) {
    await warte()
    const l: Aufgabenliste = { id: `liste-${++this.zaehler}`, name, art: 'none', eigene: true, geteilt: false }
    this.listenListe.push(l)
    return { ...l }
  }
  async listeUmbenennen(listeId: string, name: string) {
    await warte()
    const l = this.listenListe.find((x) => x.id === listeId)!
    l.name = name
    return { ...l }
  }
  async listeLoeschen(listeId: string) {
    await warte()
    this.listenListe = this.listenListe.filter((l) => l.id !== listeId)
    this.aufgabenListe = this.aufgabenListe.filter((a) => a.listeId !== listeId)
  }
  async aufgaben(listeId: string, erledigte: boolean) {
    await warte()
    return this.aufgabenListe.filter((a) => a.listeId === listeId && (erledigte || a.status !== 'completed')).map((a) => ({ ...a }))
  }
  async aufgabeAnlegen(listeId: string, e: AufgabeEingabe & { titel: string }) {
    await warte()
    const a = aufgabe(++this.zaehler, listeId, e.titel, { ...e })
    this.aufgabenListe.push(a)
    return { ...a }
  }
  async aufgabeAendern(listeId: string, aufgabeId: string, e: AufgabeEingabe) {
    await warte()
    const a = this.aufgabenListe.find((x) => x.listeId === listeId && x.id === aufgabeId)
    if (!a) throw new Error('Nicht gefunden — vielleicht schon gelöscht.')
    Object.assign(a, e)
    if ('status' in e) a.erledigtAm = e.status === 'completed' ? datum(new Date()) : null
    return { ...a }
  }
  async aufgabeLoeschen(listeId: string, aufgabeId: string) {
    await warte()
    this.aufgabenListe = this.aufgabenListe.filter((a) => !(a.listeId === listeId && a.id === aufgabeId))
  }

  async verzeichnis(): Promise<Verzeichnis> {
    await warte()
    const p = (nr: number, name: string, email: string, arten: Verzeichnis['personen'][number]['arten'], mehr = {}) => {
      const [vorname, ...rest] = name.split(' ')
      return { id: `p${nr}`, name, vorname, nachname: rest.join(' '), email, telefon: '', mobil: '', funktion: '', abteilung: '', arten, ...mehr }
    }
    return {
      erlaubt: true,
      personen: [
        p(1, 'Max Muster', 'max.muster@babsy.ch', ['staff'], { funktion: 'Geschäftsstelle', telefon: '061 811 00 01' }),
        p(2, 'Anna Keller', 'anna.keller@babsy.ch', ['staff'], { funktion: 'Vermittlung', mobil: '079 123 45 67' }),
        p(3, 'Lea Brunner', 'lea.brunner@example.ch', ['babysitter'], { mobil: '077 444 55 66' }),
        p(4, 'Familie Huber', 'huber.familie@example.ch', ['parent'], { telefon: '061 811 77 88' }),
        p(5, 'Nina Weber', 'nina.weber@babsy.ch', ['staff', 'parent'], { funktion: 'Buchhaltung' }),
        p(6, 'Jonas Graf', 'jonas.graf@example.ch', ['babysitter']),
      ],
    }
  }
  async cockpitAufgaben() {
    await warte()
    return [
      { art: 'spesen', titel: 'Spesenanträge bewilligen', anzahl: 2, url: 'https://cockpit.babsy.ch/dashboard/expenses?tab=pending-approval' },
      { art: 'absenzen', titel: 'Absenzen bewilligen', anzahl: 1, url: 'https://cockpit.babsy.ch/dashboard/time/team' },
    ]
  }
  async benutzer() {
    await warte()
    return [
      { name: 'Max Muster', email: 'max.muster@babsy.ch' },
      { name: 'Anna Keller', email: 'anna.keller@babsy.ch' },
      { name: 'Nina Weber', email: 'nina.weber@babsy.ch' },
    ]
  }
}
