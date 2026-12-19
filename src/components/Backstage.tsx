import { Avatar } from '@fluentui/react-components'
import {
  ArrowLeft24Regular,
  ArrowSync24Regular,
  DocumentText24Regular,
  Info24Regular,
  MailClock24Regular,
  Print24Regular,
  Settings24Regular,
  SignOut24Regular,
} from '@fluentui/react-icons'
import { useState } from 'react'
import type { Farbschema } from '../theme.ts'
import type { Mailbox } from '../data/types.ts'
import { hinweisAn } from '../lib/offline.ts'

type Seite = 'info' | 'drucken' | 'optionen'

interface Props {
  angemeldetAls: { name: string; address: string }
  /** Welches Cockpit — fehlt im Modell. */
  verbunden?: string
  onAbmelden?: () => void
  farbschema: Farbschema
  onFarbschema: (f: Farbschema) => void
  onZurueck: () => void
  /** Das gewählte Postfach — Abwesenheit und Regeln gelten für dieses. */
  postfach: string
  abwesend: boolean
  onAbwesenheit: () => void
  onRegeln: () => void
  /** Für die Desktop-Hinweise je Postfach. */
  postfaecher: Mailbox[]
  hinweise: Record<string, boolean>
  onHinweise: (h: Record<string, boolean>) => void
  erinnerungsHinweise: boolean
  onErinnerungsHinweise: (an: boolean) => void
  /** «Inhalt in Benachrichtigungen ausblenden» */
  hinweiseOhneInhalt: boolean
  onHinweiseOhneInhalt: (an: boolean) => void
  version: string
  /** Nur im Desktopprogramm. Gibt eine Meldung zurück. */
  onUpdatesSuchen?: () => Promise<string>
  /** Mac: Updates kommen über den App Store, das Programm sucht nicht selbst. */
  updatesUeberAppStore?: boolean
  /** Die gewählte Nachricht drucken — fehlt ohne Auswahl. */
  onDrucken?: () => void
  onSignaturen: () => void
  onQuickSteps: () => void
}

/**
 * «Datei» öffnet wie in Office die Backstage-Ansicht über dem ganzen Fenster.
 * Die Kontoeinrichtung fehlt mit Absicht: Angemeldet wird über das Cockpit,
 * welche Postfächer jemand sieht, regelt das Cockpit.
 */
export function Backstage({
  angemeldetAls,
  verbunden,
  onAbmelden,
  farbschema,
  onFarbschema,
  onZurueck,
  postfach,
  abwesend,
  onAbwesenheit,
  onRegeln,
  postfaecher,
  hinweise,
  onHinweise,
  erinnerungsHinweise,
  onErinnerungsHinweise,
  hinweiseOhneInhalt,
  onHinweiseOhneInhalt,
  version,
  onUpdatesSuchen,
  updatesUeberAppStore,
  onDrucken,
  onSignaturen,
  onQuickSteps,
}: Props) {
  const [seite, setSeite] = useState<Seite>('info')
  const [updateText, setUpdateText] = useState('')
  return (
    <div className="backstage" role="dialog" aria-label="Datei" onKeyDown={(e) => e.key === 'Escape' && onZurueck()}>
      <nav className="bs-leiste">
        <button type="button" className="bs-zurueck" onClick={onZurueck} aria-label="Zurück" autoFocus>
          <ArrowLeft24Regular />
        </button>
        {(
          [
            ['info', 'Informationen', <Info24Regular key="i" />],
            ['drucken', 'Drucken', <Print24Regular key="d" />],
            ['optionen', 'Optionen', <Settings24Regular key="o" />],
          ] as const
        ).map(([id, label, icon]) => (
          <button key={id} type="button" className={`bs-eintrag ${seite === id ? 'aktiv' : ''}`} onClick={() => setSeite(id)}>
            {icon}
            {label}
          </button>
        ))}
        <div className="bs-fuss">
          <button type="button" className="bs-eintrag" onClick={onZurueck}>
            Schliessen
          </button>
        </div>
      </nav>
      <div className="bs-inhalt">
        {seite === 'info' && (
          <>
            <h1>Kontoinformationen</h1>
            <div className="bs-konto">
              <Avatar name={angemeldetAls.name} size={48} color="brand" />
              <div>
                <div className="bs-konto-name">{angemeldetAls.name}</div>
                <div className="bs-konto-adresse">{angemeldetAls.address}</div>
                <div className="bs-konto-hinweis">
                  Angemeldet über das Babsy Management Cockpit{verbunden ? ` (${verbunden})` : ' (Microsoft 365)'}
                </div>
              </div>
            </div>
            {onAbmelden && (
              <div className="bs-kachel">
                <button type="button" className="bs-kachel-knopf" onClick={onAbmelden}>
                  <SignOut24Regular />
                  <span>Abmelden</span>
                </button>
                <div>
                  <h2>Abmelden</h2>
                  <p>Meldet Babsy Mail auf diesem Gerät ab. Die Cockpit-App auf Ihrem Telefon bleibt angemeldet.</p>
                </div>
              </div>
            )}
            <div className="bs-kachel">
              <button type="button" className={`bs-kachel-knopf ${abwesend ? 'bs-aktiv' : ''}`} onClick={onAbwesenheit}>
                <MailClock24Regular />
                <span>Automatische Antworten</span>
              </button>
              <div>
                <h2>Automatische Antworten (Abwesend)</h2>
                <p>Mit automatischen Antworten benachrichtigen Sie andere, dass Sie abwesend sind, im Urlaub sind oder E-Mail-Nachrichten nicht beantworten können.</p>
                <p className="bs-postfach">
                  Für {postfach}
                  {abwesend ? ' — zurzeit eingeschaltet.' : '.'}
                </p>
              </div>
            </div>
            <div className="bs-kachel">
              <button type="button" className="bs-kachel-knopf" onClick={onRegeln}>
                <DocumentText24Regular />
                <span>Regeln und Benachrichtigungen verwalten</span>
              </button>
              <div>
                <h2>Regeln und Benachrichtigungen</h2>
                <p>Verwenden Sie Regeln, um eingehende E-Mail-Nachrichten zu organisieren. Regeln laufen im Postfach und wirken auch, wenn Babsy Mail geschlossen ist.</p>
                <p className="bs-postfach">Für {postfach}.</p>
              </div>
            </div>
            <div className="bs-kachel">
              <button
                type="button"
                className="bs-kachel-knopf"
                disabled={!onUpdatesSuchen}
                onClick={async () => {
                  if (!onUpdatesSuchen) return
                  setUpdateText('Wird gesucht …')
                  setUpdateText(await onUpdatesSuchen())
                }}
              >
                <ArrowSync24Regular />
                <span>Updateoptionen</span>
              </button>
              <div>
                <h2>Babsy Mail-Updates</h2>
                <p>
                  Version {version}.{' '}
                  {updatesUeberAppStore
                    ? 'Updates kommen über den Mac App Store.'
                    : 'Updates werden automatisch gesucht und nach Ihrer Bestätigung installiert.'}
                </p>
                {updateText && <p className="bs-postfach">{updateText}</p>}
              </div>
            </div>
          </>
        )}
        {seite === 'drucken' && (
          <>
            <h1>Drucken</h1>
            <div className="bs-kachel">
                <button type="button" className="bs-kachel-knopf" onClick={onDrucken} disabled={!onDrucken}>
                  <Print24Regular />
                  <span>Drucken</span>
                </button>
                <div>
                  <h2>Memoformat</h2>
                  <p>
                    {onDrucken
                      ? 'Druckt die gewählte Nachricht mit Absender, Empfängern und Anlagen über den Druckdialog des Systems — dort lässt sie sich auch als PDF speichern.'
                      : 'Wählen Sie zuerst eine Nachricht aus.'}
                  </p>
                </div>
            </div>
          </>
        )}
        {seite === 'optionen' && (
          <>
            <h1>Optionen</h1>
            <h2>Office-Design</h2>
            <div className="bs-designs" role="radiogroup" aria-label="Office-Design">
              {(
                [
                  ['bunt', 'Bunt'],
                  ['weiss', 'Weiss'],
                  ['dunkelgrau', 'Dunkelgrau'],
                  ['schwarz', 'Schwarz'],
                  ['system', 'Systemeinstellung verwenden'],
                ] as [Farbschema, string][]
              ).map(([f, label]) => (
                <label key={f} className="bs-design">
                  <input type="radio" name="design" checked={farbschema === f} onChange={() => onFarbschema(f)} />
                  <span className={`bs-design-muster ${f}`} />
                  {label}
                </label>
              ))}
            </div>
            <h2>E-Mail</h2>
            <div className="bs-optionsknoepfe">
              <button type="button" onClick={onSignaturen}>
                Signaturen…
              </button>
              <button type="button" onClick={onQuickSteps}>
                QuickSteps…
              </button>
            </div>
            <h2>Nachrichteneingang</h2>
            <p className="bs-erklaerung">Beim Eintreffen neuer Nachrichten eine Desktopbenachrichtigung anzeigen — für diese Postfächer:</p>
            <div className="bs-hinweise">
              {postfaecher.map((b) => (
                <label key={b.address}>
                  <input
                    type="checkbox"
                    checked={hinweisAn(b, hinweise)}
                    onChange={(e) => onHinweise({ ...hinweise, [b.address.toLowerCase()]: e.target.checked })}
                  />
                  {b.name} <span className="bs-adresse">{b.address}</span>
                </label>
              ))}
            </div>
            <h2>Erinnerungen</h2>
            <div className="bs-hinweise">
              <label>
                <input type="checkbox" checked={erinnerungsHinweise} onChange={(e) => onErinnerungsHinweise(e.target.checked)} />
                Erinnerungen auch als Desktopbenachrichtigung anzeigen
              </label>
            </div>
            <h2>Datenschutz</h2>
            <div className="bs-hinweise">
              <label>
                <input type="checkbox" checked={hinweiseOhneInhalt} onChange={(e) => onHinweiseOhneInhalt(e.target.checked)} />
                Inhalt in Benachrichtigungen ausblenden
              </label>
            </div>
            <p className="bs-erklaerung">
              Benachrichtigungen erscheinen auch auf dem Sperrbildschirm. Eingeschaltet zeigen sie nur «Neue Nachricht» bzw. «Erinnerung» mit der Zeit — ohne Absender, Betreff und Ort.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
