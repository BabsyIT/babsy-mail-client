import { Dismiss16Regular, Maximize16Regular, Subtract16Regular } from '@fluentui/react-icons'
import { useRef, useState, type ReactNode } from 'react'

/**
 * Ein Fenster im Fenster — Platzhalter für die eigenen Fenster, die Tauri
 * später öffnet (Nachricht lesen, Nachricht verfassen). So lässt sich die
 * Bedienung schon im Browser beurteilen; die Inhalte ziehen unverändert um.
 */
export function Fenster({
  titel,
  onSchliessen,
  children,
  breite = 860,
  hoehe = 640,
}: {
  titel: string
  onSchliessen: () => void
  children: ReactNode
  breite?: number
  hoehe?: number
}) {
  const [pos, setPos] = useState(() => ({
    x: Math.max(20, (window.innerWidth - breite) / 2 + 40),
    y: Math.max(20, (window.innerHeight - hoehe) / 2),
  }))
  const zug = useRef<{ dx: number; dy: number } | null>(null)

  return (
    <div
      className="fenster"
      role="dialog"
      aria-label={titel}
      style={{ left: pos.x, top: pos.y, width: breite, height: hoehe }}
      onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), onSchliessen())}
    >
      <div
        className="fenster-titel"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return
          zug.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (!zug.current) return
          setPos({
            x: Math.min(window.innerWidth - 120, Math.max(-breite + 120, e.clientX - zug.current.dx)),
            y: Math.min(window.innerHeight - 40, Math.max(0, e.clientY - zug.current.dy)),
          })
        }}
        onPointerUp={() => (zug.current = null)}
      >
        <img src="/icon.svg" alt="" className="tl-symbol" />
        <span className="fenster-name">{titel}</span>
        <div className="tl-fenster">
          <button type="button" aria-label="Minimieren">
            <Subtract16Regular />
          </button>
          <button type="button" aria-label="Maximieren">
            <Maximize16Regular />
          </button>
          <button type="button" aria-label="Schliessen" className="tl-schliessen" onClick={onSchliessen}>
            <Dismiss16Regular />
          </button>
        </div>
      </div>
      <div className="fenster-inhalt">{children}</div>
    </div>
  )
}
