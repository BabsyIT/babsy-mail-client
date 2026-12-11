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
import { Fragment, useState } from 'react'
import type { Kennzeichnung, MessageSummary } from '../data/types.ts'
import { gruppiereNachDatum, listenzeit, type Gruppe } from '../lib/darstellung.ts'
import {
  faedenBilden,
  fadenErgaenzen,
  FILTERNAMEN,
  kategorieFarbe,
  type Faden,
  type Kategorie,
  type MailFilter,
} from '../lib/mailansicht.ts'
import { ZIEHFORMAT, ziehTypFuer } from './Ordnerbereich.tsx'
import type { Sortierung } from './menuebandInhalt.tsx'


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
  /** Gefiltert wird im Cockpit, nicht hier: sonst fehlte alles jenseits der ersten Seite. */
  filter: MailFilter | null
  onFilter: (f: MailFilter | null) => void
  /** Als Unterhaltungen anzeigen (Ansicht → Unterhaltungen). */
  unterhaltungen: boolean
  /** Fäden aus dem ganzen Postfach, nach conversationId — geladen beim Aufklappen. */
  faeden: Record<string, MessageSummary[]>
  onFadenLaden: (conversationId: string) => void
  /** Name eines Ordners, für Nachrichten eines Fadens aus anderen Ordnern. */
  nameVonOrdner: (folderId: string) => string | null
  aktuellerOrdnerId: string
  kategorien: Kategorie[]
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

/** Sieht der Betreff nach einer Antwort aus? Dann gibt es vermutlich mehr im Faden. */
const ANTWORT = /^((AW|WG|RE|FW|FWD)\s*:\s*)+/i

export function Mailliste(p: Props) {
  const [zu, setZu] = useState<Set<string>>(new Set())
  const [offen, setOffen] = useState<Set<string>>(new Set())

  // In der Unterhaltungsansicht steht je Faden die neueste Nachricht in der
  // Liste; sortiert und gruppiert wird nach ihr.
  const faeden = p.unterhaltungen ? faedenBilden(p.nachrichten) : []
  const fadenVon = new Map<string, Faden>(faeden.map((f) => [f.kopf.id, f]))
  const sichtbar = p.unterhaltungen ? faeden.map((f) => f.kopf) : p.nachrichten
  let gruppen = sortiert(sichtbar, p.sortierung, p.absteigend) ?? gruppiereNachDatum(sichtbar, p.jetzt)
  if (p.sortierung === 'datum' && !p.absteigend) {
    gruppen = [...gruppen].reverse().map((g) => ({ ...g, eintraege: [...g.eintraege].reverse() }))
  }

  const fadenUmschalten = (f: Faden) => {
    const auf = !offen.has(f.schluessel)
    setOffen((alt) => {
      const neu = new Set(alt)
      if (auf) neu.add(f.schluessel)
      else neu.delete(f.schluessel)
      return neu
    })
    if (auf && f.kopf.conversationId) p.onFadenLaden(f.kopf.conversationId)
  }

  const kategorienZeile = (n: MessageSummary) =>
    (n.categories?.length ?? 0) > 0 && (
      <div className="ml-kategorien">
        {n.categories!.map((k) => (
          <span key={k} className="kategorie" style={{ ['--kat' as string]: kategorieFarbe(k, p.kategorien) }}>
            {k}
          </span>
        ))}
      </div>
    )

  const ziehen = (n: MessageSummary) => (e: React.DragEvent) => {
    e.dataTransfer.setData(ZIEHFORMAT, JSON.stringify({ mailbox: p.mailbox, id: n.id }))
    e.dataTransfer.setData(ziehTypFuer(p.mailbox), '1')
    e.dataTransfer.effectAllowed = 'move'
  }

  const flagge = (n: MessageSummary) => (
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
  )

  /** Eine Nachricht im aufgeklappten Faden: knapp, wie in Outlook eingerückt. */
  const fadenEintrag = (n: MessageSummary) => {
    const anderswo = n.folderId && n.folderId !== p.aktuellerOrdnerId ? p.nameVonOrdner(n.folderId) : null
    return (
      <div
        key={n.id}
        role="option"
        aria-selected={p.ausgewaehlt === n.id}
        data-nachricht={n.id}
        className={`ml-eintrag ml-fadeneintrag ${p.ausgewaehlt === n.id ? 'gewaehlt' : ''} ${n.isRead ? '' : 'ungelesen'} ${anderswo ? 'anderswo' : ''}`}
        onClick={() => p.onWaehle(n.id)}
        onDoubleClick={() => p.onOeffnen(n.id)}
        draggable
        onDragStart={ziehen(n)}
      >
        <div className="ml-zeile1">
          <span className="ml-von">{n.from?.name ?? '(unbekannt)'}</span>
          <span className="ml-symbole">{n.hasAttachments && <Attach16Regular aria-label="Anlage" />}</span>
          {flagge(n)}
        </div>
        <div className="ml-zeile2">
          <span className="ml-betreff">{anderswo ?? n.preview}</span>
          <span className="ml-zeit">{listenzeit(new Date(n.receivedAt), p.jetzt)}</span>
        </div>
      </div>
    )
  }

  const leer = p.suche
    ? 'Keine Treffer.'
    : p.filter === 'ungelesen'
      ? 'Alles gelesen.'
      : p.filter
        ? `Nichts gefunden für den Filter «${FILTERNAMEN[p.filter]}».`
        : 'In diesem Ordner gibt es nichts.'

  return (
    <section className="mailliste" aria-label="Nachrichten">
      <div className="ml-kopf">
        <div className="ml-filter" role="tablist">
          {([null, 'ungelesen'] as const).map((f) => (
            <button
              key={f ?? 'alle'}
              type="button"
              role="tab"
              aria-selected={p.filter === f}
              className={p.filter === f ? 'aktiv' : ''}
              onClick={() => p.onFilter(f)}
            >
              {f ? 'Ungelesen' : 'Alle'}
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
      {p.filter && p.filter !== 'ungelesen' && (
        <div className="ml-suchhinweis ml-filterhinweis">
          Gefiltert: {FILTERNAMEN[p.filter]}
          <button type="button" onClick={() => p.onFilter(null)}>
            Filter löschen
          </button>
        </div>
      )}
      <div className="ml-liste" role="listbox" aria-label={p.ordnerName}>
        {gruppen.length === 0 && (
          <div className="ml-leer">
            {leer}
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
              g.eintraege.map((n) => {
                const faden = fadenVon.get(n.id)
                const ganz = faden?.kopf.conversationId ? fadenErgaenzen(faden.alle, p.faeden[faden.kopf.conversationId] ?? []) : (faden?.alle ?? [])
                const klappbar = !!faden && (ganz.length > 1 || (!!n.conversationId && ANTWORT.test(n.subject)))
                // Aufgeklappt zeigt der Faden nur etwas, wenn er mehr als die eine Nachricht hat.
                const auf = !!faden && offen.has(faden.schluessel) && ganz.length > 1
                const ungelesen = faden ? faden.ungelesen > 0 : !n.isRead
                return (
                <Fragment key={n.id}>
                <div
                  role="option"
                  aria-selected={p.ausgewaehlt === n.id}
                  data-nachricht={n.id}
                  aria-expanded={klappbar ? auf : undefined}
                  className={`ml-eintrag ${p.ausgewaehlt === n.id ? 'gewaehlt' : ''} ${ungelesen ? 'ungelesen' : ''} ${n.flag === 'flagged' ? 'gekennzeichnet' : ''} ${klappbar ? 'ml-faden' : ''}`}
                  onClick={() => p.onWaehle(n.id)}
                  onDoubleClick={() => p.onOeffnen(n.id)}
                  draggable
                  onDragStart={ziehen(n)}
                >
                  {klappbar && (
                    <button
                      type="button"
                      className="ml-klappe"
                      aria-label={auf ? 'Unterhaltung zuklappen' : 'Unterhaltung aufklappen'}
                      onClick={(e) => (e.stopPropagation(), fadenUmschalten(faden!))}
                    >
                      {auf ? <ChevronDown16Regular /> : <ChevronRight16Regular />}
                    </button>
                  )}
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
                    {flagge(n)}
                  </div>
                  <div className="ml-zeile2">
                    <span className="ml-betreff">
                      {n.subject}
                      {ganz.length > 1 && <span className="ml-anzahl"> ({ganz.length})</span>}
                    </span>
                    <span className="ml-zeit">{listenzeit(new Date(n.receivedAt), p.jetzt)}</span>
                  </div>
                  <div className="ml-vorschau">{n.preview}</div>
                  {kategorienZeile(n)}
                </div>
                {auf && ganz.map(fadenEintrag)}
                </Fragment>
                )
              })}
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
