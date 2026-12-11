import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Dropdown,
  Field,
  Input,
  Option,
  Spinner,
  Switch,
} from '@fluentui/react-components'
import { Add16Regular, Delete16Regular, Edit16Regular, Warning16Regular } from '@fluentui/react-icons'
import { useCallback, useEffect, useState } from 'react'
import type { MailFolder } from '../data/types.ts'
import type { Kategorie } from '../lib/mailansicht.ts'
import {
  leereRegel,
  listeAus,
  regelBeschreibung,
  regelFehler,
  type Regel,
  type RegelEingabe,
} from '../lib/postfachEinstellungen.ts'

interface Quelle {
  regeln: () => Promise<Regel[]>
  anlegen: (r: RegelEingabe) => Promise<Regel>
  aendern: (id: string, r: RegelEingabe | { aktiv: boolean }) => Promise<Regel>
  loeschen: (id: string) => Promise<void>
}

/**
 * «Regeln und Benachrichtigungen» wie in Outlook: die Regeln des
 * Posteingangs mit Schalter, Beschreibung, Ändern und Löschen.
 *
 * Regeln laufen in Exchange, nicht im Programm — sie wirken also auch, wenn
 * Babsy Mail geschlossen ist, und gelten gleich in Outlook.
 */
export function Regeln(p: {
  mailbox: string
  quelle: Quelle
  ordner: MailFolder[]
  kategorien: Kategorie[]
  /** Vorbelegt aus der gewählten Nachricht («Regel erstellen»). */
  neu?: RegelEingabe
  onSchliessen: () => void
  onGeaendert: (meldung: string) => void
}) {
  const [liste, setListe] = useState<Regel[] | null>(null)
  const [bearbeitet, setBearbeitet] = useState<{ id: string | null; r: RegelEingabe } | null>(p.neu ? { id: null, r: p.neu } : null)
  const [fehler, setFehler] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  const { quelle } = p

  const laden = useCallback(
    () =>
      quelle
        .regeln()
        .then(setListe)
        .catch((e) => setFehler(e instanceof Error ? e.message : String(e))),
    [quelle],
  )
  useEffect(() => {
    laden()
  }, [laden])

  const ordnerName = (id: string) => p.ordner.find((o) => o.id === id)?.displayName ?? null

  const tue = async (was: () => Promise<unknown>, meldung: string) => {
    setFehler(null)
    setLaeuft(true)
    try {
      await was()
      p.onGeaendert(meldung)
      await laden()
      return true
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e))
      return false
    } finally {
      setLaeuft(false)
    }
  }

  const speichern = async () => {
    if (!bearbeitet) return
    const f = regelFehler(bearbeitet.r)
    if (f) return setFehler(f)
    const ok = await tue(
      () => (bearbeitet.id ? quelle.aendern(bearbeitet.id, bearbeitet.r) : quelle.anlegen(bearbeitet.r)),
      bearbeitet.id ? `Regel «${bearbeitet.r.name}» gespeichert.` : `Regel «${bearbeitet.r.name}» angelegt.`,
    )
    if (ok) setBearbeitet(null)
  }

  return (
    <Dialog open onOpenChange={(_, x) => !x.open && p.onSchliessen()}>
      <DialogSurface className="rg-dialog">
        <DialogBody>
          <DialogTitle>
            {bearbeitet ? (bearbeitet.id ? 'Regel ändern' : 'Regel erstellen') : 'Regeln und Benachrichtigungen'} – {p.mailbox}
          </DialogTitle>
          <DialogContent>
            {bearbeitet ? (
              <Editor r={bearbeitet.r} onR={(r) => setBearbeitet({ ...bearbeitet, r })} ordner={p.ordner} kategorien={p.kategorien} />
            ) : (
              <>
                <div className="rg-werkzeuge">
                  <Button icon={<Add16Regular />} onClick={() => setBearbeitet({ id: null, r: leereRegel() })}>
                    Neue Regel…
                  </Button>
                </div>
                {!liste && !fehler && <Spinner label="Wird geladen …" />}
                {liste?.length === 0 && <p className="rg-leer">Für dieses Postfach gibt es noch keine Regeln.</p>}
                <ul className="rg-liste">
                  {liste?.map((r) => (
                    <li key={r.id} className={r.aktiv ? '' : 'aus'}>
                      <Switch
                        checked={r.aktiv}
                        disabled={laeuft}
                        aria-label={`«${r.name}» ${r.aktiv ? 'ausschalten' : 'einschalten'}`}
                        onChange={(_, x) => tue(() => quelle.aendern(r.id, { aktiv: x.checked }), `Regel «${r.name}» ${x.checked ? 'ein' : 'aus'}geschaltet.`)}
                      />
                      <div className="rg-text">
                        <div className="rg-name">
                          {r.name}
                          {r.fehler && (
                            <span className="rg-warnung" title="Outlook meldet einen Fehler, etwa einen fehlenden Zielordner.">
                              <Warning16Regular /> fehlerhaft
                            </span>
                          )}
                        </div>
                        <div className="rg-beschreibung">
                          {r.bearbeitbar ? regelBeschreibung(r, ordnerName) : 'Enthält Einstellungen, die nur Outlook bearbeiten kann.'}
                        </div>
                      </div>
                      <Button
                        appearance="subtle"
                        icon={<Edit16Regular />}
                        disabled={!r.bearbeitbar || laeuft}
                        aria-label={`«${r.name}» ändern`}
                        onClick={() => setBearbeitet({ id: r.id, r: { name: r.name, aktiv: r.aktiv, bedingungen: r.bedingungen, aktionen: r.aktionen } })}
                      />
                      <Button
                        appearance="subtle"
                        icon={<Delete16Regular />}
                        disabled={laeuft}
                        aria-label={`«${r.name}» löschen`}
                        onClick={() => window.confirm(`Regel «${r.name}» löschen?`) && tue(() => quelle.loeschen(r.id), `Regel «${r.name}» gelöscht.`)}
                      />
                    </li>
                  ))}
                </ul>
              </>
            )}
            {fehler && <p className="aw-fehler" role="alert">{fehler}</p>}
          </DialogContent>
          <DialogActions>
            {bearbeitet ? (
              <>
                <Button appearance="primary" onClick={speichern} disabled={laeuft}>
                  OK
                </Button>
                <Button onClick={() => (p.neu && !bearbeitet.id && !liste?.length ? p.onSchliessen() : (setFehler(null), setBearbeitet(null)))}>
                  Abbrechen
                </Button>
              </>
            ) : (
              <Button appearance="primary" onClick={p.onSchliessen}>
                Schliessen
              </Button>
            )}
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}

/** Eine Textliste als Eingabefeld: Komma oder Semikolon trennt. */
function Liste({ label, wert, onWert, platzhalter }: { label: string; wert: string[]; onWert: (l: string[]) => void; platzhalter: string }) {
  const [text, setText] = useState(wert.join(', '))
  return (
    <Field label={label}>
      <Input value={text} placeholder={platzhalter} onChange={(_, x) => setText(x.value)} onBlur={() => onWert(listeAus(text))} />
    </Field>
  )
}

function Editor({ r, onR, ordner, kategorien }: { r: RegelEingabe; onR: (r: RegelEingabe) => void; ordner: MailFolder[]; kategorien: Kategorie[] }) {
  const b = r.bedingungen
  const a = r.aktionen
  const setB = (t: Partial<typeof b>) => onR({ ...r, bedingungen: { ...b, ...t } })
  const setA = (t: Partial<typeof a>) => onR({ ...r, aktionen: { ...a, ...t } })
  const ordnerWahl = (wert: string | null, onWert: (id: string | null) => void, label: string) => (
    <Dropdown
      aria-label={label}
      placeholder="Ordner wählen"
      value={ordner.find((o) => o.id === wert)?.displayName ?? ''}
      selectedOptions={wert ? [wert] : []}
      onOptionSelect={(_, x) => onWert(x.optionValue ?? null)}
    >
      {ordner.map((o) => (
        <Option key={o.id} value={o.id} text={o.displayName}>
          {`${'  '.repeat(o.ebene)}${o.displayName}`}
        </Option>
      ))}
    </Dropdown>
  )

  return (
    <div className="rg-editor">
      <Field label="Name der Regel" required>
        <Input value={r.name} onChange={(_, x) => onR({ ...r, name: x.value })} maxLength={255} />
      </Field>

      <fieldset>
        <legend>Wenn eine Nachricht eintrifft, die …</legend>
        <Liste label="von dieser Adresse kommt" wert={b.von} onWert={(von) => setB({ von })} platzhalter="name@beispiel.ch, …" />
        <Liste label="im Absender enthält" wert={b.absenderEnthaelt} onWert={(l) => setB({ absenderEnthaelt: l })} platzhalter="z. B. babsy.ch" />
        <Liste label="im Betreff enthält" wert={b.betreffEnthaelt} onWert={(l) => setB({ betreffEnthaelt: l })} platzhalter="z. B. Rechnung" />
        <Liste label="im Text enthält" wert={b.textEnthaelt} onWert={(l) => setB({ textEnthaelt: l })} platzhalter="" />
        <div className="rg-haken">
          <Checkbox label="an mich gesendet wurde" checked={b.anMich} onChange={(_, x) => setB({ anMich: !!x.checked })} />
          <Checkbox label="eine Anlage hat" checked={b.mitAnlagen} onChange={(_, x) => setB({ mitAnlagen: !!x.checked })} />
          <Checkbox label="als wichtig markiert ist" checked={b.wichtig} onChange={(_, x) => setB({ wichtig: !!x.checked })} />
        </div>
      </fieldset>

      <fieldset>
        <legend>… dann</legend>
        <div className="rg-zeile">
          <Checkbox
            label="in Ordner verschieben"
            checked={a.verschiebenNach !== null}
            onChange={(_, x) => setA({ verschiebenNach: x.checked ? (ordner.find((o) => !o.wellKnown)?.id ?? ordner[0]?.id ?? null) : null, ...(x.checked ? { loeschen: false } : {}) })}
          />
          {a.verschiebenNach !== null && ordnerWahl(a.verschiebenNach, (id) => setA({ verschiebenNach: id }), 'Zielordner')}
        </div>
        <div className="rg-zeile">
          <Checkbox
            label="in Ordner kopieren"
            checked={a.kopierenNach !== null}
            onChange={(_, x) => setA({ kopierenNach: x.checked ? (ordner[0]?.id ?? null) : null })}
          />
          {a.kopierenNach !== null && ordnerWahl(a.kopierenNach, (id) => setA({ kopierenNach: id }), 'Ordner für die Kopie')}
        </div>
        <div className="rg-zeile">
          <Checkbox label="Kategorie zuweisen" checked={a.kategorien.length > 0} onChange={(_, x) => setA({ kategorien: x.checked && kategorien[0] ? [kategorien[0].name] : [] })} />
          {a.kategorien.length > 0 && (
            <Dropdown
              aria-label="Kategorien"
              multiselect
              value={a.kategorien.join(', ')}
              selectedOptions={a.kategorien}
              onOptionSelect={(_, x) => setA({ kategorien: x.selectedOptions })}
            >
              {kategorien.map((k) => (
                <Option key={k.name} value={k.name} text={k.name}>
                  <span className="mb-farbe" style={{ background: k.farbe }} /> {k.name}
                </Option>
              ))}
            </Dropdown>
          )}
        </div>
        <div className="rg-zeile">
          <Checkbox label="Wichtigkeit setzen" checked={a.wichtigkeit !== null} onChange={(_, x) => setA({ wichtigkeit: x.checked ? 'high' : null })} />
          {a.wichtigkeit !== null && (
            <Dropdown
              aria-label="Wichtigkeit"
              value={{ low: 'Niedrig', normal: 'Normal', high: 'Hoch' }[a.wichtigkeit]}
              selectedOptions={[a.wichtigkeit]}
              onOptionSelect={(_, x) => setA({ wichtigkeit: x.optionValue as 'low' | 'normal' | 'high' })}
            >
              <Option value="high">Hoch</Option>
              <Option value="normal">Normal</Option>
              <Option value="low">Niedrig</Option>
            </Dropdown>
          )}
        </div>
        <div className="rg-haken">
          <Checkbox label="als gelesen markieren" checked={a.alsGelesen} onChange={(_, x) => setA({ alsGelesen: !!x.checked })} />
          <Checkbox
            label="löschen"
            checked={a.loeschen}
            onChange={(_, x) => setA({ loeschen: !!x.checked, ...(x.checked ? { verschiebenNach: null, kopierenNach: null } : {}) })}
          />
          <Checkbox label="keine weiteren Regeln anwenden" checked={a.weitereStoppen} onChange={(_, x) => setA({ weitereStoppen: !!x.checked })} />
        </div>
      </fieldset>
      <Checkbox label="Regel einschalten" checked={r.aktiv} onChange={(_, x) => onR({ ...r, aktiv: !!x.checked })} />
      <p className="rg-vorschau">{regelBeschreibung(r, (id) => ordner.find((o) => o.id === id)?.displayName ?? null)}</p>
    </div>
  )
}
