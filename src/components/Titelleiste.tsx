import { Tooltip } from '@fluentui/react-components'
import {
  ArrowSync20Regular,
  ArrowUndo20Regular,
  Dismiss16Regular,
  Maximize16Regular,
  Search20Regular,
  Subtract16Regular,
} from '@fluentui/react-icons'
import type { RefObject } from 'react'
import { fensterAktionen } from '../lib/fenster.ts'

interface Props {
  titel: string
  suche: string
  onSuche: (s: string) => void
  sucheRef: RefObject<HTMLInputElement | null>
  onSendenEmpfangen: () => void
  onRueckgaengig: () => void
  rueckgaengigMoeglich: boolean
  /** Fensterknöpfe zeichnen wir unter Windows und Linux selbst; macOS hat seine eigenen links. */
  fensterknoepfe: boolean
}

/**
 * Titelleiste wie in Outlook 2024: Programmsymbol und Schnellzugriff links,
 * die Suche in der Mitte, rechts die Fensterknöpfe.
 *
 * In Tauri ist sie zugleich der Griff zum Verschieben des Fensters
 * (`data-tauri-drag-region`). Unter Windows und Linux zeichnen wir die
 * Fensterknöpfe selbst (`decorations: false`), unter macOS bleiben die des
 * Systems (`tauri.macos.conf.json`).
 */
export function Titelleiste(p: Props) {
  return (
    // Unter macOS stehen die Ampelknöpfe des Systems links über der Leiste.
    <header className={`titelleiste ${p.fensterknoepfe ? '' : 'mac'}`} data-tauri-drag-region>
      <div className="tl-links" data-tauri-drag-region>
        <img src="/icon.svg" alt="" className="tl-symbol" />
        <Tooltip content="Alle Ordner senden/empfangen (F9)" relationship="label">
          <button type="button" className="tl-knopf" onClick={p.onSendenEmpfangen}>
            <ArrowSync20Regular />
          </button>
        </Tooltip>
        <Tooltip content="Rückgängig (Strg+Z)" relationship="label">
          <button type="button" className="tl-knopf" onClick={p.onRueckgaengig} disabled={!p.rueckgaengigMoeglich}>
            <ArrowUndo20Regular />
          </button>
        </Tooltip>
      </div>
      <div className="tl-mitte" data-tauri-drag-region>
        <label className="tl-suche">
          <Search20Regular />
          <input
            ref={p.sucheRef}
            type="search"
            placeholder="Suchen"
            value={p.suche}
            onChange={(e) => p.onSuche(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && (p.onSuche(''), e.currentTarget.blur())}
            aria-label="Suchen (Strg+E)"
          />
        </label>
      </div>
      <div className="tl-rechts" data-tauri-drag-region>
        <span className="tl-titel" data-tauri-drag-region>
          {p.titel}
        </span>
        {p.fensterknoepfe && (
          <div className="tl-fenster">
            <button type="button" aria-label="Minimieren" onClick={fensterAktionen.minimieren}>
              <Subtract16Regular />
            </button>
            <button type="button" aria-label="Maximieren" onClick={fensterAktionen.maximieren}>
              <Maximize16Regular />
            </button>
            <button type="button" aria-label="Schliessen" className="tl-schliessen" onClick={fensterAktionen.schliessen}>
              <Dismiss16Regular />
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
