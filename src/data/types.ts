/**
 * Datentypen — bewusst deckungsgleich mit der Schnittstelle des Management
 * Cockpits (`api/src/lib/services/mailbox.service.ts`, Route
 * `/api/mailbox-client`). So lässt sich die Beispieldatenquelle später gegen
 * die echte tauschen, ohne dass die Oberfläche etwas merkt.
 *
 * Was das Cockpit heute noch nicht liefert (Kennzeichnung, Kategorien,
 * Unterhaltungen), ist hier als optional markiert und mit `// Etappe 2`
 * vermerkt.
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
   * Standardordner nach Graph-Kennung (`inbox`, `drafts` …). Das Cockpit
   * kennt sie intern, gibt sie aber noch nicht heraus; die Oberfläche
   * braucht sie für Symbole und Reihenfolge.
   */
  wellKnown?: WellKnownFolder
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

/** Etappe 2: Graph `flag.flagStatus` */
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
  /** Etappe 2 */
  flag?: Kennzeichnung
  /** Etappe 2 */
  categories?: string[]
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

export interface NeueNachricht {
  mailbox: string
  to: string[]
  cc: string[]
  subject: string
  html: string
}
