import { BEISPIEL_POSTFAECHER, beispielNachrichten, beispielOrdner, ordnerKennung } from './beispieldaten.ts'
import type { Kennzeichnung, Mailbox, MailFolder, MessageDetail, MessageSummary, NeueNachricht } from './types.ts'

/**
 * Woher die Oberfläche ihre Daten nimmt. Heute die Beispieldaten im
 * Speicher; in Etappe 1 kommt `CockpitQuelle` dazu, die dieselben Aufrufe an
 * `/api/mailbox-client` richtet. Die Methoden sind darum schon asynchron,
 * obwohl die Beispiele sofort antworten.
 */
export interface MailQuelle {
  postfaecher(): Promise<Mailbox[]>
  ordner(mailbox: string): Promise<MailFolder[]>
  nachrichten(mailbox: string, ordnerId: string, suche?: string): Promise<MessageSummary[]>
  nachricht(mailbox: string, id: string): Promise<MessageDetail>
  alsGelesen(mailbox: string, id: string, gelesen: boolean): Promise<void>
  loeschen(mailbox: string, id: string): Promise<void>
  verschieben(mailbox: string, id: string, zielOrdnerId: string): Promise<void>
  kennzeichnen(mailbox: string, id: string, flag: Kennzeichnung): Promise<void>
  senden(n: NeueNachricht): Promise<void>
}

export class Beispielquelle implements MailQuelle {
  private ordnerListe = beispielOrdner()
  private nachOrdner = beispielNachrichten()

  private finde(mailbox: string, id: string): { ordnerId: string; n: MessageDetail } {
    for (const [ordnerId, liste] of Object.entries(this.nachOrdner)) {
      if (!ordnerId.startsWith(`${mailbox}::`)) continue
      const n = liste.find((x) => x.id === id)
      if (n) return { ordnerId, n }
    }
    throw new Error(`Nachricht ${id} nicht gefunden`)
  }

  async postfaecher() {
    return BEISPIEL_POSTFAECHER
  }

  async ordner(mailbox: string) {
    // Zähler aus den Nachrichten ableiten, damit sie nach Lesen und
    // Verschieben stimmen — das echte Cockpit liefert sie von Graph.
    return (this.ordnerListe[mailbox] ?? []).map((o) => {
      const liste = this.nachOrdner[o.id] ?? []
      return {
        ...o,
        totalItemCount: liste.length,
        unreadItemCount: liste.filter((n) => !n.isRead).length,
      }
    })
  }

  async nachrichten(mailbox: string, ordnerId: string, suche?: string) {
    const q = suche?.trim().toLowerCase()
    const liste = q
      ? Object.entries(this.nachOrdner)
          .filter(([id]) => id.startsWith(`${mailbox}::`))
          .flatMap(([, l]) => l)
          .filter((n) =>
            [n.subject, n.preview, n.from?.name, n.from?.address].some((f) => f?.toLowerCase().includes(q)),
          )
      : (this.nachOrdner[ordnerId] ?? [])
    return liste.map(({ html: _h, css: _c, ...rest }) => rest)
  }

  async nachricht(mailbox: string, id: string) {
    return structuredClone(this.finde(mailbox, id).n)
  }

  async alsGelesen(mailbox: string, id: string, gelesen: boolean) {
    this.finde(mailbox, id).n.isRead = gelesen
  }

  async verschieben(mailbox: string, id: string, zielOrdnerId: string) {
    const { ordnerId, n } = this.finde(mailbox, id)
    if (ordnerId === zielOrdnerId) return
    this.nachOrdner[ordnerId] = this.nachOrdner[ordnerId].filter((x) => x.id !== id)
    ;(this.nachOrdner[zielOrdnerId] ??= []).push(n)
  }

  async loeschen(mailbox: string, id: string) {
    const { ordnerId } = this.finde(mailbox, id)
    const papierkorb = ordnerKennung(mailbox, 'deleteditems')
    // Wie Outlook: Löschen im Papierkorb löscht endgültig.
    if (ordnerId === papierkorb) {
      this.nachOrdner[ordnerId] = this.nachOrdner[ordnerId].filter((x) => x.id !== id)
      return
    }
    await this.verschieben(mailbox, id, papierkorb)
  }

  async kennzeichnen(mailbox: string, id: string, flag: Kennzeichnung) {
    this.finde(mailbox, id).n.flag = flag
  }

  async senden(n: NeueNachricht) {
    const gesendet = ordnerKennung(n.mailbox, 'sentitems')
    const box = BEISPIEL_POSTFAECHER.find((b) => b.address === n.mailbox)
    const text = n.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    ;(this.nachOrdner[gesendet] ??= []).push({
      id: `s${Date.now()}`,
      subject: n.subject || '(kein Betreff)',
      from: { name: box?.name ?? n.mailbox, address: n.mailbox },
      toRecipients: n.to,
      ccRecipients: n.cc,
      receivedAt: new Date().toISOString(),
      isRead: true,
      hasAttachments: false,
      preview: text.slice(0, 140),
      importance: 'normal',
      flag: 'notFlagged',
      categories: [],
      html: n.html,
      css: '',
      blockedImages: 0,
      attachments: [],
      webLink: null,
    })
  }
}
