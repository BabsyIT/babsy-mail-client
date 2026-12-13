import {
  Archive24Regular,
  ArrowForward24Regular,
  ArrowReply24Regular,
  ArrowReplyAll24Regular,
  ArrowSync24Regular,
  Book24Regular,
  CalendarAdd24Regular,
  Chat24Regular,
  Delete24Regular,
  DocumentText24Regular,
  Filter20Regular,
  Flag24Regular,
  Flash24Regular,
  FolderAdd24Regular,
  FolderArrowRight24Regular,
  Important24Regular,
  Info24Regular,
  MailAdd24Regular,
  MailCheckmark24Regular,
  MailRead24Regular,
  MailUnread24Regular,
  PanelBottom20Regular,
  PanelLeftContract20Regular,
  PanelRight20Regular,
  PersonFeedback24Regular,
  PersonSearch24Regular,
  PlugDisconnected24Regular,
  Print24Regular,
  QuestionCircle24Regular,
  ReadAloud24Regular,
  Rename24Regular,
  Stop24Regular,
  Star20Regular,
  Tag24Regular,
  TextDirectionVertical20Regular,
} from '@fluentui/react-icons'
import type { Kennzeichnung, MailFolder } from '../data/types.ts'
import { FILTERNAMEN, type Kategorie, type MailFilter } from '../lib/mailansicht.ts'
import type { Reiter } from './Menueband.tsx'

export type Lesebereich = 'rechts' | 'unten' | 'aus'
export type Sortierung = 'datum' | 'von' | 'betreff'

/** Was das Menüband auslösen kann — die Umsetzung liegt in `App.tsx`. */
export interface Handlungen {
  hatAuswahl: boolean
  istGelesen: boolean
  flag: Kennzeichnung
  lesebereich: Lesebereich
  ordnerbereichZu: boolean
  sortierung: Sortierung
  absteigend: boolean
  istFavorit: boolean
  zielordner: MailFolder[]
  neueMail: () => void
  neuerTermin: () => void
  neueBesprechung: () => void
  neuerKontakt: () => void
  neueAufgabe: () => void
  adressbuch: () => void
  /** Besprechung mit Betreff und Beteiligten der gewählten Mail. */
  mitBesprechungAntworten: () => void
  antworten: () => void
  allenAntworten: () => void
  weiterleiten: () => void
  loeschen: () => void
  archivieren: () => void
  gelesenUmschalten: () => void
  kennzeichnen: (f: Kennzeichnung) => void
  verschieben: (zielId: string) => void
  sendenEmpfangen: () => void
  sucheFokussieren: () => void
  setLesebereich: (l: Lesebereich) => void
  ordnerbereichUmschalten: () => void
  setSortierung: (s: Sortierung) => void
  sortierungUmkehren: () => void
  alleAlsGelesen: () => void
  favoritUmschalten: () => void
  /** Alle bekannten Kategorien; `gesetzt` gilt für die gewählte Nachricht. */
  kategorien: (Kategorie & { gesetzt: boolean })[]
  kategorieUmschalten: (name: string) => void
  kategorienLoeschen: () => void
  kategorienVerwalten: () => void
  regelErstellen: () => void
  regelnVerwalten: () => void
  filter: MailFilter | null
  setFilter: (f: MailFilter | null) => void
  unterhaltungen: boolean
  unterhaltungenUmschalten: () => void
  tastenkombinationen: () => void
  /** Gespeicherte QuickSteps, in der Reihenfolge des Menüs. */
  quicksteps: { id: string; name: string }[]
  quickstepAusfuehren: (id: string) => void
  quickstepsVerwalten: (neu?: boolean) => void
  drucken: () => void
  liestVor: boolean
  vorlesen: () => void
  offline: boolean
  offlineUmschalten: () => void
  /** Den gewählten Ordner darf man umbenennen und löschen (kein Standardordner). */
  ordnerBearbeitbar: boolean
  neuerOrdner: () => void
  ordnerUmbenennen: () => void
  ordnerLoeschen: () => void
  hilfe: () => void
  feedback: () => void
}

export function hauptReiter(h: Handlungen): Reiter[] {
  const ohneAuswahl = !h.hatAuswahl
  return [
    {
      id: 'start',
      label: 'Start',
      keytip: 'R',
      gruppen: [
        {
          label: 'Neu',
          befehle: [
            {
              id: 'neue-mail', label: 'Neue E-Mail', icon: <MailAdd24Regular />, groesse: 'gross', keytip: 'N',
              aktion: h.neueMail, tooltip: 'Neue E-Mail (Strg+N)',
              menu: [
                { label: 'E-Mail-Nachricht', aktion: h.neueMail },
                { label: 'Termin', aktion: h.neuerTermin },
                { label: 'Besprechung', aktion: h.neueBesprechung },
                { label: 'Kontakt', aktion: h.neuerKontakt },
                { label: 'Aufgabe', aktion: h.neueAufgabe },
              ],
            },
          ],
        },
        {
          label: 'Löschen',
          befehle: [
            { id: 'loeschen', label: 'Löschen', icon: <Delete24Regular />, groesse: 'gross', keytip: 'L', aktion: h.loeschen, deaktiviert: ohneAuswahl, tooltip: 'Löschen (Entf)' },
            { id: 'archivieren', label: 'Archivieren', icon: <Archive24Regular />, groesse: 'gross', keytip: 'H', aktion: h.archivieren, deaktiviert: ohneAuswahl, tooltip: 'In den Ordner «Archiv» verschieben (Rücktaste)' },
          ],
        },
        {
          label: 'Antworten',
          befehle: [
            { id: 'antworten', label: 'Antworten', icon: <ArrowReply24Regular />, groesse: 'gross', keytip: 'A', aktion: h.antworten, deaktiviert: ohneAuswahl, tooltip: 'Antworten (Strg+R)' },
            { id: 'allen', label: 'Allen antworten', icon: <ArrowReplyAll24Regular />, groesse: 'gross', keytip: 'E', aktion: h.allenAntworten, deaktiviert: ohneAuswahl, tooltip: 'Allen antworten (Strg+Umschalt+R)' },
            { id: 'weiterleiten', label: 'Weiterleiten', icon: <ArrowForward24Regular />, groesse: 'gross', keytip: 'W', aktion: h.weiterleiten, deaktiviert: ohneAuswahl, tooltip: 'Weiterleiten (Strg+F)' },
            { id: 'besprechung', label: 'Besprechung', icon: <CalendarAdd24Regular />, groesse: 'klein', aktion: h.mitBesprechungAntworten, deaktiviert: ohneAuswahl, nurKlassisch: true, tooltip: 'Mit Besprechung antworten' },
          ],
        },
        {
          label: 'QuickSteps',
          befehle: [
            {
              id: 'quicksteps', label: 'QuickSteps', icon: <Flash24Regular />, groesse: 'gross', nurKlassisch: true,
              menu: [
                ...h.quicksteps.map((q) => ({ label: q.name, aktion: () => h.quickstepAusfuehren(q.id), deaktiviert: ohneAuswahl })),
                { label: 'Neuen QuickStep erstellen…', aktion: () => h.quickstepsVerwalten(true), trenner: h.quicksteps.length > 0 },
                { label: 'QuickSteps verwalten…', aktion: () => h.quickstepsVerwalten() },
              ],
            },
          ],
        },
        {
          label: 'Verschieben',
          befehle: [
            {
              id: 'verschieben', label: 'Verschieben', icon: <FolderArrowRight24Regular />, groesse: 'gross', keytip: 'V', deaktiviert: ohneAuswahl,
              tooltip: 'In einen anderen Ordner verschieben (Strg+Umschalt+V)',
              menu: h.zielordner.map((o) => ({ label: `${'  '.repeat(o.ebene)}${o.displayName}`, aktion: () => h.verschieben(o.id) })),
            },
            {
              id: 'regeln', label: 'Regeln', icon: <DocumentText24Regular />, groesse: 'klein', nurKlassisch: true,
              menu: [
                { label: 'Regel erstellen…', aktion: h.regelErstellen, deaktiviert: ohneAuswahl },
                { label: 'Regeln und Benachrichtigungen verwalten…', aktion: h.regelnVerwalten },
              ],
            },
          ],
        },
        {
          label: 'Kategorien',
          befehle: [
            {
              id: 'gelesen', label: h.istGelesen ? 'Ungelesen' : 'Gelesen', icon: h.istGelesen ? <MailUnread24Regular /> : <MailRead24Regular />,
              groesse: 'klein', keytip: 'G', aktion: h.gelesenUmschalten, deaktiviert: ohneAuswahl, tooltip: 'Als gelesen (Strg+Q) oder ungelesen (Strg+U) markieren',
            },
            {
              id: 'kategorisieren', label: 'Kategorisieren', icon: <Tag24Regular />, groesse: 'klein', keytip: 'K', deaktiviert: ohneAuswahl,
              menu: [
                ...h.kategorien.map((k) => ({ label: k.name, farbe: k.farbe, gewaehlt: k.gesetzt, aktion: () => h.kategorieUmschalten(k.name) })),
                { label: 'Alle Kategorien löschen', aktion: h.kategorienLoeschen, trenner: true, deaktiviert: !h.kategorien.some((k) => k.gesetzt) },
                { label: 'Alle Kategorien…', aktion: h.kategorienVerwalten },
              ],
            },
            {
              id: 'nachverfolgung', label: 'Zur Nachverfolgung', icon: <Flag24Regular />, groesse: 'klein', keytip: 'U', deaktiviert: ohneAuswahl,
              gedrueckt: h.flag === 'flagged',
              aktion: () => h.kennzeichnen(h.flag === 'flagged' ? 'notFlagged' : 'flagged'),
              menu: [
                { label: 'Kennzeichnen', aktion: () => h.kennzeichnen('flagged'), gewaehlt: h.flag === 'flagged' },
                { label: 'Als erledigt markieren', aktion: () => h.kennzeichnen('complete'), gewaehlt: h.flag === 'complete' },
                { label: 'Kennzeichnung löschen', aktion: () => h.kennzeichnen('notFlagged') },
              ],
            },
          ],
        },
        {
          label: 'Suchen',
          befehle: [
            { id: 'personen', label: 'Personen suchen', icon: <PersonSearch24Regular />, groesse: 'klein', keytip: 'P', aktion: h.sucheFokussieren },
            { id: 'adressbuch', label: 'Adressbuch', icon: <Book24Regular />, groesse: 'klein', aktion: h.adressbuch, nurKlassisch: true },
            {
              id: 'filtern', label: 'E-Mail filtern', icon: <Filter20Regular />, groesse: 'klein', keytip: 'F', nurKlassisch: true,
              gedrueckt: !!h.filter,
              menu: [
                ...(Object.keys(FILTERNAMEN) as MailFilter[]).map((f) => ({
                  label: FILTERNAMEN[f],
                  gewaehlt: h.filter === f,
                  aktion: () => h.setFilter(h.filter === f ? null : f),
                })),
                { label: 'Filter löschen', aktion: () => h.setFilter(null), trenner: true, deaktiviert: !h.filter },
              ],
            },
          ],
        },
        {
          label: 'Sprache',
          befehle: [
            {
              id: 'vorlesen', label: h.liestVor ? 'Vorlesen beenden' : 'Laut vorlesen', icon: h.liestVor ? <Stop24Regular /> : <ReadAloud24Regular />,
              groesse: 'gross', aktion: h.vorlesen, gedrueckt: h.liestVor, deaktiviert: ohneAuswahl && !h.liestVor, nurKlassisch: true,
              tooltip: 'Die gewählte Nachricht vorlesen',
            },
          ],
        },
        {
          label: 'Drucken',
          befehle: [
            { id: 'drucken', label: 'Drucken', icon: <Print24Regular />, groesse: 'klein', aktion: h.drucken, deaktiviert: ohneAuswahl, nurKlassisch: true, tooltip: 'Drucken (Strg+P)' },
          ],
        },
      ],
    },
    {
      id: 'senden',
      label: 'Senden/Empfangen',
      keytip: 'S',
      gruppen: [
        {
          label: 'Senden und Empfangen',
          befehle: [
            { id: 'alle-ordner', label: 'Alle Ordner senden/empfangen', icon: <ArrowSync24Regular />, groesse: 'gross', keytip: 'A', aktion: h.sendenEmpfangen, tooltip: 'Alle Ordner senden/empfangen (F9)' },
            { id: 'ordner-aktualisieren', label: 'Ordner aktualisieren', icon: <ArrowSync24Regular />, groesse: 'klein', aktion: h.sendenEmpfangen },
            { id: 'alles-senden', label: 'Alles senden', icon: <MailCheckmark24Regular />, groesse: 'klein', aktion: h.sendenEmpfangen },
          ],
        },
        {
          label: 'Einstellungen',
          befehle: [
            {
              id: 'offline', label: 'Offline arbeiten', icon: <PlugDisconnected24Regular />, groesse: 'gross', gedrueckt: h.offline, aktion: h.offlineUmschalten,
              tooltip: 'Nicht mit dem Cockpit verbinden: Gelesenes kommt aus der Offline-Ablage, Mails warten im Postausgang.',
            },
          ],
        },
      ],
    },
    {
      id: 'ordner',
      label: 'Ordner',
      keytip: 'O',
      gruppen: [
        {
          label: 'Neu',
          befehle: [
            { id: 'neuer-ordner', label: 'Neuer Ordner', icon: <FolderAdd24Regular />, groesse: 'gross', keytip: 'N', aktion: h.neuerOrdner, tooltip: 'Unterordner im gewählten Ordner anlegen' },
          ],
        },
        {
          label: 'Aktionen',
          befehle: [
            { id: 'ordner-umbenennen', label: 'Ordner umbenennen', icon: <Rename24Regular />, groesse: 'klein', aktion: h.ordnerUmbenennen, deaktiviert: !h.ordnerBearbeitbar },
            { id: 'ordner-loeschen', label: 'Ordner löschen', icon: <Delete24Regular />, groesse: 'klein', aktion: h.ordnerLoeschen, deaktiviert: !h.ordnerBearbeitbar },
          ],
        },
        {
          label: 'Aufräumen',
          befehle: [
            { id: 'alle-gelesen', label: 'Alle als gelesen markieren', icon: <MailRead24Regular />, groesse: 'gross', aktion: h.alleAlsGelesen },
          ],
        },
        {
          label: 'Favoriten',
          befehle: [
            { id: 'favorit', label: 'In Favoriten anzeigen', icon: <Star20Regular />, groesse: 'gross', aktion: h.favoritUmschalten, gedrueckt: h.istFavorit },
          ],
        },
      ],
    },
    {
      id: 'ansicht',
      label: 'Ansicht',
      keytip: 'F',
      gruppen: [
        {
          label: 'Nachrichten',
          befehle: [
            {
              id: 'unterhaltungen', label: 'Als Unterhaltungen anzeigen', icon: <Chat24Regular />, groesse: 'gross',
              gedrueckt: h.unterhaltungen, aktion: h.unterhaltungenUmschalten,
              tooltip: 'Nachrichten desselben Fadens zusammenfassen',
            },
          ],
        },
        {
          label: 'Anordnung',
          befehle: [
            {
              id: 'anordnen', label: 'Anordnen nach', icon: <TextDirectionVertical20Regular />, groesse: 'gross',
              menu: [
                { label: 'Datum', aktion: () => h.setSortierung('datum'), gewaehlt: h.sortierung === 'datum' },
                { label: 'Von', aktion: () => h.setSortierung('von'), gewaehlt: h.sortierung === 'von' },
                { label: 'Betreff', aktion: () => h.setSortierung('betreff'), gewaehlt: h.sortierung === 'betreff' },
              ],
            },
            { id: 'umkehren', label: 'Sortierung umkehren', icon: <Important24Regular />, groesse: 'klein', aktion: h.sortierungUmkehren },
          ],
        },
        {
          label: 'Layout',
          befehle: [
            {
              id: 'ordnerbereich', label: 'Ordnerbereich', icon: <PanelLeftContract20Regular />, groesse: 'gross',
              menu: [
                { label: 'Normal', aktion: () => h.ordnerbereichZu && h.ordnerbereichUmschalten(), gewaehlt: !h.ordnerbereichZu },
                { label: 'Minimiert', aktion: () => !h.ordnerbereichZu && h.ordnerbereichUmschalten(), gewaehlt: h.ordnerbereichZu },
              ],
            },
            {
              id: 'lesebereich', label: 'Lesebereich', icon: h.lesebereich === 'unten' ? <PanelBottom20Regular /> : <PanelRight20Regular />, groesse: 'gross',
              menu: [
                { label: 'Rechts', aktion: () => h.setLesebereich('rechts'), gewaehlt: h.lesebereich === 'rechts' },
                { label: 'Unten', aktion: () => h.setLesebereich('unten'), gewaehlt: h.lesebereich === 'unten' },
                { label: 'Aus', aktion: () => h.setLesebereich('aus'), gewaehlt: h.lesebereich === 'aus' },
              ],
            },
          ],
        },
      ],
    },
    {
      id: 'hilfe',
      label: 'Hilfe',
      keytip: 'Y',
      gruppen: [
        {
          label: 'Hilfe',
          befehle: [
            { id: 'hilfe', label: 'Hilfe', icon: <QuestionCircle24Regular />, groesse: 'gross', aktion: h.hilfe, tooltip: 'Anleitung im Browser öffnen' },
            { id: 'tasten', label: 'Tastenkombinationen', icon: <Info24Regular />, groesse: 'gross', aktion: h.tastenkombinationen },
            { id: 'feedback', label: 'Feedback', icon: <PersonFeedback24Regular />, groesse: 'gross', aktion: h.feedback, tooltip: 'Fehler melden oder etwas vorschlagen (öffnet GitHub im Browser)' },
          ],
        },
      ],
    },
  ]
}
