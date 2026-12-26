import { Search16Regular } from '@fluentui/react-icons'
import { useState } from 'react'
import { ADRESSQUELLEN, ersetzeLetzten, passt, type Adressbucheintrag, type Adressquelle } from '../lib/personen.ts'
import { Fenster } from './Fenster.tsx'

/**
 * «Adressbuch» aus dem Verfassen-Fenster: alle Quellen in einer Liste, mit
 * den Knöpfen «An ->» und «Cc ->» wie im Outlook-Dialog «Namen auswählen».
 */
export function Adressbuch({
  buch,
  onSuche,
  an,
  cc,
  onFertig,
  onSchliessen,
}: {
  buch: Adressbucheintrag[]
  /** Eltern und Babysitter stehen nicht im Adressbuch: Die Suche fragt das Cockpit. */
  onSuche?: (text: string) => void
  an: string
  cc: string
  onFertig: (an: string, cc: string) => void
  onSchliessen: () => void
}) {
  const [suche, setSuche] = useState('')
  const [quelle, setQuelle] = useState<Adressquelle | 'alle'>('alle')
  const [gewaehlt, setGewaehlt] = useState<string | null>(null)
  const [neuAn, setNeuAn] = useState(an)
  const [neuCc, setNeuCc] = useState(cc)
  const liste = buch.filter((e) => (quelle === 'alle' || e.quelle === quelle) && passt(suche, e.name, e.adresse, e.zusatz))
  const dazu = (feld: 'an' | 'cc', adresse = gewaehlt) => {
    if (!adresse) return
    if (feld === 'an') setNeuAn((v) => ersetzeLetzten(v.trim() && !/[;,]\s*$/.test(v) ? `${v}; ` : v, adresse))
    else setNeuCc((v) => ersetzeLetzten(v.trim() && !/[;,]\s*$/.test(v) ? `${v}; ` : v, adresse))
  }
  return (
    <Fenster titel="Namen auswählen: Adressbuch" onSchliessen={onSchliessen} breite={640} hoehe={520}>
      <div className="adressbuch">
        <div className="ab-kopf">
          <label className="pers-suche">
            <Search16Regular />
            <input
              autoFocus
              value={suche}
              onChange={(e) => (setSuche(e.target.value), onSuche?.(e.target.value))}
              placeholder="Suchen"
              aria-label="Suchen"
            />
          </label>
          <select value={quelle} onChange={(e) => setQuelle(e.target.value as Adressquelle | 'alle')} aria-label="Adressbuch">
            <option value="alle">Alle Adressbücher</option>
            {(Object.keys(ADRESSQUELLEN) as Adressquelle[]).map((q) => (
              <option key={q} value={q}>
                {ADRESSQUELLEN[q]}
              </option>
            ))}
          </select>
        </div>
        <div className="ab-tabelle" role="listbox" aria-label="Adressen">
          {liste.map((e) => (
            <div
              key={e.adresse}
              role="option"
              aria-selected={gewaehlt === e.adresse}
              className={`ab-zeile ${gewaehlt === e.adresse ? 'gewaehlt' : ''}`}
              onClick={() => setGewaehlt(e.adresse)}
              onDoubleClick={() => dazu('an', e.adresse)}
            >
              <span>{e.name}</span>
              <span>{e.adresse}</span>
              <span>{e.zusatz || ADRESSQUELLEN[e.quelle]}</span>
            </div>
          ))}
          {!liste.length && <p className="pers-leer">Keine Einträge.</p>}
        </div>
        <div className="ab-felder">
          <button type="button" onClick={() => dazu('an')} disabled={!gewaehlt}>
            An -&gt;
          </button>
          <input value={neuAn} onChange={(e) => setNeuAn(e.target.value)} aria-label="An" />
          <button type="button" onClick={() => dazu('cc')} disabled={!gewaehlt}>
            Cc -&gt;
          </button>
          <input value={neuCc} onChange={(e) => setNeuCc(e.target.value)} aria-label="Cc" />
        </div>
        <div className="sf-knoepfe">
          <button type="button" className="tf-haupt" onClick={() => onFertig(neuAn, neuCc)}>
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
