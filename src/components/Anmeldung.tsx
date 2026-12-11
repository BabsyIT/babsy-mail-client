import { Button, Dropdown, Field, Option, Spinner } from '@fluentui/react-components'
import { useState } from 'react'
import { anmeldungImFenster, SERVER, sitzung, type Server, type SitzungInfo } from '../lib/tauri.ts'
import { fensterAktionen } from '../lib/fenster.ts'

interface Props {
  onAngemeldet: (s: SitzungInfo) => void
  /** Grund, warum die Anmeldung wieder erscheint — etwa eine abgelaufene Sitzung. */
  hinweis?: string
  fensterknoepfe: boolean
}

/**
 * Anstelle der Kontoeinrichtung von Outlook: ein einziger Knopf. Welche
 * Postfächer jemand sieht, regelt das Cockpit.
 */
export function Anmeldung({ onAngemeldet, hinweis, fensterknoepfe }: Props) {
  const [server, setServer] = useState<Server>(() => (localStorage.getItem('babsy-mail.server') as Server) ?? 'test')
  const [wartet, setWartet] = useState<'fenster' | 'browser' | null>(null)
  const [fehler, setFehler] = useState<string | null>(null)

  const anmelden = async (weg: 'fenster' | 'browser') => {
    setFehler(null)
    setWartet(weg)
    localStorage.setItem('babsy-mail.server', server)
    try {
      onAngemeldet(await sitzung.anmelden(server, weg))
    } catch (e) {
      const t = String(e)
      if (t !== 'abgebrochen') setFehler(t)
    } finally {
      setWartet(null)
    }
  }

  const imBrowser = wartet === 'browser' || (wartet === 'fenster' && !anmeldungImFenster)

  return (
    <div className="anmeldung">
      <div className="an-leiste" data-tauri-drag-region>
        {fensterknoepfe && (
          <button type="button" className="an-zu" onClick={fensterAktionen.schliessen} aria-label="Schliessen">
            ✕
          </button>
        )}
      </div>
      <main className="an-karte">
        <img src="/icon.svg" alt="" width={64} height={64} />
        <h1>Babsy Mail</h1>
        <p className="an-text">Melden Sie sich mit Ihrem Babsy-Konto an. Passkey, Sicherheitsschlüssel und Authenticator-App funktionieren wie gewohnt.</p>
        {hinweis && !fehler && <p className="an-hinweis">{hinweis}</p>}

        {wartet ? (
          <div className="an-warten">
            <Spinner size="small" />
            <span>{imBrowser ? 'Die Anmeldung ist in Ihrem Browser geöffnet …' : 'Anmeldung läuft im Anmeldefenster …'}</span>
            <Button appearance="subtle" onClick={() => sitzung.abbrechen()}>
              Abbrechen
            </Button>
          </div>
        ) : (
          <>
            <Field label="Cockpit">
              <Dropdown
                value={`${SERVER[server].name} (${SERVER[server].host})`}
                selectedOptions={[server]}
                onOptionSelect={(_, d) => setServer(d.optionValue as Server)}
              >
                {(Object.keys(SERVER) as Server[]).map((s) => (
                  <Option key={s} value={s} text={`${SERVER[s].name} (${SERVER[s].host})`}>
                    {SERVER[s].name} ({SERVER[s].host})
                  </Option>
                ))}
              </Dropdown>
            </Field>
            <Button appearance="primary" size="large" className="an-knopf" onClick={() => anmelden('fenster')} autoFocus>
              Anmelden
            </Button>
            {anmeldungImFenster ? (
              <button type="button" className="an-link" onClick={() => anmelden('browser')}>
                Im Browser anmelden
              </button>
            ) : (
              <p className="an-klein">Die Anmeldeseite öffnet sich in Ihrem Browser.</p>
            )}
          </>
        )}
        {fehler && (
          <p className="an-fehler" role="alert">
            {fehler}
          </p>
        )}
      </main>
      <footer className="an-fuss">
        Zum ersten Mal hier? Melden Sie sich einmal im Cockpit im Browser an — erst dann kann Babsy Mail Ihre Postfächer lesen.
      </footer>
    </div>
  )
}

export type { SitzungInfo }
