import type { OrdnerAuftrag } from './OrdnerFenster.tsx'
import { Menu, MenuItem, MenuList, MenuPopover, Tooltip, type PositioningImperativeRef } from '@fluentui/react-components'
import {
  Archive20Regular,
  ChevronDown16Regular,
  ChevronLeft20Regular,
  ChevronRight16Regular,
  Delete20Regular,
  Drafts20Regular,
  Folder20Regular,
  MailArrowUp20Regular,
  MailInbox20Regular,
  MailProhibited20Regular,
  Send20Regular,
} from '@fluentui/react-icons'
import { useRef, useState, type DragEvent, type ReactElement } from 'react'
import type { Mailbox, MailFolder, WellKnownFolder } from '../data/types.ts'
import { ordnerbaum, type OrdnerKnoten } from '../lib/darstellung.ts'

export const ZIEHFORMAT = 'application/x-babsy-mail'

/**
 * Beim Überfahren gibt der Browser nur die Datentypen preis, nicht die Daten.
 * Das Herkunftspostfach steckt darum zusätzlich im Typ, damit fremde
 * Postfächer gar nicht erst als Ablageziel aufleuchten.
 */
export const ziehTypFuer = (mailbox: string) => `${ZIEHFORMAT}-${mailbox.toLowerCase()}`

const SYMBOLE: Record<WellKnownFolder, ReactElement> = {
  inbox: <MailInbox20Regular />,
  drafts: <Drafts20Regular />,
  sentitems: <Send20Regular />,
  deleteditems: <Delete20Regular />,
  archive: <Archive20Regular />,
  junkemail: <MailProhibited20Regular />,
  outbox: <MailArrowUp20Regular />,
}

export interface Auswahl {
  mailbox: string
  ordnerId: string
}

interface Props {
  postfaecher: Mailbox[]
  ordnerJe: Record<string, MailFolder[]>
  auswahl: Auswahl
  onWaehle: (a: Auswahl) => void
  favoriten: string[]
  zugeklappt: Set<string>
  onKlappen: (id: string) => void
  onAblegen: (nachrichtId: string, ziel: Auswahl) => void
  onAlleGelesen: (a: Auswahl) => void
  onFavorit: (ordnerId: string) => void
  /** Neuer Unterordner, umbenennen, löschen (Rechtsklick). */
  onOrdner: (a: OrdnerAuftrag) => void
  minimiert: boolean
  onMinimieren: () => void
}

function Zaehler({ o }: { o: MailFolder }) {
  // Wie Outlook: Entwürfe zählen alle Elemente in eckigen Klammern,
  // Postausgang ebenso; sonst die Ungelesenen in Akzentfarbe.
  if (o.wellKnown === 'drafts' || o.wellKnown === 'outbox') {
    return o.totalItemCount > 0 ? <span className="ob-zahl ob-zahl-gesamt">[{o.totalItemCount}]</span> : null
  }
  return o.unreadItemCount > 0 ? <span className="ob-zahl">{o.unreadItemCount}</span> : null
}

export function Ordnerbereich(p: Props) {
  const [kontext, setKontext] = useState<{ auswahl: Auswahl; ordner: MailFolder } | null>(null)
  const kontextPos = useRef<PositioningImperativeRef>(null)
  const [ziehZiel, setZiehZiel] = useState<string | null>(null)

  if (p.minimiert) {
    const aktuell = p.ordnerJe[p.auswahl.mailbox]?.find((o) => o.id === p.auswahl.ordnerId)
    return (
      <aside className="ordnerbereich minimiert">
        <Tooltip content="Ordnerbereich erweitern" relationship="label" positioning="after">
          <button type="button" className="ob-klappknopf" onClick={p.onMinimieren}>
            <ChevronRight16Regular />
          </button>
        </Tooltip>
        <div className="ob-senkrecht">{aktuell?.displayName ?? ''}</div>
      </aside>
    )
  }

  const zieheUeber = (e: DragEvent, mailbox: string, id: string) => {
    // Zwischen Postfächern verschieben kann Graph nicht in einem Schritt —
    // darum nur innerhalb desselben Postfachs als Ziel anbieten.
    if (!e.dataTransfer.types.includes(ziehTypFuer(mailbox))) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setZiehZiel(id)
  }

  const ablegen = (e: DragEvent, ziel: Auswahl) => {
    e.preventDefault()
    setZiehZiel(null)
    const roh = e.dataTransfer.getData(ZIEHFORMAT)
    if (!roh) return
    const { mailbox, id } = JSON.parse(roh) as { mailbox: string; id: string }
    if (mailbox === ziel.mailbox) p.onAblegen(id, ziel)
  }

  const zeile = (mailbox: string, o: MailFolder, kinder: OrdnerKnoten[], tiefe: number, schluessel: string) => {
    const gewaehlt = p.auswahl.mailbox === mailbox && p.auswahl.ordnerId === o.id
    const zu = p.zugeklappt.has(schluessel)
    return (
      <li key={schluessel}>
        <div
          role="treeitem"
          aria-selected={gewaehlt}
          aria-expanded={kinder.length ? !zu : undefined}
          tabIndex={gewaehlt ? 0 : -1}
          className={`ob-zeile ${gewaehlt ? 'gewaehlt' : ''} ${ziehZiel === schluessel ? 'ziehziel' : ''} ${o.unreadItemCount > 0 && o.wellKnown !== 'drafts' ? 'ungelesen' : ''}`}
          style={{ paddingLeft: 8 + tiefe * 16 }}
          onClick={() => p.onWaehle({ mailbox, ordnerId: o.id })}
          onContextMenu={(e) => {
            e.preventDefault()
            kontextPos.current?.setTarget({
              getBoundingClientRect: () => DOMRect.fromRect({ x: e.clientX, y: e.clientY, width: 0, height: 0 }),
            })
            setKontext({ auswahl: { mailbox, ordnerId: o.id }, ordner: o })
          }}
          onDragOver={(e) => zieheUeber(e, mailbox, schluessel)}
          onDragLeave={() => setZiehZiel((z) => (z === schluessel ? null : z))}
          onDrop={(e) => ablegen(e, { mailbox, ordnerId: o.id })}
        >
          <span
            className="ob-pfeil"
            onClick={(e) => {
              e.stopPropagation()
              if (kinder.length) p.onKlappen(schluessel)
            }}
          >
            {kinder.length > 0 && (zu ? <ChevronRight16Regular /> : <ChevronDown16Regular />)}
          </span>
          <span className="ob-symbol">{o.wellKnown ? SYMBOLE[o.wellKnown] : <Folder20Regular />}</span>
          <span className="ob-name">{o.displayName}</span>
          <Zaehler o={o} />
        </div>
        {kinder.length > 0 && !zu && (
          <ul role="group">{kinder.map((k) => zeile(mailbox, k.ordner, k.kinder, tiefe + 1, `${schluessel}/${k.ordner.id}`))}</ul>
        )}
      </li>
    )
  }

  const favoritenOrdner = p.favoriten.flatMap((id) => {
    for (const [mailbox, liste] of Object.entries(p.ordnerJe)) {
      const o = liste.find((x) => x.id === id)
      if (o) return [{ mailbox, o }]
    }
    return []
  })

  return (
    <aside className="ordnerbereich" aria-label="Ordner">
      <div className="ob-kopf">
        <Tooltip content="Ordnerbereich minimieren" relationship="label">
          <button type="button" className="ob-klappknopf" onClick={p.onMinimieren}>
            <ChevronLeft20Regular />
          </button>
        </Tooltip>
      </div>
      <div className="ob-baum" role="tree">
        <ul>
          <li>
            <button type="button" className="ob-abschnitt" onClick={() => p.onKlappen('favoriten')}>
              {p.zugeklappt.has('favoriten') ? <ChevronRight16Regular /> : <ChevronDown16Regular />}
              Favoriten
            </button>
            {!p.zugeklappt.has('favoriten') && (
              <ul role="group">
                {favoritenOrdner.map(({ mailbox, o }) => {
                  const box = p.postfaecher.find((b) => b.address === mailbox)
                  // Mehrere «Posteingang» in den Favoriten unterscheidet erst der Postfachname.
                  const anzeige = { ...o, displayName: box && !box.eigenes ? `${o.displayName} – ${box.name}` : o.displayName }
                  return zeile(mailbox, anzeige, [], 0, `fav/${o.id}`)
                })}
              </ul>
            )}
          </li>
          {p.postfaecher.map((box) => {
            const zu = p.zugeklappt.has(box.address)
            return (
              <li key={box.address}>
                <button
                  type="button"
                  className="ob-abschnitt ob-postfach"
                  onClick={() => p.onKlappen(box.address)}
                  title={box.canSendAs ? box.address : `${box.address} – nur lesen, Senden als nicht erlaubt`}
                >
                  {zu ? <ChevronRight16Regular /> : <ChevronDown16Regular />}
                  <span className="ob-postfach-name">{box.eigenes ? box.address : box.name}</span>
                </button>
                {!zu && (
                  <ul role="group">
                    {ordnerbaum(p.ordnerJe[box.address] ?? []).map((k) =>
                      zeile(box.address, k.ordner, k.kinder, 0, `${box.address}/${k.ordner.id}`),
                    )}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      </div>
      <Menu
        open={!!kontext}
        onOpenChange={(_, d) => !d.open && setKontext(null)}
        positioning={{ positioningRef: kontextPos }}
      >
        <MenuPopover>
          <MenuList>
            <MenuItem onClick={() => kontext && p.onAlleGelesen(kontext.auswahl)}>Alle als gelesen markieren</MenuItem>
            <MenuItem onClick={() => kontext && p.onFavorit(kontext.ordner.id)}>
              {kontext && p.favoriten.includes(kontext.ordner.id) ? 'Aus Favoriten entfernen' : 'In Favoriten anzeigen'}
            </MenuItem>
            <MenuItem onClick={() => kontext && p.onOrdner({ art: 'neu', mailbox: kontext.auswahl.mailbox, eltern: kontext.ordner })}>
              Neuer Ordner…
            </MenuItem>
            <MenuItem
              disabled={!kontext?.ordner.bearbeitbar}
              onClick={() => kontext && p.onOrdner({ art: 'umbenennen', mailbox: kontext.auswahl.mailbox, ordner: kontext.ordner })}
            >
              Ordner umbenennen
            </MenuItem>
            <MenuItem
              disabled={!kontext?.ordner.bearbeitbar}
              onClick={() => kontext && p.onOrdner({ art: 'loeschen', mailbox: kontext.auswahl.mailbox, ordner: kontext.ordner })}
            >
              Ordner löschen
            </MenuItem>
          </MenuList>
        </MenuPopover>
      </Menu>
    </aside>
  )
}
