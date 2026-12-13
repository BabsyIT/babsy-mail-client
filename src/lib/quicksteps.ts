import type { Kennzeichnung, MailFolder } from '../data/types.ts'

/**
 * QuickSteps wie in Outlook: mehrere Handgriffe auf einen Klick. Sie liegen
 * lokal (für alle Fenster gemeinsam) — Graph kennt sie nicht, Outlook legt
 * sie ebenfalls nur im eigenen Profil ab.
 *
 * Ordner werden über ihre Graph-Kennung (`archive`, `deleteditems` …) oder
 * ihren Namen gefunden, nicht über die Ordner-ID: So wirkt derselbe
 * QuickStep in jedem Postfach.
 */
export type QuickAktion =
  | { art: 'gelesen' }
  | { art: 'kennzeichnen'; status: Kennzeichnung }
  | { art: 'kategorie'; name: string }
  | { art: 'verschieben'; ordner: string }
  | { art: 'loeschen' }
  | { art: 'weiterleiten'; an: string[] }
  | { art: 'antworten' }
  | { art: 'neueMail'; an: string[] }

export interface QuickStep {
  id: string
  name: string
  aktionen: QuickAktion[]
}

export const AKTIONSNAMEN: Record<QuickAktion['art'], string> = {
  gelesen: 'Als gelesen markieren',
  kennzeichnen: 'Kennzeichnen',
  kategorie: 'Kategorisieren',
  verschieben: 'In Ordner verschieben',
  loeschen: 'Nachricht löschen',
  weiterleiten: 'Weiterleiten an',
  antworten: 'Antworten',
  neueMail: 'Neue Nachricht an',
}

/** Wie Outlook sie mitbringt. Die mit leerem «an» fragen beim ersten Mal nach. */
export const STANDARD_QUICKSTEPS: QuickStep[] = [
  { id: 'verschieben', name: 'Verschieben in: Archiv', aktionen: [{ art: 'gelesen' }, { art: 'verschieben', ordner: 'archive' }] },
  { id: 'vorgesetzte', name: 'An Vorgesetzte(n)', aktionen: [{ art: 'weiterleiten', an: [] }] },
  { id: 'erledigt', name: 'Erledigt', aktionen: [{ art: 'gelesen' }, { art: 'kennzeichnen', status: 'complete' }, { art: 'verschieben', ordner: 'archive' }] },
  { id: 'team', name: 'Teamnachricht', aktionen: [{ art: 'neueMail', an: [] }] },
  { id: 'antworten-loeschen', name: 'Antworten und löschen', aktionen: [{ art: 'antworten' }, { art: 'loeschen' }] },
]

/** Kurzbeschreibung für Menü und Liste: «Als gelesen markieren, In Ordner verschieben (Archiv)». */
export function beschreibung(q: QuickStep, ordnerName: (o: string) => string = (o) => o) {
  return q.aktionen
    .map((a) => {
      const n = AKTIONSNAMEN[a.art]
      if (a.art === 'verschieben') return `${n} (${ordnerName(a.ordner)})`
      if (a.art === 'kategorie') return `${n} (${a.name})`
      if (a.art === 'kennzeichnen') return a.status === 'complete' ? 'Als erledigt markieren' : a.status === 'flagged' ? 'Zur Nachverfolgung' : 'Kennzeichnung löschen'
      if (a.art === 'weiterleiten' || a.art === 'neueMail') return a.an.length ? `${n} ${a.an.join('; ')}` : `${n} …`
      return n
    })
    .join(', ')
}

/** Fehlt noch etwas, bevor der QuickStep laufen kann (Empfänger beim ersten Mal)? */
export function fehlendeEmpfaenger(q: QuickStep) {
  return q.aktionen.some((a) => (a.art === 'weiterleiten' || a.art === 'neueMail') && a.an.length === 0)
}

/** Setzt die beim ersten Mal erfragten Empfänger ein. */
export function mitEmpfaengern(q: QuickStep, an: string[]): QuickStep {
  return {
    ...q,
    aktionen: q.aktionen.map((a) => ((a.art === 'weiterleiten' || a.art === 'neueMail') && a.an.length === 0 ? { ...a, an } : a)),
  }
}

/** Den Ordner im Postfach finden: zuerst nach Graph-Kennung, dann nach Name (gross/klein egal). */
export function findeOrdner(ordner: string, liste: MailFolder[]) {
  const n = ordner.toLowerCase()
  return liste.find((o) => o.wellKnown === ordner) ?? liste.find((o) => o.displayName.toLowerCase() === n) ?? null
}

/** Braucht der QuickStep eine gewählte Nachricht? «Teamnachricht» allein nicht. */
export const brauchtNachricht = (q: QuickStep) => q.aktionen.some((a) => a.art !== 'neueMail')

/**
 * Reihenfolge beim Ausführen: Erst alles, was die Nachricht an ihrem Platz
 * braucht (lesen, kennzeichnen, antworten, weiterleiten), Verschieben und
 * Löschen zuletzt — danach hat sie eine neue Kennung oder ist weg.
 */
export function ablauf(q: QuickStep): QuickAktion[] {
  const zuletzt = (a: QuickAktion) => a.art === 'verschieben' || a.art === 'loeschen'
  return [...q.aktionen.filter((a) => !zuletzt(a)), ...q.aktionen.filter(zuletzt)]
}

/** Prüft einen QuickStep aus dem Editor. */
export function quickstepFehler(q: QuickStep) {
  if (!q.name.trim()) return 'Geben Sie einen Namen ein.'
  if (!q.aktionen.length) return 'Wählen Sie mindestens eine Aktion.'
  if (q.aktionen.filter((a) => a.art === 'verschieben' || a.art === 'loeschen').length > 1) return 'Verschieben und Löschen gehen nur einmal pro QuickStep.'
  for (const a of q.aktionen) {
    if (a.art === 'verschieben' && !a.ordner.trim()) return 'Wählen Sie einen Ordner.'
    if (a.art === 'kategorie' && !a.name.trim()) return 'Wählen Sie eine Kategorie.'
  }
  return null
}
