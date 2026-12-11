import { Menu, MenuDivider, MenuItem, MenuList, MenuPopover, MenuTrigger, Tooltip } from '@fluentui/react-components'
import { ChevronDown16Regular, ChevronUp16Regular, MoreHorizontal20Regular } from '@fluentui/react-icons'
import { useLayoutEffect, useRef, useState, type ReactElement } from 'react'
import { zuzuklappen } from '../lib/menueband.ts'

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
  menu?: Menuepunkt[]
  /** Im vereinfachten Menüband ausblenden (dort stehen nur die häufigen). */
  nurKlassisch?: boolean
}

export interface Menuepunkt {
  label: string
  aktion: () => void
  gewaehlt?: boolean
  deaktiviert?: boolean
  /** Farbfeld vor dem Eintrag, etwa bei Kategorien. */
  farbe?: string
  /** Trennlinie über dem Eintrag. */
  trenner?: boolean
}

/** Die Punkte eines Aufklappmenüs, im Menüband und in zugeklappten Gruppen gleich. */
function Menuepunkte({ punkte }: { punkte: Menuepunkt[] }) {
  return (
    <>
      {punkte.map((m) => [
        m.trenner && <MenuDivider key={`${m.label}-trenner`} />,
        <MenuItem
          key={m.label}
          onClick={m.aktion}
          disabled={m.deaktiviert}
          icon={m.farbe ? <span className="mb-farbe" style={{ background: m.farbe }} /> : undefined}
        >
          {m.gewaehlt ? '✓ ' : ''}
          {m.label}
        </MenuItem>,
      ])}
    </>
  )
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
        <Menuepunkte punkte={b.menu ?? []} />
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

/** Die Befehle einer Gruppe als Menüeinträge — für eine zugeklappte Gruppe. */
function Eintraege({ befehle }: { befehle: Befehl[] }) {
  return (
    <>
      {befehle.map((b) =>
        b.menu ? (
          <Menu key={b.id}>
            <MenuTrigger disableButtonEnhancement>
              <MenuItem icon={b.icon} disabled={b.deaktiviert}>
                {b.label}
              </MenuItem>
            </MenuTrigger>
            <MenuPopover>
              <MenuList>
                {b.aktion && <MenuItem onClick={b.aktion}>{b.label}</MenuItem>}
                <Menuepunkte punkte={b.menu} />
              </MenuList>
            </MenuPopover>
          </Menu>
        ) : (
          <MenuItem key={b.id} icon={b.icon} onClick={b.aktion} disabled={b.deaktiviert}>
            {b.label}
          </MenuItem>
        ),
      )}
    </>
  )
}

/**
 * Zugeklappte Gruppe wie in Office: eine grosse Schaltfläche mit dem Symbol
 * des ersten Befehls und dem Gruppennamen; das Menü zeigt die ganze Gruppe.
 */
function ZugeklappteGruppe({ g, befehle }: { g: Gruppe; befehle: Befehl[] }) {
  return (
    <div className="mb-gruppe mb-gruppe-zu">
      <div className="mb-gruppe-inhalt">
        <Menu positioning="below-start">
          <MenuTrigger disableButtonEnhancement>
            <button type="button" className="mb-befehl mb-gross">
              <span className="mb-icon">{befehle[0].icon}</span>
              <span className="mb-label">
                {g.label}
                <ChevronDown16Regular className="mb-pfeil" />
              </span>
            </button>
          </MenuTrigger>
          <MenuPopover>
            <MenuList>
              <Eintraege befehle={befehle} />
            </MenuList>
          </MenuPopover>
        </Menu>
      </div>
      <div className="mb-gruppe-label">{g.label}</div>
    </div>
  )
}

/** Breite einer zugeklappten Gruppe bzw. des «Weitere»-Knopfs im vereinfachten Menüband. */
const ZU_BREITE = { klassisch: 76, vereinfacht: 40 }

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

  const gruppen = aktuell.gruppen
    .map((g) => ({ g, befehle: vereinfacht ? g.befehle.filter((b) => !b.nurKlassisch) : g.befehle }))
    .filter((x) => x.befehle.length > 0)

  // Überlauf: Zuerst alles offen zeichnen und die Breiten merken, dann so
  // viele Gruppen von rechts zuklappen, wie nötig. Die gemerkten Breiten
  // gelten, bis Reiter oder Layout wechseln — so springt nichts beim Ziehen.
  const flaeche = useRef<HTMLDivElement>(null)
  const breiten = useRef<number[] | null>(null)
  const [zu, setZu] = useState(0)
  const schluessel = `${aktuell.id}|${layout}|${gruppen.map((x) => `${x.g.label}:${x.befehle.length}`).join(',')}`
  const [gemessenFuer, setGemessenFuer] = useState('')

  useLayoutEffect(() => {
    if (gemessenFuer !== schluessel) {
      breiten.current = null
      setZu(0)
      setGemessenFuer(schluessel)
      return
    }
    const el = flaeche.current
    if (!el) return
    if (!breiten.current) {
      breiten.current = [...el.querySelectorAll<HTMLElement>(':scope > .mb-gruppe')].map((g) => g.offsetWidth)
    }
    const rechnen = () => {
      if (!breiten.current) return
      setZu(zuzuklappen(breiten.current, el.clientWidth, ZU_BREITE[layout], vereinfacht))
    }
    rechnen()
    const ro = new ResizeObserver(rechnen)
    ro.observe(el)
    return () => ro.disconnect()
  }, [schluessel, gemessenFuer, layout, vereinfacht])

  const offen = gruppen.slice(0, gruppen.length - zu)
  const zugeklappt = gruppen.slice(gruppen.length - zu)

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
        <div className="mb-gruppen" ref={flaeche}>
          {offen.map(({ g, befehle }, gi) => (
            <div className="mb-gruppe" key={g.label}>
              {vereinfacht && gi > 0 && <span className="mb-trenner-einfach" />}
              <div className="mb-gruppe-inhalt">
                {vereinfacht
                  ? befehle.map((b) => <Schaltflaeche key={b.id} b={b} keytip={befehlKeytips} vereinfacht />)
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
          ))}
          {!vereinfacht && zugeklappt.map(({ g, befehle }) => <ZugeklappteGruppe key={g.label} g={g} befehle={befehle} />)}
          {vereinfacht && zugeklappt.length > 0 && (
            <div className="mb-gruppe mb-weitere">
              <Menu positioning="below-end">
                <MenuTrigger disableButtonEnhancement>
                  <button type="button" className="mb-befehl mb-einfach" aria-label="Weitere Befehle">
                    <span className="mb-icon">
                      <MoreHorizontal20Regular />
                    </span>
                  </button>
                </MenuTrigger>
                <MenuPopover>
                  <MenuList>
                    {zugeklappt.map(({ g, befehle }) => (
                      <Menu key={g.label}>
                        <MenuTrigger disableButtonEnhancement>
                          <MenuItem>{g.label}</MenuItem>
                        </MenuTrigger>
                        <MenuPopover>
                          <MenuList>
                            <Eintraege befehle={befehle} />
                          </MenuList>
                        </MenuPopover>
                      </Menu>
                    ))}
                  </MenuList>
                </MenuPopover>
              </Menu>
            </div>
          )}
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
