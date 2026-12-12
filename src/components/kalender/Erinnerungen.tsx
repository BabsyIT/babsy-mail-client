import { Alert20Regular } from '@fluentui/react-icons'
import { useEffect, useState } from 'react'
import { erinnerungsSchluessel, faelligIn, zeitspanne, type Erinnerung } from '../../lib/kalender.ts'
import { Fenster } from '../Fenster.tsx'

const ERNEUT = [
  [5, '5 Minuten'],
  [10, '10 Minuten'],
  [15, '15 Minuten'],
  [30, '30 Minuten'],
  [60, '1 Stunde'],
  [240, '4 Stunden'],
  [1440, '1 Tag'],
] as const

/**
 * Das Erinnerungsfenster wie in Outlook: Liste der fälligen Termine,
 * «Alle schliessen», «Öffnen», «Schliessen» und «Erneut erinnern in …».
 */
export function Erinnerungen({
  liste,
  jetzt,
  onOeffnen,
  onSchliessen,
  onZurueckstellen,
}: {
  liste: Erinnerung[]
  jetzt: Date
  onOeffnen: (e: Erinnerung) => void
  onSchliessen: (schluessel: string[]) => void
  onZurueckstellen: (schluessel: string[], minuten: number) => void
}) {
  const [gewaehlt, setGewaehlt] = useState(() => erinnerungsSchluessel(liste[0].termin))
  const [minuten, setMinuten] = useState(5)
  const aktuell = liste.find((e) => erinnerungsSchluessel(e.termin) === gewaehlt) ?? liste[0]
  useEffect(() => {
    if (!liste.some((e) => erinnerungsSchluessel(e.termin) === gewaehlt)) setGewaehlt(erinnerungsSchluessel(liste[0].termin))
  }, [liste, gewaehlt])
  const s = erinnerungsSchluessel(aktuell.termin)

  return (
    <Fenster
      titel={`${liste.length} Erinnerung${liste.length > 1 ? 'en' : ''}`}
      onSchliessen={() => onZurueckstellen(liste.map((e) => erinnerungsSchluessel(e.termin)), 5)}
      breite={520}
      hoehe={380}
    >
      <div className="erinnerungen">
        <div className="er-kopf">
          <Alert20Regular />
          <div>
            <strong>{aktuell.termin.betreff}</strong>
            <div>{zeitspanne(aktuell.termin)}</div>
            {aktuell.termin.ort && <div>{aktuell.termin.ort}</div>}
          </div>
        </div>
        <table className="er-liste">
          <thead>
            <tr>
              <th>Betreff</th>
              <th>Fällig in</th>
            </tr>
          </thead>
          <tbody>
            {liste.map((e) => {
              const k = erinnerungsSchluessel(e.termin)
              return (
                <tr key={k} aria-selected={k === s} onClick={() => setGewaehlt(k)} onDoubleClick={() => onOeffnen(e)}>
                  <td>{e.termin.betreff}</td>
                  <td>{faelligIn(e.termin, jetzt)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <div className="er-knoepfe">
          <button type="button" onClick={() => onSchliessen(liste.map((e) => erinnerungsSchluessel(e.termin)))}>
            Alle schliessen
          </button>
          <span />
          <button type="button" onClick={() => onOeffnen(aktuell)}>
            Element öffnen
          </button>
          <button type="button" className="tf-haupt" onClick={() => onSchliessen([s])}>
            Schliessen
          </button>
        </div>
        <div className="er-erneut">
          <label>
            Klicken Sie auf «Erneut erinnern», um in folgendem Zeitraum erneut erinnert zu werden:
            <select value={minuten} onChange={(e) => setMinuten(Number(e.target.value))}>
              {ERNEUT.map(([m, text]) => (
                <option key={m} value={m}>
                  {text}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => onZurueckstellen([s], minuten)}>
            Erneut erinnern
          </button>
        </div>
      </div>
    </Fenster>
  )
}
