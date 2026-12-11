import { Menu, MenuItemRadio, MenuList, MenuPopover, MenuTrigger, Tooltip } from '@fluentui/react-components'
import {
  ArrowDown16Regular,
  ArrowUp16Regular,
  Attach16Regular,
  Checkmark16Regular,
  ChevronDown16Regular,
  ChevronRight16Regular,
  Delete16Regular,
  Flag16Filled,
  Flag16Regular,
  Important16Filled,
  MailRead16Regular,
  MailUnread16Regular,
} from '@fluentui/react-icons'
import { useState } from 'react'
import type { Kennzeichnung, MessageSummary } from '../data/types.ts'
import { gruppiereNachDatum, listenzeit, type Gruppe } from '../lib/darstellung.ts'
import { ZIEHFORMAT, ziehTypFuer } from './Ordnerbereich.tsx'
import type { Sortierung } from './menuebandInhalt.tsx'

export type Filter = 'alle' | 'ungelesen'

/** Farben der Kategorien — in Etappe 2 aus der Kategorienliste des Postfachs. */
export const KATEGORIEFARBEN: Record<string, string> = {
  Vorstand: '#a71a80',
  Finanzen: '#2e9e6b',
  Kreditoren: '#e0a300',
}

interface Props {
  mailbox: string
  ordnerName: string
  nachrichten: MessageSummary[]
  jetzt: Date
  ausgewaehlt: string | null
  onWaehle: (id: string) => void
  onOeffnen: (id: string) => void
  onLoeschen: (id: string) => void
  onGelesen: (id: string, gelesen: boolean) => void
  onKennzeichnen: (id: string, f: Kennzeichnung) => void
  filter: Filter
  onFilter: (f: Filter) => void
  sortierung: Sortierung
  absteigend: boolean
  onSortierung: (s: Sortierung) => void
  onUmkehren: () => void
  suche: string
  /** Ältere Nachrichten nachladen; fehlt, wenn alles geladen ist. */
  onWeitere?: () => void
}

const SORTNAMEN: Record<Sortierung, string> = { datum: 'Datum', von: 'Von', betreff: 'Betreff' }

function sortiert(liste: MessageSummary[], s: Sortierung, ab: boolean): Gruppe<MessageSummary>[] | null {
  if (s === 'datum') return null
  const schluessel = (n: MessageSummary) => (s === 'von' ? (n.from?.name ?? '') : n.subject).toLocaleLowerCase('de-CH')
  const l = [...liste].sort((a, b) => schluessel(a).localeCompare(schluessel(b), 'de-CH') || b.receivedAt.localeCompare(a.receivedAt))
  if (!ab) l.reverse()
  // Wie Outlook: Nach Von oder Betreff gruppiert, eine Gruppe je Wert.
  const gruppen = new Map<string, MessageSummary[]>()
  for (const n of l) {
    const k = s === 'von' ? (n.from?.name ?? '(unbekannt)') : n.subject.replace(/^((AW|WG|RE|FW)\s*:\s*)+/i, '')
    gruppen.set(k, [...(gruppen.get(k) ?? []), n])
  }
  return [...gruppen].map(([titel, eintraege]) => ({ titel: titel as Gruppe<MessageSummary>['titel'], eintraege }))
}

export function Mailliste(p: Props) {
  const [zu, setZu] = useState<Set<string>>(new Set())

  const sichtbar = p.filter === 'ungelesen' ? p.nachrichten.filter((n) => !n.isRead) : p.nachrichten
  let gruppen = sortiert(sichtbar, p.sortierung, p.absteigend) ?? gruppiereNachDatum(sichtbar, p.jetzt)
  if (p.sortierung === 'datum' && !p.absteigend) {
    gruppen = [...gruppen].reverse().map((g) => ({ ...g, eintraege: [...g.eintraege].reverse() }))
  }

  return (
    <section className="mailliste" aria-label="Nachrichten">
      <div className="ml-kopf">
        <div className="ml-filter" role="tablist">
          {(['alle', 'ungelesen'] as Filter[]).map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={p.filter === f}
              className={p.filter === f ? 'aktiv' : ''}
              onClick={() => p.onFilter(f)}
            >
              {f === 'alle' ? 'Alle' : 'Ungelesen'}
            </button>
          ))}
        </div>
        <div className="ml-sortierung">
          <Menu
            checkedValues={{ sort: [p.sortierung] }}
            onCheckedValueChange={(_, d) => p.onSortierung(d.checkedItems[0] as Sortierung)}
          >
            <MenuTrigger disableButtonEnhancement>
              <button type="button" className="ml-sortknopf">
                Nach {SORTNAMEN[p.sortierung]} <ChevronDown16Regular />
              </button>
            </MenuTrigger>
            <MenuPopover>
              <MenuList>
                {(Object.keys(SORTNAMEN) as Sortierung[]).map((s) => (
                  <MenuItemRadio key={s} name="sort" value={s}>
                    {SORTNAMEN[s]}
                  </MenuItemRadio>
                ))}
              </MenuList>
            </MenuPopover>
          </Menu>
          <Tooltip content="Sortierung umkehren" relationship="label">
            <button type="button" className="ml-sortknopf" onClick={p.onUmkehren}>
              {p.absteigend ? <ArrowDown16Regular /> : <ArrowUp16Regular />}
            </button>
          </Tooltip>
        </div>
      </div>
      {p.suche && (
        <div className="ml-suchhinweis">
          Suchergebnisse für «{p.suche}» im ganzen Postfach
        </div>
      )}
      <div className="ml-liste" role="listbox" aria-label={p.ordnerName}>
        {gruppen.length === 0 && (
          <div className="ml-leer">
            {p.suche ? 'Keine Treffer.' : p.filter === 'ungelesen' ? 'Alles gelesen.' : 'In diesem Ordner gibt es nichts.'}
          </div>
        )}
        {gruppen.map((g) => (
          <div key={g.titel} className="ml-gruppe">
            <button
              type="button"
              className="ml-gruppentitel"
              onClick={() =>
                setZu((alt) => {
                  const neu = new Set(alt)
                  if (neu.has(g.titel)) neu.delete(g.titel)
                  else neu.add(g.titel)
                  return neu
                })
              }
            >
              {zu.has(g.titel) ? <ChevronRight16Regular /> : <ChevronDown16Regular />}
              {g.titel}
            </button>
            {!zu.has(g.titel) &&
              g.eintraege.map((n) => (
                <div
                  key={n.id}
                  role="option"
                  aria-selected={p.ausgewaehlt === n.id}
                  data-nachricht={n.id}
                  className={`ml-eintrag ${p.ausgewaehlt === n.id ? 'gewaehlt' : ''} ${n.isRead ? '' : 'ungelesen'} ${n.flag === 'flagged' ? 'gekennzeichnet' : ''}`}
                  onClick={() => p.onWaehle(n.id)}
                  onDoubleClick={() => p.onOeffnen(n.id)}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(ZIEHFORMAT, JSON.stringify({ mailbox: p.mailbox, id: n.id }))
                    e.dataTransfer.setData(ziehTypFuer(p.mailbox), '1')
                    e.dataTransfer.effectAllowed = 'move'
                  }}
                >
                  <div className="ml-zeile1">
                    <span className="ml-von">{n.from?.name ?? '(unbekannt)'}</span>
                    <span className="ml-symbole">
                      {n.importance === 'high' && <Important16Filled className="ml-wichtig" aria-label="Wichtig" />}
                      {n.hasAttachments && <Attach16Regular aria-label="Anlage" />}
                    </span>
                    <span className="ml-aktionen">
                      <Tooltip content="Löschen" relationship="label">
                        <button type="button" onClick={(e) => (e.stopPropagation(), p.onLoeschen(n.id))}>
                          <Delete16Regular />
                        </button>
                      </Tooltip>
                      <Tooltip content={n.isRead ? 'Als ungelesen markieren' : 'Als gelesen markieren'} relationship="label">
                        <button type="button" onClick={(e) => (e.stopPropagation(), p.onGelesen(n.id, !n.isRead))}>
                          {n.isRead ? <MailUnread16Regular /> : <MailRead16Regular />}
                        </button>
                      </Tooltip>
                    </span>
                    <Tooltip
                      content={n.flag === 'flagged' ? 'Als erledigt markieren' : n.flag === 'complete' ? 'Kennzeichnung löschen' : 'Zur Nachverfolgung kennzeichnen'}
                      relationship="label"
                    >
                      <button
                        type="button"
                        className={`ml-flagge ${n.flag ?? 'notFlagged'}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          p.onKennzeichnen(n.id, n.flag === 'flagged' ? 'complete' : n.flag === 'complete' ? 'notFlagged' : 'flagged')
                        }}
                      >
                        {n.flag === 'flagged' ? <Flag16Filled /> : n.flag === 'complete' ? <Checkmark16Regular /> : <Flag16Regular />}
                      </button>
                    </Tooltip>
                  </div>
                  <div className="ml-zeile2">
                    <span className="ml-betreff">{n.subject}</span>
                    <span className="ml-zeit">{listenzeit(new Date(n.receivedAt), p.jetzt)}</span>
                  </div>
                  <div className="ml-vorschau">{n.preview}</div>
                  {(n.categories?.length ?? 0) > 0 && (
                    <div className="ml-kategorien">
                      {n.categories!.map((k) => (
                        <span key={k} className="kategorie" style={{ ['--kat' as string]: KATEGORIEFARBEN[k] ?? '#706f6f' }}>
                          {k}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
          </div>
        ))}
        {p.onWeitere && (
          <button type="button" className="ml-weitere" onClick={p.onWeitere}>
            Weitere Elemente laden
          </button>
        )}
      </div>
    </section>
  )
}
