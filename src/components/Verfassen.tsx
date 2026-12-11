import { Menu, MenuItemRadio, MenuList, MenuPopover, MenuTrigger } from '@fluentui/react-components'
import {
  Attach24Regular,
  Book24Regular,
  ChevronDown16Regular,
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
import { useEffect, useRef, useState } from 'react'
import type { Mailbox, NeueNachricht } from '../data/types.ts'
import { Fenster } from './Fenster.tsx'
import { Menueband, type Reiter } from './Menueband.tsx'

export interface Entwurf {
  von: string
  an: string
  cc: string
  betreff: string
  /** Zitat der ursprünglichen Nachricht — steht unter dem Schreibbereich. */
  zitatHtml: string
}

interface Props {
  postfaecher: Mailbox[]
  entwurf: Entwurf
  onSenden: (n: NeueNachricht) => void
  onSchliessen: () => void
  onHinweis: (text: string) => void
}

const adressen = (s: string) =>
  s
    .split(/[;,]/)
    .map((x) => x.trim())
    .filter(Boolean)

/** Formatieren im Schreibbereich. `execCommand` gilt als veraltet, ist aber in allen drei Webviews vorhanden; Etappe 1 ersetzt es durch einen richtigen Editor. */
const format = (befehl: string) => () => document.execCommand(befehl)

export function Verfassen({ postfaecher, entwurf, onSenden, onSchliessen, onHinweis }: Props) {
  const [von, setVon] = useState(entwurf.von)
  const [an, setAn] = useState(entwurf.an)
  const [cc, setCc] = useState(entwurf.cc)
  const [betreff, setBetreff] = useState(entwurf.betreff)
  const [reiter, setReiter] = useState('nachricht')
  const [wichtig, setWichtig] = useState(false)
  const text = useRef<HTMLDivElement>(null)
  const anRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    // Bei Antworten steht die Schreibmarke im Text, bei Neuem im «An»-Feld — wie Outlook.
    if (entwurf.an) text.current?.focus()
    else anRef.current?.focus()
  }, [entwurf.an])

  const sendbare = postfaecher.filter((b) => b.canSendAs)

  const senden = () => {
    if (adressen(an).length === 0) {
      onHinweis('Geben Sie mindestens einen Empfänger an.')
      anRef.current?.focus()
      return
    }
    onSenden({
      mailbox: von,
      to: adressen(an),
      cc: adressen(cc),
      subject: betreff,
      html: (text.current?.innerHTML ?? '') + entwurf.zitatHtml,
    })
  }

  const nicht = (was: string) => () => onHinweis(`${was} ist im Modell noch nicht verdrahtet.`)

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
            { id: 'adressbuch', label: 'Adressbuch', icon: <Book24Regular />, groesse: 'gross', aktion: nicht('Das Adressbuch'), nurKlassisch: true },
            { id: 'pruefen', label: 'Namen überprüfen', icon: <PersonSearch24Regular />, groesse: 'gross', aktion: nicht('Namen überprüfen'), nurKlassisch: true },
          ],
        },
        {
          label: 'Einschliessen',
          befehle: [
            { id: 'datei', label: 'Datei anfügen', icon: <Attach24Regular />, groesse: 'gross', aktion: nicht('Datei anfügen') },
            { id: 'signatur', label: 'Signatur', icon: <Signature24Regular />, groesse: 'gross', aktion: nicht('Die Signatur') },
          ],
        },
        {
          label: 'Kategorien',
          befehle: [
            { id: 'nachverfolgung', label: 'Zur Nachverfolgung', icon: <Flag24Regular />, groesse: 'klein', aktion: nicht('Nachverfolgung') },
            { id: 'wichtig', label: 'Wichtigkeit: hoch', icon: <Important24Regular />, groesse: 'klein', aktion: () => setWichtig((w) => !w), gedrueckt: wichtig },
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
            { id: 'datei2', label: 'Datei anfügen', icon: <Attach24Regular />, groesse: 'gross', aktion: nicht('Datei anfügen') },
            { id: 'signatur2', label: 'Signatur', icon: <Signature24Regular />, groesse: 'gross', aktion: nicht('Die Signatur') },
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
                if (url) document.execCommand('createLink', false, url)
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

  return (
    <Fenster titel={titel} onSchliessen={onSchliessen}>
      <div
        className="verfassen"
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault()
            senden()
          }
          if (e.altKey && (e.key === 's' || e.key === 'S')) {
            e.preventDefault()
            senden()
          }
        }}
      >
        <Menueband
          reiter={reiterListe.map((r) => (r.gruppen.length ? r : { ...r, gruppen: [{ label: 'Etappe 2', befehle: [] }] }))}
          aktiv={reiter}
          onReiter={setReiter}
          layout="klassisch"
          onLayout={() => {}}
          keytips={null}
        />
        <div className="vf-kopf">
          <button type="button" className="vf-senden" onClick={senden} title="Senden (Strg+Eingabe)">
            <Send24Regular />
            <span>Senden</span>
          </button>
          <div className="vf-felder">
            <div className="vf-feld">
              <Menu checkedValues={{ von: [von] }} onCheckedValueChange={(_, d) => setVon(d.checkedItems[0])}>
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
              <span className="vf-wert">{von}</span>
            </div>
            <div className="vf-feld">
              <button type="button" className="vf-label">An</button>
              <input ref={anRef} value={an} onChange={(e) => setAn(e.target.value)} aria-label="An" />
            </div>
            <div className="vf-feld">
              <button type="button" className="vf-label">Cc</button>
              <input value={cc} onChange={(e) => setCc(e.target.value)} aria-label="Cc" />
            </div>
          </div>
        </div>
        <div className="vf-feld vf-betreff">
          <span className="vf-label vf-label-text">Betreff</span>
          <input value={betreff} onChange={(e) => setBetreff(e.target.value)} aria-label="Betreff" />
        </div>
        <div className="vf-text-bereich">
          <div ref={text} className="vf-text" contentEditable suppressContentEditableWarning role="textbox" aria-multiline aria-label="Nachrichtentext">
            <p>
              <br />
            </p>
          </div>
          {entwurf.zitatHtml && (
            // Fremdes HTML nie direkt ins Dokument: Wie im Lesebereich in einen
            // Rahmen ohne Skriptrechte, damit eine präparierte Mail hier nichts ausführt.
            <iframe
              className="vf-zitat"
              title="Ursprüngliche Nachricht"
              sandbox=""
              srcDoc={`<!doctype html><meta charset="utf-8"><style>body{margin:0;font:11pt/1.45 Calibri,Carlito,sans-serif;color:#1f2323}p{margin:0 0 .9em}</style>${entwurf.zitatHtml}`}
            />
          )}
        </div>
      </div>
    </Fenster>
  )
}
