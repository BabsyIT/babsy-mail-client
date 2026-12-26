import { adressbuch, type Adressbucheintrag } from '../lib/personen.ts'
import { familienSuche, sucheReicht, verzeichnisSuchen, verzeichnisVorladen } from '../lib/verzeichnis.ts'
import type { PersonenQuelle } from './personenquelle.ts'

const FRISCH_MS = 5 * 60_000

/**
 * Lädt das Adressbuch für das Verfassen-Fenster: eigene Kontakte (alle
 * Ordner), Mitarbeitende und weitere Kontakte aus dem Babsy-Verzeichnis
 * (seitenweise) und Cockpit-Benutzer. Fehlt eine Quelle — etwa ein Cockpit
 * ohne Kontaktrouten —, bleiben die anderen.
 *
 * Eltern und Babysitter lädt es nicht vor: Die holt `suchen` beim Tippen
 * (ab drei Zeichen) als Suchtreffer im Cockpit.
 *
 * Fünf Minuten im Speicher: Jede Mail neu zu laden hiesse Hunderte Einträge
 * je Fenster, und so oft ändern sich Adressen nicht.
 */
export function adressbuchLader(q: PersonenQuelle) {
  let zwischen: { mailbox: string; zeit: number; buch: Promise<Adressbucheintrag[]> } | null = null
  // Was der Vorrat über das Recht auf Familien weiss: false heisst, gar nicht erst fragen.
  let familien: { erlaubt: boolean; familien: boolean | undefined } | null = null
  const abruf = q.verzeichnisSeite.bind(q)

  const laden = (mailbox: string): Promise<Adressbucheintrag[]> => {
    if (zwischen && zwischen.mailbox === mailbox && Date.now() - zwischen.zeit < FRISCH_MS) return zwischen.buch
    const buch = (async () => {
      const kontakte = q
        .kontaktordner(mailbox)
        .then((ordner) => Promise.all(ordner.map((o) => q.kontakte(mailbox, o.id).catch(() => []))))
        .then((l) => l.flat())
      const [k, v, b] = await Promise.allSettled([kontakte, verzeichnisVorladen(abruf), q.benutzer()])
      if (v.status === 'fulfilled') familien = { erlaubt: v.value.erlaubt, familien: v.value.familien }
      return adressbuch(
        k.status === 'fulfilled' ? k.value : [],
        v.status === 'fulfilled' ? v.value.personen : [],
        b.status === 'fulfilled' ? b.value : [],
      )
    })()
    zwischen = { mailbox, zeit: Date.now(), buch }
    return buch
  }

  const treffer = new Map<string, { zeit: number; liste: Promise<Adressbucheintrag[]> }>()
  /** Eltern und Babysitter zur Eingabe — leer unter drei Zeichen oder ohne Recht. */
  const suchen = (text: string): Promise<Adressbucheintrag[]> => {
    const t = text.trim().toLowerCase()
    if (!sucheReicht(t) || (familien && !familienSuche(familien))) return Promise.resolve([])
    const da = treffer.get(t)
    if (da && Date.now() - da.zeit < FRISCH_MS) return da.liste
    const liste = verzeichnisSuchen(abruf, t).then(
      (s) => adressbuch([], s.personen, []),
      () => [] as Adressbucheintrag[],
    )
    // Jede getippte Länge ist ein Eintrag: nicht endlos sammeln.
    if (treffer.size > 200) treffer.clear()
    treffer.set(t, { zeit: Date.now(), liste })
    return liste
  }

  return Object.assign(laden, { suchen })
}

export type AdressbuchLader = ReturnType<typeof adressbuchLader>
