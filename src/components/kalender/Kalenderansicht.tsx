import {
  ArrowRepeatAll16Regular,
  ChevronDown16Regular,
  ChevronLeft20Regular,
  ChevronRight20Regular,
  ChevronUp16Regular,
  LockClosed12Regular,
  Video16Regular,
} from '@fluentui/react-icons'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Mailbox } from '../../data/types.ts'
import {
  ausWandzeit,
  balken,
  datum,
  gleicherTag,
  imKopf,
  kalenderwoche,
  MONATE,
  monatsraster,
  plusMinuten,
  plusTage,
  tageDerAnsicht,
  tageslayout,
  titelDerAnsicht,
  uhrzeit,
  ueberschneidet,
  wandzeit,
  WOCHENTAGE,
  WOCHENTAGE_KURZ,
} from '../../lib/kalender.ts'
import { kategorieFarbe, type Kategorie } from '../../lib/mailansicht.ts'
import type { AngezeigterTermin, KalenderZustand } from './useKalender.ts'

/** Pixel je Stunde im Raster — Outlook zeigt zwei Zeilen à 30 Minuten. */
const STUNDE = 48
const RASTER = 15

interface Props {
  k: KalenderZustand
  postfaecher: Mailbox[]
  kategorien: Kategorie[]
  jetzt: Date
  ordnerbereichZu: boolean
}

export function Kalenderansicht({ k, postfaecher, kategorien, jetzt, ordnerbereichZu }: Props) {
  return (
    <div className="kalender">
      {!ordnerbereichZu && (
        <aside className="kal-seite">
          <Datumsnavigator k={k} jetzt={jetzt} />
          <Kalenderliste k={k} postfaecher={postfaecher} />
        </aside>
      )}
      <section className="kal-haupt" aria-busy={k.laedt}>
        <header className="kal-kopf">
          <button type="button" className="kal-heute" onClick={k.heute}>
            Heute
          </button>
          <button type="button" className="kal-pfeil" aria-label="Zurück" onClick={() => k.blaettern(-1)}>
            <ChevronLeft20Regular />
          </button>
          <button type="button" className="kal-pfeil" aria-label="Weiter" onClick={() => k.blaettern(1)}>
            <ChevronRight20Regular />
          </button>
          <h2 className="kal-titel">{titelDerAnsicht(k.ansicht, k.tag)}</h2>
          {k.laedt && <span className="kal-laedt">Wird aktualisiert …</span>}
        </header>
        {k.kalenderFehler && !k.eintraege.length && (
          <div className="infoleiste kal-fehler" role="status">
            <strong>Kalender nicht verfügbar</strong>
            <span>{k.kalenderFehler}</span>
            <button type="button" onClick={k.kalenderNeu}>
              Erneut versuchen
            </button>
          </div>
        )}
        {k.ansicht === 'monat' ? (
          <Monatsansicht k={k} kategorien={kategorien} jetzt={jetzt} />
        ) : (
          <Stundenansicht k={k} kategorien={kategorien} jetzt={jetzt} />
        )}
      </section>
    </div>
  )
}

// ── Links: Datumsnavigator und Kalenderliste ──────────────────

function Datumsnavigator({ k, jetzt }: { k: KalenderZustand; jetzt: Date }) {
  const [monat, setMonat] = useState(() => new Date(k.tag.getFullYear(), k.tag.getMonth(), 1))
  useEffect(() => setMonat(new Date(k.tag.getFullYear(), k.tag.getMonth(), 1)), [k.tag])
  const gezeigt = new Set(tageDerAnsicht(k.ansicht === 'monat' ? 'woche' : k.ansicht, k.tag).map(datum))
  const tage = monatsraster(monat)
  return (
    <div className="kal-navigator" role="grid" aria-label="Datumsnavigator">
      <div className="kn-kopf">
        <span>
          {MONATE[monat.getMonth()]} {monat.getFullYear()}
        </span>
        <button type="button" aria-label="Voriger Monat" onClick={() => setMonat(new Date(monat.getFullYear(), monat.getMonth() - 1, 1))}>
          <ChevronUp16Regular />
        </button>
        <button type="button" aria-label="Nächster Monat" onClick={() => setMonat(new Date(monat.getFullYear(), monat.getMonth() + 1, 1))}>
          <ChevronDown16Regular />
        </button>
      </div>
      <div className="kn-raster">
        {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((w) => (
          <span key={w} className="kn-wochentag">
            {w}
          </span>
        ))}
        {tage.map((d) => {
          const imMonat = d.getMonth() === monat.getMonth()
          const klassen = [
            'kn-tag',
            !imMonat && 'kn-fremd',
            gleicherTag(d, jetzt) && 'kn-heute',
            (k.ansicht === 'monat' ? d.getMonth() === k.tag.getMonth() && imMonat : gezeigt.has(datum(d))) && 'kn-gezeigt',
          ]
          return (
            <button
              type="button"
              key={datum(d)}
              className={klassen.filter(Boolean).join(' ')}
              aria-label={`${WOCHENTAGE[d.getDay()]}, ${d.getDate()}. ${MONATE[d.getMonth()]}`}
              onClick={() => k.geheZu(d)}
            >
              {d.getDate()}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Kalenderliste({ k, postfaecher }: { k: KalenderZustand; postfaecher: Mailbox[] }) {
  return (
    <div className="kal-liste">
      {postfaecher.map((p) => {
        const eigene = k.eintraege.filter((e) => e.mailbox === p.address)
        if (!eigene.length) return null
        return (
          <div key={p.address} className="kl-gruppe">
            <div className="kl-titel">{p.eigenes ? 'Meine Kalender' : p.name}</div>
            {eigene.map((e) => {
              const an = k.sichtbar.includes(e.schluessel)
              return (
                <label key={e.schluessel} className="kl-eintrag" title={`${e.kalender.name} – ${e.mailbox}`}>
                  <input type="checkbox" checked={an} onChange={() => k.kalenderUmschalten(e.schluessel)} />
                  <span className="kl-farbe" style={{ background: an ? e.farbe : 'transparent', borderColor: e.farbe }} />
                  <span className="kl-name">{e.kalender.name}</span>
                </label>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

// ── Termin als Kästchen ───────────────────────────────────────

function terminFarbe(t: AngezeigterTermin, kategorien: Kategorie[]): string {
  // Outlook färbt nach der ersten Kategorie, sonst nach dem Kalender.
  return t.kategorien[0] ? kategorieFarbe(t.kategorien[0], kategorien) : t.farbe
}

function terminKlassen(t: AngezeigterTermin, gewaehlt: boolean): string {
  return [
    'kal-termin',
    `kal-${t.anzeigenAls}`,
    gewaehlt && 'kal-gewaehlt',
    !t.istOrganisator && (t.meineAntwort === 'none' || t.meineAntwort === 'notResponded') && 'kal-offen',
    t.abgesagt && 'kal-abgesagt',
  ]
    .filter(Boolean)
    .join(' ')
}

function Symbole({ t }: { t: AngezeigterTermin }) {
  return (
    <>
      {t.serieId && <ArrowRepeatAll16Regular className="kal-symbol" aria-label="Serie" />}
      {t.onlineBesprechung && <Video16Regular className="kal-symbol" aria-label="Teams" />}
      {t.privat && <LockClosed12Regular className="kal-symbol" aria-label="Privat" />}
    </>
  )
}

function Kaestchen({
  t,
  k,
  kategorien,
  stil,
  kurz,
  onZiehen,
}: {
  t: AngezeigterTermin
  k: KalenderZustand
  kategorien: Kategorie[]
  stil?: CSSProperties
  kurz?: boolean
  onZiehen?: (e: React.PointerEvent, t: AngezeigterTermin) => void
}) {
  const id = `${t.schluessel}|${t.id}`
  const farbe = terminFarbe(t, kategorien)
  return (
    <div
      role="button"
      tabIndex={0}
      className={terminKlassen(t, k.ausgewaehlt === id)}
      style={{ ...stil, ['--kal-farbe' as string]: farbe }}
      title={`${t.betreff}${t.ort ? ` – ${t.ort}` : ''}\n${t.ganztaegig ? 'Ganztägig' : `${uhrzeit(ausWandzeit(t.beginn))} – ${uhrzeit(ausWandzeit(t.ende))}`}`}
      onPointerDown={(e) => {
        e.stopPropagation()
        k.setAusgewaehlt(id)
        k.setZeitwahl(null)
        onZiehen?.(e, t)
      }}
      onDoubleClick={(e) => (e.stopPropagation(), k.oeffnen(t))}
      onKeyDown={(e) => e.key === 'Enter' && k.oeffnen(t)}
    >
      <span className="kal-betreff">
        {kurz && !t.ganztaegig && <span className="kal-zeit">{uhrzeit(ausWandzeit(t.beginn))} </span>}
        {t.betreff}
      </span>
      {!kurz && t.ort && <span className="kal-ort">{t.ort}</span>}
      <Symbole t={t} />
    </div>
  )
}

// ── Tag, Arbeitswoche, Woche ──────────────────────────────────

function Stundenansicht({ k, kategorien, jetzt }: { k: KalenderZustand; kategorien: Kategorie[]; jetzt: Date }) {
  const tage = tageDerAnsicht(k.ansicht, k.tag)
  const kopf = balken(k.termine, tage)
  const kopfZeilen = Math.max(1, ...kopf.map((b) => b.zeile + 1))
  const rollen = useRef<HTMLDivElement>(null)
  const spaltenRef = useRef<HTMLDivElement>(null)
  const [zug, setZug] = useState<{ t: AngezeigterTermin; dx: number; dy: number; beginn: string } | null>(null)

  // Beim Öffnen auf 8 Uhr rollen, wie Outlook den Arbeitstag zeigt.
  useLayoutEffect(() => {
    if (rollen.current) rollen.current.scrollTop = 8 * STUNDE - 8
  }, [k.ansicht])

  /** Bildschirmpunkt → Tag und Minute im Raster, auf 15 Minuten gerundet. */
  const ort = (x: number, y: number): Date | null => {
    const el = spaltenRef.current
    if (!el) return null
    const r = el.getBoundingClientRect()
    const spalte = Math.min(tage.length - 1, Math.max(0, Math.floor(((x - r.left) / r.width) * tage.length)))
    const minute = Math.round(((y - r.top) / STUNDE) * 60 / RASTER) * RASTER
    return plusMinuten(tage[spalte], Math.max(0, Math.min(24 * 60 - RASTER, minute)))
  }

  const ziehen = (e: React.PointerEvent, t: AngezeigterTermin) => {
    if (e.button !== 0 || (!t.istOrganisator && t.teilnehmende.length)) return
    const start = { x: e.clientX, y: e.clientY }
    const anfang = ausWandzeit(t.beginn)
    const versatz = ort(e.clientX, e.clientY)
    let ziel = t.beginn
    let bewegt = false
    const bewege = (ev: PointerEvent) => {
      if (!bewegt && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 5) return
      bewegt = true
      const hier = ort(ev.clientX, ev.clientY)
      if (!hier || !versatz) return
      ziel = wandzeit(new Date(anfang.getTime() + (hier.getTime() - versatz.getTime())))
      setZug({ t, dx: ev.clientX - start.x, dy: ev.clientY - start.y, beginn: ziel })
    }
    const los = () => {
      window.removeEventListener('pointermove', bewege)
      window.removeEventListener('pointerup', los)
      setZug(null)
      if (bewegt && ziel !== t.beginn) void k.verschieben(t, ziel)
    }
    window.addEventListener('pointermove', bewege)
    window.addEventListener('pointerup', los)
  }

  const zeitWaehlen = (e: React.PointerEvent) => {
    const d = ort(e.clientX, e.clientY)
    if (!d) return
    const halbe = new Date(d)
    halbe.setMinutes(d.getMinutes() < 30 ? 0 : 30)
    k.setAusgewaehlt(null)
    k.setZeitwahl({ beginn: wandzeit(halbe), ende: wandzeit(plusMinuten(halbe, 30)) })
  }

  const spaltenVorlage = { gridTemplateColumns: `repeat(${tage.length}, minmax(0, 1fr))` }

  return (
    <div className="kal-stunden">
      <div className="ks-tageskopf">
        <div className="ks-kw">KW {kalenderwoche(tage[0])}</div>
        <div className="ks-spalten" style={spaltenVorlage}>
          {tage.map((d) => (
            <div key={datum(d)} className={`ks-tag ${gleicherTag(d, jetzt) ? 'ks-heute' : ''}`}>
              <span className="ks-zahl">{d.getDate()}</span>
              <span className="ks-name">{WOCHENTAGE[d.getDay()]}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="ks-ganztags">
        <div className="ks-kw" />
        <div
          className="ks-spalten ks-balken"
          style={{ ...spaltenVorlage, gridTemplateRows: `repeat(${kopfZeilen}, 22px)` }}
          onDoubleClick={(e) => {
            const d = ort(e.clientX, e.clientY)
            if (d) k.neu(false, { beginn: wandzeit(new Date(d.getFullYear(), d.getMonth(), d.getDate())), ende: wandzeit(plusTage(new Date(d.getFullYear(), d.getMonth(), d.getDate()), 1)), ganztaegig: true })
          }}
        >
          {kopf.map((b) => (
            <Kaestchen
              key={`${b.termin.schluessel}|${b.termin.id}`}
              t={b.termin}
              k={k}
              kategorien={kategorien}
              kurz
              stil={{ gridColumn: `${b.von + 1} / ${b.bis + 2}`, gridRow: b.zeile + 1 }}
            />
          ))}
        </div>
      </div>
      <div className="ks-rollen" ref={rollen}>
        <div className="ks-uhr">
          {Array.from({ length: 24 }, (_, h) => (
            <div key={h} className="ks-stunde" style={{ height: STUNDE }}>
              {h > 0 && `${String(h).padStart(2, '0')}:00`}
            </div>
          ))}
        </div>
        <div
          className="ks-spalten ks-raster"
          ref={spaltenRef}
          style={{ ...spaltenVorlage, height: 24 * STUNDE }}
          onPointerDown={zeitWaehlen}
          onDoubleClick={(e) => {
            zeitWaehlen(e as unknown as React.PointerEvent)
            const d = ort(e.clientX, e.clientY)
            if (!d) return
            const halbe = new Date(d)
            halbe.setMinutes(d.getMinutes() < 30 ? 0 : 30)
            k.neu(false, { beginn: wandzeit(halbe), ende: wandzeit(plusMinuten(halbe, 30)) })
          }}
        >
          {tage.map((d) => {
            const arbeitstag = d.getDay() !== 0 && d.getDay() !== 6
            const wahl = k.zeitwahl && gleicherTag(ausWandzeit(k.zeitwahl.beginn), d) ? k.zeitwahl : null
            return (
              <div key={datum(d)} className={`ks-spalte ${arbeitstag ? 'ks-arbeitstag' : ''}`}>
                {wahl && (
                  <div
                    className="ks-zeitwahl"
                    style={{
                      top: ((ausWandzeit(wahl.beginn).getHours() * 60 + ausWandzeit(wahl.beginn).getMinutes()) / 60) * STUNDE,
                      height: STUNDE / 2,
                    }}
                  />
                )}
                {tageslayout(k.termine, d).map((p) => {
                  const zieht = zug?.t === p.termin
                  return (
                    <Kaestchen
                      key={`${p.termin.schluessel}|${p.termin.id}`}
                      t={p.termin}
                      k={k}
                      kategorien={kategorien}
                      onZiehen={ziehen}
                      stil={{
                        top: (p.oben / 60) * STUNDE,
                        height: Math.max(18, (p.hoehe / 60) * STUNDE - 2),
                        left: `calc(${(p.spalte / p.spalten) * 100}% + 1px)`,
                        width: `calc(${100 / p.spalten}% - 3px)`,
                        ...(zieht && { transform: `translate(${zug.dx}px, ${zug.dy}px)`, opacity: 0.75, zIndex: 5 }),
                      }}
                    />
                  )
                })}
                {gleicherTag(d, jetzt) && (
                  <div className="ks-jetzt" style={{ top: ((jetzt.getHours() * 60 + jetzt.getMinutes()) / 60) * STUNDE }} />
                )}
              </div>
            )
          })}
        </div>
      </div>
      {zug && <div className="ks-ziehhinweis">{uhrzeit(ausWandzeit(zug.beginn))} · {WOCHENTAGE_KURZ[ausWandzeit(zug.beginn).getDay()]} {ausWandzeit(zug.beginn).getDate()}.</div>}
    </div>
  )
}

// ── Monat ─────────────────────────────────────────────────────

const ZEILEN_JE_TAG = 4

function Monatsansicht({ k, kategorien, jetzt }: { k: KalenderZustand; kategorien: Kategorie[]; jetzt: Date }) {
  const tage = monatsraster(k.tag)
  const wochen = Array.from({ length: 6 }, (_, i) => tage.slice(i * 7, i * 7 + 7))
  return (
    <div className="kal-monat">
      <div className="km-kopf">
        {['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'].map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      {wochen.map((woche) => {
        const mehrtaegig = balken(k.termine, woche)
        const belegt = Math.max(0, ...mehrtaegig.map((b) => b.zeile + 1))
        return (
          <div key={datum(woche[0])} className="km-woche">
            <div className="km-tage">
              {woche.map((d) => {
                const von = wandzeit(d)
                const bis = wandzeit(plusTage(d, 1))
                const eintaegig = k.termine
                  .filter((t) => !imKopf(t) && ueberschneidet(t, von, bis))
                  .sort((a, b) => a.beginn.localeCompare(b.beginn))
                const platz = Math.max(0, ZEILEN_JE_TAG - belegt)
                const mehr = eintaegig.length - platz
                return (
                  <div
                    key={datum(d)}
                    className={`km-tag ${d.getMonth() !== k.tag.getMonth() ? 'km-fremd' : ''} ${gleicherTag(d, jetzt) ? 'km-heute' : ''}`}
                    onPointerDown={() => {
                      k.setAusgewaehlt(null)
                      k.setZeitwahl({ beginn: wandzeit(d), ende: wandzeit(plusTage(d, 1)) })
                    }}
                    onDoubleClick={() => k.neu(false, { beginn: wandzeit(d), ende: wandzeit(plusTage(d, 1)), ganztaegig: true })}
                  >
                    <button type="button" className="km-datum" onClick={() => (k.geheZu(d), k.setAnsicht('tag'))}>
                      {d.getDate() === 1 ? `1. ${MONATE[d.getMonth()].slice(0, 3)}` : d.getDate()}
                    </button>
                    <div className="km-liste" style={{ marginTop: belegt * 20 }}>
                      {eintaegig.slice(0, mehr > 0 ? platz - 1 : platz).map((t) => (
                        <Kaestchen key={`${t.schluessel}|${t.id}`} t={t} k={k} kategorien={kategorien} kurz />
                      ))}
                      {mehr > 0 && (
                        <button type="button" className="km-mehr" onClick={() => (k.geheZu(d), k.setAnsicht('tag'))}>
                          {mehr + (platz > 0 ? 1 : 0)} weitere …
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="km-balken">
              {mehrtaegig.map((b) => (
                <Kaestchen
                  key={`${b.termin.schluessel}|${b.termin.id}`}
                  t={b.termin}
                  k={k}
                  kategorien={kategorien}
                  kurz
                  stil={{ gridColumn: `${b.von + 1} / ${b.bis + 2}`, gridRow: b.zeile + 1 }}
                />
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

