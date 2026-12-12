import {
  CalendarAdd24Regular,
  CalendarDay24Regular,
  CalendarMonth24Regular,
  CalendarToday24Regular,
  CalendarWeekNumbers24Regular,
  CalendarWorkWeek24Regular,
  Checkmark24Regular,
  Delete24Regular,
  Dismiss24Regular,
  FolderOpen24Regular,
  PanelLeftContract20Regular,
  PeopleAdd24Regular,
  Question24Regular,
  ArrowSync24Regular,
  Video24Regular,
} from '@fluentui/react-icons'
import type { Einladungsantwort } from '../../data/types.ts'
import type { Ansicht } from '../../lib/kalender.ts'
import type { Gruppe, Reiter } from '../Menueband.tsx'
import type { KalenderZustand } from './useKalender.ts'

/**
 * Menüband im Kalender — Start und Ansicht wie in Outlook. Die Reiter
 * «Hilfe» und Co. übernimmt App.tsx aus dem Mail-Menüband.
 */
export function kalenderReiter(
  k: KalenderZustand,
  h: { ordnerbereichZu: boolean; ordnerbereichUmschalten: () => void; aktualisieren: () => void },
): Reiter[] {
  const t = k.gewaehlterTermin
  const gast = !!t && !t.istOrganisator && t.teilnehmende.length > 0
  const antworte = (a: Einladungsantwort) => t && k.antworten(t.mailbox, t, a)

  const anordnen: Gruppe = {
    label: 'Anordnen',
    befehle: (
      [
        ['tag', 'Tag', <CalendarDay24Regular />, 'T'],
        ['arbeitswoche', 'Arbeitswoche', <CalendarWorkWeek24Regular />, 'A'],
        ['woche', 'Woche', <CalendarWeekNumbers24Regular />, 'W'],
        ['monat', 'Monat', <CalendarMonth24Regular />, 'M'],
      ] as [Ansicht, string, React.ReactElement, string][]
    ).map(([id, label, icon, keytip]) => ({
      id: `ansicht-${id}`,
      label,
      icon,
      groesse: 'gross' as const,
      keytip,
      gedrueckt: k.ansicht === id,
      aktion: () => k.setAnsicht(id),
    })),
  }

  return [
    {
      id: 'start',
      label: 'Start',
      keytip: 'H',
      gruppen: [
        {
          label: 'Neu',
          befehle: [
            { id: 'neuer-termin', label: 'Neuer Termin', icon: <CalendarAdd24Regular />, groesse: 'gross', keytip: 'N', aktion: () => k.neu(false) },
            { id: 'neue-besprechung', label: 'Neue Besprechung', icon: <PeopleAdd24Regular />, groesse: 'gross', keytip: 'B', aktion: () => k.neu(true) },
          ],
        },
        {
          label: 'Gehe zu',
          befehle: [
            { id: 'heute', label: 'Heute', icon: <CalendarToday24Regular />, groesse: 'gross', keytip: 'O', aktion: k.heute },
          ],
        },
        anordnen,
        {
          label: 'Aktionen',
          befehle: [
            { id: 'oeffnen', label: 'Öffnen', icon: <FolderOpen24Regular />, groesse: 'klein', deaktiviert: !t, aktion: () => t && k.oeffnen(t) },
            { id: 'loeschen', label: gast ? 'Ablehnen und löschen' : t?.teilnehmende.length ? 'Absagen' : 'Löschen', icon: <Delete24Regular />, groesse: 'klein', deaktiviert: !t, aktion: k.loeschenGewaehlt },
            {
              id: 'teams',
              label: 'Teams beitreten',
              icon: <Video24Regular />,
              groesse: 'klein',
              deaktiviert: !t?.teamsLink,
              aktion: () => t?.teamsLink && window.open(t.teamsLink, '_blank', 'noopener'),
            },
          ],
        },
        ...(gast
          ? [
              {
                label: 'Antworten',
                befehle: [
                  { id: 'zusagen', label: 'Zusagen', icon: <Checkmark24Regular />, groesse: 'klein' as const, aktion: () => antworte('accept') },
                  { id: 'vorbehalt', label: 'Mit Vorbehalt', icon: <Question24Regular />, groesse: 'klein' as const, aktion: () => antworte('tentativelyAccept') },
                  { id: 'ablehnen', label: 'Ablehnen', icon: <Dismiss24Regular />, groesse: 'klein' as const, aktion: () => antworte('decline') },
                ],
              },
            ]
          : []),
      ],
    },
    {
      id: 'ansicht',
      label: 'Ansicht',
      keytip: 'V',
      gruppen: [
        anordnen,
        {
          label: 'Layout',
          befehle: [
            {
              id: 'ordnerbereich',
              label: 'Ordnerbereich',
              icon: <PanelLeftContract20Regular />,
              groesse: 'klein',
              gedrueckt: !h.ordnerbereichZu,
              aktion: h.ordnerbereichUmschalten,
            },
            { id: 'aktualisieren', label: 'Aktualisieren', icon: <ArrowSync24Regular />, groesse: 'klein', aktion: h.aktualisieren },
          ],
        },
      ],
    },
  ]
}
