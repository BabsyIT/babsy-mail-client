import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Menu,
  MenuItemRadio,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Spinner,
} from '@fluentui/react-components'
import {
  Attach24Regular,
  Book24Regular,
  ChevronDown16Regular,
  Dismiss12Regular,
  Document20Regular,
  ClipboardPaste24Regular,
  Copy20Regular,
  Cut20Regular,
  Flag24Regular,
  Image20Regular,
  Important24Regular,
  Link20Regular,
  PersonSearch24Regular,
  Send24Regular,
  Signature24Regular,
  TextBold20Regular,
  TextBulletList20Regular,
  TextItalic20Regular,
  TextUnderline20Regular,
} from '@fluentui/react-icons'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { EntwurfArt, EntwurfDaten, MailQuelle } from '../data/quelle.ts'
import type { Mailbox } from '../data/types.ts'
import type { AdressbuchLader } from '../data/adressbuch.ts'
import { adressenVereinen, namenPruefen, type Adressbucheintrag } from '../lib/personen.ts'
import { sucheReicht, VERZEICHNIS_VERZOEGERUNG_MS } from '../lib/verzeichnis.ts'
import { istLokal, lokaleId, lokalerEntwurf } from '../lib/offline.ts'
import { Offline } from '../data/cockpit.ts'
import { postausgang } from '../data/postausgang.ts'
import { useGemerkt } from '../lib/einstellungen.ts'
import { istUnberuehrt, KEINE_SIGNATUREN, SIGNATUR_ATTRIBUT, signaturBlock, signaturFuer, type Signatur, type Signaturen } from '../lib/signaturen.ts'
import { SignaturFenster } from './SignaturFenster.tsx'
import { Adressbuch } from './Adressbuch.tsx'
import { Adressfeld } from './Adressfeld.tsx'
import { groesse } from '../lib/darstellung.ts'
import { beimSchliessen } from '../lib/fenster.ts'
import { EigenesFenster } from './EigenesFenster.tsx'
import { Fenster } from './Fenster.tsx'
import { Menueband, type Reiter } from './Menueband.tsx'

/** Ein offenes Verfassen-Fenster: welcher Entwurf in welchem Postfach. */
export interface OffenerEntwurf {
  mailbox: string
  id: string
  art: EntwurfArt
  /** Nur bei Entwürfen ohne Verbindung (`lokal:…`): Worauf sie antworten. */
  bezugId?: string
}

interface Props {
  quelle: MailQuelle
  entwurf: OffenerEntwurf
  postfaecher: Mailbox[]
  /** `wartet`: ohne Verbindung in den Postausgang gelegt statt gesendet. */
  onGesendet: (von: string, wartet?: boolean) => void
  /** `true`, wenn der Entwurf im Ordner «Entwürfe» liegen bleibt. */
  onSchliessen: (gespeichert: boolean) => void
  onHinweis: (text: string) => void
  /** Im eigenen Systemfenster statt als Fenster im Hauptfenster. */
  eigenesFenster?: boolean
  /** Vorschläge und «Adressbuch»; ohne bleiben die Felder reiner Text. */
  adressbuch?: AdressbuchLader
}

const adressen = (s: string) =>
  s
    .split(/[;,]/)
    .map((x) => x.trim())
    .filter(Boolean)

/**
 * Grundstil des Schreibbereichs. Steht mit eigener Kennung im Dokument und
 * wird vor dem Speichern wieder entfernt — er gehört nicht in die Mail.
 */
const EDITOR_STIL = `<style id="babsy-editor">
  html{background:#fff;color:#1f2323}
  body{margin:0;padding:12px 16px 32px;font:11pt/1.45 Calibri,Carlito,"Segoe UI",sans-serif;word-wrap:break-word}
  p{margin:0}
  img{max-width:100%;height:auto}
</style>`

function editorDokument(html: string) {
  const voll = /<html[\s>]/i.test(html) ? html : `<!doctype html><html><head><meta charset="utf-8"></head><body>${html || '<p><br></p>'}</body></html>`
  return /<head[^>]*>/i.test(voll) ? voll.replace(/<head[^>]*>/i, (m) => m + EDITOR_STIL) : voll.replace(/<html[^>]*>/i, (m) => `${m}<head>${EDITOR_STIL}</head>`)
}

/**
 * Verfassen wie in Outlook, aber jeder Text liegt als Entwurf im Postfach.
 * Bei Antworten steht das Zitat schon im Entwurf (von Graph gebaut) und ist
 * mitbearbeitbar — so wie in Outlook auch.
 *
 * Der Schreibbereich ist ein `iframe` im Bearbeitungsmodus: Das Zitat ist
 * fremdes HTML, und die Sandbox ohne `allow-scripts` hält dessen Skripte und
 * Ereignis-Attribute still. `allow-same-origin` braucht es, damit das Menüband
 * den Text formatieren und wir ihn zum Speichern auslesen können.
 */
export function Verfassen({ quelle, entwurf, postfaecher, onGesendet, onSchliessen, onHinweis, eigenesFenster, adressbuch }: Props) {
  const [mailbox, setMailbox] = useState(entwurf.mailbox)
  const [id, setId] = useState(entwurf.id)
  const [daten, setDaten] = useState<EntwurfDaten | null>(null)
  const [an, setAn] = useState('')
  const [cc, setCc] = useState('')
  const [betreff, setBetreff] = useState('')
  const [reiter, setReiter] = useState('nachricht')
  const [beschaeftigt, setBeschaeftigt] = useState<string | null>(null)
  const [fragen, setFragen] = useState(false)
  /** Seit dem letzten ausdrücklichen Speichern geändert — dann fragt Schliessen nach. */
  const geaendert = useRef(false)
  /** Seit dem letzten Speichern (auch dem automatischen) geändert. */
  const ungesichert = useRef(false)
  /** Einmal ausdrücklich gespeichert: Der Entwurf soll bleiben. */
  const behalten = useRef(false)
  const aendern = () => {
    geaendert.current = true
    ungesichert.current = true
  }
  const rahmen = useRef<HTMLIFrameElement>(null)
  const anRef = useRef<HTMLInputElement>(null)
  const [buch, setBuch] = useState<Adressbucheintrag[]>([])
  const [signaturen, setSignaturen] = useGemerkt<Signaturen>('signaturen', KEINE_SIGNATUREN)
  const [signaturenOffen, setSignaturenOffen] = useState(false)
  const [buchOffen, setBuchOffen] = useState(false)
  // Das Adressbuch des eigenen Postfachs — auch wenn aus einem geteilten gesendet wird.
  const eigenesPostfach = postfaecher.find((b) => b.eigenes)?.address
  useEffect(() => {
    if (!adressbuch || !eigenesPostfach) return
    let aktiv = true
    adressbuch(eigenesPostfach).then((b) => aktiv && setBuch(b), () => {})
    return () => {
      aktiv = false
    }
  }, [adressbuch, eigenesPostfach])

  // Eltern und Babysitter sind nicht vorgeladen: Beim Tippen (ab drei Zeichen,
  // kurz verzögert) fragt das Adressbuch das Cockpit und legt die Treffer dazu.
  const [gesucht, setGesucht] = useState<Adressbucheintrag[]>([])
  const suchUhr = useRef<ReturnType<typeof setTimeout> | null>(null)
  const nachschlagen = useCallback(
    (text: string) => {
      if (suchUhr.current) clearTimeout(suchUhr.current)
      if (!adressbuch || text.includes('@') || !sucheReicht(text)) return
      suchUhr.current = setTimeout(() => {
        adressbuch.suchen(text).then(
          (neu) => neu.length && setGesucht((alt) => adressenVereinen(alt, neu)),
          () => {},
        )
      }, VERZEICHNIS_VERZOEGERUNG_MS)
    },
    [adressbuch],
  )
  useEffect(() => () => void (suchUhr.current && clearTimeout(suchUhr.current)), [])
  const alleAdressen = useMemo(() => adressenVereinen(buch, gesucht), [buch, gesucht])

  /** «Namen überprüfen» wie Outlook: Namen ohne @ zu Adressen auflösen. */
  const namenUeberpruefen = () => {
    const a = namenPruefen(an, alleAdressen)
    const c = namenPruefen(cc, alleAdressen)
    if (a.feld !== an || c.feld !== cc) aendern()
    setAn(a.feld)
    setCc(c.feld)
    const unklar = [...a.unklar, ...c.unklar]
    onHinweis(unklar.length ? `Nicht eindeutig: ${unklar.join(', ')}` : 'Alle Namen sind aufgelöst.')
  }

  useEffect(() => {
    let aktiv = true
    // Ohne Verbindung angefangen: Das Zitat kommt aus der gemerkten Nachricht.
    const laden = istLokal(entwurf.id)
      ? (entwurf.bezugId ? quelle.nachricht(entwurf.mailbox, entwurf.bezugId).catch(() => null) : Promise.resolve(null)).then((n) =>
          lokalerEntwurf(entwurf.id, entwurf.art, n, entwurf.mailbox),
        )
      : quelle.entwurf(entwurf.mailbox, entwurf.id)
    laden
      .then((d) => {
        if (!aktiv) return
        setDaten(d)
        setAn(d.to.join('; '))
        setCc(d.cc.join('; '))
        setBetreff(d.subject)
      })
      .catch((e) => onHinweis(String(e.message ?? e)))
    return () => {
      aktiv = false
    }
  }, [quelle, entwurf.mailbox, entwurf.id, entwurf.art, entwurf.bezugId, onHinweis])

  const lokal = istLokal(id)
  const OHNE_VERBINDUNG = 'Ohne Verbindung lässt sich der Entwurf nicht im Postfach ablegen. «Senden» legt ihn in den Postausgang.'

  const dok = () => rahmen.current?.contentDocument ?? null

  const html = () => {
    const d = dok()
    if (!d) return daten?.html ?? ''
    const kopie = d.documentElement.cloneNode(true) as HTMLElement
    kopie.querySelector('#babsy-editor')?.remove()
    return `<!DOCTYPE html>${kopie.outerHTML}`
  }

  const inhalt = () => ({ to: adressen(an), cc: adressen(cc), subject: betreff, html: html() })

  const format = (befehl: string, wert?: string) => () => {
    rahmen.current?.contentWindow?.focus()
    dok()?.execCommand(befehl, false, wert)
    aendern()
  }

  const mitWarten = async (was: string, f: () => Promise<void>) => {
    setBeschaeftigt(was)
    try {
      await f()
    } catch (e) {
      onHinweis(e instanceof Error ? e.message : String(e))
    } finally {
      setBeschaeftigt(null)
    }
  }

  const senden = () => {
    if (adressen(an).length === 0) {
      onHinweis('Geben Sie mindestens einen Empfänger an.')
      anRef.current?.focus()
      return
    }
    return mitWarten('Wird gesendet …', async () => {
      const eintrag = {
        id: lokal ? id : lokaleId(),
        mailbox,
        art: entwurf.art,
        bezugId: entwurf.bezugId,
        entwurfId: lokal ? undefined : id,
        inhalt: inhalt(),
        zeit: new Date().toISOString(),
      }
      if (lokal) {
        await postausgang.ablegen(eintrag)
        return onGesendet(mailbox, true)
      }
      try {
        await quelle.entwurfSpeichern(mailbox, id, eintrag.inhalt)
        await quelle.entwurfSenden(mailbox, id)
        onGesendet(mailbox)
      } catch (e) {
        // Verbindung weg: wie Outlook in den Postausgang, nicht verlieren.
        if (!(e instanceof Offline)) throw e
        await postausgang.ablegen(eintrag)
        onGesendet(mailbox, true)
      }
    })
  }

  const speichern = () =>
    mitWarten('Wird gespeichert …', async () => {
      if (lokal) return onHinweis(OHNE_VERBINDUNG)
      await quelle.entwurfSpeichern(mailbox, id, inhalt())
      geaendert.current = false
      ungesichert.current = false
      behalten.current = true
      onHinweis('Im Ordner «Entwürfe» gespeichert.')
    })

  const anfuegen = () =>
    mitWarten('Wird angefügt …', async () => {
      if (lokal) return onHinweis('Anlagen lassen sich erst wieder mit Verbindung zum Cockpit anfügen.')
      const namen = await quelle.anlagenAnfuegen(mailbox, id)
      if (!namen.length) return
      const neu = await quelle.entwurf(mailbox, id)
      setDaten((d) => (d ? { ...d, attachments: neu.attachments } : neu))
      aendern()
    })

  const entfernen = (anlageId: string) =>
    mitWarten('Wird entfernt …', async () => {
      await quelle.anlageEntfernen(mailbox, id, anlageId)
      setDaten((d) => d && { ...d, attachments: d.attachments.filter((a) => a.id !== anlageId) })
    })

  /**
   * Absender wechseln heisst Postfach wechseln: Der Entwurf zieht in das
   * neue um. Bei Antworten geht das nicht, ohne den Strang zu verlieren —
   * dort bleibt das Postfach, in dem die Nachricht liegt.
   */
  const wechsleVon = (neu: string) => {
    if (neu === mailbox) return
    if (entwurf.art !== 'new') return onHinweis('Antworten gehen aus dem Postfach, in dem die Nachricht liegt.')
    if (daten?.attachments.length) return onHinweis('Entfernen Sie zuerst die Anlagen, um den Absender zu wechseln.')
    if (lokal) return setMailbox(neu)
    return mitWarten('Absender wird gewechselt …', async () => {
      const neueId = await quelle.entwurfAnlegen(neu, 'new')
      await quelle.entwurfSpeichern(neu, neueId, inhalt())
      await quelle.entwurfVerwerfen(mailbox, id).catch(() => {})
      setMailbox(neu)
      setId(neueId)
    })
  }

  // Wie Outlook: Unverändert Geschlossenes verschwindet, Geändertes fragt nach.
  const schliessen = () => (geaendert.current ? setFragen(true) : verwerfen())

  const verwerfen = () =>
    mitWarten('Wird verworfen …', async () => {
      // Einmal ausdrücklich gespeichert, bleibt der Entwurf in dieser Fassung.
      if (behalten.current) return onSchliessen(true)
      if (!lokal) await quelle.entwurfVerwerfen(mailbox, id).catch(() => {})
      onSchliessen(false)
    })

  // Alle zwei Minuten still sichern, wie Outlook. Ein abgestürztes Programm
  // oder ein geschlossenes Hauptfenster kostet so höchstens zwei Minuten Text.
  const sichernRef = useRef<() => void>(() => {})
  sichernRef.current = () => {
    if (!ungesichert.current || beschaeftigt || !daten || lokal) return
    ungesichert.current = false
    quelle.entwurfSpeichern(mailbox, id, inhalt()).catch(() => (ungesichert.current = true))
  }
  useEffect(() => {
    const t = setInterval(() => sichernRef.current(), 120_000)
    return () => clearInterval(t)
  }, [])

  // Im eigenen Fenster: Das Kreuz des Systems und Alt+F4 fragen genauso nach.
  const schliessenRef = useRef(schliessen)
  schliessenRef.current = schliessen
  useEffect(() => {
    if (!eigenesFenster) return
    let ab: (() => void) | undefined
    let aktiv = true
    beimSchliessen(() => schliessenRef.current()).then((f) => (aktiv ? (ab = f) : f()))
    return () => {
      aktiv = false
      ab?.()
    }
  }, [eigenesFenster])

  const speichernUndSchliessen = () =>
    mitWarten('Wird gespeichert …', async () => {
      if (lokal) return onHinweis(OHNE_VERBINDUNG)
      await quelle.entwurfSpeichern(mailbox, id, inhalt())
      onSchliessen(true)
    })

  const tasten = (e: KeyboardEvent | React.KeyboardEvent) => {
    if (((e.ctrlKey || e.metaKey) && e.key === 'Enter') || (e.altKey && (e.key === 's' || e.key === 'S'))) {
      e.preventDefault()
      senden()
    } else if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
      e.preventDefault()
      speichern()
    }
  }
  // Der Rahmen meldet seine Tasten über diese Referenz, damit sein einmal
  // angemeldeter Listener immer den aktuellen Stand der Felder sieht.
  const tastenRef = useRef(tasten)
  tastenRef.current = tasten

  /**
   * Setzt die Signatur oben in den Text (über dem Zitat) oder tauscht die
   * schon eingefügte aus; `null` entfernt sie. Wie Outlook beim Wechsel von
   * «Von».
   */
  const setzeSignatur = (sig: Signatur | null, alsAenderung = true) => {
    const d = dok()
    if (!d?.body) return
    const alt = d.body.querySelector(`:scope > [${SIGNATUR_ATTRIBUT}]`)
    if (!sig) {
      alt?.remove()
    } else if (alt) {
      alt.outerHTML = signaturBlock(sig)
    } else {
      const huelle = d.createElement('div')
      huelle.innerHTML = signaturBlock(sig)
      const block = huelle.firstElementChild!
      const erstes = d.body.firstElementChild
      // Eine leere erste Zeile bleibt zum Schreiben über der Signatur.
      const leer = erstes && erstes.tagName === 'P' && !erstes.textContent?.trim() && !erstes.querySelector('img')
      if (leer) erstes.after(block)
      else {
        const zeile = d.createElement('p')
        zeile.innerHTML = '<br>'
        d.body.prepend(zeile, block)
      }
    }
    if (alsAenderung) aendern()
  }

  // «Von» gewechselt: die Standardsignatur des neuen Postfachs, falls schon eine drinsteht.
  const ersteBox = useRef(mailbox)
  useEffect(() => {
    if (mailbox === ersteBox.current) return
    ersteBox.current = mailbox
    const d = dok()
    if (d?.body?.querySelector(`:scope > [${SIGNATUR_ATTRIBUT}]`)) setzeSignatur(signaturFuer(signaturen, mailbox, entwurf.art))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mailbox])

  const beimLaden = () => {
    const d = dok()
    if (!d) return
    d.designMode = 'on'
    // Nur in einen frischen Entwurf: Ein wieder geöffneter hat seine Signatur schon.
    const sig = signaturFuer(signaturen, mailbox, entwurf.art)
    if (sig && daten && istUnberuehrt(daten.html)) setzeSignatur(sig, false)
    d.addEventListener('input', aendern)
    d.addEventListener('keydown', (e) => tastenRef.current(e))
    // Bei Antworten steht die Schreibmarke oben im Text, bei Neuem im «An»-Feld — wie Outlook.
    if (entwurf.art === 'new' && !an) anRef.current?.focus()
    else {
      rahmen.current?.contentWindow?.focus()
      const s = d.getSelection()
      if (s && d.body) s.collapse(d.body, 0)
    }
  }
  const sendbare = postfaecher.filter((b) => b.canSendAs)

  const nicht = (was: string) => () => onHinweis(`${was}: kommt in einer späteren Etappe.`)

  const reiterListe: Reiter[] = [
    {
      id: 'nachricht',
      label: 'Nachricht',
      keytip: 'H',
      gruppen: [
        {
          label: 'Zwischenablage',
          befehle: [
            { id: 'einfuegen', label: 'Einfügen', icon: <ClipboardPaste24Regular />, groesse: 'gross', aktion: format('paste'), nurKlassisch: true },
            { id: 'ausschneiden', label: 'Ausschneiden', icon: <Cut20Regular />, groesse: 'klein', aktion: format('cut'), nurKlassisch: true },
            { id: 'kopieren', label: 'Kopieren', icon: <Copy20Regular />, groesse: 'klein', aktion: format('copy'), nurKlassisch: true },
          ],
        },
        {
          label: 'Basistext',
          befehle: [
            { id: 'fett', label: 'Fett', icon: <TextBold20Regular />, groesse: 'klein', aktion: format('bold'), tooltip: 'Fett (Strg+B)' },
            { id: 'kursiv', label: 'Kursiv', icon: <TextItalic20Regular />, groesse: 'klein', aktion: format('italic'), tooltip: 'Kursiv (Strg+I)' },
            { id: 'unterstrichen', label: 'Unterstrichen', icon: <TextUnderline20Regular />, groesse: 'klein', aktion: format('underline'), tooltip: 'Unterstrichen (Strg+U)' },
            { id: 'aufzaehlung', label: 'Aufzählung', icon: <TextBulletList20Regular />, groesse: 'klein', aktion: format('insertUnorderedList') },
          ],
        },
        {
          label: 'Namen',
          befehle: [
            { id: 'adressbuch', label: 'Adressbuch', icon: <Book24Regular />, groesse: 'gross', aktion: () => setBuchOffen(true), deaktiviert: !adressbuch, nurKlassisch: true },
            { id: 'pruefen', label: 'Namen überprüfen', icon: <PersonSearch24Regular />, groesse: 'gross', aktion: namenUeberpruefen, deaktiviert: !adressbuch, nurKlassisch: true },
          ],
        },
        {
          label: 'Einschliessen',
          befehle: [
            { id: 'datei', label: 'Datei anfügen', icon: <Attach24Regular />, groesse: 'gross', aktion: anfuegen },
            {
              id: 'signatur', label: 'Signatur', icon: <Signature24Regular />, groesse: 'gross',
              menu: [
                ...signaturen.liste.map((x) => ({ label: x.name, aktion: () => setzeSignatur(x) })),
                ...(signaturen.liste.length ? [{ label: 'Keine Signatur', aktion: () => setzeSignatur(null) }] : []),
                { label: 'Signaturen…', aktion: () => setSignaturenOffen(true), trenner: signaturen.liste.length > 0 },
              ],
            },
          ],
        },
        {
          label: 'Kategorien',
          befehle: [
            { id: 'nachverfolgung', label: 'Zur Nachverfolgung', icon: <Flag24Regular />, groesse: 'klein', aktion: nicht('Nachverfolgung') },
            { id: 'wichtig', label: 'Wichtigkeit: hoch', icon: <Important24Regular />, groesse: 'klein', aktion: nicht('Wichtigkeit') },
          ],
        },
      ],
    },
    {
      id: 'einfuegen',
      label: 'Einfügen',
      keytip: 'I',
      gruppen: [
        {
          label: 'Einschliessen',
          befehle: [
            { id: 'datei2', label: 'Datei anfügen', icon: <Attach24Regular />, groesse: 'gross', aktion: anfuegen },
            {
              id: 'signatur2', label: 'Signatur', icon: <Signature24Regular />, groesse: 'gross',
              menu: [
                ...signaturen.liste.map((x) => ({ label: x.name, aktion: () => setzeSignatur(x) })),
                ...(signaturen.liste.length ? [{ label: 'Keine Signatur', aktion: () => setzeSignatur(null) }] : []),
                { label: 'Signaturen…', aktion: () => setSignaturenOffen(true), trenner: signaturen.liste.length > 0 },
              ],
            },
          ],
        },
        {
          label: 'Illustrationen',
          befehle: [{ id: 'bild', label: 'Bilder', icon: <Image20Regular />, groesse: 'gross', aktion: nicht('Bilder einfügen') }],
        },
        {
          label: 'Links',
          befehle: [
            {
              id: 'link', label: 'Link', icon: <Link20Regular />, groesse: 'gross',
              aktion: () => {
                const url = window.prompt('Adresse des Links')
                if (url) format('createLink', url)()
              },
            },
          ],
        },
      ],
    },
    { id: 'optionen', label: 'Optionen', keytip: 'P', gruppen: [] },
    { id: 'format', label: 'Text formatieren', keytip: 'O', gruppen: [] },
    { id: 'pruefen', label: 'Überprüfen', keytip: 'R', gruppen: [] },
  ]

  const titel = `${betreff || 'Unbenannt'} – Nachricht (HTML)`
  const Rahmen = eigenesFenster ? EigenesFenster : Fenster

  return (
    <Rahmen titel={titel} onSchliessen={schliessen}>
      <div className="verfassen" onKeyDown={tasten}>
        <Menueband
          reiter={reiterListe.map((r) => (r.gruppen.length ? r : { ...r, gruppen: [{ label: 'Etappe 2', befehle: [] }] }))}
          aktiv={reiter}
          onReiter={setReiter}
          layout="klassisch"
          onLayout={() => {}}
          keytips={null}
        />
        <div className="vf-kopf">
          <button type="button" className="vf-senden" onClick={senden} title="Senden (Strg+Eingabe)" disabled={!daten || !!beschaeftigt}>
            <Send24Regular />
            <span>Senden</span>
          </button>
          <div className="vf-felder">
            <div className="vf-feld">
              <Menu checkedValues={{ von: [mailbox] }} onCheckedValueChange={(_, d) => wechsleVon(d.checkedItems[0])}>
                <MenuTrigger disableButtonEnhancement>
                  <button type="button" className="vf-label vf-von">
                    Von <ChevronDown16Regular />
                  </button>
                </MenuTrigger>
                <MenuPopover>
                  <MenuList>
                    {sendbare.map((b) => (
                      <MenuItemRadio key={b.address} name="von" value={b.address}>
                        {b.address}
                      </MenuItemRadio>
                    ))}
                  </MenuList>
                </MenuPopover>
              </Menu>
              <span className="vf-wert">{mailbox}</span>
            </div>
            <div className="vf-feld">
              <button type="button" className="vf-label" onClick={() => adressbuch && setBuchOffen(true)}>
                An
              </button>
              <Adressfeld ref={anRef} wert={an} onWert={(v) => (aendern(), setAn(v))} buch={alleAdressen} onTippen={nachschlagen} label="An" />
            </div>
            <div className="vf-feld">
              <button type="button" className="vf-label" onClick={() => adressbuch && setBuchOffen(true)}>
                Cc
              </button>
              <Adressfeld wert={cc} onWert={(v) => (aendern(), setCc(v))} buch={alleAdressen} onTippen={nachschlagen} label="Cc" />
            </div>
          </div>
        </div>
        <div className="vf-feld vf-betreff">
          <span className="vf-label vf-label-text">Betreff</span>
          <input value={betreff} onChange={(e) => (aendern(), setBetreff(e.target.value))} aria-label="Betreff" />
        </div>
        {(daten?.attachments.length ?? 0) > 0 && (
          <div className="vf-anlagen">
            {daten!.attachments.map((a) => (
              <span key={a.id} className="vf-anlage" title={a.name}>
                <Document20Regular />
                <span className="vf-anlage-name">{a.name}</span>
                <span className="vf-anlage-groesse">{groesse(a.size)}</span>
                <button type="button" aria-label={`${a.name} entfernen`} onClick={() => entfernen(a.id)}>
                  <Dismiss12Regular />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="vf-text-bereich">
          {daten ? (
            <iframe
              ref={rahmen}
              className="vf-editor"
              title="Nachrichtentext"
              sandbox="allow-same-origin"
              srcDoc={editorDokument(daten.html)}
              onLoad={beimLaden}
            />
          ) : (
            <Spinner className="vf-laedt" label="Entwurf wird geladen …" />
          )}
        </div>
        {beschaeftigt && (
          <div className="vf-beschaeftigt" role="status">
            <Spinner size="tiny" /> {beschaeftigt}
          </div>
        )}
      </div>
      <Dialog open={fragen} onOpenChange={(_, d) => setFragen(d.open)} modalType="alert">
        <DialogSurface>
          <DialogBody>
            <DialogTitle>Babsy Mail</DialogTitle>
            <DialogContent>Möchten Sie die Änderungen speichern?</DialogContent>
            <DialogActions>
              <Button appearance="primary" onClick={() => (setFragen(false), speichernUndSchliessen())}>
                Ja
              </Button>
              <Button onClick={() => (setFragen(false), verwerfen())}>Nein</Button>
              <Button onClick={() => setFragen(false)}>Abbrechen</Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
      {signaturenOffen && (
        <SignaturFenster
          wert={signaturen}
          postfaecher={postfaecher}
          onSpeichern={(neu) => {
            setSignaturen(neu)
            setSignaturenOffen(false)
          }}
          onSchliessen={() => setSignaturenOffen(false)}
        />
      )}
      {buchOffen && (
        <Adressbuch
          buch={alleAdressen}
          onSuche={nachschlagen}
          an={an}
          cc={cc}
          onFertig={(neuAn, neuCc) => {
            if (neuAn !== an || neuCc !== cc) aendern()
            setAn(neuAn)
            setCc(neuCc)
            setBuchOffen(false)
          }}
          onSchliessen={() => setBuchOffen(false)}
        />
      )}
    </Rahmen>
  )
}
