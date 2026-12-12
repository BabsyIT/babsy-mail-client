import { adressbuch, type Adressbucheintrag } from '../lib/personen.ts'
import type { PersonenQuelle } from './personenquelle.ts'

const FRISCH_MS = 5 * 60_000

/**
 * Lädt das Adressbuch für das Verfassen-Fenster: eigene Kontakte (alle
 * Ordner), Babsy-Verzeichnis und Cockpit-Benutzer. Fehlt eine Quelle —
 * etwa ein Cockpit ohne Kontaktrouten —, bleiben die anderen.
 *
 * Fünf Minuten im Speicher: Jede Mail neu zu laden hiesse Hunderte Einträge
 * je Fenster, und so oft ändern sich Adressen nicht.
 */
export function adressbuchLader(q: PersonenQuelle) {
  let zwischen: { mailbox: string; zeit: number; buch: Promise<Adressbucheintrag[]> } | null = null
  return (mailbox: string): Promise<Adressbucheintrag[]> => {
    if (zwischen && zwischen.mailbox === mailbox && Date.now() - zwischen.zeit < FRISCH_MS) return zwischen.buch
    const buch = (async () => {
      const kontakte = q
        .kontaktordner(mailbox)
        .then((ordner) => Promise.all(ordner.map((o) => q.kontakte(mailbox, o.id).catch(() => []))))
        .then((l) => l.flat())
      const [k, v, b] = await Promise.allSettled([kontakte, q.verzeichnis(), q.benutzer()])
      return adressbuch(
        k.status === 'fulfilled' ? k.value : [],
        v.status === 'fulfilled' ? v.value.personen : [],
        b.status === 'fulfilled' ? b.value : [],
      )
    })()
    zwischen = { mailbox, zeit: Date.now(), buch }
    return buch
  }
}

export type AdressbuchLader = ReturnType<typeof adressbuchLader>
