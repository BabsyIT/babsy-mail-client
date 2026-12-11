import {
  ArrowSync24Regular,
  CalendarAdd24Regular,
  Delete24Regular,
  Edit24Regular,
  Mail24Regular,
  PanelLeftContract20Regular,
  PersonAdd24Regular,
  PersonArrowRight24Regular,
} from '@fluentui/react-icons'
import type { Reiter } from '../Menueband.tsx'
import type { PersonenZustand } from './usePersonen.ts'

/** Menüband unter «Personen»: Start und Ansicht wie in Outlook. */
export function personenReiter(
  p: PersonenZustand,
  h: {
    ordnerbereichZu: boolean
    ordnerbereichUmschalten: () => void
    mail: (adresse: string) => void
    besprechung: (adresse: string, name: string) => void
  },
): Reiter[] {
  const e = p.gewaehlterEintrag
  const kontakt = e?.art === 'kontakt' ? e.kontakt : null
  const person = e?.art === 'verzeichnis' ? e.person : null
  const adresse = kontakt?.emails[0]?.adresse ?? person?.email ?? ''
  const name = kontakt?.anzeigename ?? person?.name ?? ''
  return [
    {
      id: 'start',
      label: 'Start',
      keytip: 'H',
      gruppen: [
        {
          label: 'Neu',
          befehle: [
            { id: 'neuer-kontakt', label: 'Neuer Kontakt', icon: <PersonAdd24Regular />, groesse: 'gross', keytip: 'N', aktion: () => p.neu(), tooltip: 'Neuer Kontakt (Strg+N)' },
          ],
        },
        {
          label: 'Löschen',
          befehle: [
            { id: 'kontakt-loeschen', label: 'Löschen', icon: <Delete24Regular />, groesse: 'gross', keytip: 'D', deaktiviert: !kontakt, aktion: () => kontakt && p.loeschen(kontakt) },
          ],
        },
        {
          label: 'Kommunizieren',
          befehle: [
            { id: 'kontakt-mail', label: 'E-Mail', icon: <Mail24Regular />, groesse: 'gross', keytip: 'E', deaktiviert: !adresse, aktion: () => adresse && h.mail(adresse) },
            { id: 'kontakt-besprechung', label: 'Besprechung', icon: <CalendarAdd24Regular />, groesse: 'gross', keytip: 'B', deaktiviert: !adresse, aktion: () => adresse && h.besprechung(adresse, name) },
          ],
        },
        {
          label: 'Aktionen',
          befehle: [
            { id: 'kontakt-bearbeiten', label: 'Bearbeiten', icon: <Edit24Regular />, groesse: 'klein', deaktiviert: !kontakt, aktion: () => kontakt && p.bearbeiten(kontakt) },
            { id: 'kontakt-uebernehmen', label: 'Zu Kontakten hinzufügen', icon: <PersonArrowRight24Regular />, groesse: 'klein', deaktiviert: !person, aktion: () => person && p.inKontakte(person) },
          ],
        },
      ],
    },
    {
      id: 'ansicht',
      label: 'Ansicht',
      keytip: 'V',
      gruppen: [
        {
          label: 'Layout',
          befehle: [
            { id: 'ordnerbereich', label: 'Ordnerbereich', icon: <PanelLeftContract20Regular />, groesse: 'klein', gedrueckt: !h.ordnerbereichZu, aktion: h.ordnerbereichUmschalten },
            { id: 'aktualisieren', label: 'Aktualisieren', icon: <ArrowSync24Regular />, groesse: 'klein', aktion: p.neuLaden },
          ],
        },
      ],
    },
  ]
}
