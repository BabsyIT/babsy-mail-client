import { Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, Tooltip } from '@fluentui/react-components'
import { ChevronDown16Regular, ChevronUp16Regular } from '@fluentui/react-icons'
import type { ReactElement } from 'react'

/**
 * Das Menüband wie in Outlook 2024: Reiter, darunter benannte Gruppen mit
 * grossen und kleinen Schaltflächen. Umschaltbar auf das vereinfachte,
 * einzeilige Menüband.
 *
 * Die Befehle kommen als Daten herein (`menuebandInhalt.tsx`), damit dasselbe
 * Gerüst auch im Verfassen-Fenster mit eigenen Reitern dient.
 */

export interface Befehl {
  id: string
  label: string
  icon: ReactElement
  /** Gross: Symbol oben, Beschriftung darunter. Klein: in Spalten zu dritt. */
  groesse: 'gross' | 'klein'
  keytip?: string
  aktion?: () => void
  deaktiviert?: boolean
  gedrueckt?: boolean
  tooltip?: string
  /** Aufklappmenü. Mit `aktion` zusammen eine geteilte Schaltfläche. */
  menu?: { label: string; aktion: () => void; gewaehlt?: boolean; deaktiviert?: boolean }[]
  /** Im vereinfachten Menüband ausblenden (dort stehen nur die häufigen). */
  nurKlassisch?: boolean
}

export interface Gruppe {
  label: string
  befehle: Befehl[]
}

export interface Reiter {
  id: string
  label: string
  keytip: string
  gruppen: Gruppe[]
}

export type KeytipStufe = null | 'reiter' | { reiter: string }

interface Props {
  reiter: Reiter[]
  aktiv: string
  onReiter: (id: string) => void
  /** «Datei» öffnet die Backstage-Ansicht statt eines Reiters. */
  datei?: { label: string; keytip: string; aktion: () => void }
  layout: 'klassisch' | 'vereinfacht'
  onLayout: (l: 'klassisch' | 'vereinfacht') => void
  keytips: KeytipStufe
}

function Keytip({ text, sichtbar }: { text?: string; sichtbar: boolean }) {
  if (!sichtbar || !text) return null
  return <span className="keytip">{text}</span>
}

function Schaltflaeche({ b, keytip, vereinfacht }: { b: Befehl; keytip: boolean; vereinfacht: boolean }) {
  const klasse = [
    'mb-befehl',
    vereinfacht ? 'mb-einfach' : b.groesse === 'gross' ? 'mb-gross' : 'mb-klein',
    b.gedrueckt ? 'mb-gedrueckt' : '',
  ].join(' ')

  const inhalt = (
    <>
      <span className="mb-icon">{b.icon}</span>
      <span className="mb-label">
        {b.label}
        {b.menu && !b.aktion && <ChevronDown16Regular className="mb-pfeil" />}
      </span>
    </>
  )

  const knopf = (onClick?: () => void) => (
    <button
      type="button"
      className={klasse}
      disabled={b.deaktiviert}
      onClick={onClick}
      aria-pressed={b.gedrueckt}
      data-befehl={b.id}
    >
      {inhalt}
      <Keytip text={b.keytip} sichtbar={keytip} />
    </button>
  )

  const menuListe = (
    <MenuPopover>
      <MenuList>
        {(b.menu ?? []).map((m) => (
          <MenuItem key={m.label} onClick={m.aktion} disabled={m.deaktiviert}>
            {m.gewaehlt ? '✓ ' : ''}
            {m.label}
          </MenuItem>
        ))}
      </MenuList>
    </MenuPopover>
  )

  let element: ReactElement
  if (b.menu && b.aktion) {
    // Geteilte Schaltfläche: links die Aktion, rechts der Pfeil zum Menü —
    // wie «Neue E-Mail» in Outlook.
    element = (
      <span className={`mb-geteilt ${vereinfacht ? 'mb-einfach' : b.groesse === 'gross' ? 'mb-gross' : 'mb-klein'}`}>
        {knopf(b.aktion)}
        <Menu positioning="below-start">
          <MenuTrigger disableButtonEnhancement>
            <button type="button" className="mb-teilpfeil" aria-label={`${b.label} – weitere`} disabled={b.deaktiviert}>
              {/* Gross: Beschriftung unter dem Symbol gehört zum Pfeilteil, wie in Office. */}
              {!vereinfacht && b.groesse === 'gross' && <span className="mb-teil-label">{b.label}</span>}
              <ChevronDown16Regular />
            </button>
          </MenuTrigger>
          {menuListe}
        </Menu>
      </span>
    )
  } else if (b.menu) {
    element = (
      <Menu positioning="below-start">
        <MenuTrigger disableButtonEnhancement>{knopf()}</MenuTrigger>
        {menuListe}
      </Menu>
    )
  } else {
    element = knopf(b.aktion)
  }

  return b.tooltip ? (
    <Tooltip content={b.tooltip} relationship="description" positioning="below" withArrow>
      {element}
    </Tooltip>
  ) : (
    element
  )
}

/** Kleine Schaltflächen stehen in Spalten zu dritt untereinander. */
function spalten(befehle: Befehl[]): Befehl[][] {
  const ergebnis: Befehl[][] = []
  let kleine: Befehl[] = []
  for (const b of befehle) {
    if (b.groesse === 'gross') {
      if (kleine.length) ergebnis.push(kleine), (kleine = [])
      ergebnis.push([b])
    } else {
      kleine.push(b)
      if (kleine.length === 3) ergebnis.push(kleine), (kleine = [])
    }
  }
  if (kleine.length) ergebnis.push(kleine)
  return ergebnis
}

export function Menueband({ reiter, aktiv, onReiter, datei, layout, onLayout, keytips }: Props) {
  const aktuell = reiter.find((r) => r.id === aktiv) ?? reiter[0]
  const vereinfacht = layout === 'vereinfacht'
  const befehlKeytips = typeof keytips === 'object' && keytips?.reiter === aktuell.id

  return (
    <div className={`menueband ${vereinfacht ? 'vereinfacht' : 'klassisch'}`}>
      <div className="mb-reiterleiste" role="tablist">
        {datei && (
          <button type="button" className="mb-reiter mb-datei" onClick={datei.aktion}>
            {datei.label}
            <Keytip text={datei.keytip} sichtbar={keytips === 'reiter'} />
          </button>
        )}
        {reiter.map((r) => (
          <button
            type="button"
            role="tab"
            key={r.id}
            aria-selected={r.id === aktuell.id}
            className={`mb-reiter ${r.id === aktuell.id ? 'aktiv' : ''}`}
            onClick={() => onReiter(r.id)}
          >
            {r.label}
            <Keytip text={r.keytip} sichtbar={keytips === 'reiter'} />
          </button>
        ))}
      </div>
      <div className="mb-flaeche" role="tabpanel">
        <div className="mb-gruppen">
          {aktuell.gruppen.map((g, gi) => {
            const befehle = vereinfacht ? g.befehle.filter((b) => !b.nurKlassisch) : g.befehle
            if (befehle.length === 0) return null
            return (
              <div className="mb-gruppe" key={g.label}>
                {vereinfacht && gi > 0 && <span className="mb-trenner-einfach" />}
                <div className="mb-gruppe-inhalt">
                  {vereinfacht
                    ? befehle.map((b) => (
                        <Schaltflaeche key={b.id} b={b} keytip={befehlKeytips} vereinfacht />
                      ))
                    : spalten(befehle).map((spalte, si) => (
                        <div className="mb-spalte" key={si}>
                          {spalte.map((b) => (
                            <Schaltflaeche key={b.id} b={b} keytip={befehlKeytips} vereinfacht={false} />
                          ))}
                        </div>
                      ))}
                </div>
                {!vereinfacht && <div className="mb-gruppe-label">{g.label}</div>}
              </div>
            )
          })}
        </div>
        <Tooltip
          content={vereinfacht ? 'Klassisches Menüband' : 'Vereinfachtes Menüband'}
          relationship="label"
          positioning="below-end"
        >
          <button
            type="button"
            className="mb-layout"
            onClick={() => onLayout(vereinfacht ? 'klassisch' : 'vereinfacht')}
          >
            {vereinfacht ? <ChevronDown16Regular /> : <ChevronUp16Regular />}
          </button>
        </Tooltip>
      </div>
    </div>
  )
}
