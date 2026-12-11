import { Tooltip } from '@fluentui/react-components'
import {
  Calendar24Regular,
  Mail24Filled,
  Mail24Regular,
  MoreHorizontal20Regular,
  People24Regular,
  TaskListSquareLtr24Regular,
} from '@fluentui/react-icons'
import type { ReactElement } from 'react'

export type Modul = 'mail' | 'kalender' | 'personen' | 'aufgaben'

const MODULE: { id: Modul; label: string; kuerzel: string; icon: ReactElement; aktivIcon?: ReactElement }[] = [
  { id: 'mail', label: 'E-Mail', kuerzel: 'Strg+1', icon: <Mail24Regular />, aktivIcon: <Mail24Filled /> },
  { id: 'kalender', label: 'Kalender', kuerzel: 'Strg+2', icon: <Calendar24Regular /> },
  { id: 'personen', label: 'Personen', kuerzel: 'Strg+3', icon: <People24Regular /> },
  { id: 'aufgaben', label: 'Aufgaben', kuerzel: 'Strg+4', icon: <TaskListSquareLtr24Regular /> },
]

/**
 * Die senkrechte Leiste ganz links — seit dem Microsoft-365-Update von 2023
 * steht sie in Outlook dort statt unter dem Ordnerbaum.
 */
export function Navigationsleiste({
  modul,
  onModul,
  ungelesen,
}: {
  modul: Modul
  onModul: (m: Modul) => void
  ungelesen: number
}) {
  return (
    <nav className="navleiste" aria-label="Module">
      {MODULE.map((m) => (
        <Tooltip key={m.id} content={`${m.label} (${m.kuerzel})`} relationship="label" positioning="after">
          <button
            type="button"
            className={`nav-knopf ${modul === m.id ? 'aktiv' : ''}`}
            onClick={() => onModul(m.id)}
            aria-current={modul === m.id ? 'page' : undefined}
          >
            {modul === m.id && m.aktivIcon ? m.aktivIcon : m.icon}
            {m.id === 'mail' && ungelesen > 0 && <span className="nav-zaehler">{ungelesen > 99 ? '99+' : ungelesen}</span>}
          </button>
        </Tooltip>
      ))}
      <Tooltip content="Weitere Apps" relationship="label" positioning="after">
        <button type="button" className="nav-knopf">
          <MoreHorizontal20Regular />
        </button>
      </Tooltip>
    </nav>
  )
}
