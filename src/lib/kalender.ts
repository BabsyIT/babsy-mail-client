/**
 * Kalenderlogik ohne Oberfläche: Datumsrechnung, Ansichten, die Anordnung
 * überlappender Termine wie in Outlook, Serien, Erinnerungen und die
 * Terminplanung.
 *
 * Zeiten sind Wandzeit-Zeichenketten (`2026-12-14T09:00:00`), so wie das
 * Cockpit sie in Schweizer Zeit liefert. Gerechnet wird mit lokalen
 * `Date`-Objekten; der Rechner steht bei Babsy in der Schweiz. Ein
 * Vergleich zweier Wandzeiten geht als Zeichenkettenvergleich.
 */
import type {
  AnzeigenAls,
  Antwortstatus,
  Serie,
  Termin,
  TerminEingabe,
  Verfuegbarkeit,
  Wochentag,
} from '../data/types.ts'

export type Ansicht = 'tag' | 'arbeitswoche' | 'woche' | 'monat'

export const ANSICHTEN: { id: Ansicht; label: string }[] = [
  { id: 'tag', label: 'Tag' },
  { id: 'arbeitswoche', label: 'Arbeitswoche' },
  { id: 'woche', label: 'Woche' },
  { id: 'monat', label: 'Monat' },
]

export const MONATE = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
]
/** Sonntag zuerst, wie `Date.getDay()`. */
export const WOCHENTAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']
export const WOCHENTAGE_KURZ = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
export const GRAPH_TAGE: Wochentag[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

// ── Datum ─────────────────────────────────────────────────────

const zwei = (n: number) => String(n).padStart(2, '0')

export function datum(d: Date): string {
  return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`
}

export function wandzeit(d: Date): string {
  return `${datum(d)}T${zwei(d.getHours())}:${zwei(d.getMinutes())}:${zwei(d.getSeconds())}`
}

export function ausWandzeit(s: string): Date {
  const [d, z = '00:00:00'] = s.split('T')
  const [j, m, t] = d.split('-').map(Number)
  const [h, min, sek = 0] = z.split(':').map(Number)
  return new Date(j, m - 1, t, h, min, sek)
}

export function tagesbeginn(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/** Tage addieren über das Kalenderdatum — 24 Stunden wären an der Zeitumstellung falsch. */
export function plusTage(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes(), d.getSeconds())
}

export function plusMinuten(d: Date, n: number): Date {
  return new Date(d.getTime() + n * 60_000)
}

export function gleicherTag(a: Date, b: Date): boolean {
  return datum(a) === datum(b)
}

/** Montag der Woche — die Schweizer Woche beginnt am Montag. */
export function wochenbeginn(d: Date): Date {
  const t = tagesbeginn(d)
  return plusTage(t, -((t.getDay() + 6) % 7))
}

/** Kalenderwoche nach ISO 8601, wie Outlook sie in der Schweiz zeigt. */
export function kalenderwoche(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const tag = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - tag)
  const jahresbeginn = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  return Math.ceil(((t.getTime() - jahresbeginn.getTime()) / 86_400_000 + 1) / 7)
}

/** Sechs Wochen ab dem Montag vor dem Monatsersten, wie der Datumsnavigator. */
export function monatsraster(d: Date): Date[] {
  const erster = wochenbeginn(new Date(d.getFullYear(), d.getMonth(), 1))
  return Array.from({ length: 42 }, (_, i) => plusTage(erster, i))
}

/** Die Spalten einer Tages- oder Wochenansicht. */
export function tageDerAnsicht(ansicht: Ansicht, d: Date): Date[] {
  if (ansicht === 'tag') return [tagesbeginn(d)]
  const montag = wochenbeginn(d)
  const n = ansicht === 'arbeitswoche' ? 5 : 7
  if (ansicht === 'monat') return monatsraster(d)
  return Array.from({ length: n }, (_, i) => plusTage(montag, i))
}

/** Was vom Cockpit zu laden ist: erster Tag bis Tag nach dem letzten (ausschliesslich). */
export function zeitraum(ansicht: Ansicht, d: Date): { start: string; ende: string } {
  const tage = tageDerAnsicht(ansicht, d)
  return { start: datum(tage[0]), ende: datum(plusTage(tage[tage.length - 1], 1)) }
}

export function blaettern(ansicht: Ansicht, d: Date, richtung: 1 | -1): Date {
  if (ansicht === 'tag') return plusTage(d, richtung)
  if (ansicht === 'monat') return new Date(d.getFullYear(), d.getMonth() + richtung, 1)
  return plusTage(d, 7 * richtung)
}

export function datumLang(d: Date): string {
  return `${WOCHENTAGE[d.getDay()]}, ${d.getDate()}. ${MONATE[d.getMonth()]} ${d.getFullYear()}`
}

export function uhrzeit(d: Date): string {
  return `${zwei(d.getHours())}:${zwei(d.getMinutes())}`
}

/** Kopfzeile über dem Kalender, wie Outlook: «14.–18. Dezember 2026». */
export function titelDerAnsicht(ansicht: Ansicht, d: Date): string {
  if (ansicht === 'tag') return datumLang(d)
  if (ansicht === 'monat') return `${MONATE[d.getMonth()]} ${d.getFullYear()}`
  const tage = tageDerAnsicht(ansicht, d)
  const a = tage[0]
  const b = tage[tage.length - 1]
  if (a.getFullYear() !== b.getFullYear()) {
    return `${a.getDate()}. ${MONATE[a.getMonth()]} ${a.getFullYear()} – ${b.getDate()}. ${MONATE[b.getMonth()]} ${b.getFullYear()}`
  }
  if (a.getMonth() !== b.getMonth()) {
    return `${a.getDate()}. ${MONATE[a.getMonth()]} – ${b.getDate()}. ${MONATE[b.getMonth()]} ${b.getFullYear()}`
  }
  return `${a.getDate()}.–${b.getDate()}. ${MONATE[a.getMonth()]} ${a.getFullYear()}`
}

/** «Mo 14.12.2026 09:00 – 10:00» für Listen und Erinnerungen. */
export function zeitspanne(t: Pick<Termin, 'beginn' | 'ende' | 'ganztaegig'>): string {
  const a = ausWandzeit(t.beginn)
  const b = ausWandzeit(t.ende)
  const tag = (d: Date) => `${WOCHENTAGE_KURZ[d.getDay()]} ${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}.${d.getFullYear()}`
  if (t.ganztaegig) {
    const letzter = plusTage(b, -1)
    return gleicherTag(a, letzter) ? `${tag(a)} (ganztägig)` : `${tag(a)} – ${tag(letzter)} (ganztägig)`
  }
  return gleicherTag(a, b) ? `${tag(a)} ${uhrzeit(a)} – ${uhrzeit(b)}` : `${tag(a)} ${uhrzeit(a)} – ${tag(b)} ${uhrzeit(b)}`
}

// ── Termine anordnen ──────────────────────────────────────────

/** Überschneidet sich der Termin mit [von, bis)? Wandzeit-Vergleich. */
export function ueberschneidet(t: Pick<Termin, 'beginn' | 'ende'>, von: string, bis: string): boolean {
  // Ein Termin ohne Dauer (Beginn = Ende) zählt zu seinem Zeitpunkt.
  return t.beginn < bis && (t.ende > von || (t.ende === t.beginn && t.beginn >= von))
}

/**
 * Gehört in die Leiste über dem Raster: ganztägig oder 24 Stunden und mehr,
 * wie in Outlook. Alles andere steht im Stundenraster.
 */
export function imKopf(t: Pick<Termin, 'beginn' | 'ende' | 'ganztaegig'>): boolean {
  if (t.ganztaegig) return true
  return ausWandzeit(t.ende).getTime() - ausWandzeit(t.beginn).getTime() >= 24 * 3_600_000
}

export interface Platz<T> {
  termin: T
  /** Minuten ab Mitternacht, auf den Tag beschnitten. */
  oben: number
  hoehe: number
  spalte: number
  spalten: number
}

/**
 * Termine eines Tages nebeneinander legen wie Outlook: Wer sich überschneidet,
 * teilt sich die Breite; jede Gruppe zusammenhängender Überschneidungen
 * bekommt so viele Spalten, wie sie gleichzeitig braucht.
 */
export function tageslayout<T extends Pick<Termin, 'beginn' | 'ende' | 'ganztaegig'>>(termine: T[], tag: Date): Platz<T>[] {
  const von = wandzeit(tagesbeginn(tag))
  const bis = wandzeit(plusTage(tagesbeginn(tag), 1))
  const mitternacht = tagesbeginn(tag).getTime()
  const minute = (s: string) => Math.round((ausWandzeit(s).getTime() - mitternacht) / 60_000)

  const heute = termine
    .filter((t) => !imKopf(t) && ueberschneidet(t, von, bis))
    .map((t) => {
      const oben = Math.max(0, minute(t.beginn))
      const unten = Math.min(24 * 60, minute(t.ende))
      // Kurze Termine brauchen Platz für eine Zeile Text.
      return { termin: t, oben, unten: Math.max(unten, oben + 15) }
    })
    .sort((a, b) => a.oben - b.oben || b.unten - a.unten)

  const ergebnis: Platz<T>[] = []
  let gruppe: { termin: T; oben: number; unten: number; spalte: number }[] = []
  let gruppenEnde = -1

  const abschliessen = () => {
    const spalten = Math.max(1, ...gruppe.map((g) => g.spalte + 1))
    for (const g of gruppe) ergebnis.push({ termin: g.termin, oben: g.oben, hoehe: g.unten - g.oben, spalte: g.spalte, spalten })
    gruppe = []
  }

  for (const t of heute) {
    if (t.oben >= gruppenEnde && gruppe.length) abschliessen()
    // Erste Spalte, deren letzter Termin schon vorbei ist.
    const belegt = new Set(gruppe.filter((g) => g.unten > t.oben).map((g) => g.spalte))
    let spalte = 0
    while (belegt.has(spalte)) spalte++
    gruppe.push({ ...t, spalte })
    gruppenEnde = Math.max(gruppenEnde, t.unten)
  }
  if (gruppe.length) abschliessen()
  return ergebnis
}

export interface Balken<T> {
  termin: T
  /** Erste und letzte Spalte (einschliesslich) in der angezeigten Reihe. */
  von: number
  bis: number
  zeile: number
}

/**
 * Ganztägige und mehrtägige Termine als Balken über eine Reihe von Tagen
 * (Kopf der Wochenansicht, eine Woche der Monatsansicht). Zeilen werden von
 * oben gefüllt, ohne dass sich Balken überdecken.
 */
export function balken<T extends Pick<Termin, 'beginn' | 'ende' | 'ganztaegig'>>(
  termine: T[],
  tage: Date[],
  nurKopf = true,
): Balken<T>[] {
  const ergebnis: Balken<T>[] = []
  const zeilen: number[][] = []
  const kandidaten = termine
    .filter((t) => !nurKopf || imKopf(t))
    .map((t) => {
      const spalten = tage
        .map((d, i) => (ueberschneidet(t, wandzeit(d), wandzeit(plusTage(d, 1))) ? i : -1))
        .filter((i) => i >= 0)
      return { t, spalten }
    })
    .filter((k) => k.spalten.length)
    .sort((a, b) => a.spalten[0] - b.spalten[0] || b.spalten.length - a.spalten.length || a.t.beginn.localeCompare(b.t.beginn))

  for (const { t, spalten } of kandidaten) {
    const von = spalten[0]
    const bis = spalten[spalten.length - 1]
    let zeile = 0
    while ((zeilen[zeile] ?? []).some((s) => s >= von && s <= bis)) zeile++
    ;(zeilen[zeile] ??= []).push(...spalten)
    ergebnis.push({ termin: t, von, bis, zeile })
  }
  return ergebnis
}

// ── Farben ────────────────────────────────────────────────────

/** Kalenderfarben in der Reihenfolge, in der Outlook sie vergibt — Babsy-Mint zuerst. */
export const KALENDERFARBEN = ['#009fad', '#a71a80', '#498205', '#ca5010', '#4f6bed', '#986f0b', '#c239b3', '#038387']

export function kalenderFarbe(farbe: string | null, index: number): string {
  return farbe ?? KALENDERFARBEN[index % KALENDERFARBEN.length]
}

export const ANZEIGEN_ALS: { id: AnzeigenAls; label: string }[] = [
  { id: 'free', label: 'Frei' },
  { id: 'workingElsewhere', label: 'An anderem Ort tätig' },
  { id: 'tentative', label: 'Mit Vorbehalt' },
  { id: 'busy', label: 'Gebucht' },
  { id: 'oof', label: 'Abwesend' },
]

export const ERINNERUNGEN: { minuten: number | null; label: string }[] = [
  { minuten: null, label: 'Keine' },
  { minuten: 0, label: '0 Minuten' },
  { minuten: 5, label: '5 Minuten' },
  { minuten: 10, label: '10 Minuten' },
  { minuten: 15, label: '15 Minuten' },
  { minuten: 30, label: '30 Minuten' },
  { minuten: 60, label: '1 Stunde' },
  { minuten: 120, label: '2 Stunden' },
  { minuten: 720, label: '12 Stunden' },
  { minuten: 1080, label: '18 Stunden' },
  { minuten: 1440, label: '1 Tag' },
  { minuten: 2880, label: '2 Tage' },
  { minuten: 10080, label: '1 Woche' },
]

export const ANTWORTEN: Record<Antwortstatus, string> = {
  none: 'Keine Antwort',
  notResponded: 'Keine Antwort',
  organizer: 'Organisator',
  accepted: 'Zugesagt',
  tentativelyAccepted: 'Mit Vorbehalt',
  declined: 'Abgelehnt',
}

// ── Formular ──────────────────────────────────────────────────

/** Auf die nächste halbe Stunde, wie Outlook beim «Neuen Termin». */
export function naechsteHalbeStunde(d: Date): Date {
  const t = new Date(d)
  t.setSeconds(0, 0)
  const m = t.getMinutes()
  t.setMinutes(m === 0 || m === 30 ? m : m < 30 ? 30 : 60)
  return t
}

export function leereEingabe(beginn: Date, minuten = 30, ganztaegig = false): TerminEingabe {
  const a = ganztaegig ? tagesbeginn(beginn) : beginn
  const b = ganztaegig ? plusTage(a, 1) : plusMinuten(a, minuten)
  return {
    betreff: '',
    beginn: wandzeit(a),
    ende: wandzeit(b),
    ganztaegig,
    ort: '',
    text: '',
    teilnehmende: [],
    onlineBesprechung: false,
    anzeigenAls: ganztaegig ? 'free' : 'busy',
    privat: false,
    kategorien: [],
    // Outlook: 15 Minuten, bei ganztägigen 18 Stunden (Vortag 6 Uhr).
    erinnerung: ganztaegig ? 1080 : 15,
    serie: null,
  }
}

export function eingabeAusTermin(t: Termin): TerminEingabe {
  return {
    betreff: t.betreff === '(kein Betreff)' ? '' : t.betreff,
    beginn: t.beginn,
    ende: t.ende,
    ganztaegig: t.ganztaegig,
    ort: t.ort,
    text: t.text ?? '',
    teilnehmende: t.teilnehmende.map(({ address, name, art }) => ({ address, name, art })),
    onlineBesprechung: t.onlineBesprechung,
    anzeigenAls: t.anzeigenAls,
    privat: t.privat,
    kategorien: [...t.kategorien],
    erinnerung: t.erinnerung,
    serie: t.serie,
  }
}

/**
 * Ganztägig umschalten wie Outlook: an wird aus 9–10 Uhr der ganze Tag, aus
 * wird es wieder ein halbstündiger Termin um 8 Uhr.
 */
export function ganztaegigSetzen(e: TerminEingabe, an: boolean): TerminEingabe {
  const a = tagesbeginn(ausWandzeit(e.beginn))
  if (an) {
    const letzter = tagesbeginn(ausWandzeit(e.ende))
    const bis = e.ende.endsWith('T00:00:00') && letzter > a ? letzter : plusTage(tagesbeginn(ausWandzeit(e.ende)), 1)
    return { ...e, ganztaegig: true, beginn: wandzeit(a), ende: wandzeit(bis > a ? bis : plusTage(a, 1)), anzeigenAls: 'free' }
  }
  const acht = new Date(a.getFullYear(), a.getMonth(), a.getDate(), 8)
  return { ...e, ganztaegig: false, beginn: wandzeit(acht), ende: wandzeit(plusMinuten(acht, 30)), anzeigenAls: 'busy' }
}

/** Beginn verschieben und die Dauer behalten — so verhält sich Outlook. */
export function beginnSetzen(e: TerminEingabe, beginn: string): TerminEingabe {
  const dauer = ausWandzeit(e.ende).getTime() - ausWandzeit(e.beginn).getTime()
  return { ...e, beginn, ende: wandzeit(new Date(ausWandzeit(beginn).getTime() + Math.max(dauer, 0))) }
}

export function eingabeFehler(e: TerminEingabe): string | null {
  if (!e.beginn || !e.ende) return 'Beginn und Ende angeben.'
  if (e.ende <= e.beginn) return 'Das Ende liegt vor dem Beginn.'
  const falsch = e.teilnehmende.find((t) => !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(t.address))
  if (falsch) return `«${falsch.address}» ist keine gültige Adresse.`
  return null
}

/** «Anna Muster <anna@babsy.ch>; beat@babsy.ch» → Liste. */
export function adressenLesen(text: string): { address: string; name?: string }[] {
  return text
    .split(/[;,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = s.match(/^(.*?)\s*<([^>]+)>$/)
      return m ? { address: m[2].trim(), name: m[1].replace(/^"|"$/g, '').trim() || undefined } : { address: s }
    })
}

// ── Serien ────────────────────────────────────────────────────

const INDEX_TEXT = { first: 'ersten', second: 'zweiten', third: 'dritten', fourth: 'vierten', last: 'letzten' } as const

function tageText(tage: Wochentag[] = []): string {
  const namen = [...tage]
    .sort((a, b) => ((GRAPH_TAGE.indexOf(a) + 6) % 7) - ((GRAPH_TAGE.indexOf(b) + 6) % 7))
    .map((t) => WOCHENTAGE[GRAPH_TAGE.indexOf(t)])
  return namen.length > 1 ? `${namen.slice(0, -1).join(', ')} und ${namen[namen.length - 1]}` : (namen[0] ?? '')
}

function datumKurz(s: string): string {
  const [j, m, t] = s.split('-')
  return `${t}.${m}.${j}`
}

/** «Jede Woche am Montag und Donnerstag, gültig ab 14.12.2026 bis 31.03.2027» */
export function serieText(s: Serie): string {
  const p = s.pattern
  const n = p.interval
  let muster = ''
  switch (p.type) {
    case 'daily':
      muster = n === 1 ? 'Jeden Tag' : `Alle ${n} Tage`
      break
    case 'weekly':
      muster = `${n === 1 ? 'Jede Woche' : `Alle ${n} Wochen`} am ${tageText(p.daysOfWeek)}`
      break
    case 'absoluteMonthly':
      muster = `Am ${p.dayOfMonth}. Tag ${n === 1 ? 'jedes Monats' : `alle ${n} Monate`}`
      break
    case 'relativeMonthly':
      muster = `Am ${INDEX_TEXT[p.index ?? 'first']} ${tageText(p.daysOfWeek)} ${n === 1 ? 'jedes Monats' : `alle ${n} Monate`}`
      break
    case 'absoluteYearly':
      muster = `Jedes Jahr am ${p.dayOfMonth}. ${MONATE[(p.month ?? 1) - 1]}`
      break
    case 'relativeYearly':
      muster = `Jedes Jahr am ${INDEX_TEXT[p.index ?? 'first']} ${tageText(p.daysOfWeek)} im ${MONATE[(p.month ?? 1) - 1]}`
      break
  }
  const r = s.range
  const ende =
    r.type === 'endDate' && r.endDate ? ` bis ${datumKurz(r.endDate)}` : r.type === 'numbered' ? `, ${r.numberOfOccurrences}-mal` : ''
  return `${muster}, gültig ab ${datumKurz(r.startDate)}${ende}`
}

/** Vorschlag für den Seriendialog aus dem Beginn des Termins: wöchentlich am selben Tag. */
export function serieVorschlag(beginn: string): Serie {
  const d = ausWandzeit(beginn)
  return {
    pattern: { type: 'weekly', interval: 1, daysOfWeek: [GRAPH_TAGE[d.getDay()]], firstDayOfWeek: 'monday' },
    range: { type: 'noEnd', startDate: datum(d) },
  }
}

/** Welcher «n-te Wochentag» im Monat ist dieses Datum? */
export function wochentagImMonat(d: Date): 'first' | 'second' | 'third' | 'fourth' | 'last' {
  if (plusTage(d, 7).getMonth() !== d.getMonth()) return 'last'
  return (['first', 'second', 'third', 'fourth'] as const)[Math.floor((d.getDate() - 1) / 7)]
}

function nterWochentag(jahr: number, monat: number, tag: number, index: NonNullable<Serie['pattern']['index']>): Date {
  if (index === 'last') {
    const letzter = new Date(jahr, monat + 1, 0)
    return plusTage(letzter, -((letzter.getDay() - tag + 7) % 7))
  }
  const erster = new Date(jahr, monat, 1)
  const versatz = (tag - erster.getDay() + 7) % 7
  return new Date(jahr, monat, 1 + versatz + 7 * ['first', 'second', 'third', 'fourth'].indexOf(index))
}

/**
 * Tage, an denen eine Serie stattfindet, im Fenster [von, bis). Für das
 * Modell im Browser — das Cockpit löst Serien über Graph selbst auf.
 */
export function serienTage(s: Serie, von: Date, bis: Date): Date[] {
  const p = s.pattern
  const beginn = ausWandzeit(s.range.startDate)
  const grenze = s.range.type === 'endDate' && s.range.endDate ? plusTage(ausWandzeit(s.range.endDate), 1) : null
  const hoechstens = s.range.type === 'numbered' ? (s.range.numberOfOccurrences ?? 1) : Infinity
  const tage = (p.daysOfWeek ?? []).map((t) => GRAPH_TAGE.indexOf(t))
  const treffer: Date[] = []
  let gezaehlt = 0
  const nimm = (d: Date) => {
    if (d < beginn || (grenze && d >= grenze) || gezaehlt >= hoechstens) return
    gezaehlt++
    if (d >= tagesbeginn(von) && d < bis) treffer.push(d)
  }

  for (let schritt = 0; schritt < 2000 && gezaehlt < hoechstens; schritt++) {
    let kandidaten: Date[] = []
    if (p.type === 'daily') kandidaten = [plusTage(beginn, schritt * p.interval)]
    else if (p.type === 'weekly') {
      const montag = plusTage(wochenbeginn(beginn), schritt * 7 * p.interval)
      kandidaten = [...tage].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((t) => plusTage(montag, (t + 6) % 7))
    } else if (p.type.endsWith('Monthly') || p.type.endsWith('Yearly')) {
      const monate = p.type.endsWith('Yearly') ? 12 * p.interval : p.interval
      const basis = p.type.endsWith('Yearly') ? new Date(beginn.getFullYear(), (p.month ?? 1) - 1, 1) : new Date(beginn.getFullYear(), beginn.getMonth(), 1)
      const m = new Date(basis.getFullYear(), basis.getMonth() + schritt * monate, 1)
      if (p.type.startsWith('absolute')) {
        // Den 31. gibt es nicht in jedem Monat; Outlook nimmt dann den letzten Tag.
        const letzter = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()
        kandidaten = [new Date(m.getFullYear(), m.getMonth(), Math.min(p.dayOfMonth ?? 1, letzter))]
      } else {
        kandidaten = tage.map((t) => nterWochentag(m.getFullYear(), m.getMonth(), t, p.index ?? 'first')).sort((a, b) => a.getTime() - b.getTime())
      }
    }
    for (const k of kandidaten) nimm(k)
    const letzter = kandidaten[kandidaten.length - 1]
    if (!letzter || letzter >= bis || (grenze && letzter >= grenze)) break
  }
  return treffer
}

// ── Erinnerungen ──────────────────────────────────────────────

export interface Erinnerung {
  termin: Termin
  /** Wann die Erinnerung fällig wurde (Wandzeit). */
  faellig: string
}

/**
 * Fällige Erinnerungen: Erinnerungszeit vorbei, Termin noch nicht zu Ende.
 * `zurueckgestellt` hält je Termin-Kennung und Beginn, bis wann jemand
 * «Erneut erinnern» gewählt oder die Erinnerung geschlossen hat (`'aus'`).
 */
export function faelligeErinnerungen(termine: Termin[], jetzt: Date, zurueckgestellt: Record<string, string>): Erinnerung[] {
  const j = wandzeit(jetzt)
  return termine
    .filter((t) => t.erinnerung !== null && !t.abgesagt && t.meineAntwort !== 'declined' && t.art !== 'seriesMaster')
    .map((t) => ({ termin: t, faellig: wandzeit(plusMinuten(ausWandzeit(t.beginn), -(t.erinnerung ?? 0))) }))
    .filter(({ termin, faellig }) => {
      const z = zurueckgestellt[erinnerungsSchluessel(termin)]
      if (z === 'aus') return false
      return faellig <= j && termin.ende > j && (!z || z <= j)
    })
    .sort((a, b) => a.termin.beginn.localeCompare(b.termin.beginn))
}

export function erinnerungsSchluessel(t: Pick<Termin, 'id' | 'beginn'>): string {
  return `${t.id}|${t.beginn}`
}

/** «In 5 Minuten», «Jetzt», «Vor 10 Minuten» — die Spalte «Fällig in» in Outlook. */
export function faelligIn(t: Termin, jetzt: Date): string {
  const min = Math.round((ausWandzeit(t.beginn).getTime() - jetzt.getTime()) / 60_000)
  const text = (m: number) => (m >= 1440 ? `${Math.round(m / 1440)} Tagen` : m >= 60 ? `${Math.round(m / 60)} Stunden` : `${m} Minuten`)
  if (Math.abs(min) < 1) return 'Jetzt'
  return min > 0 ? `In ${text(min)}` : `Vor ${text(-min)}`
}

/** Alte Einträge vergessen, damit der Speicher nicht wächst. */
export function zurueckgestelltAufraeumen(z: Record<string, string>, jetzt: Date): Record<string, string> {
  const grenze = wandzeit(plusTage(jetzt, -2))
  return Object.fromEntries(Object.entries(z).filter(([k]) => (k.split('|')[1] ?? '') >= grenze))
}

// ── Terminplanung ─────────────────────────────────────────────

export const PLAN_MINUTEN = 30

export type Belegung = 'frei' | 'vorbehalt' | 'gebucht' | 'abwesend' | 'anderswo' | 'unbekannt'

const BELEGUNG: Record<string, Belegung> = { '0': 'frei', '1': 'vorbehalt', '2': 'gebucht', '3': 'abwesend', '4': 'anderswo' }

export function belegung(v: Verfuegbarkeit, i: number): Belegung {
  return BELEGUNG[v.ansicht[i]] ?? 'unbekannt'
}

/**
 * Erster Zeitraum ab `ab`, in dem alle frei sind, innerhalb der Arbeitszeit
 * (8–18 Uhr, Montag bis Freitag) — «Automatische Auswahl» in Outlook.
 * `start` ist der Beginn der Verfügbarkeitsdaten, `dauer` in Minuten.
 */
export function naechsterFreierZeitraum(verf: Verfuegbarkeit[], start: Date, ab: Date, dauer: number): Date | null {
  const schritte = Math.ceil(dauer / PLAN_MINUTEN)
  const laenge = Math.max(0, ...verf.map((v) => v.ansicht.length))
  const erster = Math.max(0, Math.ceil((ab.getTime() - start.getTime()) / (PLAN_MINUTEN * 60_000)))
  for (let i = erster; i + schritte <= laenge; i++) {
    const beginn = plusMinuten(start, i * PLAN_MINUTEN)
    const ende = plusMinuten(beginn, dauer)
    const tag = beginn.getDay()
    if (tag === 0 || tag === 6 || beginn.getHours() < 8 || ende.getHours() + ende.getMinutes() / 60 > 18 || !gleicherTag(beginn, plusMinuten(ende, -1))) continue
    const frei = verf.every((v) => {
      for (let k = i; k < i + schritte; k++) {
        const b = belegung(v, k)
        if (b !== 'frei' && b !== 'unbekannt' && b !== 'anderswo') return false
      }
      return true
    })
    if (frei) return beginn
  }
  return null
}
