import type {
  Aufgabe,
  Aufgabenstatus,
  Kontakt,
  KontaktEingabe,
  Verzeichnisart,
  Verzeichnisperson,
  Wichtigkeit,
} from '../data/types.ts'
import { ausWandzeit, datum, plusTage, tagesbeginn, wochenbeginn } from './kalender.ts'

/**
 * Personen und Aufgaben — die reinen Teile: Namen, Gruppen, Suche,
 * Adressvorschläge und die Aufgabengruppen wie in Outlook.
 */

// ── Namen ───────────────────────────────────────────────────────

/** Für Vergleiche: klein, ohne Akzente — «Müller» findet «muller» und «Mül». */
export function normal(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

export function initialen(name: string): string {
  const w = name
    .replace(/[<(].*$/, '')
    .split(/[\s.@_-]+/)
    .filter((x) => /\p{L}/u.test(x))
  return ((w[0]?.[0] ?? '') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase() || '?'
}

/** «Ablegen unter» wie in Outlook: Nachname, Vorname — sonst der Anzeigename. */
export function ablagename(k: Pick<Kontakt, 'vorname' | 'nachname' | 'anzeigename' | 'firma'>): string {
  if (k.nachname && k.vorname) return `${k.nachname}, ${k.vorname}`
  return k.nachname || k.anzeigename || k.vorname || k.firma
}

/** Erster Buchstabe für die Register A–Z; Umlaute zählen zum Grundbuchstaben. */
export function buchstabe(name: string): string {
  const b = normal(name.trim())[0]?.toUpperCase() ?? ''
  return /[A-Z]/.test(b) ? b : '#'
}

export interface Gruppe<T> {
  titel: string
  eintraege: T[]
}

/** Nach Buchstaben gruppiert und innerhalb nach Namen sortiert; «#» am Schluss. */
export function nachBuchstaben<T>(liste: T[], name: (t: T) => string): Gruppe<T>[] {
  const sortiert = [...liste].sort((a, b) => name(a).localeCompare(name(b), 'de', { sensitivity: 'base' }))
  const je = new Map<string, T[]>()
  for (const t of sortiert) {
    const b = buchstabe(name(t))
    je.set(b, [...(je.get(b) ?? []), t])
  }
  return [...je.entries()]
    .sort(([a], [b]) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b)))
    .map(([titel, eintraege]) => ({ titel, eintraege }))
}

/** Jedes Wort der Suche muss irgendwo vorkommen. */
export function passt(suche: string, ...felder: (string | null | undefined)[]): boolean {
  const woerter = normal(suche).split(/\s+/).filter(Boolean)
  if (!woerter.length) return true
  const text = normal(felder.filter(Boolean).join(' '))
  return woerter.every((w) => text.includes(w))
}

export function kontaktPasst(k: Kontakt, suche: string): boolean {
  return passt(
    suche,
    k.anzeigename,
    k.firma,
    k.position,
    k.abteilung,
    ...k.emails.map((e) => e.adresse),
    k.telefonGeschaeftlich,
    k.telefonMobil,
    k.telefonPrivat,
    k.adresseGeschaeftlich.ort,
    k.adressePrivat.ort,
  )
}

export const VERZEICHNISARTEN: Record<Verzeichnisart, string> = {
  staff: 'Mitarbeitende',
  babysitter: 'Babysitter',
  parent: 'Eltern',
  contact: 'Weitere Kontakte',
}

// ── Kontakte bearbeiten ─────────────────────────────────────────

const leereAdresse = () => ({ strasse: '', plz: '', ort: '', land: '' })

export function leererKontakt(): KontaktEingabe {
  return {
    anzeigename: '',
    vorname: '',
    nachname: '',
    firma: '',
    position: '',
    abteilung: '',
    emails: [],
    telefonGeschaeftlich: '',
    telefonMobil: '',
    telefonPrivat: '',
    adresseGeschaeftlich: leereAdresse(),
    adressePrivat: leereAdresse(),
    notizen: '',
    geburtstag: null,
    kategorien: [],
  }
}

export function eingabeAusKontakt(k: Kontakt): KontaktEingabe {
  const { id: _id, ordnerId: _o, ...rest } = k
  return { ...rest, emails: rest.emails.map((e) => ({ ...e })) }
}

/** Aus dem Babsy-Verzeichnis in die eigenen Kontakte übernehmen. */
export function eingabeAusVerzeichnis(p: Verzeichnisperson): KontaktEingabe {
  return {
    ...leererKontakt(),
    anzeigename: p.name,
    vorname: p.vorname,
    nachname: p.nachname,
    firma: p.arten.includes('staff') ? 'Babsy' : '',
    position: p.funktion,
    abteilung: p.abteilung,
    emails: p.email ? [{ name: p.name, adresse: p.email }] : [],
    telefonGeschaeftlich: p.telefon,
    telefonMobil: p.mobil,
  }
}

const ADRESSE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]+$/

export function istAdresse(s: string): boolean {
  return ADRESSE.test(s.trim())
}

/** Dieselben Regeln wie kontaktPruefen im Cockpit — hier, damit der Fehler vor dem Speichern steht. */
export function kontaktFehler(e: KontaktEingabe): string | null {
  if (!e.anzeigename.trim() && !e.vorname.trim() && !e.nachname.trim() && !e.firma.trim()) return 'Geben Sie einen Namen oder eine Firma ein.'
  const adressen = e.emails.map((m) => m.adresse.trim()).filter(Boolean)
  if (adressen.length > 3) return 'Ein Kontakt hat höchstens drei E-Mail-Adressen.'
  const falsch = adressen.find((a) => !istAdresse(a))
  if (falsch) return `«${falsch}» ist keine gültige E-Mail-Adresse.`
  if (e.geburtstag && !/^\d{4}-\d{2}-\d{2}$/.test(e.geburtstag)) return 'Der Geburtstag ist kein gültiges Datum.'
  return null
}

/** Anzeigename wie Outlook ihn vorschlägt, solange niemand ihn selbst gesetzt hat. */
export function anzeigenameVorschlag(e: Pick<KontaktEingabe, 'vorname' | 'nachname' | 'firma'>): string {
  return `${e.vorname.trim()} ${e.nachname.trim()}`.trim() || e.firma.trim()
}

// ── Adressbuch und Vorschläge ───────────────────────────────────

export type Adressquelle = 'kontakte' | 'verzeichnis' | 'cockpit'

export interface Adressbucheintrag {
  name: string
  adresse: string
  quelle: Adressquelle
  /** Firma, Funktion oder Zugehörigkeit — die zweite Zeile im Vorschlag. */
  zusatz: string
}

export const ADRESSQUELLEN: Record<Adressquelle, string> = {
  kontakte: 'Kontakte',
  verzeichnis: 'Babsy-Verzeichnis',
  cockpit: 'Cockpit-Benutzer',
}

/**
 * Eine Liste aus allen Quellen, jede Adresse einmal. Die eigenen Kontakte
 * gewinnen: Dort hat jemand den Namen bewusst so geschrieben.
 */
export function adressbuch(
  kontakte: Kontakt[],
  verzeichnis: Verzeichnisperson[],
  benutzer: { name: string; email: string }[],
): Adressbucheintrag[] {
  const je = new Map<string, Adressbucheintrag>()
  const dazu = (e: Adressbucheintrag) => {
    const k = e.adresse.trim().toLowerCase()
    if (k && !je.has(k)) je.set(k, { ...e, adresse: e.adresse.trim() })
  }
  for (const k of kontakte)
    for (const m of k.emails) dazu({ name: k.anzeigename, adresse: m.adresse, quelle: 'kontakte', zusatz: k.firma || k.position })
  for (const p of verzeichnis)
    if (p.email) dazu({ name: p.name, adresse: p.email, quelle: 'verzeichnis', zusatz: p.funktion || p.arten.map((a) => VERZEICHNISARTEN[a]).join(', ') })
  for (const b of benutzer) dazu({ name: b.name, adresse: b.email, quelle: 'cockpit', zusatz: '' })
  return [...je.values()].sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }))
}

/** Zwei Adresslisten vereint, jede Adresse einmal — die erste gewinnt, sortiert nach Name. */
export function adressenVereinen(a: Adressbucheintrag[], b: Adressbucheintrag[]): Adressbucheintrag[] {
  if (!b.length) return a
  const da = new Set(a.map((e) => e.adresse.trim().toLowerCase()))
  const neu = b.filter((e) => !da.has(e.adresse.trim().toLowerCase()))
  if (!neu.length) return a
  return [...a, ...neu].sort((x, y) => x.name.localeCompare(y.name, 'de', { sensitivity: 'base' }))
}

/**
 * Vorschläge für ein Adressfeld. Treffer am Wortanfang kommen vor Treffern
 * mitten im Wort — «an» soll zuerst Anna zeigen, nicht Johanna.
 */
export function vorschlaege(buch: Adressbucheintrag[], text: string, max = 8): Adressbucheintrag[] {
  const t = normal(text.trim())
  if (t.length < 1) return []
  const rang = (e: Adressbucheintrag) => {
    const n = normal(e.name)
    const a = normal(e.adresse)
    if (n.startsWith(t) || a.startsWith(t)) return 0
    if (n.split(/\s+/).some((w) => w.startsWith(t))) return 1
    if (n.includes(t) || a.includes(t)) return 2
    return -1
  }
  return buch
    .map((e) => [rang(e), e] as const)
    .filter(([r]) => r >= 0)
    .sort((a, b) => a[0] - b[0])
    .slice(0, max)
    .map(([, e]) => e)
}

/** Was nach dem letzten Trennzeichen getippt wurde. */
export function letzterTeil(feld: string): string {
  return feld.split(/[;,]/).pop()!.trimStart()
}

/** Den angefangenen Teil durch eine Adresse ersetzen, wie Outlook es nach der Auswahl tut. */
export function ersetzeLetzten(feld: string, adresse: string): string {
  const teile = feld.split(/[;,]/)
  teile.pop()
  return [...teile.map((t) => t.trim()).filter(Boolean), adresse].join('; ') + '; '
}

/**
 * «Namen überprüfen»: Teile ohne @ über das Adressbuch auflösen — nur bei
 * genau einem Treffer. Die übrigen bleiben stehen und werden gemeldet.
 */
export function namenPruefen(feld: string, buch: Adressbucheintrag[]): { feld: string; unklar: string[] } {
  const unklar: string[] = []
  const teile = feld
    .split(/[;,]/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => {
      if (t.includes('@')) return t
      const genau = buch.filter((e) => normal(e.name) === normal(t))
      const treffer = genau.length ? genau : vorschlaege(buch, t, 2)
      if (treffer.length === 1) return treffer[0].adresse
      unklar.push(t)
      return t
    })
  return { feld: teile.length ? teile.join('; ') + '; ' : '', unklar }
}

// ── Aufgaben ────────────────────────────────────────────────────

export const STATUSNAMEN: Record<Aufgabenstatus, string> = {
  notStarted: 'Nicht begonnen',
  inProgress: 'In Bearbeitung',
  completed: 'Erledigt',
  waitingOnOthers: 'Wartet auf jemand anderen',
  deferred: 'Zurückgestellt',
}

export const WICHTIGKEITEN: Record<Wichtigkeit, string> = {
  low: 'Niedrig',
  normal: 'Normal',
  high: 'Hoch',
}

export type Aufgabengruppe = 'ueberfaellig' | 'heute' | 'morgen' | 'woche' | 'spaeter' | 'ohne' | 'erledigt'

export const GRUPPENTITEL: Record<Aufgabengruppe, string> = {
  ueberfaellig: 'Überfällig',
  heute: 'Heute',
  morgen: 'Morgen',
  woche: 'Diese Woche',
  spaeter: 'Später',
  ohne: 'Kein Datum',
  erledigt: 'Erledigt',
}

const GRUPPENFOLGE: Aufgabengruppe[] = ['ueberfaellig', 'heute', 'morgen', 'woche', 'spaeter', 'ohne', 'erledigt']

export function aufgabengruppe(a: Pick<Aufgabe, 'status' | 'faellig'>, jetzt: Date): Aufgabengruppe {
  if (a.status === 'completed') return 'erledigt'
  if (!a.faellig) return 'ohne'
  const heute = datum(jetzt)
  if (a.faellig < heute) return 'ueberfaellig'
  if (a.faellig === heute) return 'heute'
  if (a.faellig === datum(plusTage(tagesbeginn(jetzt), 1))) return 'morgen'
  if (a.faellig < datum(plusTage(wochenbeginn(jetzt), 7))) return 'woche'
  return 'spaeter'
}

const WICHTIG_RANG: Record<Wichtigkeit, number> = { high: 0, normal: 1, low: 2 }

/** Gruppen in Outlook-Reihenfolge; darin nach Fälligkeit, Wichtigkeit und Betreff. */
export function aufgabenGruppieren(liste: Aufgabe[], jetzt: Date): Gruppe<Aufgabe>[] {
  const je = new Map<Aufgabengruppe, Aufgabe[]>()
  for (const a of liste) {
    const g = aufgabengruppe(a, jetzt)
    je.set(g, [...(je.get(g) ?? []), a])
  }
  return GRUPPENFOLGE.filter((g) => je.has(g)).map((g) => ({
    titel: GRUPPENTITEL[g],
    eintraege: je
      .get(g)!
      .sort(
        (a, b) =>
          (g === 'erledigt' ? (b.erledigtAm ?? '').localeCompare(a.erledigtAm ?? '') : 0) ||
          (a.faellig ?? '9').localeCompare(b.faellig ?? '9') ||
          WICHTIG_RANG[a.wichtigkeit] - WICHTIG_RANG[b.wichtigkeit] ||
          a.titel.localeCompare(b.titel, 'de'),
      ),
  }))
}

const KURZTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']

/** «Heute», «Morgen», «Gestern» oder «Fr, 18.12.» — mit Jahr, wenn es nicht dieses ist. */
export function faelligText(faellig: string, jetzt: Date): string {
  const t = ausWandzeit(faellig)
  const heute = tagesbeginn(jetzt)
  const tage = Math.round((t.getTime() - heute.getTime()) / 86_400_000)
  if (tage === 0) return 'Heute'
  if (tage === 1) return 'Morgen'
  if (tage === -1) return 'Gestern'
  const jahr = t.getFullYear() === heute.getFullYear() ? '' : String(t.getFullYear())
  return `${KURZTAG[t.getDay()]}, ${t.getDate()}.${t.getMonth() + 1}.${jahr}`
}

/** Erinnerung, wenn jemand sie einschaltet: am Fälligkeitstag um 9 Uhr, sonst morgen um 9. */
export function erinnerungVorschlag(faellig: string | null, jetzt: Date): string {
  const tag = faellig ?? datum(plusTage(tagesbeginn(jetzt), 1))
  return `${tag}T09:00:00`
}

/** Schnelle Fälligkeiten aus dem Menüband: Heute, Morgen, Diese Woche (Freitag), Nächste Woche (Montag). */
export function schnellfaellig(wann: 'heute' | 'morgen' | 'woche' | 'naechste', jetzt: Date): string {
  const heute = tagesbeginn(jetzt)
  if (wann === 'heute') return datum(heute)
  if (wann === 'morgen') return datum(plusTage(heute, 1))
  const mo = wochenbeginn(heute)
  if (wann === 'woche') {
    const fr = plusTage(mo, 4)
    return datum(fr < heute ? heute : fr)
  }
  return datum(plusTage(mo, 7))
}
