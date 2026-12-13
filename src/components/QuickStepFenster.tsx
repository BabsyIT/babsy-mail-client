import { useState } from 'react'
import type { Kennzeichnung, MailFolder } from '../data/types.ts'
import { AKTIONSNAMEN, beschreibung, quickstepFehler, type QuickAktion, type QuickStep } from '../lib/quicksteps.ts'
import { Fenster } from './Fenster.tsx'

/** Eine neue Aktion mit leeren Angaben, wie sie im Auswahlfeld gewählt wurde. */
function leereAktion(art: QuickAktion['art']): QuickAktion {
  switch (art) {
    case 'kennzeichnen':
      return { art, status: 'flagged' }
    case 'kategorie':
      return { art, name: '' }
    case 'verschieben':
      return { art, ordner: 'archive' }
    case 'weiterleiten':
    case 'neueMail':
      return { art, an: [] }
    default:
      return { art }
  }
}

const adressen = (text: string) =>
  text
    .split(/[;,]/)
    .map((x) => x.trim())
    .filter(Boolean)

/**
 * «QuickSteps verwalten» wie in Outlook: links die Liste, rechts der
 * gewählte QuickStep mit seinen Aktionen. Ordner stehen als Graph-Kennung
 * oder Name im QuickStep, damit er in jedem Postfach wirkt.
 */
export function QuickStepFenster({
  wert,
  ordner,
  kategorien,
  neu,
  onSpeichern,
  onSchliessen,
}: {
  wert: QuickStep[]
  ordner: MailFolder[]
  kategorien: string[]
  /** Gleich einen neuen QuickStep anlegen («Neuen QuickStep erstellen…»). */
  neu?: boolean
  onSpeichern: (l: QuickStep[]) => void
  onSchliessen: () => void
}) {
  const [liste, setListe] = useState<QuickStep[]>(() =>
    neu ? [...wert, { id: `q${Date.now().toString(36)}`, name: '', aktionen: [{ art: 'verschieben', ordner: 'archive' }] }] : wert,
  )
  const [gewaehlt, setGewaehlt] = useState<string | null>(() => (neu ? liste[liste.length - 1]?.id : liste[0]?.id) ?? null)
  const [fehler, setFehler] = useState<string | null>(null)
  const q = liste.find((x) => x.id === gewaehlt) ?? null

  const aendere = (f: (x: QuickStep) => QuickStep) => {
    if (!q) return
    setListe((l) => l.map((x) => (x.id === q.id ? f(x) : x)))
    setFehler(null)
  }
  const aendereAktion = (i: number, a: QuickAktion) => aendere((x) => ({ ...x, aktionen: x.aktionen.map((y, j) => (j === i ? a : y)) }))

  const ordnerName = (o: string) => ordner.find((x) => x.wellKnown === o)?.displayName ?? o
  // Standardordner über die Kennung, eigene über den Namen.
  const ordnerWahl = ordner.map((o) => ({ wert: o.wellKnown ?? o.displayName, name: `${'  '.repeat(o.ebene)}${o.displayName}` }))

  const ok = () => {
    for (const x of liste) {
      const f = quickstepFehler(x)
      if (f) {
        setGewaehlt(x.id)
        return setFehler(`${x.name || 'Neuer QuickStep'}: ${f}`)
      }
    }
    onSpeichern(liste.map((x) => ({ ...x, name: x.name.trim() })))
  }

  const verschieben = (um: number) => {
    if (!q) return
    const i = liste.findIndex((x) => x.id === q.id)
    const j = i + um
    if (j < 0 || j >= liste.length) return
    const l = [...liste]
    ;[l[i], l[j]] = [l[j], l[i]]
    setListe(l)
  }

  return (
    <Fenster titel="QuickSteps verwalten" onSchliessen={onSchliessen} breite={760} hoehe={500}>
      <div className="quicksteps">
        <div className="qs-oben">
          <div className="sg-liste">
            <div className="sg-titel">QuickStep</div>
            <ul role="listbox" aria-label="QuickSteps">
              {liste.map((x) => (
                <li key={x.id} role="option" aria-selected={x.id === gewaehlt} onClick={() => (setGewaehlt(x.id), setFehler(null))}>
                  {x.name || '(ohne Namen)'}
                </li>
              ))}
              {liste.length === 0 && <li className="sg-leer">Keine QuickSteps.</li>}
            </ul>
            <div className="sg-knoepfe">
              <button
                type="button"
                onClick={() => {
                  const x: QuickStep = { id: `q${Date.now().toString(36)}`, name: '', aktionen: [{ art: 'verschieben', ordner: 'archive' }] }
                  setListe((l) => [...l, x])
                  setGewaehlt(x.id)
                }}
              >
                Neu
              </button>
              <button
                type="button"
                disabled={!q}
                onClick={() => {
                  if (!q) return
                  const rest = liste.filter((x) => x.id !== q.id)
                  setListe(rest)
                  setGewaehlt(rest[0]?.id ?? null)
                }}
              >
                Löschen
              </button>
              <button type="button" title="Nach oben" aria-label="Nach oben" disabled={!q} onClick={() => verschieben(-1)}>
                ↑
              </button>
              <button type="button" title="Nach unten" aria-label="Nach unten" disabled={!q} onClick={() => verschieben(1)}>
                ↓
              </button>
            </div>
          </div>
          {q ? (
            <div className="qs-editor">
              <label className="sg-name">
                Name:
                <input value={q.name} autoFocus={neu} onChange={(e) => aendere((x) => ({ ...x, name: e.target.value }))} />
              </label>
              <div className="sg-titel">Aktionen</div>
              <ol className="qs-aktionen">
                {q.aktionen.map((a, i) => (
                  <li key={i}>
                    <select aria-label={`Aktion ${i + 1}`} value={a.art} onChange={(e) => aendereAktion(i, leereAktion(e.target.value as QuickAktion['art']))}>
                      {(Object.keys(AKTIONSNAMEN) as QuickAktion['art'][]).map((art) => (
                        <option key={art} value={art}>
                          {AKTIONSNAMEN[art]}
                        </option>
                      ))}
                    </select>
                    {a.art === 'kennzeichnen' && (
                      <select aria-label="Kennzeichnung" value={a.status} onChange={(e) => aendereAktion(i, { ...a, status: e.target.value as Kennzeichnung })}>
                        <option value="flagged">Zur Nachverfolgung</option>
                        <option value="complete">Als erledigt markieren</option>
                        <option value="notFlagged">Kennzeichnung löschen</option>
                      </select>
                    )}
                    {a.art === 'verschieben' && (
                      <select aria-label="Ordner" value={a.ordner} onChange={(e) => aendereAktion(i, { ...a, ordner: e.target.value })}>
                        {!ordnerWahl.some((o) => o.wert === a.ordner) && <option value={a.ordner}>{ordnerName(a.ordner)}</option>}
                        {ordnerWahl.map((o) => (
                          <option key={o.wert} value={o.wert}>
                            {o.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {a.art === 'kategorie' && (
                      <select aria-label="Kategorie" value={a.name} onChange={(e) => aendereAktion(i, { ...a, name: e.target.value })}>
                        <option value="">(wählen)</option>
                        {kategorien.map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                      </select>
                    )}
                    {(a.art === 'weiterleiten' || a.art === 'neueMail') && (
                      <input
                        aria-label="An"
                        placeholder="Beim ersten Mal fragen"
                        defaultValue={a.an.join('; ')}
                        onBlur={(e) => aendereAktion(i, { ...a, an: adressen(e.target.value) })}
                      />
                    )}
                    <button
                      type="button"
                      title="Aktion entfernen"
                      aria-label="Aktion entfernen"
                      onClick={() => aendere((x) => ({ ...x, aktionen: x.aktionen.filter((_, j) => j !== i) }))}
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ol>
              <button type="button" className="qs-neu" onClick={() => aendere((x) => ({ ...x, aktionen: [...x.aktionen, { art: 'gelesen' }] }))}>
                Aktion hinzufügen
              </button>
              <p className="sg-hinweis">{beschreibung(q, ordnerName)}</p>
            </div>
          ) : (
            <p className="sg-hinweis">Mit «Neu» legen Sie einen QuickStep an.</p>
          )}
        </div>
        {fehler && <p className="of-fehler">{fehler}</p>}
        <div className="sf-knoepfe">
          <button type="button" className="tf-haupt" onClick={ok}>
            OK
          </button>
          <button type="button" onClick={onSchliessen}>
            Abbrechen
          </button>
        </div>
      </div>
    </Fenster>
  )
}

/** Beim ersten Ausführen fragt Outlook nach den Empfängern — und merkt sie sich. */
export function EmpfaengerFrage({
  quickstep,
  onOk,
  onSchliessen,
}: {
  quickstep: QuickStep
  onOk: (an: string[]) => void
  onSchliessen: () => void
}) {
  const [text, setText] = useState('')
  const [fehler, setFehler] = useState<string | null>(null)
  return (
    <Fenster titel={`Erstmaliges Einrichten: ${quickstep.name}`} onSchliessen={onSchliessen} breite={440} hoehe={220}>
      <form
        className="serienfrage ordnerfenster"
        onSubmit={(e) => {
          e.preventDefault()
          const an = adressen(text)
          if (!an.length || an.some((x) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))) return setFehler('Geben Sie gültige E-Mail-Adressen ein, getrennt mit «;».')
          onOk(an)
        }}
      >
        <label>
          An:
          <input value={text} autoFocus onChange={(e) => (setText(e.target.value), setFehler(null))} />
        </label>
        <p className="of-ort">Der QuickStep merkt sich die Empfänger. Ändern lassen sie sich unter «QuickSteps verwalten».</p>
        {fehler && <p className="of-fehler">{fehler}</p>}
        <div className="sf-knoepfe">
          <button type="submit" className="tf-haupt">
            Speichern
          </button>
          <button type="button" onClick={onSchliessen}>
            Abbrechen
          </button>
        </div>
      </form>
    </Fenster>
  )
}
