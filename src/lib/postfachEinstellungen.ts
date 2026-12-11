/**
 * Regeln, Abwesenheitsnotiz und Kategorienliste: Datentypen wie im Cockpit
 * (`api/src/lib/services/postfach-einstellungen.ts`) und reine Hilfen für
 * die Dialoge.
 */
import type { MessageSummary } from '../data/types.ts'

export interface Abwesenheit {
  status: 'disabled' | 'alwaysEnabled' | 'scheduled'
  extern: 'none' | 'contactsOnly' | 'all'
  textIntern: string
  textExtern: string
  /** ISO in UTC. */
  beginn: string | null
  ende: string | null
}

export interface Bedingungen {
  von: string[]
  absenderEnthaelt: string[]
  betreffEnthaelt: string[]
  textEnthaelt: string[]
  anMich: boolean
  mitAnlagen: boolean
  wichtig: boolean
}

export interface Aktionen {
  verschiebenNach: string | null
  kopierenNach: string | null
  alsGelesen: boolean
  kategorien: string[]
  loeschen: boolean
  wichtigkeit: 'low' | 'normal' | 'high' | null
  weitereStoppen: boolean
}

export interface Regel {
  id: string
  name: string
  reihenfolge: number
  aktiv: boolean
  /** Enthält nur Teile, die dieses Programm kennt. Sonst nur schalten oder löschen. */
  bearbeitbar: boolean
  fehler: boolean
  bedingungen: Bedingungen
  aktionen: Aktionen
}

export type RegelEingabe = Pick<Regel, 'name' | 'aktiv' | 'bedingungen' | 'aktionen'>

/** Eine Kategorie aus der Liste des Postfachs. `preset` ist der Farbname in Graph. */
export interface PostfachKategorie {
  id: string
  name: string
  farbe: string
  preset: string
}

/** Wie im Cockpit: die Outlook-Farben `preset0` bis `preset24`. */
export const PRESETS: Record<string, string> = {
  preset0: '#e74856', preset1: '#ff8c00', preset2: '#f7630c', preset3: '#ffd700',
  preset4: '#16c60c', preset5: '#00b7c3', preset6: '#6b8e23', preset7: '#0078d4',
  preset8: '#8764b8', preset9: '#e3008c', preset10: '#767676', preset11: '#4c4a48',
  preset12: '#a0a0a0', preset13: '#3b3a39', preset14: '#000000', preset15: '#a4262c',
  preset16: '#ca5010', preset17: '#986f0b', preset18: '#8e562e', preset19: '#498205',
  preset20: '#005b70', preset21: '#004e8c', preset22: '#5c2e91', preset23: '#881798',
  preset24: '#750b1c',
}

/** Das nächstliegende Preset zu einer Farbe — für Kategorien aus der eigenen Liste. */
export function presetFuer(farbe: string): string {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const [r, g, b] = rgb(farbe)
  let bestes = 'preset0'
  let abstand = Infinity
  for (const [p, h] of Object.entries(PRESETS)) {
    const [r2, g2, b2] = rgb(h)
    const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2
    if (d < abstand) [bestes, abstand] = [p, d]
  }
  return bestes
}

// ── Text der Abwesenheitsnotiz ──────────────────────────────────

const ESCAPE: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }

/** Klartext aus dem Eingabefeld als HTML, Absätze bei Leerzeilen. */
export function textZuHtml(text: string): string {
  const t = text.replace(/\r\n/g, '\n').trim()
  if (!t) return ''
  return t
    .split(/\n{2,}/)
    .map((absatz) => `<p>${absatz.replace(/[&<>"]/g, (z) => ESCAPE[z]).replace(/\n/g, '<br>')}</p>`)
    .join('')
}

/** HTML aus Outlook als Klartext fürs Eingabefeld. Grob, aber ohne DOM — läuft auch im Test. */
export function htmlZuText(html: string): string {
  return html
    .replace(/<(style|script|head)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h\d)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** ISO-Zeitpunkt als Wert für `<input type="datetime-local">` in Ortszeit. */
export function zuEingabezeit(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const z = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`
}

/** Umgekehrt: Eingabe in Ortszeit als ISO in UTC; leer bleibt null. */
export function ausEingabezeit(wert: string): string | null {
  if (!wert) return null
  const d = new Date(wert)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

// ── Regeln ──────────────────────────────────────────────────────

export const LEERE_BEDINGUNGEN: Bedingungen = {
  von: [], absenderEnthaelt: [], betreffEnthaelt: [], textEnthaelt: [], anMich: false, mitAnlagen: false, wichtig: false,
}

export const LEERE_AKTIONEN: Aktionen = {
  verschiebenNach: null, kopierenNach: null, alsGelesen: false, kategorien: [], loeschen: false, wichtigkeit: null, weitereStoppen: false,
}

export function leereRegel(): RegelEingabe {
  return { name: '', aktiv: true, bedingungen: { ...LEERE_BEDINGUNGEN }, aktionen: { ...LEERE_AKTIONEN } }
}

/**
 * «Regel erstellen» aus einer Nachricht, wie in Outlook: Absender und
 * Betreff stehen schon drin, angehakt ist nur der Absender.
 */
export function regelAusNachricht(n: MessageSummary): RegelEingabe {
  const r = leereRegel()
  const adresse = n.from?.address
  r.name = n.from?.name ? `Von ${n.from.name}` : n.subject.slice(0, 80)
  if (adresse) r.bedingungen.von = [adresse]
  else r.bedingungen.betreffEnthaelt = [n.subject.replace(/^((AW|WG|RE|FW)\s*:\s*)+/i, '')]
  return r
}

/** Komma- oder zeilengetrennte Eingabe als Liste. */
export function listeAus(text: string): string[] {
  return [...new Set(text.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean))]
}

const anf = (l: string[]) => l.map((x) => `«${x}»`).join(' oder ')

/** Die Regel in einem Satz, wie Outlook sie in der Liste beschreibt. */
export function regelBeschreibung(r: Pick<Regel, 'bedingungen' | 'aktionen'>, ordnerName: (id: string) => string | null): string {
  const b = r.bedingungen
  const a = r.aktionen
  const wenn = [
    b.von.length && `von ${b.von.join(' oder ')}`,
    b.absenderEnthaelt.length && `Absender enthält ${anf(b.absenderEnthaelt)}`,
    b.betreffEnthaelt.length && `Betreff enthält ${anf(b.betreffEnthaelt)}`,
    b.textEnthaelt.length && `Text enthält ${anf(b.textEnthaelt)}`,
    b.anMich && 'an mich gesendet',
    b.mitAnlagen && 'mit Anlage',
    b.wichtig && 'mit hoher Wichtigkeit',
  ].filter(Boolean)
  const ordner = (id: string) => `«${ordnerName(id) ?? 'unbekannter Ordner'}»`
  const dann = [
    a.verschiebenNach && `verschieben nach ${ordner(a.verschiebenNach)}`,
    a.kopierenNach && `kopieren nach ${ordner(a.kopierenNach)}`,
    a.alsGelesen && 'als gelesen markieren',
    a.kategorien.length && `Kategorie ${a.kategorien.join(', ')}`,
    a.wichtigkeit && `Wichtigkeit ${{ low: 'niedrig', normal: 'normal', high: 'hoch' }[a.wichtigkeit]}`,
    a.loeschen && 'löschen',
    a.weitereStoppen && 'keine weiteren Regeln',
  ].filter(Boolean)
  return `Wenn ${wenn.join(' und ') || 'jede Nachricht'}: ${dann.join(', ') || 'nichts'}`
}

/** Wie das Cockpit prüft — hier schon, damit der Dialog es sagt, bevor er sendet. */
export function regelFehler(r: RegelEingabe): string | null {
  if (!r.name.trim()) return 'Die Regel braucht einen Namen.'
  const b = r.bedingungen
  if (!(b.von.length || b.absenderEnthaelt.length || b.betreffEnthaelt.length || b.textEnthaelt.length || b.anMich || b.mitAnlagen || b.wichtig)) {
    return 'Wählen Sie mindestens eine Bedingung.'
  }
  const a = r.aktionen
  if (!(a.verschiebenNach || a.kopierenNach || a.alsGelesen || a.kategorien.length || a.loeschen || a.wichtigkeit)) {
    return 'Wählen Sie mindestens eine Aktion.'
  }
  if (a.loeschen && (a.verschiebenNach || a.kopierenNach)) return 'Löschen und Verschieben zugleich geht nicht.'
  if (b.von.some((x) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x))) return 'Unter «Von» steht keine gültige Adresse.'
  return null
}
