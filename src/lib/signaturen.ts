/**
 * Signaturen wie im klassischen Outlook: Sie liegen lokal, nicht im
 * Postfach — Graph gibt die Outlook-Signaturen nicht heraus. Je Postfach
 * gibt es eine Standardsignatur für neue Nachrichten und eine für Antworten
 * und Weiterleitungen.
 */
export interface Signatur {
  id: string
  name: string
  /** Eigenes HTML aus dem Signatur-Editor. */
  html: string
}

export interface Signaturen {
  liste: Signatur[]
  /** Postfach (klein geschrieben) → Signatur-ID für neue Nachrichten; '' = keine. */
  neu: Record<string, string>
  /** Dasselbe für Antworten und Weiterleitungen. */
  antwort: Record<string, string>
}

export const KEINE_SIGNATUREN: Signaturen = { liste: [], neu: {}, antwort: {} }

/** Markiert den eingefügten Block, damit «Von» wechseln ihn austauschen kann. */
export const SIGNATUR_ATTRIBUT = 'data-babsy-signatur'

export function signaturFuer(s: Signaturen, mailbox: string, art: 'new' | 'reply' | 'replyAll' | 'forward') {
  const id = (art === 'new' ? s.neu : s.antwort)[mailbox.toLowerCase()]
  return (id && s.liste.find((x) => x.id === id)) || null
}

/** Der Block, der in den Text kommt: eine Leerzeile davor zum Schreiben. */
export function signaturBlock(sig: Signatur) {
  return `<div ${SIGNATUR_ATTRIBUT}="1">${sig.html}</div>`
}

/** Wo bei Antworten das Zitat beginnt — so baut Graph (und Outlook) es auf. */
const ZITATBEGINN = /<hr[\s>/]|id=["']?divRplyFwdMsg|id=["']?appendonsend|<div[^>]*class=["']?(gmail_quote|OutlookMessageHeader)/i

/**
 * Hat schon jemand über dem Zitat geschrieben? Nur in einen unberührten
 * Entwurf kommt die Signatur von selbst — ein wieder geöffneter Entwurf hat
 * sie schon (oder sie wurde absichtlich entfernt).
 */
export function istUnberuehrt(html: string) {
  const koerper = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html
  const m = ZITATBEGINN.exec(koerper)
  // Ab dem Tag schneiden, in dem der Treffer steht, nicht mitten darin.
  const oben = m ? koerper.slice(0, koerper.lastIndexOf('<', m.index)) : koerper
  const text = oben
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&#160;| /g, '')
    .trim()
  return text === '' && !oben.includes(SIGNATUR_ATTRIBUT) && !/<img/i.test(oben)
}

export function signaturFehler(s: Signatur, liste: Signatur[]) {
  if (!s.name.trim()) return 'Geben Sie einen Namen ein.'
  if (liste.some((x) => x.id !== s.id && x.name.trim().toLowerCase() === s.name.trim().toLowerCase())) return `Es gibt schon eine Signatur «${s.name.trim()}».`
  return null
}

/** Löscht eine Signatur und auch ihre Zuordnung als Standard. */
export function ohneSignatur(s: Signaturen, id: string): Signaturen {
  const raus = (r: Record<string, string>) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== id))
  return { liste: s.liste.filter((x) => x.id !== id), neu: raus(s.neu), antwort: raus(s.antwort) }
}
