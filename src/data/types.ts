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
}
