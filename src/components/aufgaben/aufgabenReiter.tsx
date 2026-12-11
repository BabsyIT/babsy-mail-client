import {
  ArrowSync24Regular,
  CalendarDay24Regular,
  CalendarToday24Regular,
  CalendarWeekNumbers24Regular,
  CalendarArrowRight24Regular,
  CheckboxChecked24Regular,
  Delete24Regular,
  Dismiss24Regular,
  Important24Regular,
  PanelLeftContract20Regular,
  TaskListAdd24Regular,
  TextBulletListAdd24Regular,
  Rename24Regular,
  DeleteDismiss24Regular,
  CheckmarkCircle24Regular,
} from '@fluentui/react-icons'
import { schnellfaellig } from '../../lib/personen.ts'
import type { Reiter } from '../Menueband.tsx'
import { COCKPIT, type AufgabenZustand } from './useAufgaben.ts'

/** Menüband unter «Aufgaben»: Start (mit Nachverfolgung) und Ansicht. */
export function aufgabenReiter(
  a: AufgabenZustand,
  h: { ordnerbereichZu: boolean; ordnerbereichUmschalten: () => void; jetzt: Date },
): Reiter[] {
  const t = a.gewaehlteAufgabe
  const faellig = (wann: Parameters<typeof schnellfaellig>[0]) => () => t && a.aendern(t, { faellig: schnellfaellig(wann, h.jetzt) })
  const eigeneListe = a.liste && a.liste.art === 'none' && a.liste.eigene ? a.liste : null
  return [
    {
      id: 'start',
      label: 'Start',
      keytip: 'H',
      gruppen: [
        {
          label: 'Neu',
          befehle: [
            { id: 'neue-aufgabe', label: 'Neue Aufgabe', icon: <TaskListAdd24Regular />, groesse: 'gross', keytip: 'N', deaktiviert: a.listeId === COCKPIT && !a.listen.length, aktion: a.neu, tooltip: 'Neue Aufgabe (Strg+N)' },
            { id: 'neue-liste', label: 'Neue Liste', icon: <TextBulletListAdd24Regular />, groesse: 'gross', keytip: 'L', aktion: () => a.setListeEdit('neu') },
          ],
        },
        {
          label: 'Löschen',
          befehle: [
            { id: 'aufgabe-loeschen', label: 'Löschen', icon: <Delete24Regular />, groesse: 'gross', keytip: 'D', deaktiviert: !t, aktion: () => t && a.loeschen(t) },
          ],
        },
        {
          label: 'Verwalten',
          befehle: [
            {
              id: 'erledigt',
              label: t?.status === 'completed' ? 'Nicht erledigt' : 'Als erledigt markieren',
              icon: t?.status === 'completed' ? <CheckmarkCircle24Regular /> : <CheckboxChecked24Regular />,
              groesse: 'gross',
              keytip: 'E',
              deaktiviert: !t,
              aktion: () => t && a.erledigen(t),
            },
          ],
        },
        {
          label: 'Nachverfolgung',
          befehle: [
            { id: 'heute', label: 'Heute', icon: <CalendarToday24Regular />, groesse: 'klein', deaktiviert: !t, aktion: faellig('heute') },
            { id: 'morgen', label: 'Morgen', icon: <CalendarDay24Regular />, groesse: 'klein', deaktiviert: !t, aktion: faellig('morgen') },
            { id: 'diese-woche', label: 'Diese Woche', icon: <CalendarWeekNumbers24Regular />, groesse: 'klein', deaktiviert: !t, aktion: faellig('woche') },
            { id: 'naechste-woche', label: 'Nächste Woche', icon: <CalendarArrowRight24Regular />, groesse: 'klein', deaktiviert: !t, aktion: faellig('naechste') },
            { id: 'kein-datum', label: 'Kein Datum', icon: <Dismiss24Regular />, groesse: 'klein', deaktiviert: !t?.faellig, aktion: () => t && a.aendern(t, { faellig: null }) },
            {
              id: 'wichtig',
              label: 'Wichtig',
              icon: <Important24Regular />,
              groesse: 'klein',
              deaktiviert: !t,
              gedrueckt: t?.wichtigkeit === 'high',
              aktion: () => t && a.aendern(t, { wichtigkeit: t.wichtigkeit === 'high' ? 'normal' : 'high' }),
            },
          ],
        },
        {
          label: 'Liste',
          befehle: [
            { id: 'liste-umbenennen', label: 'Umbenennen', icon: <Rename24Regular />, groesse: 'klein', deaktiviert: !eigeneListe, aktion: () => eigeneListe && a.setListeEdit(eigeneListe.id) },
            { id: 'liste-loeschen', label: 'Liste löschen', icon: <DeleteDismiss24Regular />, groesse: 'klein', deaktiviert: !eigeneListe, aktion: () => eigeneListe && a.setListeFrage(eigeneListe) },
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
          label: 'Anzeigen',
          befehle: [
            { id: 'erledigte', label: 'Erledigte anzeigen', icon: <CheckboxChecked24Regular />, groesse: 'klein', gedrueckt: a.erledigte, aktion: () => a.setErledigte(!a.erledigte) },
          ],
        },
        {
          label: 'Layout',
          befehle: [
            { id: 'ordnerbereich', label: 'Ordnerbereich', icon: <PanelLeftContract20Regular />, groesse: 'klein', gedrueckt: !h.ordnerbereichZu, aktion: h.ordnerbereichUmschalten },
            { id: 'aktualisieren', label: 'Aktualisieren', icon: <ArrowSync24Regular />, groesse: 'klein', aktion: a.neuLaden },
          ],
        },
      ],
    },
  ]
}
