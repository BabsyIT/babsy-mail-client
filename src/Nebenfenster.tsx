import { FluentProvider, Spinner, Toast, Toaster, ToastTitle, useId, useToastController } from '@fluentui/react-components'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { EigenesFenster } from './components/EigenesFenster.tsx'
import { Lesebereich, mailDokument } from './components/Lesebereich.tsx'
import { Verfassen } from './components/Verfassen.tsx'
import { Abgemeldet, CockpitQuelle, Offline } from './data/cockpit.ts'
import { lokaleId } from './lib/offline.ts'
import { adressbuchLader } from './data/adressbuch.ts'
import { CockpitPersonen } from './data/personenquelle.ts'
import type { EntwurfArt, MailQuelle } from './data/quelle.ts'
import type { Anlage, Mailbox, MessageDetail } from './data/types.ts'
import { useGemerkt, useSchema } from './lib/einstellungen.ts'
import { druckeFenster, fensterAktionen, meldeAenderung, oeffneFenster } from './lib/fenster.ts'
import { Beispielquelle } from './data/quelle.ts'
import { inTauri } from './lib/tauri.ts'
import { groesse, langzeit } from './lib/darstellung.ts'
import type { Farbschema } from './theme.ts'

/**
 * Die eigenen Fenster für Lesen und Verfassen. Jedes ist ein eigener Webview
 * mit eigener Datenquelle; die Sitzung teilen sie über Rust mit dem
 * Hauptfenster. Was sie ändern, melden sie dem Hauptfenster (`meldeAenderung`).
 */

function useHinweis() {
  const toasterId = useId('hinweise')
  const { dispatchToast } = useToastController(toasterId)
  const hinweis = useCallback(
    (text: string) =>
      dispatchToast(
        <Toast>
          <ToastTitle>{text}</ToastTitle>
        </Toast>,
        { intent: 'info', timeout: 3500 },
      ),
    [dispatchToast],
  )
  return { toasterId, hinweis }
}

function Grundgeruest({ children, toasterId }: { children: ReactNode; toasterId: string }) {
  const [farbschema] = useGemerkt<Farbschema>('farbschema', 'bunt')
  const { schema, theme } = useSchema(farbschema)
  return (
    <FluentProvider theme={theme} className={`schema schema-${schema}`}>
      <Toaster toasterId={toasterId} position="bottom-end" />
      {children}
    </FluentProvider>
  )
}

/** Abgemeldet heisst hier: Fenster zu, das Hauptfenster zeigt die Anmeldung. */
const neueQuelle = (): MailQuelle => new CockpitQuelle(() => void fensterAktionen.zerstoeren())

const meldung = (e: unknown) => (e instanceof Error ? e.message : String(e))

/**
 * Antwort oder Weiterleitung: Entwurf anlegen, dann ein Verfassen-Fenster
 * dafür. Ohne Verbindung entsteht ein lokaler Entwurf; gesendet wandert er in
 * den Postausgang.
 */
export async function verfassenImFenster(quelle: MailQuelle, mailbox: string, art: EntwurfArt, bezugId?: string) {
  try {
    const id = await quelle.entwurfAnlegen(mailbox, art, bezugId)
    await oeffneFenster('verfassen', { mailbox, id, art })
  } catch (e) {
    if (!(e instanceof Offline)) throw e
    await oeffneFenster('verfassen', { mailbox, id: lokaleId(), art, ...(bezugId ? { bezugId } : {}) })
  }
}

export function LeseFenster({ mailbox, id }: { mailbox: string; id: string }) {
  const { toasterId, hinweis } = useHinweis()
  const quelle = useMemo(neueQuelle, [])
  const [n, setN] = useState<MessageDetail | null>(null)
  const [bilder, setBilder] = useState(false)
  const [zoom] = useGemerkt('zoom', 100)
  const [farbschema] = useGemerkt<Farbschema>('farbschema', 'bunt')
  const { dunkel } = useSchema(farbschema)

  useEffect(() => {
    quelle.nachricht(mailbox, id, { bilder }).then(setN, (e) => hinweis(meldung(e)))
  }, [quelle, mailbox, id, bilder, hinweis])

  const versuche = (f: () => Promise<unknown>) =>
    f().catch((e) => {
      if (!(e instanceof Abgemeldet)) hinweis(meldung(e))
    })

  const antworte = (art: EntwurfArt) => versuche(() => verfassenImFenster(quelle, mailbox, art, id))

  const loesche = () =>
    versuche(async () => {
      await quelle.loeschen(mailbox, id)
      await meldeAenderung({ hinweis: '1 Element gelöscht.' })
      await fensterAktionen.zerstoeren()
    })

  const anlage = (a: Anlage, speichern: boolean) => versuche(() => quelle.anlageOeffnen(mailbox, id, a, speichern))

  // Wie Outlook: Esc schliesst das Lesefenster, die Kürzel des Hauptfensters gelten.
  useEffect(() => {
    const t = (e: KeyboardEvent) => {
      const strg = e.ctrlKey || e.metaKey
      if (e.key === 'Escape') fensterAktionen.zerstoeren()
      else if (strg && e.shiftKey && e.key.toUpperCase() === 'R') (e.preventDefault(), antworte('replyAll'))
      else if (strg && e.key.toUpperCase() === 'R') (e.preventDefault(), antworte('reply'))
      else if (strg && e.key.toUpperCase() === 'F') (e.preventDefault(), antworte('forward'))
      else if (strg && e.key.toUpperCase() === 'P') (e.preventDefault(), versuche(() => oeffneFenster('drucken', { mailbox, id, bilder: bilder ? '1' : '' })))
      else if (e.key === 'Delete') (e.preventDefault(), loesche())
    }
    window.addEventListener('keydown', t)
    return () => window.removeEventListener('keydown', t)
  })

  return (
    <Grundgeruest toasterId={toasterId}>
      <EigenesFenster titel={n ? `${n.subject} – Nachricht (HTML)` : 'Nachricht'} onSchliessen={() => fensterAktionen.zerstoeren()}>
        {n ? (
          <Lesebereich
            nachricht={n}
            laedt={false}
            dunkel={dunkel}
            zoom={zoom}
            imFenster
            onAntworten={() => antworte('reply')}
            onAllenAntworten={() => antworte('replyAll')}
            onWeiterleiten={() => antworte('forward')}
            onLoeschen={loesche}
            onAnlage={anlage}
            onBilderLaden={() => setBilder(true)}
            bilderErlaubt={bilder}
          />
        ) : (
          <Spinner className="nf-laedt" label="Nachricht wird geladen …" />
        )}
      </EigenesFenster>
    </Grundgeruest>
  )
}

export function VerfassenFenster({ mailbox, id, art, bezugId }: { mailbox: string; id: string; art: EntwurfArt; bezugId?: string }) {
  const { toasterId, hinweis } = useHinweis()
  const quelle = useMemo(neueQuelle, [])
  const [postfaecher, setPostfaecher] = useState<Mailbox[]>([])
  const entwurf = useMemo(() => ({ mailbox, id, art, bezugId }), [mailbox, id, art, bezugId])
  const adressbuch = useMemo(() => adressbuchLader(new CockpitPersonen(quelle as CockpitQuelle)), [quelle])

  useEffect(() => {
    quelle.postfaecher().then(setPostfaecher, (e) => hinweis(meldung(e)))
  }, [quelle, hinweis])

  return (
    <Grundgeruest toasterId={toasterId}>
      <Verfassen
        eigenesFenster
        quelle={quelle}
        entwurf={entwurf}
        postfaecher={postfaecher}
        adressbuch={adressbuch}
        onGesendet={async (von, wartet) => {
          await meldeAenderung({
            hinweis: wartet ? 'Keine Verbindung: Die Nachricht liegt im Postausgang und geht raus, sobald das Cockpit wieder antwortet.' : `Nachricht gesendet (von ${von}).`,
            postausgang: wartet,
          })
          await fensterAktionen.zerstoeren()
        }}
        onSchliessen={async (gespeichert) => {
          await meldeAenderung(gespeichert ? { hinweis: 'Der Entwurf liegt im Ordner «Entwürfe».' } : {})
          await fensterAktionen.zerstoeren()
        }}
        onHinweis={hinweis}
      />
    </Grundgeruest>
  )
}

/**
 * Druckansicht im Memoformat wie Outlook: Kopf mit Absender, Datum,
 * Empfängern und Anlagen, darunter der Text. Der Mailtext steht wie überall
 * in einem `iframe` ohne Skripte; `allow-same-origin` braucht es nur, um
 * seine Höhe zu messen, damit beim Drucken nichts abgeschnitten wird.
 */
export function DruckFenster({ mailbox, id, bilder }: { mailbox: string; id: string; bilder: boolean }) {
  const { toasterId, hinweis } = useHinweis()
  const quelle = useMemo(() => (inTauri() ? neueQuelle() : new Beispielquelle()), [])
  const [n, setN] = useState<MessageDetail | null>(null)
  const [hoehe, setHoehe] = useState(200)
  const rahmen = useRef<HTMLIFrameElement>(null)
  const gedruckt = useRef(false)

  useEffect(() => {
    quelle.nachricht(mailbox, id, { bilder }).then(setN, (e) => hinweis(meldung(e)))
  }, [quelle, mailbox, id, bilder, hinweis])

  useEffect(() => {
    if (n) void fensterAktionen.titel(`${n.subject || '(kein Betreff)'} – Drucken`)
  }, [n])

  const drucken = () => druckeFenster().catch((e) => hinweis(`Drucken ging nicht: ${meldung(e)}`))

  const geladen = () => {
    const d = rahmen.current?.contentDocument
    // Die Höhe des Inhalts, nicht des Rahmens: `scrollHeight` wäre nie kleiner als die 400 px zu Beginn.
    if (d?.body) setHoehe(Math.ceil(d.body.getBoundingClientRect().height) + 8)
    // Wie Outlook mit Strg+P: gleich der Druckdialog. Bilder brauchen einen Augenblick.
    if (!gedruckt.current) {
      gedruckt.current = true
      setTimeout(drucken, 400)
    }
  }

  return (
    <Grundgeruest toasterId={toasterId}>
      <div className="druck">
        <div className="druck-leiste">
          <button type="button" className="tf-haupt" onClick={drucken} disabled={!n}>
            Drucken
          </button>
          <button type="button" onClick={() => (inTauri() ? fensterAktionen.zerstoeren() : window.close())}>
            Schliessen
          </button>
        </div>
        {n ? (
          <article className="druck-seite">
            <h1>{n.subject || '(kein Betreff)'}</h1>
            <table className="druck-kopf">
              <tbody>
                <tr>
                  <th>Von:</th>
                  <td>{n.from ? `${n.from.name} <${n.from.address}>` : ''}</td>
                </tr>
                <tr>
                  <th>Gesendet:</th>
                  <td>{langzeit(new Date(n.receivedAt))}</td>
                </tr>
                <tr>
                  <th>An:</th>
                  <td>{n.toRecipients.join('; ')}</td>
                </tr>
                {n.ccRecipients.length > 0 && (
                  <tr>
                    <th>Cc:</th>
                    <td>{n.ccRecipients.join('; ')}</td>
                  </tr>
                )}
                {n.attachments.length > 0 && (
                  <tr>
                    <th>Anlagen:</th>
                    <td>{n.attachments.map((a) => `${a.name} (${groesse(a.size)})`).join('; ')}</td>
                  </tr>
                )}
              </tbody>
            </table>
            <iframe
              ref={rahmen}
              title="Nachrichtentext"
              sandbox="allow-same-origin"
              srcDoc={mailDokument(n, false, 100, bilder)}
              style={{ height: hoehe }}
              onLoad={geladen}
            />
          </article>
        ) : (
          <Spinner className="nf-laedt" label="Nachricht wird geladen …" />
        )}
      </div>
    </Grundgeruest>
  )
}
