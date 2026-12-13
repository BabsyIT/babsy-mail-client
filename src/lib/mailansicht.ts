/**
 * Filter, Unterhaltungen und Kategorien der Mailliste: reine Logik ohne
 * Oberfläche. Gefiltert wird im Desktopprogramm vom Cockpit, im Modell hier;
 * beide sollen dasselbe ergeben.
 */
import type { MessageSummary } from '../data/types.ts'

/** Wie im Cockpit (`api/src/lib/services/postfach-suche.ts`). */
export type MailFilter = 'ungelesen' | 'gekennzeichnet' | 'anlagen' | 'wichtig'

export const FILTERNAMEN: Record<MailFilter, string> = {
  ungelesen: 'Ungelesen',
  gekennzeichnet: 'Gekennzeichnet',
  anlagen: 'Mit Anlagen',
  wichtig: 'Wichtig',
}

export function erfuelltFilter(n: MessageSummary, f: MailFilter | null): boolean {
  switch (f) {
    case 'ungelesen':
      return !n.isRead
    case 'gekennzeichnet':
      return n.flag === 'flagged'
    case 'anlagen':
      return n.hasAttachments
    case 'wichtig':
      return n.importance === 'high'
    default:
      return true
  }
}

// ── Unterhaltungen ──────────────────────────────────────────────

export interface Faden {
  /** Kennung des Fadens; ohne conversationId die der Nachricht selbst. */
  schluessel: string
  /** Die neueste Nachricht. Sie steht in der Liste für den ganzen Faden. */
  kopf: MessageSummary
  /** Alle bekannten Nachrichten, neueste zuerst. */
  alle: MessageSummary[]
  ungelesen: number
}

export const fadenSchluessel = (n: MessageSummary) => n.conversationId ?? `id:${n.id}`

/**
 * Fasst die Liste zu Fäden zusammen. Die Reihenfolge folgt der jeweils
 * neuesten Nachricht, wie Outlook es zeigt: Eine neue Antwort holt die ganze
 * Unterhaltung nach oben.
 */
export function faedenBilden(liste: MessageSummary[]): Faden[] {
  const je = new Map<string, MessageSummary[]>()
  for (const n of liste) {
    const k = fadenSchluessel(n)
    je.set(k, [...(je.get(k) ?? []), n])
  }
  return [...je].map(([schluessel, l]) => {
    const alle = neuesteZuerst(l)
    return { schluessel, kopf: alle[0], alle, ungelesen: alle.filter((n) => !n.isRead).length }
  })
}

/**
 * Ergänzt die Nachrichten aus der Liste um die aus dem ganzen Postfach,
 * etwa die eigene Antwort aus «Gesendete Elemente». Was in der Liste steht,
 * gewinnt, denn dort sind Gelesen und Kennzeichnung schon nachgeführt.
 */
export function fadenErgaenzen(ausListe: MessageSummary[], ausPostfach: MessageSummary[]): MessageSummary[] {
  const bekannt = new Set(ausListe.map((n) => n.id))
  return neuesteZuerst([...ausListe, ...ausPostfach.filter((n) => !bekannt.has(n.id))])
}

function neuesteZuerst(l: MessageSummary[]) {
  return [...l].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt) || a.id.localeCompare(b.id))
}

// ── Kategorien ──────────────────────────────────────────────────

export interface Kategorie {
  name: string
  farbe: string
}

/** Die Farben, die Outlook für Kategorien anbietet, in seiner Reihenfolge. */
export const KATEGORIEFARBEN = [
  '#e74856', '#ff8c00', '#ffd700', '#16c60c', '#0078d4', '#8764b8',
  '#00b7c3', '#e3008c', '#a0522d', '#767676', '#009fad', '#a71a80',
] as const

/** Was Outlook in einem neuen Postfach mitbringt. */
export const STANDARDKATEGORIEN: Kategorie[] = [
  { name: 'Rote Kategorie', farbe: '#e74856' },
  { name: 'Orange Kategorie', farbe: '#ff8c00' },
  { name: 'Gelbe Kategorie', farbe: '#ffd700' },
  { name: 'Grüne Kategorie', farbe: '#16c60c' },
  { name: 'Blaue Kategorie', farbe: '#0078d4' },
  { name: 'Lila Kategorie', farbe: '#8764b8' },
]

/**
 * Farbe einer Kategorie. Kategorien, die nur an Nachrichten hängen (etwa in
 * Outlook vergeben), bekommen eine feste Farbe aus dem Namen. So sieht
 * dieselbe Kategorie in jedem Fenster und nach jedem Neustart gleich aus.
 */
export function kategorieFarbe(name: string, liste: Kategorie[]): string {
  const k = liste.find((x) => x.name.toLowerCase() === name.toLowerCase())
  if (k) return k.farbe
  let h = 0
  for (const z of name) h = (h * 31 + z.codePointAt(0)!) >>> 0
  return KATEGORIEFARBEN[h % KATEGORIEFARBEN.length]
}

/** Die eigene Liste, ergänzt um Kategorien aus den Nachrichten, die dort fehlen. */
export function alleKategorien(liste: Kategorie[], nachrichten: MessageSummary[]): Kategorie[] {
  const bekannt = new Set(liste.map((k) => k.name.toLowerCase()))
  const dazu: Kategorie[] = []
  for (const n of nachrichten) {
    for (const name of n.categories ?? []) {
      if (bekannt.has(name.toLowerCase())) continue
      bekannt.add(name.toLowerCase())
      dazu.push({ name, farbe: kategorieFarbe(name, liste) })
    }
  }
  return [...liste, ...dazu.sort((a, b) => a.name.localeCompare(b.name, 'de-CH'))]
}

/** Kategorie an- oder abhängen, wie ein Klick im Menü «Kategorisieren». */
export function kategorieUmschalten(vorher: string[], name: string): string[] {
  return vorher.some((k) => k.toLowerCase() === name.toLowerCase())
    ? vorher.filter((k) => k.toLowerCase() !== name.toLowerCase())
    : [...vorher, name]
}

/**
 * Content-Security-Policy für den Mailtext im `iframe`. Das Cockpit hält
 * fremde Bilder schon zurück, bis die Person «Bilder herunterladen» wählt;
 * diese Regel ist die zweite Wand, falls ein Verweis durchrutscht (etwa in
 * CSS `url()` oder `srcset`). Ohne Freigabe lädt der Text nichts aus dem Netz
 * — kein Zählpixel verrät, dass und wann die Mail gelesen wurde.
 */
export function mailCsp(bilderErlaubt: boolean): string {
  const bilder = bilderErlaubt ? 'data: cid: blob: https:' : 'data: cid: blob:'
  return `default-src 'none'; img-src ${bilder}; style-src 'unsafe-inline'; font-src data:`
}
