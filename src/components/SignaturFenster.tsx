import { TextBold20Regular, TextItalic20Regular, TextUnderline20Regular, Link20Regular } from '@fluentui/react-icons'
import { useRef, useState } from 'react'
import type { Mailbox } from '../data/types.ts'
import { ohneSignatur, signaturFehler, type Signatur, type Signaturen } from '../lib/signaturen.ts'
import { Fenster } from './Fenster.tsx'

const EDITOR_STIL = `<style>html{background:#fff;color:#1f2323}body{margin:0;padding:8px 10px;font:11pt/1.4 Calibri,Carlito,"Segoe UI",sans-serif}p{margin:0}img{max-width:100%}</style>`

/**
 * «Signaturen und Briefpapier» wie in Outlook: links die Signaturen, darunter
 * der Editor, rechts die Standardsignatur je Postfach. Der Editor ist ein
 * `iframe` ohne Skripte (eingefügtes HTML aus anderen Programmen bleibt
 * still), `allow-same-origin` zum Formatieren und Auslesen.
 */
export function SignaturFenster({
  wert,
  postfaecher,
  onSpeichern,
  onSchliessen,
}: {
  wert: Signaturen
  postfaecher: Mailbox[]
  onSpeichern: (s: Signaturen) => void
  onSchliessen: () => void
}) {
  const [s, setS] = useState<Signaturen>(wert)
  const [gewaehlt, setGewaehlt] = useState<string | null>(wert.liste[0]?.id ?? null)
  const [konto, setKonto] = useState((postfaecher.find((b) => b.eigenes) ?? postfaecher[0])?.address.toLowerCase() ?? '')
  const [fehler, setFehler] = useState<string | null>(null)
  const rahmen = useRef<HTMLIFrameElement>(null)
  const sig = s.liste.find((x) => x.id === gewaehlt) ?? null

  /** Text aus dem Editor in die gewählte Signatur übernehmen. */
  const uebernehmen = () => {
    const html = rahmen.current?.contentDocument?.body?.innerHTML
    if (!sig || html === undefined) return s
    const neu = { ...s, liste: s.liste.map((x) => (x.id === sig.id ? { ...x, html } : x)) }
    setS(neu)
    return neu
  }

  const aendere = (f: (x: Signatur) => Signatur) => {
    if (!sig) return
    const basis = uebernehmen()
    setS({ ...basis, liste: basis.liste.map((x) => (x.id === sig.id ? f(x) : x)) })
  }

  const neu = () => {
    const basis = uebernehmen()
    const n = basis.liste.length + 1
    const x: Signatur = { id: `s${Date.now().toString(36)}`, name: `Signatur ${n}`, html: '' }
    setS({ ...basis, liste: [...basis.liste, x] })
    setGewaehlt(x.id)
  }

  const waehle = (id: string) => {
    uebernehmen()
    setGewaehlt(id)
    setFehler(null)
  }

  const format = (befehl: string, wert?: string) => () => {
    rahmen.current?.contentWindow?.focus()
    rahmen.current?.contentDocument?.execCommand(befehl, false, wert)
  }

  const ok = () => {
    const fertig = uebernehmen()
    for (const x of fertig.liste) {
      const f = signaturFehler(x, fertig.liste)
      if (f) return setFehler(f)
    }
    onSpeichern(fertig)
  }

  const zuordnung = (feld: 'neu' | 'antwort') => (
    <label>
      {feld === 'neu' ? 'Neue Nachrichten:' : 'Antworten/Weiterleitungen:'}
      <select value={s[feld][konto] ?? ''} onChange={(e) => setS({ ...uebernehmen(), [feld]: { ...s[feld], [konto]: e.target.value } })}>
        <option value="">(ohne)</option>
        {s.liste.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name || '(ohne Namen)'}
          </option>
        ))}
      </select>
    </label>
  )

  return (
    <Fenster titel="Signaturen und Briefpapier" onSchliessen={onSchliessen} breite={760} hoehe={540}>
      <div className="signaturen">
        <div className="sg-oben">
          <div className="sg-liste">
            <div className="sg-titel">Signatur zum Bearbeiten auswählen</div>
            <ul role="listbox" aria-label="Signaturen">
              {s.liste.map((x) => (
                <li key={x.id} role="option" aria-selected={x.id === gewaehlt} onClick={() => waehle(x.id)}>
                  {x.name || '(ohne Namen)'}
                </li>
              ))}
              {s.liste.length === 0 && <li className="sg-leer">Noch keine Signatur.</li>}
            </ul>
            <div className="sg-knoepfe">
              <button type="button" onClick={neu}>
                Neu
              </button>
              <button
                type="button"
                disabled={!sig}
                onClick={() => {
                  if (!sig) return
                  setS(ohneSignatur(uebernehmen(), sig.id))
                  setGewaehlt(s.liste.find((x) => x.id !== sig.id)?.id ?? null)
                }}
              >
                Löschen
              </button>
            </div>
          </div>
          <div className="sg-standard">
            <div className="sg-titel">Standardsignatur auswählen</div>
            <label>
              E-Mail-Konto:
              <select value={konto} onChange={(e) => setKonto(e.target.value)}>
                {postfaecher
                  .filter((b) => b.canSendAs)
                  .map((b) => (
                    <option key={b.address} value={b.address.toLowerCase()}>
                      {b.eigenes ? b.address : `${b.name} (${b.address})`}
                    </option>
                  ))}
              </select>
            </label>
            {zuordnung('neu')}
            {zuordnung('antwort')}
          </div>
        </div>
        {sig ? (
          <div className="sg-editor">
            <label className="sg-name">
              Name:
              <input value={sig.name} onChange={(e) => aendere((x) => ({ ...x, name: e.target.value }))} />
            </label>
            <div className="sg-werkzeuge" role="toolbar" aria-label="Format">
              <button type="button" title="Fett" onClick={format('bold')}>
                <TextBold20Regular />
              </button>
              <button type="button" title="Kursiv" onClick={format('italic')}>
                <TextItalic20Regular />
              </button>
              <button type="button" title="Unterstrichen" onClick={format('underline')}>
                <TextUnderline20Regular />
              </button>
              <button
                type="button"
                title="Link"
                onClick={() => {
                  const url = window.prompt('Adresse des Links')
                  if (url) format('createLink', url)()
                }}
              >
                <Link20Regular />
              </button>
            </div>
            <iframe
              key={sig.id}
              ref={rahmen}
              title="Signatur bearbeiten"
              sandbox="allow-same-origin"
              srcDoc={`<!doctype html><html><head><meta charset="utf-8">${EDITOR_STIL}</head><body>${sig.html}</body></html>`}
              onLoad={() => {
                const d = rahmen.current?.contentDocument
                if (d) d.designMode = 'on'
              }}
            />
          </div>
        ) : (
          <p className="sg-hinweis">Mit «Neu» legen Sie eine Signatur an.</p>
        )}
        {fehler && <p className="of-fehler">{fehler}</p>}
        <div className="sf-knoepfe">
          <button type="button" className="tf-haupt" onClick={ok}>
            OK
          </button>
          <button type="button" onClick={onSchliessen}>
            Abbrechen
          </button>
        </div>
      </div>
    </Fenster>
  )
}
