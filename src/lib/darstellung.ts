import type { MailFolder, MessageSummary, WellKnownFolder } from '../data/types.ts'

/**
 * Reine Darstellungslogik — ohne React und ohne Datenquelle, damit sie sich
 * mit `node --test` in Millisekunden prüfen lässt.
 */

export type Datumsgruppe =
  | 'Heute'
  | 'Gestern'
  | 'Diese Woche'
  | 'Letzte Woche'
  | 'Diesen Monat'
  | 'Älter'

function tagesbeginn(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/** Montag als Wochenbeginn — wie Outlook mit Schweizer Regionaleinstellung. */
function wochenbeginn(d: Date): Date {
  const t = tagesbeginn(d)
  const abMontag = (t.getDay() + 6) % 7
  t.setDate(t.getDate() - abMontag)
  return t
}

export function datumsgruppe(empfangen: Date, jetzt: Date): Datumsgruppe {
  const heute = tagesbeginn(jetzt)
  const gestern = new Date(heute)
  gestern.setDate(gestern.getDate() - 1)
  const woche = wochenbeginn(jetzt)
  const vorwoche = new Date(woche)
  vorwoche.setDate(vorwoche.getDate() - 7)
  const monat = new Date(jetzt.getFullYear(), jetzt.getMonth(), 1)

  if (empfangen >= heute) return 'Heute'
  if (empfangen >= gestern) return 'Gestern'
  if (empfangen >= woche) return 'Diese Woche'
  if (empfangen >= vorwoche) return 'Letzte Woche'
  if (empfangen >= monat) return 'Diesen Monat'
  return 'Älter'
}

export interface Gruppe<T> {
  titel: Datumsgruppe
  eintraege: T[]
}

/**
 * Nach Datum absteigend gruppiert. Die Reihenfolge der Gruppen ergibt sich aus
 * der Reihenfolge der Nachrichten, darum zuerst sortieren — die Quelle
 * liefert bei einer Suche keine verlässliche Ordnung.
 */
export function gruppiereNachDatum<T extends Pick<MessageSummary, 'receivedAt'>>(
  nachrichten: T[],
  jetzt: Date,
): Gruppe<T>[] {
  const sortiert = [...nachrichten].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
  const gruppen: Gruppe<T>[] = []
  for (const n of sortiert) {
    const titel = datumsgruppe(new Date(n.receivedAt), jetzt)
    const letzte = gruppen[gruppen.length - 1]
    if (letzte?.titel === titel) letzte.eintraege.push(n)
    else gruppen.push({ titel, eintraege: [n] })
  }
  return gruppen
}

const WOCHENTAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
const zwei = (n: number) => String(n).padStart(2, '0')

/**
 * Zeit in der Mailliste, wie Outlook sie zeigt: heute nur die Uhrzeit, in
 * dieser und der letzten Woche Wochentag und Uhrzeit, sonst das Datum.
 */
export function listenzeit(empfangen: Date, jetzt: Date): string {
  const uhr = `${zwei(empfangen.getHours())}:${zwei(empfangen.getMinutes())}`
  const gruppe = datumsgruppe(empfangen, jetzt)
  if (gruppe === 'Heute') return uhr
  if (gruppe === 'Gestern' || gruppe === 'Diese Woche' || gruppe === 'Letzte Woche') {
    return `${WOCHENTAGE[empfangen.getDay()]} ${uhr}`
  }
  return `${zwei(empfangen.getDate())}.${zwei(empfangen.getMonth() + 1)}.${empfangen.getFullYear()}`
}

/** Vollständig im Lesebereich: «Do 11.12.2026 09:41». */
export function langzeit(d: Date): string {
  return `${WOCHENTAGE[d.getDay()]} ${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}.${d.getFullYear()} ${zwei(d.getHours())}:${zwei(d.getMinutes())}`
}

/** Dateigrösse wie im Explorer: «180 KB», «1,2 MB». */
export function groesse(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

/** Feste Reihenfolge der Standardordner wie in Outlook; eigene danach alphabetisch. */
const REIHENFOLGE: WellKnownFolder[] = [
  'inbox',
  'drafts',
  'sentitems',
  'deleteditems',
  'archive',
  'junkemail',
  'outbox',
]

export interface OrdnerKnoten {
  ordner: MailFolder
  kinder: OrdnerKnoten[]
}

export function ordnerbaum(ordner: MailFolder[]): OrdnerKnoten[] {
  const rang = (o: MailFolder) => {
    const i = o.wellKnown ? REIHENFOLGE.indexOf(o.wellKnown) : -1
    return i === -1 ? REIHENFOLGE.length : i
  }
  const vergleich = (a: OrdnerKnoten, b: OrdnerKnoten) =>
    rang(a.ordner) - rang(b.ordner) || a.ordner.displayName.localeCompare(b.ordner.displayName, 'de-CH')

  const knoten = new Map(ordner.map((o) => [o.id, { ordner: o, kinder: [] as OrdnerKnoten[] }]))
  const wurzeln: OrdnerKnoten[] = []
  for (const k of knoten.values()) {
    const eltern = k.ordner.parentId ? knoten.get(k.ordner.parentId) : undefined
    // Ein Unterordner, dessen Eltern fehlen, gehört trotzdem angezeigt —
    // sonst verschwindet er wortlos aus dem Baum.
    if (eltern) eltern.kinder.push(k)
    else wurzeln.push(k)
  }
  const sortiere = (liste: OrdnerKnoten[]) => {
    liste.sort(vergleich)
    liste.forEach((k) => sortiere(k.kinder))
  }
  sortiere(wurzeln)
  return wurzeln
}

/** Initialen für das Personenbild — «Andrea Keller» → «AK». */
export function initialen(name: string): string {
  const teile = name.replace(/[^\p{L}\s-]/gu, ' ').trim().split(/\s+/).filter(Boolean)
  if (teile.length === 0) return '?'
  if (teile.length === 1) return teile[0].slice(0, 2).toUpperCase()
  return (teile[0][0] + teile[teile.length - 1][0]).toUpperCase()
}

/**
 * Betreff für Antwort und Weiterleitung. Outlook auf Deutsch setzt «AW:» und
 * «WG:» und stapelt sie nicht, wenn schon eines davorsteht.
 */
export function betreffMitPraefix(betreff: string, art: 'antwort' | 'weiterleitung'): string {
  const praefix = art === 'antwort' ? 'AW:' : 'WG:'
  const ohne = betreff.replace(/^\s*((AW|WG|RE|FW|FWD|Antw|Wtr)\s*:\s*)+/i, '')
  return `${praefix} ${ohne}`
}
