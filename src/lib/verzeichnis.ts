import type { Verzeichnisabfrage, Verzeichnisart, Verzeichnisperson, Verzeichnisseite } from '../data/types.ts'

/**
 * Das Babsy-Verzeichnis sucht im Cockpit (`GET /directory?q=&art=&limit=&cursor=`).
 * Vorgeladen werden nur Mitarbeitende und weitere Kontakte, seitenweise;
 * Eltern und Babysitter kommen nur als Suchtreffer ab drei Zeichen, höchstens
 * zwanzig — dieselbe Regel wie in der Telefon-App (mobil/lib/logik/personen.dart).
 *
 * Ältere Cockpits schicken weder `mehr` noch `familien`. Dann gilt: Suchtreffer
 * zeigen, was das Cockpit liefert, aber nie Familien vorladen und keine
 * eigenen Ordner für Eltern und Babysitter.
 */

/** Ab so vielen Zeichen (ohne Leerzeichen) fragt die Suche nach Eltern und Babysittern. */
export const VERZEICHNIS_MINDESTSUCHE = 3
/** Höchstens so viele Suchtreffer, sobald Eltern und Babysitter darunter sein können. */
export const VERZEICHNIS_HOECHSTENS = 20
/** Seitengrösse beim Vorladen (das Cockpit nimmt höchstens 100). */
export const VERZEICHNIS_SEITE = 100
/** Schutz gegen einen Cursor, der nie endet: so viele Seiten je Art höchstens. */
export const VERZEICHNIS_SEITEN_MAX = 20
/** Wartezeit nach dem letzten Tastendruck, bevor die Suche das Cockpit fragt. */
export const VERZEICHNIS_VERZOEGERUNG_MS = 300

export type Verzeichnisabruf = (a: Verzeichnisabfrage) => Promise<Verzeichnisseite>

export function sucheReicht(q: string): boolean {
  return q.replace(/\s+/g, '').length >= VERZEICHNIS_MINDESTSUCHE
}

/** Eltern oder Babysitter und nicht im Team — wer auch Mitarbeiterin ist, erscheint als Kollegin. */
export function geschuetzt(p: Pick<Verzeichnisperson, 'arten'>): boolean {
  return !p.arten.includes('staff') && (p.arten.includes('parent') || p.arten.includes('babysitter'))
}

/** Gibt es mehr Treffer als geliefert? Ältere Cockpits ohne `mehr`: am Cursor oder an der Gesamtzahl erkennen. */
export function mehrTreffer(s: Pick<Verzeichnisseite, 'mehr' | 'weiter' | 'gesamt' | 'personen'>): boolean {
  if (typeof s.mehr === 'boolean') return s.mehr
  return s.weiter != null || (typeof s.gesamt === 'number' && s.gesamt > s.personen.length)
}

/** Jede Person einmal (nach id); kommt sie zweimal, zählen beide Arten. */
export function zusammenfuehren(...listen: Verzeichnisperson[][]): Verzeichnisperson[] {
  const je = new Map<string, Verzeichnisperson>()
  for (const l of listen)
    for (const p of l) {
      const da = je.get(p.id)
      if (!da) je.set(p.id, p)
      else if (p.arten.some((a) => !da.arten.includes(a))) je.set(p.id, { ...da, arten: [...new Set([...da.arten, ...p.arten])] })
    }
  return [...je.values()]
}

export interface Verzeichnisvorrat {
  /** Ohne Leserecht im Cockpit: false, Liste leer. */
  erlaubt: boolean
  /** `familien` aus der Antwort — undefined bei älteren Cockpits. */
  familien: boolean | undefined
  /** Mitarbeitende und weitere Kontakte, nie Eltern oder Babysitter. */
  personen: Verzeichnisperson[]
}

/**
 * Mitarbeitende und weitere Kontakte, alle Seiten. Je Art getrennt gefragt:
 * Ein älteres Cockpit liefert ohne `art` auch Eltern und Babysitter. Was es
 * trotzdem mitschickt (etwa Kontakte, die zugleich Eltern sind), fällt weg.
 */
export async function verzeichnisVorladen(abruf: Verzeichnisabruf): Promise<Verzeichnisvorrat> {
  let erlaubt = true
  let familien: boolean | undefined
  const art = async (a: Verzeichnisart) => {
    const personen: Verzeichnisperson[] = []
    const gesehen = new Set<string>()
    let cursor: string | null = null
    for (let i = 0; i < VERZEICHNIS_SEITEN_MAX; i++) {
      const s: Verzeichnisseite = await abruf({ art: a, limit: VERZEICHNIS_SEITE, cursor })
      if (!s.erlaubt) {
        erlaubt = false
        return []
      }
      if (typeof s.familien === 'boolean') familien = s.familien
      personen.push(...(s.personen ?? []).filter((p) => !geschuetzt(p)))
      if (!s.weiter || gesehen.has(s.weiter)) break
      gesehen.add(s.weiter)
      cursor = s.weiter
    }
    return personen
  }
  const [mitarbeitende, kontakte] = await Promise.all([art('staff'), art('contact')])
  return { erlaubt, familien, personen: erlaubt ? zusammenfuehren(mitarbeitende, kontakte) : [] }
}

export interface Verzeichnissuche {
  personen: Verzeichnisperson[]
  /** Mehr Treffer als gezeigt — «Mehr Treffer – Suche verfeinern». */
  mehr: boolean
}

/**
 * Eine Suche im Cockpit, höchstens {@link VERZEICHNIS_HOECHSTENS} Treffer,
 * ohne Blättern. Unter drei Zeichen oder ohne Recht auf Familien (`familien:
 * false`) kommt nichts — die Mitarbeitenden und Kontakte hat der Vorrat schon.
 */
export async function verzeichnisSuchen(
  abruf: Verzeichnisabruf,
  q: string,
  art?: Extract<Verzeichnisart, 'parent' | 'babysitter'>,
): Promise<Verzeichnissuche> {
  if (!sucheReicht(q)) return { personen: [], mehr: false }
  const s = await abruf({ q: q.trim(), art, limit: VERZEICHNIS_HOECHSTENS })
  if (!s.erlaubt || s.familien === false) return { personen: [], mehr: false }
  const personen = (s.personen ?? []).slice(0, VERZEICHNIS_HOECHSTENS)
  return { personen, mehr: mehrTreffer(s) || (s.personen ?? []).length > personen.length }
}

/** Ordner «Eltern» und «Babysitter» nur, wenn das Cockpit es ausdrücklich erlaubt. */
export function familienOrdner(v: Pick<Verzeichnisvorrat, 'familien'> | null | undefined): boolean {
  return v?.familien === true
}

/** Fragt die Suche nach Familien? Nicht, wenn das Cockpit sie ausdrücklich verweigert. */
export function familienSuche(v: Pick<Verzeichnisvorrat, 'erlaubt' | 'familien'> | null | undefined): boolean {
  return !!v?.erlaubt && v.familien !== false
}
