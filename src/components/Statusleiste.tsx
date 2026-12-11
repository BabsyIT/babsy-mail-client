import { Tooltip } from '@fluentui/react-components'
import { PanelBottom20Regular, PanelRight20Regular } from '@fluentui/react-icons'
import type { Lesebereich } from './menuebandInhalt.tsx'

export function Statusleiste({
  elemente,
  ungelesen,
  status,
  quelle,
  lesebereich,
  onLesebereich,
  zoom,
  onZoom,
}: {
  elemente: number
  ungelesen: number
  status: string
  quelle: string
  lesebereich: Lesebereich
  onLesebereich: (l: Lesebereich) => void
  zoom: number
  onZoom: (z: number) => void
}) {
  return (
    <footer className="statusleiste">
      <span>Elemente: {elemente}</span>
      {ungelesen > 0 && <span>Ungelesen: {ungelesen}</span>}
      <span className="sl-fueller" />
      <span>{status}</span>
      <span>Verbunden mit: {quelle}</span>
      <Tooltip content="Lesebereich rechts" relationship="label">
        <button type="button" className={lesebereich === 'rechts' ? 'aktiv' : ''} onClick={() => onLesebereich('rechts')}>
          <PanelRight20Regular />
        </button>
      </Tooltip>
      <Tooltip content="Lesebereich unten" relationship="label">
        <button type="button" className={lesebereich === 'unten' ? 'aktiv' : ''} onClick={() => onLesebereich('unten')}>
          <PanelBottom20Regular />
        </button>
      </Tooltip>
      <span className="sl-zoom">
        <button type="button" onClick={() => onZoom(Math.max(80, zoom - 10))} aria-label="Verkleinern">
          −
        </button>
        <input
          type="range"
          min={80}
          max={150}
          step={10}
          value={zoom}
          onChange={(e) => onZoom(Number(e.target.value))}
          aria-label="Zoom"
        />
        <button type="button" onClick={() => onZoom(Math.min(150, zoom + 10))} aria-label="Vergrössern">
          +
        </button>
        <span className="sl-prozent">{zoom} %</span>
      </span>
    </footer>
  )
}
