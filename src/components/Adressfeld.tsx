import { forwardRef, useState } from 'react'
import { ADRESSQUELLEN, ersetzeLetzten, letzterTeil, vorschlaege, type Adressbucheintrag } from '../lib/personen.ts'

/**
 * Ein «An»- oder «Cc»-Feld mit Vorschlägen aus dem Adressbuch, wie Outlook
 * sie beim Tippen zeigt. Das Feld bleibt Text mit Semikolons — gesendet
 * werden die Adressen so, wie sie dastehen.
 */
export const Adressfeld = forwardRef<
  HTMLInputElement,
  {
    wert: string
    onWert: (v: string) => void
    buch: Adressbucheintrag[]
    label: string
    /** Mit dem angefangenen Teil nach jedem Tastendruck — etwa um im Cockpit nachzuschlagen. */
    onTippen?: (teil: string) => void
  }
>(function Adressfeld({ wert, onWert, buch, label, onTippen }, ref) {
  const [offen, setOffen] = useState(false)
  const [markiert, setMarkiert] = useState(0)
  const teil = letzterTeil(wert)
  const liste = offen && !teil.includes('@') ? vorschlaege(buch, teil) : []
  const id = `vorschlaege-${label}`

  const nimm = (e: Adressbucheintrag) => {
    onWert(ersetzeLetzten(wert, e.adresse))
    setMarkiert(0)
  }

  return (
    <div className="adressfeld">
      <input
        ref={ref}
        value={wert}
        aria-label={label}
        role="combobox"
        aria-expanded={liste.length > 0}
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={liste.length ? `${id}-${markiert}` : undefined}
        onChange={(e) => {
          onWert(e.target.value)
          onTippen?.(letzterTeil(e.target.value))
          setOffen(true)
          setMarkiert(0)
        }}
        onBlur={() => setOffen(false)}
        onKeyDown={(e) => {
          if (!liste.length) return
          if (e.key === 'ArrowDown') e.preventDefault(), setMarkiert((m) => Math.min(liste.length - 1, m + 1))
          else if (e.key === 'ArrowUp') e.preventDefault(), setMarkiert((m) => Math.max(0, m - 1))
          else if (e.key === 'Enter' || e.key === 'Tab') e.preventDefault(), nimm(liste[Math.min(markiert, liste.length - 1)])
          else if (e.key === 'Escape') e.stopPropagation(), setOffen(false)
        }}
      />
      {liste.length > 0 && (
        <ul className="af-liste" id={id} role="listbox" aria-label={`Vorschläge für ${label}`}>
          {liste.map((e, i) => (
            <li
              key={e.adresse}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === markiert}
              className={i === markiert ? 'markiert' : ''}
              // mousedown statt click: Sonst schliesst das Verlassen des Feldes die Liste vorher.
              onMouseDown={(ev) => {
                ev.preventDefault()
                nimm(e)
              }}
              onMouseEnter={() => setMarkiert(i)}
            >
              <span className="af-name">{e.name || e.adresse}</span>
              <span className="af-adresse">{e.adresse}</span>
              <span className="af-quelle">{e.zusatz || ADRESSQUELLEN[e.quelle]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
})
