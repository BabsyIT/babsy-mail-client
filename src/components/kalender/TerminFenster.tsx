import {
  ArrowRepeatAll20Regular,
  CalendarCheckmark20Regular,
  CalendarLtr20Regular,
  Checkmark20Regular,
  Delete20Regular,
  Dismiss20Regular,
  LockClosed20Regular,
  PeopleAdd20Regular,
  QuestionCircle20Regular,
  Save20Regular,
  Send20Regular,
  Video20Regular,
} from '@fluentui/react-icons'
import { useEffect, useMemo, useState } from 'react'
import type { KalenderQuelle } from '../../data/kalenderquelle.ts'
import type { Einladungsantwort, Teilnahmeart, TerminEingabe, Verfuegbarkeit } from '../../data/types.ts'
import {
  adressenLesen,
  ANTWORTEN,
  ANZEIGEN_ALS,
  ausWandzeit,
  belegung,
  beginnSetzen,
  datum,
  datumLang,
  eingabeFehler,
  ERINNERUNGEN,
  ganztaegigSetzen,
  naechsterFreierZeitraum,
  plusMinuten,
  plusTage,
  PLAN_MINUTEN,
  serieText,
  serieVorschlag,
  tagesbeginn,
  uhrzeit,
  wandzeit,
} from '../../lib/kalender.ts'
import { kategorieFarbe, type Kategorie } from '../../lib/mailansicht.ts'
import { htmlZuText, textZuHtml } from '../../lib/postfachEinstellungen.ts'
import { Fenster } from '../Fenster.tsx'
import { SerieFenster } from './SerieFenster.tsx'
import type { OffenerTermin } from './useKalender.ts'

interface Props {
  offen: OffenerTermin
  quelle: KalenderQuelle
  kategorien: Kategorie[]
  onSpeichern: (o: OffenerTermin) => void
  onLoeschen: (o: OffenerTermin, kommentar: string) => void
  onAntworten: (o: OffenerTermin, a: Einladungsantwort, kommentar: string, senden: boolean) => void
  onSchliessen: () => void
}

const adressenText = (e: TerminEingabe, art: Teilnahmeart) =>
  e.teilnehmende
    .filter((t) => t.art === art)
    .map((t) => (t.name && t.name !== t.address ? `${t.name} <${t.address}>` : t.address))
    .join('; ')

/**
 * Termin- und Besprechungsfenster wie in Outlook: oben die Befehle, darunter
 * Betreff, Teilnehmende, Zeit, Ort und Text; als zweiter Reiter der
 * Terminplanungs-Assistent mit Frei/Gebucht.
 */
export function TerminFenster({ offen, quelle, kategorien, onSpeichern, onLoeschen, onAntworten, onSchliessen }: Props) {
  const [e, setE] = useState<TerminEingabe>(offen.eingabe)
  const [besprechung, setBesprechung] = useState(offen.besprechung)
  const [reiter, setReiter] = useState<'termin' | 'planung'>('termin')
  const [erforderlich, setErforderlich] = useState(() => adressenText(offen.eingabe, 'required'))
  const [optional, setOptional] = useState(() => adressenText(offen.eingabe, 'optional'))
  // Der Text bleibt HTML, bis jemand ihn ändert — so gehen Formatierungen aus
  // Outlook nicht verloren, nur weil jemand die Uhrzeit verschiebt.
  const [text, setText] = useState(() => htmlZuText(offen.eingabe.text))
  const [textGeaendert, setTextGeaendert] = useState(false)
  const [serieOffen, setSerieOffen] = useState(false)
  const [fehler, setFehler] = useState<string | null>(null)
  const [frage, setFrage] = useState<'absagen' | Einladungsantwort | null>(null)
  const [kommentar, setKommentar] = useState('')

  const t = offen.termin
  // Eingeladen, nicht organisiert: Inhalt ist schreibgeschützt, wie in Outlook.
  const gast = !!t && !t.istOrganisator && t.teilnehmende.length > 0
  const istSerie = !!e.serie
  const vorkommen = t?.art === 'occurrence' || t?.art === 'exception'

  const eingabe = (): TerminEingabe => {
    const teilnehmende = besprechung
      ? [
          ...adressenLesen(erforderlich).map((a) => ({ ...a, art: 'required' as const })),
          ...adressenLesen(optional).map((a) => ({ ...a, art: 'optional' as const })),
        ]
      : []
    return { ...e, teilnehmende, text: textGeaendert ? textZuHtml(text) : e.text }
  }

  const speichern = () => {
    const fertig = eingabe()
    const f = eingabeFehler(fertig)
    if (f) return setFehler(f)
    if (besprechung && !fertig.teilnehmende.length) return setFehler('Bitte mindestens eine Person einladen.')
    onSpeichern({ ...offen, eingabe: fertig, besprechung })
  }

  const art = besprechung ? (istSerie ? 'Besprechungsserie' : 'Besprechung') : istSerie ? 'Terminserie' : 'Termin'
  const titel = `${e.betreff || 'Unbenannt'} – ${art}`

  const zeitfeld = (wert: string, setze: (s: string) => void, nurDatum: boolean, label: string) => {
    const d = ausWandzeit(wert)
    // Bei ganztägigen Terminen zeigt Outlook den letzten Tag, nicht Mitternacht danach.
    return (
      <span className="tf-zeit" aria-label={label}>
        <input
          type="date"
          value={datum(d)}
          disabled={gast}
          onChange={(ev) => ev.target.value && setze(`${ev.target.value}T${wert.slice(11, 19) || '00:00:00'}`)}
        />
        {!nurDatum && (
          <input
            type="time"
            step={60 * 15}
            value={uhrzeit(d)}
            disabled={gast}
            onChange={(ev) => ev.target.value && setze(`${wert.slice(0, 10)}T${ev.target.value}:00`)}
          />
        )}
      </span>
    )
  }

  // Ganztägig endet in Graph um Mitternacht des Folgetags; im Feld zeigen wir den letzten Tag.
  const endeAnzeige = e.ganztaegig ? wandzeit(plusTage(ausWandzeit(e.ende), -1)) : e.ende
  const endeSetzen = (s: string) => setE({ ...e, ende: e.ganztaegig ? wandzeit(plusTage(ausWandzeit(s.slice(0, 10)), 1)) : s })

  return (
    <Fenster titel={titel} onSchliessen={onSchliessen} breite={900} hoehe={640}>
      <div className="terminfenster" onKeyDown={(ev) => (ev.ctrlKey || ev.metaKey) && ev.key === 'Enter' && !gast && speichern()}>
        <div className="tf-band" role="toolbar">
          {gast ? (
            <>
              <button type="button" onClick={() => setFrage('accept')}>
                <Checkmark20Regular /> Zusagen
              </button>
              <button type="button" onClick={() => setFrage('tentativelyAccept')}>
                <QuestionCircle20Regular /> Mit Vorbehalt
              </button>
              <button type="button" onClick={() => setFrage('decline')}>
                <Dismiss20Regular /> Ablehnen
              </button>
            </>
          ) : (
            <>
              <button type="button" className="tf-haupt" onClick={speichern}>
                {besprechung ? <Send20Regular /> : <Save20Regular />}
                {besprechung ? (t ? 'Update senden' : 'Senden') : 'Speichern & schliessen'}
              </button>
              {t && (
                <button type="button" onClick={() => (t.teilnehmende.length ? setFrage('absagen') : onLoeschen({ ...offen, eingabe: eingabe() }, ''))}>
                  <Delete20Regular /> {t.teilnehmende.length ? 'Besprechung absagen' : 'Löschen'}
                </button>
              )}
              <span className="tf-trenner" />
              <button type="button" aria-pressed={e.onlineBesprechung} onClick={() => setE({ ...e, onlineBesprechung: !e.onlineBesprechung })}>
                <Video20Regular /> Teams-Besprechung
              </button>
              {!besprechung && (
                <button type="button" onClick={() => setBesprechung(true)}>
                  <PeopleAdd20Regular /> Teilnehmer einladen
                </button>
              )}
              <span className="tf-trenner" />
              <button type="button" aria-pressed={reiter === 'termin'} onClick={() => setReiter('termin')}>
                <CalendarLtr20Regular /> Termin
              </button>
              <button type="button" aria-pressed={reiter === 'planung'} onClick={() => setReiter('planung')}>
                <CalendarCheckmark20Regular /> Terminplanung
              </button>
              <span className="tf-trenner" />
              <label className="tf-auswahl">
                Anzeigen als
                <select value={e.anzeigenAls} onChange={(ev) => setE({ ...e, anzeigenAls: ev.target.value as TerminEingabe['anzeigenAls'] })}>
                  {ANZEIGEN_ALS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="tf-auswahl">
                Erinnerung
                <select
                  value={e.erinnerung === null ? 'keine' : String(e.erinnerung)}
                  onChange={(ev) => setE({ ...e, erinnerung: ev.target.value === 'keine' ? null : Number(ev.target.value) })}
                >
                  {ERINNERUNGEN.map((r) => (
                    <option key={r.label} value={r.minuten === null ? 'keine' : String(r.minuten)}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </label>
              {!vorkommen && (
                <button type="button" aria-pressed={istSerie} onClick={() => setSerieOffen(true)}>
                  <ArrowRepeatAll20Regular /> Serie
                </button>
              )}
              <button type="button" aria-pressed={e.privat} onClick={() => setE({ ...e, privat: !e.privat })}>
                <LockClosed20Regular /> Privat
              </button>
            </>
          )}
        </div>

        {gast && t && (
          <div className="tf-info">
            {t.meineAntwort === 'none' || t.meineAntwort === 'notResponded'
              ? `Bitte antworten. Organisiert von ${t.organisator?.name ?? 'unbekannt'}.`
              : `${ANTWORTEN[t.meineAntwort]}. Organisiert von ${t.organisator?.name ?? 'unbekannt'}.`}
          </div>
        )}
        {fehler && (
          <div className="tf-fehler" role="alert">
            {fehler}
          </div>
        )}

        {reiter === 'termin' ? (
          <div className="tf-formular">
            <label className="tf-zeile">
              <span>Titel</span>
              <input autoFocus={!t} value={e.betreff} readOnly={gast} onChange={(ev) => setE({ ...e, betreff: ev.target.value })} />
            </label>
            {besprechung && (
              <>
                <label className="tf-zeile">
                  <span>Erforderlich</span>
                  <input value={erforderlich} readOnly={gast} placeholder="name@babsy.ch; …" onChange={(ev) => setErforderlich(ev.target.value)} />
                </label>
                <label className="tf-zeile">
                  <span>Optional</span>
                  <input value={optional} readOnly={gast} onChange={(ev) => setOptional(ev.target.value)} />
                </label>
              </>
            )}
            <div className="tf-zeile">
              <span>Beginn</span>
              {zeitfeld(e.beginn, (s) => setE(beginnSetzen(e, s)), e.ganztaegig, 'Beginn')}
              <label className="tf-ganztags">
                <input type="checkbox" checked={e.ganztaegig} disabled={gast} onChange={(ev) => setE(ganztaegigSetzen(e, ev.target.checked))} />
                Ganztägig
              </label>
            </div>
            <div className="tf-zeile">
              <span>Ende</span>
              {zeitfeld(endeAnzeige, endeSetzen, e.ganztaegig, 'Ende')}
            </div>
            {e.serie && (
              <div className="tf-zeile tf-serie">
                <span>Serie</span>
                <span>{serieText(e.serie)}</span>
              </div>
            )}
            <label className="tf-zeile">
              <span>Ort</span>
              <input value={e.ort} readOnly={gast} onChange={(ev) => setE({ ...e, ort: ev.target.value })} />
            </label>
            {e.onlineBesprechung && (
              <div className="tf-zeile tf-teams">
                <span>Teams</span>
                {t?.teamsLink ? (
                  <a href={t.teamsLink} target="_blank" rel="noreferrer">
                    An Microsoft Teams-Besprechung teilnehmen
                  </a>
                ) : (
                  <em>Der Teams-Link entsteht beim Speichern.</em>
                )}
              </div>
            )}
            <div className="tf-zeile tf-kategorien">
              <span>Kategorien</span>
              <span>
                {kategorien.map((kat) => {
                  const an = e.kategorien.some((x) => x.toLowerCase() === kat.name.toLowerCase())
                  return (
                    <button
                      type="button"
                      key={kat.name}
                      className="tf-kategorie"
                      aria-pressed={an}
                      disabled={gast}
                      style={{ ['--kat' as string]: kategorieFarbe(kat.name, kategorien) }}
                      onClick={() =>
                        setE({ ...e, kategorien: an ? e.kategorien.filter((x) => x.toLowerCase() !== kat.name.toLowerCase()) : [...e.kategorien, kat.name] })
                      }
                    >
                      {kat.name}
                    </button>
                  )
                })}
              </span>
            </div>
            {gast && t && (
              <div className="tf-teilnehmende">
                {t.teilnehmende.map((p) => (
                  <span key={p.address}>
                    {p.name} – {ANTWORTEN[p.antwort]}
                  </span>
                ))}
              </div>
            )}
            <textarea
              className="tf-text"
              aria-label="Text"
              value={text}
              readOnly={gast}
              onChange={(ev) => (setText(ev.target.value), setTextGeaendert(true))}
            />
          </div>
        ) : (
          <Terminplanung
            quelle={quelle}
            mailbox={offen.mailbox}
            e={e}
            adressen={[offen.mailbox, ...(besprechung ? [...adressenLesen(erforderlich), ...adressenLesen(optional)].map((a) => a.address) : [])]}
            onZeit={(beginn) => setE(beginnSetzen(e, beginn))}
          />
        )}
      </div>

      {serieOffen && (
        <SerieFenster
          eingabe={e}
          serie={e.serie ?? serieVorschlag(e.beginn)}
          vorhanden={!!e.serie}
          onOk={(neu) => (setE(neu), setSerieOffen(false))}
          onEntfernen={() => (setE({ ...e, serie: null }), setSerieOffen(false))}
          onSchliessen={() => setSerieOffen(false)}
        />
      )}

      {frage && (
        <div className="tf-frage" role="dialog" aria-label="Antwort">
          <p>
            {frage === 'absagen'
              ? 'Die Teilnehmenden erhalten eine Absage. Möchten Sie eine Nachricht beifügen?'
              : 'Antwort senden — mit einer Nachricht, falls gewünscht:'}
          </p>
          <textarea value={kommentar} onChange={(ev) => setKommentar(ev.target.value)} aria-label="Nachricht" />
          <div className="tf-frage-knoepfe">
            <button
              type="button"
              className="tf-haupt"
              onClick={() =>
                frage === 'absagen' ? onLoeschen({ ...offen, eingabe: eingabe() }, kommentar) : onAntworten(offen, frage, kommentar, true)
              }
            >
              Senden
            </button>
            {frage !== 'absagen' && (
              <button type="button" onClick={() => onAntworten(offen, frage, '', false)}>
                Ohne Antwort
              </button>
            )}
            <button type="button" onClick={() => setFrage(null)}>
              Abbrechen
            </button>
          </div>
        </div>
      )}
    </Fenster>
  )
}

// ── Terminplanungs-Assistent ──────────────────────────────────

const VON_STUNDE = 7
const BIS_STUNDE = 19

function Terminplanung({
  quelle,
  mailbox,
  e,
  adressen,
  onZeit,
}: {
  quelle: KalenderQuelle
  mailbox: string
  e: TerminEingabe
  adressen: string[]
  onZeit: (beginn: string) => void
}) {
  const [tag, setTag] = useState(() => tagesbeginn(ausWandzeit(e.beginn)))
  const [daten, setDaten] = useState<{ start: Date; liste: Verfuegbarkeit[] } | null>(null)
  const [laedt, setLaedt] = useState(false)
  const [meldung, setMeldung] = useState<string | null>(null)
  const schluessel = [...new Set(adressen.map((a) => a.toLowerCase()))].join(',')
  // An der Zeichenkette festgemacht: Die Liste entsteht bei jedem Rendern neu.
  const eindeutig = useMemo(() => schluessel.split(',').filter(Boolean), [schluessel])

  // Eine Woche ab dem gezeigten Tag laden — «Automatische Auswahl» braucht Vorlauf.
  useEffect(() => {
    let aktuell = true
    const start = new Date(tag.getFullYear(), tag.getMonth(), tag.getDate())
    setLaedt(true)
    quelle
      .verfuegbarkeit(mailbox, eindeutig, wandzeit(start), wandzeit(plusTage(start, 7)))
      .then((liste) => aktuell && setDaten({ start, liste }))
      .catch((err) => aktuell && setMeldung(err instanceof Error ? err.message : String(err)))
      .finally(() => aktuell && setLaedt(false))
    return () => {
      aktuell = false
    }
  }, [quelle, mailbox, eindeutig, tag])

  const spalten = ((BIS_STUNDE - VON_STUNDE) * 60) / PLAN_MINUTEN
  const ab = (VON_STUNDE * 60) / PLAN_MINUTEN
  const beginn = ausWandzeit(e.beginn)
  const ende = ausWandzeit(e.ende)
  const amTag = datum(beginn) === datum(tag)
  const markeLinks = ((beginn.getHours() * 60 + beginn.getMinutes() - VON_STUNDE * 60) / ((BIS_STUNDE - VON_STUNDE) * 60)) * 100
  const markeBreite = ((ende.getTime() - beginn.getTime()) / 60_000 / ((BIS_STUNDE - VON_STUNDE) * 60)) * 100

  const automatisch = () => {
    if (!daten) return
    const dauer = Math.max(PLAN_MINUTEN, (ende.getTime() - beginn.getTime()) / 60_000)
    const frei = naechsterFreierZeitraum(daten.liste, daten.start, plusMinuten(beginn, PLAN_MINUTEN), dauer)
    if (!frei) return setMeldung('In den nächsten sieben Tagen gibt es keinen gemeinsamen freien Zeitraum.')
    setMeldung(null)
    if (datum(frei) !== datum(tag)) setTag(tagesbeginn(frei))
    onZeit(wandzeit(frei))
  }

  return (
    <div className="terminplanung">
      <div className="tp-kopf">
        <button type="button" onClick={() => setTag(plusTage(tag, -1))} aria-label="Voriger Tag">
          ‹
        </button>
        <strong>{datumLang(tag)}</strong>
        <button type="button" onClick={() => setTag(plusTage(tag, 1))} aria-label="Nächster Tag">
          ›
        </button>
        <button type="button" className="tp-auto" onClick={automatisch} disabled={!daten || laedt}>
          Automatische Auswahl ›
        </button>
        {laedt && <span className="kal-laedt">Wird geladen …</span>}
      </div>
      {meldung && <div className="tf-fehler">{meldung}</div>}
      <div className="tp-raster" style={{ ['--tp-spalten' as string]: spalten }}>
        <div className="tp-name" />
        <div className="tp-stunden">
          {Array.from({ length: BIS_STUNDE - VON_STUNDE }, (_, i) => (
            <span key={i}>{String(VON_STUNDE + i).padStart(2, '0')}:00</span>
          ))}
        </div>
        {eindeutig.map((adresse) => {
          const v = daten?.liste.find((x) => x.adresse.toLowerCase() === adresse)
          const tagIndex = daten ? Math.round((tag.getTime() - daten.start.getTime()) / 86_400_000) : 0
          const basis = tagIndex * ((24 * 60) / PLAN_MINUTEN) + ab
          return [
            <div key={`${adresse}-n`} className="tp-name" title={v?.fehler ?? adresse}>
              {adresse}
            </div>,
            <div key={`${adresse}-z`} className="tp-zeile" onClick={(ev) => {
              const r = ev.currentTarget.getBoundingClientRect()
              const minute = Math.floor((((ev.clientX - r.left) / r.width) * spalten)) * PLAN_MINUTEN + VON_STUNDE * 60
              onZeit(wandzeit(plusMinuten(tag, minute)))
            }}>
              {Array.from({ length: spalten }, (_, i) => (
                <span key={i} className={`tp-feld tp-${v ? belegung(v, basis + i) : 'unbekannt'}`} />
              ))}
              {amTag && <span className="tp-marke" style={{ left: `${markeLinks}%`, width: `${markeBreite}%` }} />}
            </div>,
          ]
        })}
      </div>
      <div className="tp-legende">
        <span className="tp-feld tp-gebucht" /> Gebucht <span className="tp-feld tp-vorbehalt" /> Mit Vorbehalt{' '}
        <span className="tp-feld tp-abwesend" /> Abwesend <span className="tp-feld tp-unbekannt" /> Keine Angaben
      </div>
    </div>
  )
}
