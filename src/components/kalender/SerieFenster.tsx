import { useState } from 'react'
import type { Serie, TerminEingabe, Wochentag } from '../../data/types.ts'
import {
  ausWandzeit,
  datum,
  GRAPH_TAGE,
  MONATE,
  plusMinuten,
  plusTage,
  serienTage,
  uhrzeit,
  WOCHENTAGE,
  wochentagImMonat,
} from '../../lib/kalender.ts'
import { Fenster } from '../Fenster.tsx'

type Art = 'taeglich' | 'woechentlich' | 'monatlich' | 'jaehrlich'
const INDEX = [
  ['first', 'ersten'],
  ['second', 'zweiten'],
  ['third', 'dritten'],
  ['fourth', 'vierten'],
  ['last', 'letzten'],
] as const
/** Montag zuerst, wie im Outlook-Dialog. */
const TAGE_MO: Wochentag[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

const artAus = (s: Serie): Art =>
  s.pattern.type === 'daily' ? 'taeglich' : s.pattern.type === 'weekly' ? 'woechentlich' : s.pattern.type.endsWith('Monthly') ? 'monatlich' : 'jaehrlich'

/**
 * «Terminserie» wie in Outlook: Uhrzeit, Muster (täglich bis jährlich) und
 * Seriendauer. Gibt die Eingabe mit Serie und gegebenenfalls neuer Uhrzeit
 * zurück.
 */
export function SerieFenster({
  eingabe,
  serie,
  vorhanden,
  onOk,
  onEntfernen,
  onSchliessen,
}: {
  eingabe: TerminEingabe
  serie: Serie
  vorhanden: boolean
  onOk: (e: TerminEingabe) => void
  onEntfernen: () => void
  onSchliessen: () => void
}) {
  const beginnDatum = ausWandzeit(eingabe.beginn)
  const [art, setArt] = useState<Art>(artAus(serie))
  const [intervall, setIntervall] = useState(serie.pattern.interval)
  const [tage, setTage] = useState<Wochentag[]>(serie.pattern.daysOfWeek ?? [GRAPH_TAGE[beginnDatum.getDay()]])
  const [relativ, setRelativ] = useState(serie.pattern.type.startsWith('relative'))
  const [tagImMonat, setTagImMonat] = useState(serie.pattern.dayOfMonth ?? beginnDatum.getDate())
  const [index, setIndex] = useState(serie.pattern.index ?? wochentagImMonat(beginnDatum))
  const [wochentag, setWochentag] = useState<Wochentag>(serie.pattern.daysOfWeek?.[0] ?? GRAPH_TAGE[beginnDatum.getDay()])
  const [monat, setMonat] = useState(serie.pattern.month ?? beginnDatum.getMonth() + 1)
  const [ende, setEnde] = useState(serie.range.type)
  const [startDatum, setStartDatum] = useState(serie.range.startDate)
  const [endDatum, setEndDatum] = useState(serie.range.endDate ?? datum(new Date(beginnDatum.getFullYear(), beginnDatum.getMonth() + 3, beginnDatum.getDate())))
  const [anzahl, setAnzahl] = useState(serie.range.numberOfOccurrences ?? 10)
  const [von, setVon] = useState(eingabe.ganztaegig ? '' : uhrzeit(beginnDatum))
  const [dauer, setDauer] = useState(Math.round((ausWandzeit(eingabe.ende).getTime() - beginnDatum.getTime()) / 60_000))
  const [fehler, setFehler] = useState<string | null>(null)

  const ok = () => {
    let pattern: Serie['pattern']
    if (art === 'taeglich') pattern = { type: 'daily', interval: intervall }
    else if (art === 'woechentlich') {
      if (!tage.length) return setFehler('Mindestens einen Wochentag wählen.')
      pattern = { type: 'weekly', interval: intervall, daysOfWeek: tage, firstDayOfWeek: 'monday' }
    } else if (art === 'monatlich') {
      pattern = relativ
        ? { type: 'relativeMonthly', interval: intervall, daysOfWeek: [wochentag], index }
        : { type: 'absoluteMonthly', interval: intervall, dayOfMonth: tagImMonat }
    } else {
      pattern = relativ
        ? { type: 'relativeYearly', interval: 1, daysOfWeek: [wochentag], index, month: monat }
        : { type: 'absoluteYearly', interval: 1, dayOfMonth: tagImMonat, month: monat }
    }
    if (ende === 'endDate' && endDatum < startDatum) return setFehler('Das Enddatum liegt vor dem Beginn.')
    const range: Serie['range'] =
      ende === 'endDate'
        ? { type: 'endDate', startDate: startDatum, endDate: endDatum }
        : ende === 'numbered'
          ? { type: 'numbered', startDate: startDatum, numberOfOccurrences: anzahl }
          : { type: 'noEnd', startDate: startDatum }

    // Der erste Termin muss auf ein Vorkommen fallen — sonst stünde in Outlook
    // ein Dienstag neben einer Montagsserie. Darum das erste echte Vorkommen.
    const erstes = serienTage({ pattern, range }, ausWandzeit(startDatum), plusTage(ausWandzeit(startDatum), 800))[0]
    if (!erstes) return setFehler('Mit diesen Angaben findet kein einziger Termin statt.')
    const tag = datum(erstes)
    const beginn = eingabe.ganztaegig ? `${tag}T00:00:00` : `${tag}T${von || '08:00'}:00`
    const endeZeit = plusMinuten(ausWandzeit(beginn), Math.max(eingabe.ganztaegig ? 1440 : 5, dauer))
    onOk({ ...eingabe, beginn, ende: `${datum(endeZeit)}T${uhrzeit(endeZeit)}:00`, serie: { pattern, range: { ...range, startDate: tag } } })
  }

  const zahl = (wert: number, setze: (n: number) => void, max = 99) => (
    <input type="number" min={1} max={max} value={wert} onChange={(e) => setze(Math.max(1, Math.min(max, Number(e.target.value) || 1)))} />
  )

  const wochentagWahl = (
    <>
      <select value={index} onChange={(e) => setIndex(e.target.value as typeof index)}>
        {INDEX.map(([id, text]) => (
          <option key={id} value={id}>
            {text}
          </option>
        ))}
      </select>
      <select value={wochentag} onChange={(e) => setWochentag(e.target.value as Wochentag)}>
        {TAGE_MO.map((t) => (
          <option key={t} value={t}>
            {WOCHENTAGE[GRAPH_TAGE.indexOf(t)]}
          </option>
        ))}
      </select>
    </>
  )

  return (
    <Fenster titel="Terminserie" onSchliessen={onSchliessen} breite={560} hoehe={520}>
      <div className="seriefenster">
        {!eingabe.ganztaegig && (
          <fieldset>
            <legend>Termin</legend>
            <label>
              Beginn <input type="time" step={900} value={von} onChange={(e) => setVon(e.target.value)} />
            </label>
            <label>
              Dauer
              <select value={dauer} onChange={(e) => setDauer(Number(e.target.value))}>
                {[...new Set([15, 30, 45, 60, 90, 120, 180, 240, 480, dauer])].sort((a, b) => a - b).map((m) => (
                  <option key={m} value={m}>
                    {m < 60 ? `${m} Minuten` : `${m / 60} Stunden`}
                  </option>
                ))}
              </select>
            </label>
          </fieldset>
        )}
        <fieldset className="sf-muster">
          <legend>Serienmuster</legend>
          <div className="sf-arten" role="radiogroup">
            {(
              [
                ['taeglich', 'Täglich'],
                ['woechentlich', 'Wöchentlich'],
                ['monatlich', 'Monatlich'],
                ['jaehrlich', 'Jährlich'],
              ] as const
            ).map(([id, text]) => (
              <label key={id}>
                <input type="radio" name="serienart" checked={art === id} onChange={() => setArt(id)} /> {text}
              </label>
            ))}
          </div>
          <div className="sf-details">
            {art === 'taeglich' && <label>Jeden {zahl(intervall, setIntervall)}. Tag</label>}
            {art === 'woechentlich' && (
              <>
                <label>Jede {zahl(intervall, setIntervall)}. Woche am</label>
                <div className="sf-tage">
                  {TAGE_MO.map((t) => (
                    <label key={t}>
                      <input
                        type="checkbox"
                        checked={tage.includes(t)}
                        onChange={() => setTage(tage.includes(t) ? tage.filter((x) => x !== t) : [...tage, t])}
                      />
                      {WOCHENTAGE[GRAPH_TAGE.indexOf(t)]}
                    </label>
                  ))}
                </div>
              </>
            )}
            {art === 'monatlich' && (
              <>
                <label>
                  <input type="radio" checked={!relativ} onChange={() => setRelativ(false)} /> Am {zahl(tagImMonat, setTagImMonat, 31)}. Tag jedes{' '}
                  {zahl(intervall, setIntervall)}. Monats
                </label>
                <label>
                  <input type="radio" checked={relativ} onChange={() => setRelativ(true)} /> Am {wochentagWahl} jedes {zahl(intervall, setIntervall)}. Monats
                </label>
              </>
            )}
            {art === 'jaehrlich' && (
              <>
                <label>
                  <input type="radio" checked={!relativ} onChange={() => setRelativ(false)} /> Jeden {zahl(tagImMonat, setTagImMonat, 31)}.{' '}
                  <MonatWahl monat={monat} setMonat={setMonat} />
                </label>
                <label>
                  <input type="radio" checked={relativ} onChange={() => setRelativ(true)} /> Am {wochentagWahl} im <MonatWahl monat={monat} setMonat={setMonat} />
                </label>
              </>
            )}
          </div>
        </fieldset>
        <fieldset>
          <legend>Seriendauer</legend>
          <label>
            Beginn <input type="date" value={startDatum} onChange={(e) => e.target.value && setStartDatum(e.target.value)} />
          </label>
          <div className="sf-ende">
            <label>
              <input type="radio" checked={ende === 'endDate'} onChange={() => setEnde('endDate')} /> Endet am{' '}
              <input type="date" value={endDatum} onChange={(e) => e.target.value && (setEndDatum(e.target.value), setEnde('endDate'))} />
            </label>
            <label>
              <input type="radio" checked={ende === 'numbered'} onChange={() => setEnde('numbered')} /> Endet nach {zahl(anzahl, (n) => (setAnzahl(n), setEnde('numbered')), 999)} Terminen
            </label>
            <label>
              <input type="radio" checked={ende === 'noEnd'} onChange={() => setEnde('noEnd')} /> Kein Enddatum
            </label>
          </div>
        </fieldset>
        {fehler && <div className="tf-fehler">{fehler}</div>}
        <div className="sf-knoepfe">
          <button type="button" className="tf-haupt" onClick={ok}>
            OK
          </button>
          <button type="button" onClick={onSchliessen}>
            Abbrechen
          </button>
          {vorhanden && (
            <button type="button" onClick={onEntfernen}>
              Serie entfernen
            </button>
          )}
        </div>
      </div>
    </Fenster>
  )
}

function MonatWahl({ monat, setMonat }: { monat: number; setMonat: (m: number) => void }) {
  return (
    <select value={monat} onChange={(e) => setMonat(Number(e.target.value))}>
      {MONATE.map((m, i) => (
        <option key={m} value={i + 1}>
          {m}
        </option>
      ))}
    </select>
  )
}
