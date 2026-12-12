import {
  Add16Regular,
  AlertOn16Regular,
  Checkmark12Filled,
  Delete20Regular,
  Flag16Regular,
  Important16Filled,
  List20Regular,
  MailInbox16Regular,
  Open16Regular,
  TaskListSquareLtr20Regular,
  Building20Regular,
  Flag20Regular,
  People16Regular,
} from '@fluentui/react-icons'
import { useEffect, useRef, useState } from 'react'
import type { Aufgabe, Aufgabenliste, Aufgabenstatus, Wichtigkeit } from '../../data/types.ts'
import {
  aufgabenGruppieren,
  erinnerungVorschlag,
  faelligText,
  STATUSNAMEN,
  WICHTIGKEITEN,
} from '../../lib/personen.ts'
import { datum } from '../../lib/kalender.ts'
import { COCKPIT, type AufgabenZustand } from './useAufgaben.ts'

interface Props {
  a: AufgabenZustand
  jetzt: Date
  ordnerbereichZu: boolean
}

const listenIcon = (l: Aufgabenliste) =>
  l.art === 'defaultList' ? <TaskListSquareLtr20Regular /> : l.art === 'flaggedEmails' ? <Flag20Regular /> : <List20Regular />

/**
 * Aufgaben wie in Outlook 2024 (To Do): Listen links, Aufgaben nach
 * Fälligkeit gruppiert in der Mitte, Details rechts. Änderungen gehen sofort
 * ans Cockpit — es gibt kein «Speichern».
 */
export function Aufgabenansicht({ a, jetzt, ordnerbereichZu }: Props) {
  return (
    <div className={`aufgaben ${ordnerbereichZu ? 'ohne-ordner' : ''}`}>
      {!ordnerbereichZu && <Listenleiste a={a} />}
      {a.listeId === COCKPIT ? <Cockpitliste a={a} /> : <Aufgabenliste a={a} jetzt={jetzt} />}
      {a.listeId !== COCKPIT && (
        <section className="auf-detail">
          {a.gewaehlteAufgabe ? (
            <Detail key={a.gewaehlteAufgabe.id} a={a} t={a.gewaehlteAufgabe} jetzt={jetzt} />
          ) : (
            <p className="pers-leer">Wählen Sie eine Aufgabe aus, um sie zu bearbeiten.</p>
          )}
        </section>
      )}
    </div>
  )
}

function Listenleiste({ a }: { a: AufgabenZustand }) {
  const [name, setName] = useState('')
  const offen = a.listeEdit
  useEffect(() => {
    setName(offen && offen !== 'neu' ? (a.listen.find((l) => l.id === offen)?.name ?? '') : '')
  }, [offen, a.listen])
  const fertig = () => {
    const n = name.trim()
    if (n && offen === 'neu') void a.listeAnlegen(n)
    else if (n && offen) {
      const l = a.listen.find((x) => x.id === offen)
      if (l && l.name !== n) void a.listeUmbenennen(l, n)
    }
    a.setListeEdit(null)
  }
  const eingabe = (
    <input
      autoFocus
      className="al-eingabe"
      value={name}
      placeholder="Name der Liste"
      aria-label="Name der Liste"
      onChange={(e) => setName(e.target.value)}
      onBlur={fertig}
      onKeyDown={(e) => {
        if (e.key === 'Enter') fertig()
        if (e.key === 'Escape') a.setListeEdit(null)
      }}
    />
  )
  const gesamt = a.cockpit.reduce((s, c) => s + c.anzahl, 0)
  return (
    <aside className="kal-seite auf-listen" aria-label="Aufgabenlisten">
      <div className="kl-titel">Meine Aufgaben</div>
      {a.listenFehler && (
        <div className="po-fehler" title={a.listenFehler}>
          {a.listenFehler}
        </div>
      )}
      {a.listen.map((l) =>
        offen === l.id ? (
          <div key={l.id}>{eingabe}</div>
        ) : (
          <button
            key={l.id}
            type="button"
            className={`po-ordner al-liste ${a.listeId === l.id ? 'aktiv' : ''}`}
            aria-current={a.listeId === l.id || undefined}
            onClick={() => a.waehleListe(l.id)}
            onDoubleClick={() => l.art === 'none' && l.eigene && a.setListeEdit(l.id)}
          >
            {listenIcon(l)}
            <span>{l.name}</span>
            {l.geteilt && <People16Regular aria-label="Geteilt" />}
          </button>
        ),
      )}
      {offen === 'neu' ? (
        eingabe
      ) : (
        <button type="button" className="po-ordner al-neu" onClick={() => a.setListeEdit('neu')}>
          <Add16Regular /> Neue Liste
        </button>
      )}
      {(gesamt > 0 || a.listeId === COCKPIT) && (
        <>
          <div className="kl-titel">Cockpit</div>
          <button
            type="button"
            className={`po-ordner al-liste ${a.listeId === COCKPIT ? 'aktiv' : ''}`}
            aria-current={a.listeId === COCKPIT || undefined}
            onClick={() => a.waehleListe(COCKPIT)}
          >
            <Building20Regular />
            <span>Zu erledigen im Cockpit</span>
            {gesamt > 0 && <span className="po-zahl al-zahl">{gesamt}</span>}
          </button>
        </>
      )}
    </aside>
  )
}

function Aufgabenliste({ a, jetzt }: { a: AufgabenZustand; jetzt: Date }) {
  const [titel, setTitel] = useState('')
  const neuRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (a.neuFokus) neuRef.current?.focus()
  }, [a.neuFokus])
  // Abgehakte verschwinden wie in To Do, solange «Erledigte anzeigen» aus ist.
  const gruppen = aufgabenGruppieren(a.erledigte ? a.aufgaben : a.aufgaben.filter((t) => t.status !== 'completed'), jetzt)
  const gekennzeichnet = a.liste?.art === 'flaggedEmails'
  return (
    <section className="pers-liste auf-liste" aria-busy={a.laedt}>
      <header className="auf-kopf">
        <h2 className="pers-titel">{a.liste?.name ?? 'Aufgaben'}</h2>
        <label className="auf-erledigte">
          <input type="checkbox" checked={a.erledigte} onChange={(e) => a.setErledigte(e.target.checked)} /> Erledigte anzeigen
        </label>
      </header>
      {!gekennzeichnet && a.liste && (
        <div className="auf-neu">
          <Add16Regular />
          <input
            ref={neuRef}
            value={titel}
            placeholder="Neue Aufgabe eingeben"
            aria-label="Neue Aufgabe eingeben"
            onChange={(e) => setTitel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && titel.trim()) {
                void a.anlegen(titel.trim())
                setTitel('')
              }
            }}
          />
        </div>
      )}
      {gekennzeichnet && <p className="auf-hinweis">Hier stehen die gekennzeichneten E-Mails. Kennzeichnen Sie eine Mail, erscheint sie hier.</p>}
      <div className="pers-eintraege" role="listbox" aria-label="Aufgaben">
        {gruppen.map((g) => (
          <div key={g.titel} role="group" aria-label={g.titel}>
            <div className={`pers-buchstabe ${g.titel === 'Überfällig' ? 'auf-ueberfaellig' : ''}`}>
              {g.titel} <span>{g.eintraege.length}</span>
            </div>
            {g.eintraege.map((t) => (
              <Zeile key={t.id} t={t} a={a} jetzt={jetzt} />
            ))}
          </div>
        ))}
        {!a.laedt && !gruppen.length && a.liste && <p className="pers-leer">Keine offenen Aufgaben. Gut gemacht!</p>}
      </div>
    </section>
  )
}

function Zeile({ t, a, jetzt }: { t: Aufgabe; a: AufgabenZustand; jetzt: Date }) {
  const erledigt = t.status === 'completed'
  const ueberfaellig = !erledigt && !!t.faellig && t.faellig < datum(jetzt)
  return (
    <div
      role="option"
      aria-selected={a.gewaehlt === t.id}
      tabIndex={a.gewaehlt === t.id ? 0 : -1}
      className={`auf-zeile ${a.gewaehlt === t.id ? 'gewaehlt' : ''} ${erledigt ? 'erledigt' : ''}`}
      data-aufgabe={t.id}
      onClick={() => a.setGewaehlt(t.id)}
    >
      <button
        type="button"
        className="auf-haken"
        role="checkbox"
        aria-checked={erledigt}
        aria-label={erledigt ? 'Als nicht erledigt markieren' : 'Als erledigt markieren'}
        onClick={(e) => {
          e.stopPropagation()
          void a.erledigen(t)
        }}
      >
        {erledigt && <Checkmark12Filled />}
      </button>
      <span className="auf-text">
        <span className="auf-titel">{t.titel}</span>
        <small>
          {t.verknuepfung && (
            <span>
              <MailInbox16Regular /> E-Mail
            </span>
          )}
          {t.faellig && <span className={ueberfaellig ? 'auf-rot' : ''}>Fällig {faelligText(t.faellig, jetzt)}</span>}
          {t.erinnerung && (
            <span>
              <AlertOn16Regular aria-label="Erinnerung" />
            </span>
          )}
          {t.status !== 'notStarted' && !erledigt && <span>{STATUSNAMEN[t.status]}</span>}
          {t.notiz && <span className="auf-notiz">{t.notiz.split('\n')[0]}</span>}
        </small>
      </span>
      {t.wichtigkeit === 'high' && <Important16Filled className="auf-wichtig" aria-label="Wichtig" />}
      {a.liste?.art === 'flaggedEmails' && !erledigt && <Flag16Regular className="auf-flagge" aria-hidden />}
    </div>
  )
}

function Detail({ a, t, jetzt }: { a: AufgabenZustand; t: Aufgabe; jetzt: Date }) {
  const [titel, setTitel] = useState(t.titel)
  const [notiz, setNotiz] = useState(t.notiz)
  const titelFertig = () => {
    const n = titel.trim()
    if (n && n !== t.titel) void a.aendern(t, { titel: n })
    else setTitel(t.titel)
  }
  const notizFertig = () => notiz !== t.notiz && void a.aendern(t, { notiz })
  const erinnerung = t.erinnerung?.slice(0, 16) ?? ''
  return (
    <div className="auf-detailinhalt">
      <div className="auf-dkopf">
        <button
          type="button"
          className="auf-haken"
          role="checkbox"
          aria-checked={t.status === 'completed'}
          aria-label="Erledigt"
          onClick={() => void a.erledigen(t)}
        >
          {t.status === 'completed' && <Checkmark12Filled />}
        </button>
        <input
          className="auf-dtitel"
          value={titel}
          aria-label="Betreff"
          onChange={(e) => setTitel(e.target.value)}
          onBlur={titelFertig}
          onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
        />
        <button
          type="button"
          className={`auf-stern ${t.wichtigkeit === 'high' ? 'an' : ''}`}
          aria-pressed={t.wichtigkeit === 'high'}
          aria-label="Als wichtig markieren"
          title="Wichtig"
          onClick={() => void a.aendern(t, { wichtigkeit: t.wichtigkeit === 'high' ? 'normal' : 'high' })}
        >
          <Important16Filled />
        </button>
      </div>
      <div className="tf-formular auf-felder">
        <label className="tf-zeile">
          <span>Fällig</span>
          <input type="date" value={t.faellig ?? ''} onChange={(e) => void a.aendern(t, { faellig: e.target.value || null })} />
        </label>
        <div className="tf-zeile">
          <span>Erinnerung</span>
          <label className="tf-ganztags">
            <input
              type="checkbox"
              checked={!!t.erinnerung}
              onChange={(e) => void a.aendern(t, { erinnerung: e.target.checked ? erinnerungVorschlag(t.faellig, jetzt) : null })}
            />{' '}
            An
          </label>
          {t.erinnerung && (
            <input
              type="datetime-local"
              value={erinnerung}
              aria-label="Erinnerung um"
              onChange={(e) => e.target.value && void a.aendern(t, { erinnerung: `${e.target.value}:00` })}
            />
          )}
        </div>
        <label className="tf-zeile">
          <span>Status</span>
          <select value={t.status} onChange={(e) => void a.aendern(t, { status: e.target.value as Aufgabenstatus })}>
            {(Object.keys(STATUSNAMEN) as Aufgabenstatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUSNAMEN[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="tf-zeile">
          <span>Wichtigkeit</span>
          <select value={t.wichtigkeit} onChange={(e) => void a.aendern(t, { wichtigkeit: e.target.value as Wichtigkeit })}>
            {(Object.keys(WICHTIGKEITEN) as Wichtigkeit[]).map((w) => (
              <option key={w} value={w}>
                {WICHTIGKEITEN[w]}
              </option>
            ))}
          </select>
        </label>
        {t.verknuepfung && (
          <div className="tf-zeile">
            <span>E-Mail</span>
            <button type="button" className="vk-link" onClick={() => window.open(t.verknuepfung!.url, '_blank', 'noopener')}>
              <Open16Regular /> {t.verknuepfung.titel}
            </button>
          </div>
        )}
      </div>
      <textarea
        className="auf-dnotiz"
        value={notiz}
        placeholder="Notiz hinzufügen"
        aria-label="Notiz"
        onChange={(e) => setNotiz(e.target.value)}
        onBlur={notizFertig}
      />
      <footer className="auf-dfuss">
        <span>
          {t.status === 'completed' && t.erledigtAm
            ? `Erledigt ${faelligText(t.erledigtAm, jetzt).replace(/^(Heute|Morgen|Gestern)$/, (m) => m.toLowerCase())}`
            : t.erstellt
              ? `Erstellt ${faelligText(t.erstellt.slice(0, 10), jetzt).replace(/^(Heute|Morgen|Gestern)$/, (m) => m.toLowerCase())}`
              : ''}
        </span>
        <button type="button" onClick={() => void a.loeschen(t)} aria-label="Aufgabe löschen" title="Aufgabe löschen (Entf)">
          <Delete20Regular />
        </button>
      </footer>
    </div>
  )
}

function Cockpitliste({ a }: { a: AufgabenZustand }) {
  return (
    <section className="pers-liste auf-liste auf-cockpit">
      <header className="auf-kopf">
        <h2 className="pers-titel">Zu erledigen im Cockpit</h2>
      </header>
      <p className="auf-hinweis">Was im Cockpit auf Ihre Bewilligung wartet. Erledigt wird es dort — der Link öffnet die Seite im Browser.</p>
      <div className="pers-eintraege">
        {a.cockpit.map((c) => (
          <div key={c.art} className="auf-zeile auf-czeile">
            <span className="auf-czahl">{c.anzahl}</span>
            <span className="auf-text">
              <span className="auf-titel">{c.titel}</span>
            </span>
            <button type="button" onClick={() => window.open(c.url, '_blank', 'noopener')}>
              <Open16Regular /> Im Cockpit öffnen
            </button>
          </div>
        ))}
        {!a.cockpit.length && <p className="pers-leer">Im Cockpit wartet nichts auf Sie.</p>}
      </div>
    </section>
  )
}
