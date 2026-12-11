import { Dismiss16Regular, Maximize16Regular, Subtract16Regular } from '@fluentui/react-icons'
import { useEffect, type ReactNode } from 'react'
import { istMac } from '../lib/einstellungen.ts'
import { fensterAktionen } from '../lib/fenster.ts'

/**
 * Rahmen eines eigenen Systemfensters (Lesen, Verfassen): schmale Titelleiste
 * mit Symbol, Titel und Fensterknöpfen — dieselbe Form wie `Fenster`, aber
 * über das ganze Fenster und zum Verschieben des echten Fensters.
 */
export function EigenesFenster({ titel, onSchliessen, children }: { titel: string; onSchliessen: () => void; children: ReactNode }) {
  useEffect(() => {
    fensterAktionen.titel(titel)
  }, [titel])

  return (
    <div className="eigenes-fenster">
      <div className={`fenster-titel ${istMac ? 'mac' : ''}`} data-tauri-drag-region>
        {!istMac && <img src="/icon.svg" alt="" className="tl-symbol" />}
        <span className="fenster-name" data-tauri-drag-region>
          {titel}
        </span>
        {!istMac && (
          <div className="tl-fenster">
            <button type="button" aria-label="Minimieren" onClick={fensterAktionen.minimieren}>
              <Subtract16Regular />
            </button>
            <button type="button" aria-label="Maximieren" onClick={fensterAktionen.maximieren}>
              <Maximize16Regular />
            </button>
            <button type="button" aria-label="Schliessen" className="tl-schliessen" onClick={onSchliessen}>
              <Dismiss16Regular />
            </button>
          </div>
        )}
      </div>
      <div className="fenster-inhalt">{children}</div>
    </div>
  )
}
