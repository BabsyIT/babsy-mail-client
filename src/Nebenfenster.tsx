import { FluentProvider, Spinner, Toast, Toaster, ToastTitle, useId, useToastController } from '@fluentui/react-components'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { EigenesFenster } from './components/EigenesFenster.tsx'
import { Lesebereich } from './components/Lesebereich.tsx'
import { Verfassen } from './components/Verfassen.tsx'
import { Abgemeldet, CockpitQuelle, Offline } from './data/cockpit.ts'
import { lokaleId } from './lib/offline.ts'
import { adressbuchLader } from './data/adressbuch.ts'
import { CockpitPersonen } from './data/personenquelle.ts'
import type { EntwurfArt, MailQuelle } from './data/quelle.ts'
import type { Anlage, Mailbox, MessageDetail } from './data/types.ts'
import { useGemerkt, useSchema } from './lib/einstellungen.ts'
import { fensterAktionen, meldeAenderung, oeffneFenster } from './lib/fenster.ts'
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
