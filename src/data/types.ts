/**
 * Datentypen — bewusst deckungsgleich mit der Schnittstelle des Management
 * Cockpits (`api/src/lib/services/mailbox.service.ts`, Route
 * `/api/mailbox-client`). So lässt sich die Beispieldatenquelle später gegen
 * die echte tauschen, ohne dass die Oberfläche etwas merkt.
 *
 * Was ältere Cockpits noch nicht liefern, ist optional und nennt den PR, mit
 * dem es dazukam.
 */

export interface Mailbox {
  address: string
  name: string
  canSendAs: boolean
  /** Das eigene Postfach — steht in der Liste zuerst. */
  eigenes: boolean
}

export interface MailFolder {
  id: string
  displayName: string
  unreadItemCount: number
  totalItemCount: number
  isInbox: boolean
  /** Selbst angelegt — umbenennbar und löschbar. Standardordner nicht. */
  bearbeitbar: boolean
  parentId: string | null
  ebene: number
  /**
   * Standardordner nach Graph-Kennung (`inbox`, `drafts` …), `null` bei
   * eigenen Ordnern. Fehlt bei Cockpits vor PR #530.
   */
  wellKnown?: WellKnownFolder | null
}

export type WellKnownFolder =
  | 'inbox'
  | 'drafts'
  | 'sentitems'
  | 'deleteditems'
  | 'archive'
  | 'junkemail'
  | 'outbox'

export interface Adresse {
  name: string
  address: string
}

export type Wichtigkeit = 'low' | 'normal' | 'high'

/** Graph `flag.flagStatus` */
export type Kennzeichnung = 'notFlagged' | 'flagged' | 'complete'

export interface MessageSummary {
  id: string
  subject: string
  from: Adresse | null
  toRecipients: string[]
  receivedAt: string
  isRead: boolean
  hasAttachments: boolean
  preview: string
  importance: Wichtigkeit
  /** Fehlt bei Cockpits vor PR #530. */
  flag?: Kennzeichnung
  /** Farbkategorien wie in Outlook. Fehlt bei Cockpits vor PR #532. */
  categories?: string[]
  /** Faden für die Unterhaltungsansicht. Fehlt bei Cockpits vor PR #532. */
  conversationId?: string | null
  /** Ordner, in dem die Nachricht liegt. Fehlt bei Cockpits vor PR #532. */
  folderId?: string | null
}

export interface Anlage {
  id: string
  name: string
  size: number
  contentType: string
}

export interface MessageDetail extends MessageSummary {
  ccRecipients: string[]
  html: string
  css: string
  blockedImages: number
  attachments: Anlage[]
  webLink: string | null
  /** Besprechungsnachricht (Einladung, Absage, Antwort). Fehlt bei Cockpits vor PR #538. */
  einladung?: boolean
}

// ── Kalender ─────────────────────────────────────────────────────
// Deckungsgleich mit `api/src/lib/services/postfach-kalender.ts` (PR #538).
// Zeiten sind Wandzeit in der Schweizer Zeitzone, ohne Versatz:
// `2026-12-14T09:00:00`. Ganztägige Termine enden um Mitternacht des
// Folgetags (Ende ausschliesslich), wie in Graph.

export type AnzeigenAls = 'free' | 'tentative' | 'busy' | 'oof' | 'workingElsewhere' | 'unknown'
export type Teilnahmeart = 'required' | 'optional' | 'resource'
export type Antwortstatus = 'none' | 'organizer' | 'tentativelyAccepted' | 'accepted' | 'declined' | 'notResponded'
export type Terminart = 'singleInstance' | 'occurrence' | 'exception' | 'seriesMaster'
export type Wochentag = 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday'

export interface Teilnehmer extends Adresse {
  art: Teilnahmeart
  antwort: Antwortstatus
}

/** Serienmuster mit den Feldnamen von Graph (`patternedRecurrence`). */
export interface Serie {
  pattern: {
    type: 'daily' | 'weekly' | 'absoluteMonthly' | 'relativeMonthly' | 'absoluteYearly' | 'relativeYearly'
    interval: number
    daysOfWeek?: Wochentag[]
    dayOfMonth?: number
    month?: number
    index?: 'first' | 'second' | 'third' | 'fourth' | 'last'
    firstDayOfWeek?: string
  }
  range: {
    type: 'endDate' | 'noEnd' | 'numbered'
    startDate: string
    endDate?: string
    numberOfOccurrences?: number
  }
}

export interface Termin {
  id: string
  betreff: string
  beginn: string
  ende: string
  ganztaegig: boolean
  ort: string
  organisator: Adresse | null
  istOrganisator: boolean
  teilnehmende: Teilnehmer[]
  anzeigenAls: AnzeigenAls
  privat: boolean
  kategorien: string[]
  onlineBesprechung: boolean
  teamsLink: string | null
  art: Terminart
  serieId: string | null
  serie: Serie | null
  meineAntwort: Antwortstatus
  /** Minuten vor Beginn; null = keine Erinnerung. */
  erinnerung: number | null
  vorschau: string
  abgesagt: boolean
  /** Nur beim einzelnen Termin (`GET /calendar/events/:id`), HTML. */
  text?: string
}

export interface Kalender {
  id: string
  name: string
  farbe: string | null
  standard: boolean
  bearbeitbar: boolean
}

export interface TerminEingabe {
  betreff: string
  beginn: string
  ende: string
  ganztaegig: boolean
  ort: string
  text: string
  teilnehmende: { address: string; name?: string; art: Teilnahmeart }[]
  onlineBesprechung: boolean
  anzeigenAls: AnzeigenAls
  privat: boolean
  kategorien: string[]
  erinnerung: number | null
  serie: Serie | null
}

export type Einladungsantwort = 'accept' | 'tentativelyAccept' | 'decline'

export interface Verfuegbarkeit {
  adresse: string
  /** Ein Zeichen je 30 Minuten: 0 frei, 1 mit Vorbehalt, 2 gebucht, 3 abwesend, 4 anderswo. */
  ansicht: string
  fehler: string | null
}

export type Besprechungsnachricht =
  | 'meetingRequest'
  | 'meetingCancelled'
  | 'meetingAccepted'
  | 'meetingTenativelyAccepted'
  | 'meetingDeclined'
  | 'none'

export interface Einladung {
  art: Besprechungsnachricht
  termin: Termin | null
}

// ── Personen und Aufgaben (Etappe 4) ────────────────────────────
// Deckungsgleich mit api/src/lib/services/postfach-personen.ts im Cockpit.

/** Im Cockpit heisst sie `Adresse`; hier ist der Name schon für E-Mail-Adressen vergeben. */
export interface Anschrift {
  strasse: string
  plz: string
  ort: string
  land: string
}

export interface Kontakt {
  id: string
  ordnerId: string
  anzeigename: string
  vorname: string
  nachname: string
  firma: string
  position: string
  abteilung: string
  emails: { name: string; adresse: string }[]
  telefonGeschaeftlich: string
  telefonMobil: string
  telefonPrivat: string
  adresseGeschaeftlich: Anschrift
  adressePrivat: Anschrift
  notizen: string
  /** JJJJ-MM-TT */
  geburtstag: string | null
  kategorien: string[]
}

export type KontaktEingabe = Omit<Kontakt, 'id' | 'ordnerId'>

export interface Kontaktordner {
  /** Leer für den Standardordner «Kontakte». */
  id: string
  name: string
  standard: boolean
}

export type Aufgabenstatus = 'notStarted' | 'inProgress' | 'completed' | 'waitingOnOthers' | 'deferred'

export interface Aufgabenliste {
  id: string
  name: string
  /** defaultList = «Aufgaben», flaggedEmails = «Gekennzeichnete E-Mail» */
  art: 'defaultList' | 'flaggedEmails' | 'none'
  eigene: boolean
  geteilt: boolean
}

export interface Aufgabe {
  id: string
  listeId: string
  titel: string
  status: Aufgabenstatus
  wichtigkeit: Wichtigkeit
  /** JJJJ-MM-TT */
  faellig: string | null
  /** Wandzeit */
  erinnerung: string | null
  /** JJJJ-MM-TT */
  erledigtAm: string | null
  notiz: string
  kategorien: string[]
  erstellt: string | null
  verknuepfung: { titel: string; url: string; mailId: string | null } | null
}

/** Für PATCH: nur die geänderten Felder. */
export type AufgabeEingabe = Partial<Pick<Aufgabe, 'titel' | 'status' | 'wichtigkeit' | 'faellig' | 'erinnerung' | 'notiz' | 'kategorien'>>

export type Verzeichnisart = 'staff' | 'babysitter' | 'parent' | 'contact'

export interface Verzeichnisperson {
  id: string
  name: string
  vorname: string
  nachname: string
  email: string
  telefon: string
  mobil: string
  funktion: string
  abteilung: string
  arten: Verzeichnisart[]
}

export interface Verzeichnis {
  /** Ohne Leserecht auf das Kontaktverzeichnis im Cockpit: false, Liste leer. */
  erlaubt: boolean
  personen: Verzeichnisperson[]
}

/**
 * Eine Antwort von `GET /directory?q=&art=&limit=&cursor=`. `mehr` und
 * `familien` schicken erst neuere Cockpits — fehlen sie, gilt der alte Stand
 * (siehe src/lib/verzeichnis.ts).
 */
export interface Verzeichnisseite extends Verzeichnis {
  weiter: string | null
  gesamt: number
  /** Mehr Treffer, als geliefert — die Suche verfeinern. */
  mehr?: boolean
  /** Darf die angemeldete Person Eltern und Babysitter sehen (als Suchtreffer)? */
  familien?: boolean
}

export interface Verzeichnisabfrage {
  q?: string
  art?: Verzeichnisart
  limit?: number
  cursor?: string | null
}

export interface CockpitAufgabe {
  art: string
  titel: string
  anzahl: number
  url: string
}
