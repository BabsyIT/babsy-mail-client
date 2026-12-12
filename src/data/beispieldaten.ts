import type { Mailbox, MailFolder, MessageDetail, WellKnownFolder } from './types'

/**
 * Beispieldaten für das anklickbare Modell. Erfunden, aber so, wie es im
 * Verein vorkommt — damit man beim Ansehen beurteilen kann, ob Spalten,
 * Abstände und Gruppen bei echten Betreffzeilen tragen.
 *
 * Die Zeitpunkte hängen am Aufrufzeitpunkt, sonst stünde nach einer Woche
 * alles unter «Älter» und die Gruppierung liesse sich nicht mehr beurteilen.
 */

export const BEISPIEL_POSTFAECHER: Mailbox[] = [
  { address: 'max.muster@babsy.ch', name: 'Max Muster', canSendAs: true, eigenes: true },
  { address: 'administration@babsy.ch', name: 'Administration', canSendAs: true, eigenes: false },
  { address: 'finanzen@babsy.ch', name: 'Finanzen', canSendAs: true, eigenes: false },
  { address: 'hr@babsy.ch', name: 'HR', canSendAs: false, eigenes: false },
  { address: 'it@babsy.ch', name: 'IT', canSendAs: true, eigenes: false },
]

const STANDARDORDNER: { wk: WellKnownFolder; name: string }[] = [
  { wk: 'inbox', name: 'Posteingang' },
  { wk: 'drafts', name: 'Entwürfe' },
  { wk: 'sentitems', name: 'Gesendete Elemente' },
  { wk: 'deleteditems', name: 'Gelöschte Elemente' },
  { wk: 'archive', name: 'Archiv' },
  { wk: 'junkemail', name: 'Junk-E-Mail' },
  { wk: 'outbox', name: 'Postausgang' },
]

export function ordnerKennung(mailbox: string, name: string): string {
  return `${mailbox}::${name}`
}

function standardordner(mailbox: string): MailFolder[] {
  return STANDARDORDNER.map(({ wk, name }) => ({
    id: ordnerKennung(mailbox, wk),
    displayName: name,
    unreadItemCount: 0,
    totalItemCount: 0,
    isInbox: wk === 'inbox',
    bearbeitbar: false,
    parentId: null,
    ebene: 0,
    wellKnown: wk,
  }))
}

function eigenerOrdner(mailbox: string, name: string, parent: string | null = null): MailFolder {
  return {
    id: ordnerKennung(mailbox, name),
    displayName: name,
    unreadItemCount: 0,
    totalItemCount: 0,
    isInbox: false,
    bearbeitbar: true,
    parentId: parent ? ordnerKennung(mailbox, parent) : null,
    ebene: parent ? 1 : 0,
  }
}

export function beispielOrdner(): Record<string, MailFolder[]> {
  const m = 'max.muster@babsy.ch'
  const a = 'administration@babsy.ch'
  const f = 'finanzen@babsy.ch'
  return {
    [m]: [
      ...standardordner(m),
      eigenerOrdner(m, 'Vorstand'),
      eigenerOrdner(m, 'Protokolle', 'Vorstand'),
      eigenerOrdner(m, 'Projekte'),
    ],
    [a]: [...standardordner(a), eigenerOrdner(a, 'Betreuungsanfragen'), eigenerOrdner(a, 'Erledigt')],
    [f]: [...standardordner(f), eigenerOrdner(f, 'Kreditoren'), eigenerOrdner(f, 'Spenden')],
    'hr@babsy.ch': standardordner('hr@babsy.ch'),
    'it@babsy.ch': [...standardordner('it@babsy.ch'), eigenerOrdner('it@babsy.ch', 'Meldungen')],
  }
}

interface Vorlage {
  mailbox: string
  ordner: string
  vorStunden: number
  von: [string, string]
  an?: string[]
  cc?: string[]
  betreff: string
  text: string[]
  gelesen?: boolean
  wichtig?: boolean
  flag?: 'flagged' | 'complete'
  kategorien?: string[]
  anlagen?: [string, number, string][]
  /** Besprechungsanfrage — der Lesebereich zeigt Zusagen/Ablehnen. */
  einladung?: boolean
}

const VORLAGEN: Vorlage[] = [
  {
    mailbox: 'max.muster@babsy.ch', ordner: 'inbox', vorStunden: 0.2,
    von: ['Anna Keller', 'anna.keller@babsy.ch'],
    betreff: 'Budget 2027 besprechen',
    text: ['Hoi Max', 'Lass uns das Budget 2027 vor der Vorstandssitzung kurz durchgehen.', 'Anna'],
    einladung: true,
  },
  {
    mailbox: 'max.muster@babsy.ch', ordner: 'inbox', vorStunden: 0.4,
    von: ['Andrea Keller', 'andrea.keller@babsy.ch'],
    betreff: 'Traktanden Vorstandssitzung vom Donnerstag',
    text: [
      'Hoi Max',
      'Anbei die Traktandenliste für Donnerstag. Kannst du bei Punkt 4 (Budget 2027) kurz den Stand der Spendenkampagne zeigen? Zehn Minuten reichen.',
      'Wir treffen uns wie immer um 19 Uhr im Vereinslokal in Kaiseraugst.',
      'Liebe Grüsse<br>Andrea',
    ],
    kategorien: ['Vorstand'], anlagen: [['Traktanden_VS_Dezember.pdf', 184_320, 'application/pdf']],
  },
  {
    mailbox: 'max.muster@babsy.ch', ordner: 'inbox', vorStunden: 1.5,
    von: ['Management Cockpit', 'noreply@babsy.ch'],
    betreff: 'Spesenantrag von Lea Brunner wartet auf Bewilligung',
    text: [
      'Guten Tag',
      'Lea Brunner hat einen Spesenantrag über CHF 48.60 (Fahrkosten Elternabend Rheinfelden) eingereicht.',
      'Bitte im Cockpit unter <b>Entscheiden → Spesen</b> bewilligen oder ablehnen.',
    ],
    wichtig: true,
  },
  {
    mailbox: 'max.muster@babsy.ch', ordner: 'inbox', vorStunden: 3,
    von: ['Daniel Frei', 'daniel.frei@babsy.ch'], cc: ['andrea.keller@babsy.ch'],
    betreff: 'AW: Babysitter-Kurs im Januar – Raum reserviert',
    text: [
      'Hallo zusammen',
      'Der Raum im Gemeindezentrum ist für den 17. und 24. Januar reserviert, jeweils 9 bis 16 Uhr. Das Rote Kreuz schickt uns die Kursunterlagen bis Ende Dezember.',
      'Gruss Daniel',
    ],
    gelesen: true, flag: 'flagged',
  },
  {
    mailbox: 'max.muster@babsy.ch', ordner: 'inbox', vorStunden: 26,
    von: ['Sandra Meier', 'sandra.meier@example.ch'],
    betreff: 'Dankeschön für die schnelle Vermittlung',
    text: [
      'Liebes Babsy-Team',
      'Wir wollten uns ganz herzlich bedanken. Nina war super mit unseren zwei Kleinen und wir buchen sie bestimmt wieder.',
      'Herzliche Grüsse<br>Familie Meier',
    ],
    gelesen: true,
  },
  {
    mailbox: 'max.muster@babsy.ch', ordner: 'inbox', vorStunden: 30,
    von: ['GitHub', 'notifications@github.com'],
    betreff: '[BabsyIT/Managment-Cockpit] PR #512: Spendenbescheinigungen als PDF/A',
    text: ['Ein neuer Pull Request wartet auf Ihre Prüfung.'],
    gelesen: true,
  },
  {
    mailbox: 'max.muster@babsy.ch', ordner: 'inbox', vorStunden: 75,
    von: ['Gemeinde Kaiseraugst', 'gemeindekanzlei@example.ch'],
    betreff: 'Beitragsgesuch 2027 – Eingangsbestätigung',
    text: ['Sehr geehrte Damen und Herren', 'Wir bestätigen den Eingang Ihres Beitragsgesuchs. Der Gemeinderat entscheidet im Februar.', 'Freundliche Grüsse<br>Gemeindekanzlei'],
    gelesen: true, kategorien: ['Finanzen'],
  },
  {
    mailbox: 'max.muster@babsy.ch', ordner: 'inbox', vorStunden: 170,
    von: ['Pro Juventute', 'info@example.org'],
    betreff: 'Newsletter Dezember: Familien im Winter unterstützen',
    text: ['Liebe Leserinnen und Leser', 'In dieser Ausgabe: Tipps für die Feiertage, neue Elternbriefe und unser Weiterbildungsprogramm.'],
    gelesen: true,
  },
  // Der Anfang des Strangs zum Babysitter-Kurs: Frage und erste Antwort.
  // Zusammen mit der Antwort oben zeigt die Unterhaltungsansicht drei
  // Nachrichten aus zwei Ordnern.
  {
    mailbox: 'max.muster@babsy.ch', ordner: 'sentitems', vorStunden: 52,
    von: ['Max Muster', 'max.muster@babsy.ch'], an: ['daniel.frei@babsy.ch'], cc: ['andrea.keller@babsy.ch'],
    betreff: 'Babysitter-Kurs im Januar – Raum reserviert',
    text: ['Hoi Daniel', 'Konntest du den Raum im Gemeindezentrum schon reservieren? Das Rote Kreuz fragt nach den Daten.', 'Max'],
    gelesen: true,
  },
  {
    mailbox: 'max.muster@babsy.ch', ordner: 'inbox', vorStunden: 47,
    von: ['Andrea Keller', 'andrea.keller@babsy.ch'], an: ['max.muster@babsy.ch', 'daniel.frei@babsy.ch'],
    betreff: 'AW: Babysitter-Kurs im Januar – Raum reserviert',
    text: ['Hoi zusammen', 'Der 17. und 24. Januar würden mir passen. Daniel, kannst du das so anfragen?', 'Andrea'],
    gelesen: true,
  },
  {
    mailbox: 'max.muster@babsy.ch', ordner: 'sentitems', vorStunden: 4,
    von: ['Max Muster', 'max.muster@babsy.ch'], an: ['andrea.keller@babsy.ch'],
    betreff: 'Budget 2027 – Entwurf',
    text: ['Hoi Andrea', 'Hier der Entwurf. Die Zahlen zur Spendenkampagne sind Stand gestern.', 'Max'],
    gelesen: true, anlagen: [['Budget_2027_Entwurf.xlsx', 52_224, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']],
  },
  {
    mailbox: 'max.muster@babsy.ch', ordner: 'Protokolle', vorStunden: 340,
    von: ['Andrea Keller', 'andrea.keller@babsy.ch'],
    betreff: 'Protokoll Vorstandssitzung November',
    text: ['Anbei das Protokoll. Rückmeldungen bitte bis Ende Woche.'],
    gelesen: true, anlagen: [['Protokoll_VS_November.pdf', 231_424, 'application/pdf']],
  },
  {
    mailbox: 'administration@babsy.ch', ordner: 'inbox', vorStunden: 0.8,
    von: ['Laura Schmid', 'laura.schmid@example.ch'],
    betreff: 'Anfrage Babysitter für Samstagabend, 20. Dezember',
    text: [
      'Guten Tag',
      'Wir suchen für Samstag, 20. Dezember, von 18 bis 23 Uhr eine Betreuung für unsere Tochter (4 Jahre) in Augst. Ist das noch möglich?',
      'Freundliche Grüsse<br>Laura Schmid',
    ],
  },
  {
    mailbox: 'administration@babsy.ch', ordner: 'inbox', vorStunden: 5,
    von: ['Marco Rossi', 'marco.rossi@example.ch'],
    betreff: 'Mitgliederbeitrag – Rechnung nicht erhalten',
    text: ['Hallo', 'Ich habe noch keine Rechnung für den Mitgliederbeitrag 2027 bekommen. Können Sie sie nochmals schicken?', 'Danke und Gruss<br>Marco Rossi'],
  },
  {
    mailbox: 'administration@babsy.ch', ordner: 'inbox', vorStunden: 28,
    von: ['Elternverein Rheinfelden', 'kontakt@example.ch'],
    betreff: 'Infostand am Weihnachtsmarkt',
    text: ['Liebes Babsy-Team', 'Hättet ihr Lust, am Weihnachtsmarkt einen kleinen Infostand zu machen? Wir hätten noch einen Platz frei.'],
    gelesen: true, flag: 'flagged',
  },
  {
    mailbox: 'finanzen@babsy.ch', ordner: 'inbox', vorStunden: 2,
    von: ['Raiffeisenbank', 'service@example.ch'],
    betreff: 'Ihr Kontoauszug November ist bereit',
    text: ['Ihr Kontoauszug steht im E-Banking zum Download bereit.'],
  },
  {
    mailbox: 'finanzen@babsy.ch', ordner: 'inbox', vorStunden: 50,
    von: ['Druckerei Lüthi AG', 'rechnung@example.ch'],
    betreff: 'Rechnung 2026-1184 Flyer Weihnachtsaktion',
    text: ['Sehr geehrte Damen und Herren', 'Anbei unsere Rechnung über CHF 412.35, zahlbar innert 30 Tagen.'],
    gelesen: true, kategorien: ['Kreditoren'], anlagen: [['Rechnung_2026-1184.pdf', 96_256, 'application/pdf']],
  },
  {
    mailbox: 'it@babsy.ch', ordner: 'inbox', vorStunden: 6,
    von: ['Uptime Monitor', 'uptime@babsy.ch'],
    betreff: '✅ cockpit.babsy.ch ist wieder erreichbar',
    text: ['Der Dienst war 3 Minuten nicht erreichbar und antwortet wieder normal.'],
  },
  {
    mailbox: 'hr@babsy.ch', ordner: 'inbox', vorStunden: 20,
    von: ['Nina Wyss', 'nina.wyss@example.ch'],
    betreff: 'Bewerbung als Babysitterin',
    text: ['Guten Tag', 'Ich habe den Babysitter-Kurs des SRK besucht und würde gerne bei Babsy mitmachen. Lebenslauf und Kursbestätigung im Anhang.'],
    anlagen: [['Lebenslauf_Nina_Wyss.pdf', 143_360, 'application/pdf'], ['SRK_Kursbestaetigung.pdf', 88_064, 'application/pdf']],
  },
]

export function beispielNachrichten(jetzt = new Date()): Record<string, MessageDetail[]> {
  const nachOrdner: Record<string, MessageDetail[]> = {}
  VORLAGEN.forEach((v, i) => {
    const ordner = ordnerKennung(v.mailbox, v.ordner)
    const html = v.text.map((absatz) => `<p>${absatz}</p>`).join('\n')
    const klartext = v.text.join(' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    const nachricht: MessageDetail = {
      id: `n${i + 1}`,
      subject: v.betreff,
      from: { name: v.von[0], address: v.von[1] },
      toRecipients: v.an ?? [v.mailbox],
      ccRecipients: v.cc ?? [],
      receivedAt: new Date(jetzt.getTime() - v.vorStunden * 3_600_000).toISOString(),
      isRead: v.gelesen ?? false,
      hasAttachments: (v.anlagen?.length ?? 0) > 0,
      preview: klartext.slice(0, 140),
      importance: v.wichtig ? 'high' : 'normal',
      flag: v.flag ?? 'notFlagged',
      categories: v.kategorien ?? [],
      // Wie Graph: Antworten und Weiterleitungen teilen sich den Faden.
      conversationId: `${v.mailbox}::${v.betreff.replace(/^((AW|WG|RE|FW)\s*:\s*)+/i, '')}`,
      folderId: ordner,
      html,
      css: '',
      blockedImages: 0,
      attachments: (v.anlagen ?? []).map(([name, size, contentType], j) => ({ id: `a${i}-${j}`, name, size, contentType })),
      webLink: null,
      einladung: v.einladung ?? false,
    }
    ;(nachOrdner[ordner] ??= []).push(nachricht)
  })
  return nachOrdner
}
