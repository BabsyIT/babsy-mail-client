import {
  ausWandzeit,
  datum,
  plusMinuten,
  plusTage,
  serienTage,
  tagesbeginn,
  ueberschneidet,
  wandzeit,
  wochenbeginn,
} from '../lib/kalender.ts'
import type { CockpitQuelle } from './cockpit.ts'
import type {
  Einladung,
  Einladungsantwort,
  Kalender,
  Termin,
  TerminEingabe,
  Verfuegbarkeit,
} from './types.ts'

/**
 * Kalender eines Postfachs — wie `MailQuelle` einmal aus dem Cockpit
 * (`/api/mailbox-client/calendar…`, PR #538) und einmal aus Beispielen im
 * Speicher für das Modell im Browser.
 */
export interface KalenderQuelle {
  kalender(mailbox: string): Promise<Kalender[]>
  /** Termine im Zeitraum [start, ende) als JJJJ-MM-TT, Serien aufgelöst. */
  termine(mailbox: string, kalenderId: string, start: string, ende: string): Promise<Termin[]>
  termin(mailbox: string, id: string): Promise<Termin>
  anlegen(mailbox: string, kalenderId: string, e: TerminEingabe): Promise<Termin>
  /** Bei einem Vorkommen nur dieses, bei der Serie alle. */
  aendern(mailbox: string, id: string, e: TerminEingabe): Promise<Termin>
  loeschen(mailbox: string, id: string): Promise<void>
  /** Besprechung absagen: Teilnehmende bekommen die Absage. */
  absagen(mailbox: string, id: string, kommentar: string): Promise<void>
  antworten(mailbox: string, id: string, antwort: Einladungsantwort, kommentar: string, senden: boolean): Promise<void>
  verfuegbarkeit(mailbox: string, adressen: string[], start: string, ende: string): Promise<Verfuegbarkeit[]>
  einladung(mailbox: string, nachrichtId: string): Promise<Einladung | null>
}

export class CockpitKalender implements KalenderQuelle {
  constructor(private cockpit: CockpitQuelle) {}

  kalender(mailbox: string) {
    return this.cockpit.anfrage<Kalender[]>('GET', '/calendars', { mailbox })
  }
  termine(mailbox: string, kalenderId: string, start: string, ende: string) {
    return this.cockpit.anfrage<Termin[]>('GET', '/calendar/view', { mailbox, calendarId: kalenderId, start, end: ende })
  }
  termin(mailbox: string, id: string) {
    return this.cockpit.anfrage<Termin>('GET', `/calendar/events/${encodeURIComponent(id)}`, { mailbox })
  }
  anlegen(mailbox: string, kalenderId: string, termin: TerminEingabe) {
    return this.cockpit.anfrage<Termin>('POST', '/calendar/events', {}, { mailbox, calendarId: kalenderId, termin })
  }
  aendern(mailbox: string, id: string, termin: TerminEingabe) {
    return this.cockpit.anfrage<Termin>('PATCH', `/calendar/events/${encodeURIComponent(id)}`, {}, { mailbox, termin })
  }
  async loeschen(mailbox: string, id: string) {
    await this.cockpit.anfrage('DELETE', `/calendar/events/${encodeURIComponent(id)}`, { mailbox })
  }
  async absagen(mailbox: string, id: string, kommentar: string) {
    await this.cockpit.anfrage('POST', `/calendar/events/${encodeURIComponent(id)}/cancel`, {}, { mailbox, kommentar })
  }
  async antworten(mailbox: string, id: string, antwort: Einladungsantwort, kommentar: string, senden: boolean) {
    await this.cockpit.anfrage('POST', `/calendar/events/${encodeURIComponent(id)}/respond`, {}, { mailbox, antwort, kommentar, senden })
  }
  verfuegbarkeit(mailbox: string, adressen: string[], start: string, ende: string) {
    return this.cockpit.anfrage<Verfuegbarkeit[]>('POST', '/calendar/schedule', {}, { mailbox, adressen, start, ende })
  }
  einladung(mailbox: string, nachrichtId: string) {
    return this.cockpit.anfrage<Einladung | null>('GET', `/messages/${encodeURIComponent(nachrichtId)}/invitation`, { mailbox })
  }
}

// ── Beispiele ──────────────────────────────────────────────────

interface Gespeichert {
  mailbox: string
  kalenderId: string
  termin: Termin
}

const leer = (id: string, betreff: string, beginn: Date, minuten: number, mehr: Partial<Termin> = {}): Termin => ({
  id,
  betreff,
  beginn: wandzeit(beginn),
  ende: wandzeit(plusMinuten(beginn, minuten)),
  ganztaegig: false,
  ort: '',
  organisator: { name: 'Max Muster', address: 'max.muster@babsy.ch' },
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

/** Termine rund um die aktuelle Woche, damit das Modell immer etwas zeigt. */
function beispieltermine(): Gespeichert[] {
  const mo = wochenbeginn(new Date())
  const um = (tag: number, h: number, m = 0) => new Date(mo.getFullYear(), mo.getMonth(), mo.getDate() + tag, h, m)
  const max = 'max.muster@babsy.ch'
  const admin = 'administration@babsy.ch'
  const anna = { name: 'Anna Keller', address: 'anna.keller@babsy.ch' }
  return [
    {
      mailbox: max,
      kalenderId: 'max-kalender',
      termin: leer('wochenstart', 'Wochenstart Team', um(0, 9), 30, {
        art: 'seriesMaster',
        onlineBesprechung: true,
        teamsLink: 'https://teams.microsoft.com/l/meetup-join/beispiel',
        teilnehmende: [
          { ...anna, art: 'required', antwort: 'accepted' },
          { name: 'Beat Huber', address: 'beat.huber@babsy.ch', art: 'required', antwort: 'tentativelyAccepted' },
        ],
        kategorien: ['Blaue Kategorie'],
        serie: {
          pattern: { type: 'weekly', interval: 1, daysOfWeek: ['monday'], firstDayOfWeek: 'monday' },
          range: { type: 'noEnd', startDate: datum(plusTage(mo, -28)) },
        },
        vorschau: 'Was steht diese Woche an? Kurz der Reihe nach.',
      }),
    },
    {
      mailbox: max,
      kalenderId: 'max-kalender',
      termin: leer('elternabend', 'Elternabend Kita Sonnenschein', um(1, 18, 30), 90, {
        ort: 'Kaiseraugst, Saal',
        kategorien: ['Grüne Kategorie'],
        erinnerung: 60,
      }),
    },
    {
      mailbox: max,
      kalenderId: 'max-kalender',
      termin: leer('budget', 'Budget 2027 besprechen', um(1, 10), 60, {
        organisator: anna,
        istOrganisator: false,
        meineAntwort: 'none',
        teilnehmende: [{ name: 'Max Muster', address: max, art: 'required', antwort: 'none' }],
        ort: 'Sitzungszimmer',
      }),
    },
    {
      mailbox: max,
      kalenderId: 'max-kalender',
      termin: leer('ueberlappt', 'Telefon Stiftung', um(1, 10, 30), 30, { anzeigenAls: 'tentative' }),
    },
    {
      mailbox: max,
      kalenderId: 'max-kalender',
      termin: leer('mittag', 'Mittagessen mit Beat', um(2, 12), 60, { anzeigenAls: 'free', privat: true }),
    },
    {
      mailbox: max,
      kalenderId: 'max-kalender',
      termin: leer('ferien', 'Ferien', tagesbeginn(um(3, 0)), 2 * 24 * 60, { ganztaegig: true, anzeigenAls: 'oof', erinnerung: null }),
    },
    {
      mailbox: max,
      kalenderId: 'max-geburtstage',
      termin: leer('geburtstag', 'Geburtstag Anna', tagesbeginn(um(2, 0)), 24 * 60, { ganztaegig: true, anzeigenAls: 'free', erinnerung: 1080 }),
    },
    {
      mailbox: admin,
      kalenderId: 'admin-kalender',
      termin: leer('vorstand', 'Vorstandssitzung', um(3, 19), 120, {
        organisator: { name: 'Administration', address: admin },
        ort: 'Kaiseraugst',
        kategorien: ['Rote Kategorie'],
      }),
    },
    {
      mailbox: admin,
      kalenderId: 'admin-kalender',
      termin: leer('kurs', 'Babysitter-Kurs', um(5, 9), 7 * 60, {
        organisator: { name: 'Administration', address: admin },
        ort: 'Rheinfelden',
      }),
    },
  ]
}

const BEISPIEL_KALENDER: Record<string, Kalender[]> = {
  'max.muster@babsy.ch': [
    { id: 'max-kalender', name: 'Kalender', farbe: null, standard: true, bearbeitbar: true },
    { id: 'max-geburtstage', name: 'Geburtstage', farbe: '#a71a80', standard: false, bearbeitbar: true },
  ],
  'administration@babsy.ch': [{ id: 'admin-kalender', name: 'Kalender', farbe: null, standard: true, bearbeitbar: true }],
  'finanzen@babsy.ch': [{ id: 'fin-kalender', name: 'Kalender', farbe: null, standard: true, bearbeitbar: true }],
  'hr@babsy.ch': [{ id: 'hr-kalender', name: 'Kalender', farbe: null, standard: true, bearbeitbar: false }],
  'it@babsy.ch': [{ id: 'it-kalender', name: 'Kalender', farbe: null, standard: true, bearbeitbar: true }],
}

/** Ein Vorkommen trägt die Kennung «Serie|Datum», wie es Graph mit eigenen Kennungen täte. */
const vorkommenId = (serieId: string, tag: Date) => `${serieId}|${datum(tag)}`

export class Beispielkalender implements KalenderQuelle {
  private liste = beispieltermine()
  /** Geänderte oder gelöschte Vorkommen (Ausnahmen) je Kennung. */
  private ausnahmen = new Map<string, Termin | null>()
  private zaehler = 0

  async kalender(mailbox: string) {
    return structuredClone(BEISPIEL_KALENDER[mailbox] ?? [])
  }

  async termine(mailbox: string, kalenderId: string, start: string, ende: string) {
    const von = `${start}T00:00:00`
    const bis = `${ende}T00:00:00`
    const ergebnis: Termin[] = []
    for (const g of this.liste) {
      if (g.mailbox !== mailbox || g.kalenderId !== kalenderId) continue
      const t = g.termin
      if (t.art !== 'seriesMaster' || !t.serie) {
        if (ueberschneidet(t, von, bis)) ergebnis.push(structuredClone(t))
        continue
      }
      const dauer = ausWandzeit(t.ende).getTime() - ausWandzeit(t.beginn).getTime()
      const uhr = t.beginn.slice(10)
      for (const tag of serienTage(t.serie, ausWandzeit(von), ausWandzeit(bis))) {
        const id = vorkommenId(t.id, tag)
        const ausnahme = this.ausnahmen.get(id)
        if (ausnahme === null) continue
        const beginn = `${datum(tag)}${uhr}`
        const vorkommen: Termin = ausnahme ?? {
          ...structuredClone(t),
          id,
          art: 'occurrence',
          serieId: t.id,
          beginn,
          ende: wandzeit(new Date(ausWandzeit(beginn).getTime() + dauer)),
        }
        if (ueberschneidet(vorkommen, von, bis)) ergebnis.push(structuredClone(vorkommen))
      }
    }
    return ergebnis.sort((a, b) => a.beginn.localeCompare(b.beginn))
  }

  private finde(id: string): { g?: Gespeichert; vorkommen?: { serie: Gespeichert; tag: string } } {
    const g = this.liste.find((x) => x.termin.id === id)
    if (g) return { g }
    const [serieId, tag] = id.split('|')
    const serie = this.liste.find((x) => x.termin.id === serieId)
    if (serie && tag) return { vorkommen: { serie, tag } }
    throw new Error('Termin nicht gefunden — vielleicht schon gelöscht.')
  }

  async termin(mailbox: string, id: string) {
    const { g, vorkommen } = this.finde(id)
    if (g) return { ...structuredClone(g.termin), text: g.termin.text ?? `<p>${g.termin.vorschau}</p>` }
    const ausnahme = this.ausnahmen.get(id)
    if (ausnahme) return structuredClone(ausnahme)
    const liste = await this.termine(mailbox, vorkommen!.serie.kalenderId, vorkommen!.tag, datum(plusTage(ausWandzeit(vorkommen!.tag), 1)))
    const t = liste.find((x) => x.id === id)
    if (!t) throw new Error('Termin nicht gefunden.')
    return { ...t, text: `<p>${t.vorschau}</p>` }
  }

  private ausEingabe(id: string, e: TerminEingabe, alt?: Termin): Termin {
    return {
      ...(alt ?? leer(id, '', new Date(), 30)),
      id,
      betreff: e.betreff.trim() || '(kein Betreff)',
      beginn: e.beginn,
      ende: e.ende,
      ganztaegig: e.ganztaegig,
      ort: e.ort,
      text: e.text,
      vorschau: e.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200),
      teilnehmende: e.teilnehmende.map((t) => ({ address: t.address, name: t.name ?? t.address, art: t.art, antwort: 'none' })),
      onlineBesprechung: e.onlineBesprechung,
      teamsLink: e.onlineBesprechung ? (alt?.teamsLink ?? 'https://teams.microsoft.com/l/meetup-join/beispiel') : null,
      anzeigenAls: e.anzeigenAls,
      privat: e.privat,
      kategorien: e.kategorien,
      erinnerung: e.erinnerung,
      serie: e.serie,
      art: e.serie ? 'seriesMaster' : (alt?.art ?? 'singleInstance'),
    }
  }

  async anlegen(mailbox: string, kalenderId: string, e: TerminEingabe) {
    const t = this.ausEingabe(`neu-${++this.zaehler}`, e)
    this.liste.push({ mailbox, kalenderId, termin: t })
    return structuredClone(t)
  }

  async aendern(mailbox: string, id: string, e: TerminEingabe) {
    const { g, vorkommen } = this.finde(id)
    if (g) {
      g.termin = this.ausEingabe(id, e, g.termin)
      return structuredClone(g.termin)
    }
    const alt = await this.termin(mailbox, id)
    const neu = { ...this.ausEingabe(id, { ...e, serie: null }, alt), art: 'exception' as const, serieId: vorkommen!.serie.termin.id }
    this.ausnahmen.set(id, neu)
    return structuredClone(neu)
  }

  async loeschen(_mailbox: string, id: string) {
    const { g } = this.finde(id)
    if (g) this.liste = this.liste.filter((x) => x !== g)
    else this.ausnahmen.set(id, null)
  }

  async absagen(mailbox: string, id: string) {
    await this.loeschen(mailbox, id)
  }

  async antworten(mailbox: string, id: string, antwort: Einladungsantwort) {
    const { g } = this.finde(id)
    if (!g) return
    if (antwort === 'decline') return this.loeschen(mailbox, id)
    g.termin.meineAntwort = antwort === 'accept' ? 'accepted' : 'tentativelyAccepted'
  }

  async verfuegbarkeit(mailbox: string, adressen: string[], start: string, ende: string) {
    // Halbstündlich; belegt ist, was in den Beispielen steht, sonst ein
    // festes Muster je Adresse, damit die Terminplanung etwas zu zeigen hat.
    const a = ausWandzeit(start)
    const schritte = Math.ceil((ausWandzeit(ende).getTime() - a.getTime()) / 1_800_000)
    const eigene = await this.termine(mailbox, 'max-kalender', datum(a), datum(plusTage(ausWandzeit(ende), 1)))
    return adressen.map((adresse, n) => {
      let ansicht = ''
      for (let i = 0; i < schritte; i++) {
        const von = wandzeit(plusMinuten(a, i * 30))
        const bis = wandzeit(plusMinuten(a, (i + 1) * 30))
        const h = plusMinuten(a, i * 30).getHours()
        if (adresse === mailbox) {
          const t = eigene.find((x) => !x.ganztaegig && ueberschneidet(x, von, bis))
          ansicht += t ? ({ free: '0', tentative: '1', oof: '3', workingElsewhere: '4' } as Record<string, string>)[t.anzeigenAls] ?? '2' : '0'
        } else {
          ansicht += (h + n * 3) % 7 === 0 || (h + n) % 9 === 0 ? '2' : '0'
        }
      }
      return { adresse, ansicht, fehler: null }
    })
  }

  async einladung(mailbox: string, _nachrichtId: string): Promise<Einladung | null> {
    const t = this.liste.find((x) => x.mailbox === mailbox && x.termin.id === 'budget')
    return t ? { art: 'meetingRequest', termin: structuredClone(t.termin) } : null
  }
}
