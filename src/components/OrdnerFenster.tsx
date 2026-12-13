import { useState } from 'react'
import type { MailFolder } from '../data/types.ts'
import { Fenster } from './Fenster.tsx'

/** Was mit einem Ordner geschehen soll — wie die Dialoge in Outlook. */
export type OrdnerAuftrag =
  | { art: 'neu'; mailbox: string; eltern: MailFolder | null }
  | { art: 'umbenennen'; mailbox: string; ordner: MailFolder }
  | { art: 'loeschen'; mailbox: string; ordner: MailFolder }

/** Zeichen, die Exchange in Ordnernamen nicht annimmt. */
export const ordnernameFehler = (name: string) => {
  const n = name.trim()
  if (!n) return 'Geben Sie einen Namen ein.'
  if (n.length > 255) return 'Der Name ist zu lang.'
  if (/[\\/]/.test(n)) return 'Der Name darf keinen Schrägstrich enthalten.'
  return null
}

export function OrdnerFenster({
  auftrag,
  onAusfuehren,
  onSchliessen,
}: {
  auftrag: OrdnerAuftrag
  onAusfuehren: (name: string) => Promise<void>
  onSchliessen: () => void
}) {
  const [name, setName] = useState(auftrag.art === 'umbenennen' ? auftrag.ordner.displayName : '')
  const [fehler, setFehler] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)

  const los = async () => {
    const f = auftrag.art === 'loeschen' ? null : ordnernameFehler(name)
    if (f) return setFehler(f)
    setLaeuft(true)
    try {
      await onAusfuehren(name.trim())
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e))
      setLaeuft(false)
    }
  }

  const titel = auftrag.art === 'neu' ? 'Neuen Ordner erstellen' : auftrag.art === 'umbenennen' ? 'Ordner umbenennen' : 'Ordner löschen'
  return (
    <Fenster titel={titel} onSchliessen={onSchliessen} breite={440} hoehe={auftrag.art === 'loeschen' ? 210 : 230}>
      <form
        className="serienfrage ordnerfenster"
        onSubmit={(e) => {
          e.preventDefault()
          void los()
        }}
      >
        {auftrag.art === 'loeschen' ? (
          <p>
            Möchten Sie den Ordner «{auftrag.ordner.displayName}» löschen und den gesamten Inhalt in den Ordner «Gelöschte Elemente»
            verschieben?
          </p>
        ) : (
          <>
            <label>
              Name:
              <input autoFocus value={name} onChange={(e) => (setName(e.target.value), setFehler(null))} maxLength={255} />
            </label>
            <p className="of-ort">
              {auftrag.art === 'neu'
                ? `Ordner wird erstellt in: ${auftrag.eltern?.displayName ?? auftrag.mailbox}`
                : `Postfach: ${auftrag.mailbox}`}
            </p>
          </>
        )}
        {fehler && <p className="of-fehler">{fehler}</p>}
        <div className="sf-knoepfe">
          <button type="submit" className="tf-haupt" disabled={laeuft}>
            {auftrag.art === 'loeschen' ? 'Ja' : 'OK'}
          </button>
          <button type="button" onClick={onSchliessen}>
            {auftrag.art === 'loeschen' ? 'Nein' : 'Abbrechen'}
          </button>
        </div>
      </form>
    </Fenster>
  )
}
