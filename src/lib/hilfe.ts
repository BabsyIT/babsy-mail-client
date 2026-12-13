import type { MessageDetail } from '../data/types.ts'

/** Die Anleitung liegt im README des Repos — öffentlich und immer aktuell. */
export const HILFE_ADRESSE = 'https://github.com/BabsyIT/babsy-mail-client#readme'

/** Grob das System aus dem User-Agent — mehr braucht eine Fehlermeldung nicht. */
export function systemName(userAgent: string) {
  if (/Windows/i.test(userAgent)) return 'Windows'
  if (/Mac OS X|Macintosh/i.test(userAgent)) return 'macOS'
  if (/Linux/i.test(userAgent)) return 'Linux'
  return 'unbekannt'
}

/**
 * Ein neues Issue mit Version und System schon ausgefüllt. Absichtlich ohne
 * Konto oder Postfach: Das Repo ist öffentlich.
 */
export function feedbackAdresse(version: string, userAgent: string) {
  const text = [
    '**Was ist passiert, oder was wünschen Sie sich?**',
    '',
    '',
    '**Wie lässt es sich nachstellen?**',
    '',
    '',
    '---',
    `Babsy Mail ${version}, ${systemName(userAgent)}`,
  ].join('\n')
  const q = new URLSearchParams({ title: '', body: text })
  return `https://github.com/BabsyIT/babsy-mail-client/issues/new?${q}`
}

/** HTML in Text, ohne Skripte auszuführen: `DOMParser` lädt und startet nichts. */
function htmlZuText(html: string) {
  const d = new DOMParser().parseFromString(html, 'text/html')
  d.querySelectorAll('script, style, head, title').forEach((x) => x.remove())
  // Blöcke als Satzende, sonst liest die Stimme Absätze in einem Zug.
  d.querySelectorAll('p, div, br, li, tr, h1, h2, h3, h4').forEach((x) => x.after(d.createTextNode('\n')))
  return d.body?.textContent ?? ''
}

/** Was «Laut vorlesen» spricht: wie Outlook erst Absender und Betreff, dann den Text. */
export function vorlesetext(n: Pick<MessageDetail, 'from' | 'subject' | 'html'>, ausHtml = htmlZuText) {
  const kopf = [n.from ? `Von ${n.from.name || n.from.address}.` : '', n.subject ? `Betreff: ${n.subject}.` : ''].filter(Boolean).join(' ')
  const text = ausHtml(n.html ?? '')
    .split('\n')
    .map((z) => z.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
  return [kopf, text].filter(Boolean).join('\n')
}
