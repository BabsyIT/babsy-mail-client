import { BEISPIEL_POSTFAECHER, beispielNachrichten, beispielOrdner, ordnerKennung } from './beispieldaten.ts'
import { betreffMitPraefix, langzeit } from '../lib/darstellung.ts'
import { erfuelltFilter, fadenSchluessel, STANDARDKATEGORIEN, type MailFilter } from '../lib/mailansicht.ts'
import { PRESETS, presetFuer, type Abwesenheit, type PostfachKategorie, type Regel, type RegelEingabe } from '../lib/postfachEinstellungen.ts'
import type { Anlage, Kennzeichnung, Mailbox, MailFolder, MessageDetail, MessageSummary } from './types.ts'

export interface Seite {
  nachrichten: MessageSummary[]
  /** Es gibt ältere Nachrichten, die noch nicht geladen sind. */
  weitere: boolean
  /**
   * Wo die nächste Seite beginnt. Nicht immer die Zahl der Nachrichten: Mit
   * Suche und Filter kann das Cockpit eine Seite kürzen.
   */
  naechste: number
}

export interface Listenabfrage {
  suche?: string
  filter?: MailFilter | null
  skip?: number
  top?: number
}

/** Wie im Cockpit: `POST /drafts {kind}`. */
export type EntwurfArt = 'new' | 'reply' | 'replyAll' | 'forward'

export interface EntwurfInhalt {
  to: string[]
  cc: string[]
  subject: string
  html: string
}

export interface EntwurfDaten extends EntwurfInhalt {
  id: string
  attachments: { id: string; name: string; size: number }[]
}

/**
 * Woher die Oberfläche ihre Daten nimmt: aus dem Cockpit (`CockpitQuelle`,
 * im Desktopprogramm) oder aus den Beispielen im Speicher (im Browser).
 *
 * Geschrieben wird immer über einen Entwurf im Postfach, wie im Cockpit:
 * Antwort und Weiterleitung baut Graph selbst auf, damit der Strang beim
 * Empfänger zusammenbleibt, und ein geschlossenes Fenster verliert nichts.
 */
export interface MailQuelle {
  postfaecher(): Promise<Mailbox[]>
  ordner(mailbox: string): Promise<MailFolder[]>
  nachrichten(mailbox: string, ordnerId: string, o?: Listenabfrage): Promise<Seite>
  /** Alle Nachrichten eines Fadens im ganzen Postfach, älteste zuerst. */
  unterhaltung(mailbox: string, conversationId: string): Promise<MessageSummary[]>
  nachricht(mailbox: string, id: string, o?: { bilder?: boolean }): Promise<MessageDetail>
  alsGelesen(mailbox: string, id: string, gelesen: boolean): Promise<void>
  /** In den Papierkorb. */
  loeschen(mailbox: string, id: string): Promise<void>
  /** Gibt die neue Kennung zurück — Graph vergibt beim Verschieben eine. */
  verschieben(mailbox: string, id: string, zielOrdnerId: string): Promise<string>
  kennzeichnen(mailbox: string, id: string, flag: Kennzeichnung): Promise<void>
  /** Die Liste ersetzt die bisherigen Kategorien; leer löscht alle. */
  kategorisieren(mailbox: string, id: string, kategorien: string[]): Promise<void>

  /** Neuer Ordner; ohne `parentId` auf oberster Ebene. */
  ordnerAnlegen(mailbox: string, name: string, parentId: string | null): Promise<void>
  ordnerUmbenennen(mailbox: string, id: string, name: string): Promise<void>
  /** Wie Outlook: Der Ordner wandert mit Inhalt in «Gelöschte Elemente». */
  ordnerLoeschen(mailbox: string, id: string): Promise<void>

  entwurfAnlegen(mailbox: string, art: EntwurfArt, bezugId?: string): Promise<string>
  entwurf(mailbox: string, id: string): Promise<EntwurfDaten>
  entwurfSpeichern(mailbox: string, id: string, inhalt: EntwurfInhalt): Promise<void>
  entwurfSenden(mailbox: string, id: string): Promise<void>
  entwurfVerwerfen(mailbox: string, id: string): Promise<void>
  /** Öffnet die Dateiauswahl und gibt die Namen der angefügten Dateien zurück. */
  anlagenAnfuegen(mailbox: string, entwurfId: string): Promise<string[]>
  anlageEntfernen(mailbox: string, entwurfId: string, anlageId: string): Promise<void>
  anlageOeffnen(mailbox: string, nachrichtId: string, a: Anlage, speichern: boolean): Promise<void>

  // Postfacheinstellungen (Cockpit-PR #533)
  abwesenheit(mailbox: string): Promise<Abwesenheit>
  abwesenheitSetzen(mailbox: string, a: Abwesenheit): Promise<Abwesenheit>
  regeln(mailbox: string): Promise<Regel[]>
  regelAnlegen(mailbox: string, r: RegelEingabe): Promise<Regel>
  /** Nur `{aktiv}` schaltet; alles andere ersetzt Bedingungen und Aktionen. */
  regelAendern(mailbox: string, id: string, r: RegelEingabe | { aktiv: boolean }): Promise<Regel>
  regelLoeschen(mailbox: string, id: string): Promise<void>
  kategorienliste(mailbox: string): Promise<PostfachKategorie[]>
  kategorieAnlegen(mailbox: string, name: string, preset: string): Promise<PostfachKategorie>
  kategorieFaerben(mailbox: string, id: string, preset: string): Promise<PostfachKategorie>
  kategorieEntfernen(mailbox: string, id: string): Promise<void>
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

  async ordnerAnlegen(mailbox: string, name: string, parentId: string | null) {
    const liste = (this.ordnerListe[mailbox] ??= [])
    const eltern = liste.find((o) => o.id === parentId)
    if (liste.some((o) => o.parentId === parentId && o.displayName.toLowerCase() === name.toLowerCase())) {
      throw new Error(`Es gibt schon einen Ordner «${name}».`)
    }
    liste.push({
      id: `${mailbox}::${name}-${Date.now().toString(36)}`,
      displayName: name,
      unreadItemCount: 0,
      totalItemCount: 0,
      isInbox: false,
      bearbeitbar: true,
      parentId,
      ebene: eltern ? eltern.ebene + 1 : 0,
      wellKnown: null,
    })
  }

  async ordnerUmbenennen(mailbox: string, id: string, name: string) {
    const o = (this.ordnerListe[mailbox] ?? []).find((x) => x.id === id)
    if (!o?.bearbeitbar) throw new Error('Standardordner lassen sich nicht umbenennen.')
    o.displayName = name
  }

  async ordnerLoeschen(mailbox: string, id: string) {
    const liste = this.ordnerListe[mailbox] ?? []
    const o = liste.find((x) => x.id === id)
    if (!o?.bearbeitbar) throw new Error('Standardordner lassen sich nicht löschen.')
    const papierkorb = liste.find((x) => x.wellKnown === 'deleteditems')
    // Mit allen Unterordnern unter «Gelöschte Elemente» hängen, wie Graph.
    o.parentId = papierkorb?.id ?? null
    const ebene = (x: MailFolder): number => {
      const e = liste.find((y) => y.id === x.parentId)
      return e ? ebene(e) + 1 : 0
    }
    for (const x of liste) x.ebene = ebene(x)
  }

  async nachrichten(mailbox: string, ordnerId: string, o: Listenabfrage = {}): Promise<Seite> {
    const q = o.suche?.trim().toLowerCase()
    const liste = q
      ? Object.entries(this.nachOrdner)
          .filter(([id]) => id.startsWith(`${mailbox}::`))
          .flatMap(([, l]) => l)
          .filter((n) =>
            [n.subject, n.preview, n.from?.name, n.from?.address].some((f) => f?.toLowerCase().includes(q)),
          )
      : (this.nachOrdner[ordnerId] ?? [])
    const treffer = liste
      .filter((n) => erfuelltFilter(n, o.filter ?? null))
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
    return { nachrichten: treffer.map(ohneText), weitere: false, naechste: treffer.length }
  }

  async unterhaltung(mailbox: string, conversationId: string) {
    return Object.entries(this.nachOrdner)
      .filter(([id]) => id.startsWith(`${mailbox}::`))
      .flatMap(([ordnerId, l]) => l.map((n) => ({ ...ohneText(n), folderId: ordnerId })))
      .filter((n) => fadenSchluessel(n) === conversationId)
      .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))
  }

  async kategorisieren(mailbox: string, id: string, kategorien: string[]) {
    this.finde(mailbox, id).n.categories = [...kategorien]
  }

  async nachricht(mailbox: string, id: string) {
    return structuredClone(this.finde(mailbox, id).n)
  }

  async alsGelesen(mailbox: string, id: string, gelesen: boolean) {
    this.finde(mailbox, id).n.isRead = gelesen
  }

  async verschieben(mailbox: string, id: string, zielOrdnerId: string) {
    const { ordnerId, n } = this.finde(mailbox, id)
    if (ordnerId === zielOrdnerId) return id
    this.nachOrdner[ordnerId] = this.nachOrdner[ordnerId].filter((x) => x.id !== id)
    ;(this.nachOrdner[zielOrdnerId] ??= []).push(n)
    return id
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

  // ── Entwürfe ─────────────────────────────────────────────────
  // Im Modell baut die Quelle das Zitat selbst; im Cockpit tut es Graph.

  private entwuerfe = new Map<string, EntwurfDaten & { mailbox: string }>()

  async entwurfAnlegen(mailbox: string, art: EntwurfArt, bezugId?: string) {
    const id = `e${Date.now()}${Math.random().toString(36).slice(2, 6)}`
    const leer = { id, mailbox, to: [], cc: [], subject: '', html: '', attachments: [] }
    if (art === 'new' || !bezugId) {
      this.entwuerfe.set(id, leer)
      return id
    }
    const n = this.finde(mailbox, bezugId).n
    const ich = mailbox.toLowerCase()
    const andere = (l: string[]) => l.filter((a) => a.toLowerCase() !== ich)
    this.entwuerfe.set(id, {
      ...leer,
      to: art === 'forward' ? [] : [n.from?.address ?? '', ...(art === 'replyAll' ? andere(n.toRecipients) : [])].filter(Boolean),
      cc: art === 'replyAll' ? andere(n.ccRecipients) : [],
      subject: betreffMitPraefix(n.subject, art === 'forward' ? 'weiterleitung' : 'antwort'),
      html: `<p><br></p><hr style="border:none;border-top:1px solid #e1e1e1">
<p style="margin:0"><b>Von:</b> ${n.from?.name ?? ''} &lt;${n.from?.address ?? ''}&gt;<br>
<b>Gesendet:</b> ${langzeit(new Date(n.receivedAt))}<br>
<b>An:</b> ${n.toRecipients.join('; ')}<br>
${n.ccRecipients.length ? `<b>Cc:</b> ${n.ccRecipients.join('; ')}<br>` : ''}<b>Betreff:</b> ${n.subject}</p><br>${n.html}`,
      attachments: art === 'forward' ? n.attachments.map(({ id, name, size }) => ({ id, name, size })) : [],
    })
    return id
  }

  private holeEntwurf(id: string) {
    const e = this.entwuerfe.get(id)
    if (!e) throw new Error('Entwurf nicht gefunden')
    return e
  }

  async entwurf(_mailbox: string, id: string): Promise<EntwurfDaten> {
    const { mailbox: _m, ...e } = this.holeEntwurf(id)
    return structuredClone(e)
  }

  async entwurfSpeichern(_mailbox: string, id: string, inhalt: EntwurfInhalt) {
    Object.assign(this.holeEntwurf(id), inhalt)
  }

  async entwurfVerwerfen(_mailbox: string, id: string) {
    this.entwuerfe.delete(id)
  }

  async entwurfSenden(mailbox: string, id: string) {
    const e = this.holeEntwurf(id)
    this.entwuerfe.delete(id)
    const gesendet = ordnerKennung(mailbox, 'sentitems')
    const box = BEISPIEL_POSTFAECHER.find((b) => b.address === mailbox)
    const text = e.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    ;(this.nachOrdner[gesendet] ??= []).push({
      id: `s${Date.now()}`,
      subject: e.subject || '(kein Betreff)',
      from: { name: box?.name ?? mailbox, address: mailbox },
      toRecipients: e.to,
      ccRecipients: e.cc,
      receivedAt: new Date().toISOString(),
      isRead: true,
      hasAttachments: e.attachments.length > 0,
      preview: text.slice(0, 140),
      importance: 'normal',
      flag: 'notFlagged',
      categories: [],
      html: e.html,
      css: '',
      blockedImages: 0,
      attachments: e.attachments.map((a) => ({ ...a, contentType: 'application/octet-stream' })),
      webLink: null,
    })
  }

  async anlagenAnfuegen(): Promise<string[]> {
    throw new Error('Datei anfügen geht nur im Desktopprogramm.')
  }

  async anlageEntfernen(_mailbox: string, entwurfId: string, anlageId: string) {
    const e = this.holeEntwurf(entwurfId)
    e.attachments = e.attachments.filter((a) => a.id !== anlageId)
  }

  async anlageOeffnen(_mailbox: string, _nachrichtId: string, a: Anlage): Promise<void> {
    throw new Error(`«${a.name}» ist eine Beispielanlage ohne Inhalt.`)
  }

  // ── Postfacheinstellungen im Speicher ────────────────────────

  private abwesend = new Map<string, Abwesenheit>()
  private regelnJe = new Map<string, Regel[]>()
  private kategorienJe = new Map<string, PostfachKategorie[]>()

  async abwesenheit(mailbox: string): Promise<Abwesenheit> {
    return structuredClone(
      this.abwesend.get(mailbox) ?? { status: 'disabled', extern: 'none', textIntern: '', textExtern: '', beginn: null, ende: null },
    )
  }

  async abwesenheitSetzen(mailbox: string, a: Abwesenheit) {
    this.abwesend.set(mailbox, structuredClone(a))
    return this.abwesenheit(mailbox)
  }

  async regeln(mailbox: string) {
    return structuredClone(this.regelnJe.get(mailbox) ?? [])
  }

  async regelAnlegen(mailbox: string, r: RegelEingabe) {
    const l = this.regelnJe.get(mailbox) ?? []
    const neu: Regel = { ...structuredClone(r), id: `r${Date.now()}`, reihenfolge: l.length + 1, bearbeitbar: true, fehler: false }
    this.regelnJe.set(mailbox, [...l, neu])
    return structuredClone(neu)
  }

  async regelAendern(mailbox: string, id: string, r: RegelEingabe | { aktiv: boolean }) {
    const l = this.regelnJe.get(mailbox) ?? []
    const alt = l.find((x) => x.id === id)
    if (!alt) throw new Error('Regel nicht gefunden')
    Object.assign(alt, structuredClone(r))
    return structuredClone(alt)
  }

  async regelLoeschen(mailbox: string, id: string) {
    this.regelnJe.set(mailbox, (this.regelnJe.get(mailbox) ?? []).filter((x) => x.id !== id))
  }

  private liste(mailbox: string) {
    let l = this.kategorienJe.get(mailbox)
    if (!l) {
      l = STANDARDKATEGORIEN.map((k, i) => {
        const preset = presetFuer(k.farbe)
        return { id: `k${i}`, name: k.name, preset, farbe: PRESETS[preset] }
      })
      this.kategorienJe.set(mailbox, l)
    }
    return l
  }

  async kategorienliste(mailbox: string) {
    return structuredClone(this.liste(mailbox))
  }

  async kategorieAnlegen(mailbox: string, name: string, preset: string) {
    if (this.liste(mailbox).some((k) => k.name.toLowerCase() === name.toLowerCase())) throw new Error('Diese Kategorie gibt es schon.')
    const k = { id: `k${Date.now()}`, name, preset, farbe: PRESETS[preset] ?? '#767676' }
    this.liste(mailbox).push(k)
    return { ...k }
  }

  async kategorieFaerben(mailbox: string, id: string, preset: string) {
    const k = this.liste(mailbox).find((x) => x.id === id)
    if (!k) throw new Error('Kategorie nicht gefunden')
    Object.assign(k, { preset, farbe: PRESETS[preset] ?? '#767676' })
    return { ...k }
  }

  async kategorieEntfernen(mailbox: string, id: string) {
    this.kategorienJe.set(mailbox, this.liste(mailbox).filter((k) => k.id !== id))
  }
}

function ohneText({ html: _h, css: _c, ccRecipients: _cc, blockedImages: _b, attachments: _a, webLink: _w, ...rest }: MessageDetail): MessageSummary {
  return rest
}
