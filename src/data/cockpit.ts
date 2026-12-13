import { erfuelltFilter } from '../lib/mailansicht.ts'
import { aufruf } from '../lib/tauri.ts'
import type { EntwurfArt, EntwurfDaten, EntwurfInhalt, Listenabfrage, MailQuelle, Seite } from './quelle.ts'
import type { Anlage, Kennzeichnung, Mailbox, MailFolder, MessageDetail, MessageSummary } from './types.ts'
import type { Abwesenheit, PostfachKategorie, Regel, RegelEingabe } from '../lib/postfachEinstellungen.ts'

/** Sitzung abgelaufen oder im Cockpit gelöscht — die Oberfläche zeigt die Anmeldung. */
export class Abgemeldet extends Error {
  constructor() {
    super('Ihre Anmeldung ist abgelaufen. Bitte melden Sie sich neu an.')
  }
}

/** Keine Verbindung zum Cockpit, und nichts Passendes in der Offline-Ablage. */
export class Offline extends Error {
  constructor() {
    super('Keine Verbindung zum Cockpit. Was Sie schon einmal geöffnet haben, bleibt lesbar; Gesendetes wartet im Postausgang.')
  }
}

interface Antwort {
  status: number
  daten: unknown
  /** Aus der Offline-Ablage: wann das Cockpit so geantwortet hat. */
  offline?: string
}

/**
 * Meldet der Oberfläche, ob das Cockpit gerade antwortet: `null` heisst
 * verbunden, sonst der Stand der gezeigten Daten (oder `''`, wenn keiner).
 */
export type Verbindungsmelder = (offline: string | null) => void

/** Die Daten aus dem Cockpit: `/api/mailbox-client`, über Rust (siehe `src-tauri/src/cockpit.rs`). */
export class CockpitQuelle implements MailQuelle {
  constructor(
    private beiAbmeldung: () => void,
    private beiVerbindung: Verbindungsmelder = () => {},
  ) {}

  /** Auch für den Kalender (`CockpitKalender`), der dieselbe Sitzung und Fehlerbehandlung braucht. */
  async anfrage<T>(methode: string, pfad: string, abfrage: Record<string, string | number | boolean | undefined> = {}, rumpf?: unknown): Promise<T> {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(abfrage)) if (v !== undefined && v !== '') q.set(k, String(v))
    const voll = `/api/mailbox-client${pfad}${q.size ? `?${q}` : ''}`
    let a: Antwort
    try {
      a = await aufruf<Antwort>('cockpit', { anfrage: { methode, pfad: voll, rumpf } })
    } catch (e) {
      if (String(e) === 'abgemeldet') {
        this.beiAbmeldung()
        throw new Abgemeldet()
      }
      if (String(e) === 'offline') {
        this.beiVerbindung('')
        throw new Offline()
      }
      throw new Error(String(e))
    }
    this.beiVerbindung(a.offline ?? null)
    if (a.status === 401) {
      this.beiAbmeldung()
      throw new Abgemeldet()
    }
    if (a.status >= 400) {
      const fehler = (a.daten as { error?: string } | null)?.error
      if (fehler === 'testsystem_gesperrt') throw new Error('Das Testsystem ist für Sie nicht freigegeben.')
      // Verschieben und Kennzeichnen kamen im Cockpit später dazu (PR #530),
      // Unterhaltungen und Kategorien mit PR #532.
      if (a.status === 404) throw new Error('Das Cockpit kennt diese Funktion noch nicht — es braucht eine neuere Fassung.')
      throw new Error(fehler ?? `Das Cockpit antwortete mit ${a.status}.`)
    }
    return a.daten as T
  }

  postfaecher() {
    return this.anfrage<Mailbox[]>('GET', '/mailboxes')
  }

  async ordner(mailbox: string) {
    const l = await this.anfrage<MailFolder[]>('GET', '/folders', { mailbox })
    // Ältere Cockpits liefern `wellKnown` noch nicht; dann wenigstens den Posteingang erkennen.
    return l.map((o) => ({ ...o, wellKnown: o.wellKnown ?? (o.isInbox ? 'inbox' : null) }))
  }

  async nachrichten(mailbox: string, ordnerId: string, o: Listenabfrage = {}): Promise<Seite> {
    const r = await this.anfrage<{ messages: Seite['nachrichten']; hasMore: boolean; nextSkip?: number }>('GET', '/messages', {
      mailbox,
      // Gesucht wird wie in Outlook im ganzen Postfach, nicht nur im Ordner.
      folderId: o.suche ? undefined : ordnerId,
      search: o.suche,
      skip: o.skip,
      top: o.top,
      filter: o.filter ?? undefined,
    })
    // Cockpits vor PR #532 kennen weder Filter noch nextSkip. Dann filtern
    // wir die Seite hier, damit «Ungelesen» nicht stillschweigend alles zeigt.
    const alt = r.nextSkip === undefined
    return {
      nachrichten: alt && o.filter ? r.messages.filter((n) => erfuelltFilter(n, o.filter!)) : r.messages,
      weitere: r.hasMore,
      naechste: r.nextSkip ?? (o.skip ?? 0) + r.messages.length,
    }
  }

  unterhaltung(mailbox: string, conversationId: string) {
    return this.anfrage<MessageSummary[]>('GET', `/conversations/${encodeURIComponent(conversationId)}`, { mailbox })
  }

  async kategorisieren(mailbox: string, id: string, kategorien: string[]) {
    await this.anfrage('POST', `/messages/${encodeURIComponent(id)}/categories`, {}, { mailbox, categories: kategorien })
  }

  nachricht(mailbox: string, id: string, o: { bilder?: boolean } = {}) {
    return this.anfrage<MessageDetail>('GET', `/messages/${encodeURIComponent(id)}`, { mailbox, images: o.bilder || undefined })
  }

  async alsGelesen(mailbox: string, id: string, gelesen: boolean) {
    await this.anfrage('POST', `/messages/${encodeURIComponent(id)}/read`, {}, { mailbox, isRead: gelesen })
  }

  async loeschen(mailbox: string, id: string) {
    await this.anfrage('POST', `/messages/${encodeURIComponent(id)}/delete`, {}, { mailbox })
  }

  async verschieben(mailbox: string, id: string, zielOrdnerId: string) {
    // Graph vergibt beim Verschieben eine neue Kennung — für «Rückgängig» brauchen wir sie.
    const r = await this.anfrage<{ id: string }>('POST', `/messages/${encodeURIComponent(id)}/move`, {}, { mailbox, zielId: zielOrdnerId })
    return r.id
  }

  async ordnerAnlegen(mailbox: string, name: string, parentId: string | null) {
    await this.anfrage('POST', '/folders', { mailbox }, { mailbox, name, parentId })
  }

  async ordnerUmbenennen(mailbox: string, id: string, name: string) {
    await this.anfrage('PATCH', `/folders/${encodeURIComponent(id)}`, { mailbox }, { mailbox, name })
  }

  async ordnerLoeschen(mailbox: string, id: string) {
    await this.anfrage('DELETE', `/folders/${encodeURIComponent(id)}`, { mailbox })
  }

  async kennzeichnen(mailbox: string, id: string, flag: Kennzeichnung) {
    await this.anfrage('POST', `/messages/${encodeURIComponent(id)}/flag`, {}, { mailbox, flagStatus: flag })
  }

  async entwurfAnlegen(mailbox: string, art: EntwurfArt, bezugId?: string) {
    const r = await this.anfrage<{ id: string }>('POST', '/drafts', {}, { mailbox, kind: art, messageId: bezugId })
    return r.id
  }

  entwurf(mailbox: string, id: string) {
    return this.anfrage<EntwurfDaten>('GET', `/drafts/${encodeURIComponent(id)}`, { mailbox })
  }

  async entwurfSpeichern(mailbox: string, id: string, inhalt: EntwurfInhalt) {
    await this.anfrage('PUT', `/drafts/${encodeURIComponent(id)}`, { mailbox }, { mailbox, ...inhalt })
  }

  async entwurfSenden(mailbox: string, id: string) {
    await this.anfrage('POST', `/drafts/${encodeURIComponent(id)}/send`, { mailbox }, { mailbox })
  }

  async entwurfVerwerfen(mailbox: string, id: string) {
    await this.anfrage('DELETE', `/drafts/${encodeURIComponent(id)}`, { mailbox })
  }

  anlagenAnfuegen(mailbox: string, entwurfId: string) {
    return this.rust<string[]>('anlagen_anfuegen', { mailbox, entwurfId })
  }

  async anlageEntfernen(mailbox: string, entwurfId: string, anlageId: string) {
    await this.anfrage('DELETE', `/drafts/${encodeURIComponent(entwurfId)}/attachments/${encodeURIComponent(anlageId)}`, { mailbox })
  }

  async anlageOeffnen(mailbox: string, nachrichtId: string, a: Anlage, speichern: boolean) {
    await this.rust(speichern ? 'anlage_speichern' : 'anlage_oeffnen', {
      mailbox,
      nachrichtId,
      anlageId: a.id,
      name: a.name,
    })
  }

  // ── Postfacheinstellungen (Cockpit-PR #533) ──────────────────

  abwesenheit(mailbox: string) {
    return this.anfrage<Abwesenheit>('GET', '/automatic-replies', { mailbox })
  }

  abwesenheitSetzen(mailbox: string, a: Abwesenheit) {
    return this.anfrage<Abwesenheit>('PUT', '/automatic-replies', { mailbox }, { mailbox, ...a })
  }

  regeln(mailbox: string) {
    return this.anfrage<Regel[]>('GET', '/rules', { mailbox })
  }

  regelAnlegen(mailbox: string, r: RegelEingabe) {
    return this.anfrage<Regel>('POST', '/rules', {}, { mailbox, ...r })
  }

  regelAendern(mailbox: string, id: string, r: RegelEingabe | { aktiv: boolean }) {
    return this.anfrage<Regel>('PATCH', `/rules/${encodeURIComponent(id)}`, { mailbox }, { mailbox, ...r })
  }

  async regelLoeschen(mailbox: string, id: string) {
    await this.anfrage('DELETE', `/rules/${encodeURIComponent(id)}`, { mailbox })
  }

  kategorienliste(mailbox: string) {
    return this.anfrage<PostfachKategorie[]>('GET', '/categories', { mailbox })
  }

  kategorieAnlegen(mailbox: string, name: string, preset: string) {
    return this.anfrage<PostfachKategorie>('POST', '/categories', {}, { mailbox, name, preset })
  }

  kategorieFaerben(mailbox: string, id: string, preset: string) {
    return this.anfrage<PostfachKategorie>('PATCH', `/categories/${encodeURIComponent(id)}`, { mailbox }, { mailbox, preset })
  }

  async kategorieEntfernen(mailbox: string, id: string) {
    await this.anfrage('DELETE', `/categories/${encodeURIComponent(id)}`, { mailbox })
  }

  private async rust<T>(befehl: string, args: Record<string, unknown>): Promise<T> {
    try {
      return await aufruf<T>(befehl, args)
    } catch (e) {
      if (String(e) === 'abgemeldet') {
        this.beiAbmeldung()
        throw new Abgemeldet()
      }
      throw new Error(String(e))
    }
  }
}
