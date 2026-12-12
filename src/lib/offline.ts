import type { EntwurfArt, EntwurfDaten, EntwurfInhalt } from '../data/quelle.ts'
import type { Mailbox, MessageDetail, MessageSummary } from '../data/types.ts'

// ── Offline ─────────────────────────────────────────────────────

/** «Offline – Stand 14:32» wie die Statusleiste von Outlook; von gestern mit Datum. */
export function standText(zeit: string, jetzt = new Date()) {
  const d = new Date(zeit)
  if (Number.isNaN(d.getTime())) return 'Offline'
  const uhr = d.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Zurich' })
  const tag = (x: Date) => x.toLocaleDateString('de-CH', { timeZone: 'Europe/Zurich' })
  return tag(d) === tag(jetzt)
    ? `Offline – Stand ${uhr}`
    : `Offline – Stand ${d.toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Zurich' })} ${uhr}`
}

// ── Postausgang ─────────────────────────────────────────────────

/**
 * Ohne Verbindung entsteht ein Entwurf nur hier: Er hat noch keine Kennung im
 * Postfach, sondern eine lokale. Beim Senden aus dem Postausgang legt das
 * Hauptfenster ihn dann richtig an.
 */
export const lokaleId = () => `lokal:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
export const istLokal = (id: string) => id.startsWith('lokal:')

export interface PostausgangEintrag {
  id: string
  mailbox: string
  art: EntwurfArt
  /** Worauf geantwortet oder was weitergeleitet wird. */
  bezugId?: string
  /** Der Entwurf im Postfach, falls es schon einen gibt (online angefangen). */
  entwurfId?: string
  inhalt: EntwurfInhalt
  /** Wann «Senden» gedrückt wurde. */
  zeit: string
  /** Was beim letzten Versuch schiefging — nur bei Fehlern ausser «offline». */
  fehler?: string
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function koerper(html: string) {
  const m = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html)
  return m ? m[1] : html
}

const praefix = (art: EntwurfArt) => (art === 'forward' ? 'WG: ' : 'AW: ')

/** Betreff mit «AW:» oder «WG:», ohne die Vorsilbe zu verdoppeln. */
export function betreffFuer(art: EntwurfArt, betreff: string) {
  if (art === 'new') return betreff
  const p = praefix(art)
  return betreff.toUpperCase().startsWith(p.toUpperCase()) ? betreff : p + betreff
}

/**
 * Antwort oder Weiterleitung ohne Verbindung. Graph baut das Zitat sonst
 * selbst; hier bauen wir es aus der gemerkten Nachricht, im selben Aufbau wie
 * Outlook (Trennlinie, Von/Gesendet/An/Betreff, dann der Text).
 */
export function lokalerEntwurf(id: string, art: EntwurfArt, n: MessageDetail | null, ich: string): EntwurfDaten {
  if (art === 'new' || !n) return { id, to: [], cc: [], subject: '', html: '', attachments: [] }
  const eigene = ich.toLowerCase()
  const absender = n.from?.address ?? ''
  const andere = (l: string[]) => l.filter((a) => a.toLowerCase() !== eigene && a.toLowerCase() !== absender.toLowerCase())
  const to = art === 'forward' ? [] : art === 'replyAll' ? [absender, ...andere(n.toRecipients)].filter(Boolean) : [absender].filter(Boolean)
  const cc = art === 'replyAll' ? andere(n.ccRecipients) : []
  const gesendet = new Date(n.receivedAt).toLocaleString('de-CH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Zurich',
  })
  const von = n.from ? `${esc(n.from.name)} &lt;${esc(n.from.address)}&gt;` : ''
  const kopf = [
    `<b>Von:</b> ${von}`,
    `<b>Gesendet:</b> ${esc(gesendet)}`,
    `<b>An:</b> ${esc(n.toRecipients.join('; '))}`,
    n.ccRecipients.length ? `<b>Cc:</b> ${esc(n.ccRecipients.join('; '))}` : '',
    `<b>Betreff:</b> ${esc(n.subject)}`,
  ]
    .filter(Boolean)
    .join('<br>')
  const html =
    '<p><br></p><hr style="border:none;border-top:1px solid #e1e1e1">' +
    `<p style="font-size:11pt">${kopf}</p><p><br></p>${koerper(n.html)}`
  return { id, to, cc, subject: betreffFuer(art, n.subject), html, attachments: [] }
}

/** Zeile im Postausgang: «An: … – Betreff». */
export function postausgangZeile(e: PostausgangEintrag) {
  return `${e.inhalt.to.join('; ') || '(ohne Empfänger)'} – ${e.inhalt.subject || '(kein Betreff)'}`
}

// ── Desktop-Hinweise ────────────────────────────────────────────

/** Ein Postfach meldet neue Mail: das eigene von Anfang an, geteilte erst, wenn eingeschaltet. */
export function hinweisAn(b: Pick<Mailbox, 'address' | 'eigenes'>, einstellung: Record<string, boolean>) {
  return einstellung[b.address.toLowerCase()] ?? b.eigenes
}

/**
 * Was seit dem letzten Blick neu und ungelesen ist, älteste zuerst. Ohne
 * früheren Blick (erster Start, neues Postfach) gilt nichts als neu — sonst
 * meldete das Programm beim Start den halben Posteingang.
 */
export function neueNachrichten(liste: MessageSummary[], seit: string | undefined) {
  if (!seit) return []
  return liste.filter((n) => !n.isRead && n.receivedAt > seit).sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))
}

/** Der jüngste Eingang der Liste — Merkpunkt für den nächsten Blick. */
export function juengster(liste: MessageSummary[], bisher: string | undefined) {
  return liste.reduce<string | undefined>((m, n) => (!m || n.receivedAt > m ? n.receivedAt : m), bisher)
}

/**
 * Text des Desktop-Hinweises. Einzeln wie Outlook (Absender, Betreff, Anfang
 * des Texts); mehr als drei auf einmal fasst er zusammen, statt den
 * Bildschirm zu fluten.
 *
 * Mit `ohneInhalt` (Grundeinstellung) nur «Neue Nachricht»: Benachrichtigungen
 * erscheinen auch auf dem Sperrbildschirm und im Mitteilungscenter, wo jeder
 * am Gerät sie lesen kann — Absender und Betreff gehören nicht dorthin.
 */
export function hinweisTexte(neue: MessageSummary[], box: Pick<Mailbox, 'name' | 'eigenes'>, ohneInhalt = false) {
  if (ohneInhalt) {
    if (neue.length === 0) return []
    return [{ titel: neue.length === 1 ? 'Neue Nachricht' : `${neue.length} neue Nachrichten`, text: '' }]
  }
  const wo = box.eigenes ? '' : ` · ${box.name}`
  if (neue.length > 3) return [{ titel: `${neue.length} neue Nachrichten${wo}`, text: neue.slice(-3).map((n) => n.from?.name ?? n.subject).join(', ') + ' …' }]
  return neue.map((n) => ({
    titel: `${n.from?.name || n.from?.address || 'Unbekannt'}${wo}`,
    text: [n.subject || '(kein Betreff)', n.preview.slice(0, 120)].filter(Boolean).join('\n'),
  }))
}
