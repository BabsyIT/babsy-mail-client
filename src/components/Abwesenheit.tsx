import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Radio,
  RadioGroup,
  Spinner,
  Tab,
  TabList,
  Textarea,
} from '@fluentui/react-components'
import { useEffect, useState } from 'react'
import {
  ausEingabezeit,
  htmlZuText,
  textZuHtml,
  zuEingabezeit,
  type Abwesenheit as Daten,
} from '../lib/postfachEinstellungen.ts'

/**
 * «Automatische Antworten» wie in Outlook: an oder aus, wahlweise nur in
 * einem Zeitraum, mit eigenem Text für innen und aussen.
 *
 * Geschrieben wird Klartext. Outlook speichert HTML; was es dort an
 * Formatierung gab, geht beim Speichern verloren. Für eine Abwesenheitsnotiz
 * ist das vertretbar, ein ganzer Editor wäre es nicht.
 */
export function Abwesenheit(p: {
  mailbox: string
  laden: () => Promise<Daten>
  speichern: (d: Daten) => Promise<Daten>
  onGespeichert: (d: Daten) => void
  onSchliessen: () => void
}) {
  const [d, setD] = useState<Daten | null>(null)
  const [intern, setIntern] = useState('')
  const [extern, setExtern] = useState('')
  const [reiter, setReiter] = useState<'innen' | 'aussen'>('innen')
  const [fehler, setFehler] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  const { laden } = p

  useEffect(() => {
    let aktiv = true
    laden()
      .then((x) => {
        if (!aktiv) return
        setD(x)
        setIntern(htmlZuText(x.textIntern))
        setExtern(htmlZuText(x.textExtern))
      })
      .catch((e) => aktiv && setFehler(e instanceof Error ? e.message : String(e)))
    return () => {
      aktiv = false
    }
  }, [laden])

  const an = d?.status !== 'disabled'
  const zeitraum = d?.status === 'scheduled'
  const setze = (teil: Partial<Daten>) => setD((x) => (x ? { ...x, ...teil } : x))

  const speichern = async () => {
    if (!d) return
    setFehler(null)
    if (zeitraum && (!d.beginn || !d.ende)) return setFehler('Bitte Beginn und Ende angeben.')
    if (zeitraum && d.ende! <= d.beginn!) return setFehler('Das Ende muss nach dem Beginn liegen.')
    if (an && !intern.trim()) return setFehler('Bitte einen Text für die Antwort eingeben.')
    setLaeuft(true)
    try {
      const neu = await p.speichern({ ...d, textIntern: textZuHtml(intern), textExtern: textZuHtml(extern) })
      p.onGespeichert(neu)
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e))
    } finally {
      setLaeuft(false)
    }
  }

  return (
    <Dialog open onOpenChange={(_, x) => !x.open && p.onSchliessen()}>
      <DialogSurface className="aw-dialog">
        <DialogBody>
          <DialogTitle>Automatische Antworten – {p.mailbox}</DialogTitle>
          <DialogContent>
            {!d && !fehler && <Spinner label="Wird geladen …" />}
            {d && (
              <div className="aw-inhalt">
                <RadioGroup
                  value={an ? 'an' : 'aus'}
                  onChange={(_, x) => setze({ status: x.value === 'an' ? (zeitraum ? 'scheduled' : 'alwaysEnabled') : 'disabled' })}
                >
                  <Radio value="aus" label="Keine automatischen Antworten senden" />
                  <Radio value="an" label="Automatische Antworten senden" />
                </RadioGroup>
                <div className={`aw-zeitraum ${an ? '' : 'aus'}`}>
                  <Checkbox
                    disabled={!an}
                    checked={zeitraum}
                    onChange={(_, x) => {
                      const beginn = d.beginn ?? new Date().toISOString()
                      const ende = d.ende ?? new Date(Date.now() + 7 * 86_400_000).toISOString()
                      setze(x.checked ? { status: 'scheduled', beginn, ende } : { status: 'alwaysEnabled' })
                    }}
                    label="Nur in diesem Zeitraum senden:"
                  />
                  <label>
                    Beginn
                    <input
                      type="datetime-local"
                      disabled={!zeitraum}
                      value={zuEingabezeit(d.beginn)}
                      onChange={(e) => setze({ beginn: ausEingabezeit(e.target.value) })}
                    />
                  </label>
                  <label>
                    Ende
                    <input
                      type="datetime-local"
                      disabled={!zeitraum}
                      value={zuEingabezeit(d.ende)}
                      onChange={(e) => setze({ ende: ausEingabezeit(e.target.value) })}
                    />
                  </label>
                </div>
                <TabList selectedValue={reiter} onTabSelect={(_, x) => setReiter(x.value as 'innen' | 'aussen')} size="small">
                  <Tab value="innen">Innerhalb meiner Organisation</Tab>
                  <Tab value="aussen">Ausserhalb meiner Organisation{d.extern !== 'none' && an ? ' (Ein)' : ''}</Tab>
                </TabList>
                {reiter === 'innen' ? (
                  <Textarea
                    disabled={!an}
                    value={intern}
                    onChange={(_, x) => setIntern(x.value)}
                    resize="vertical"
                    rows={7}
                    aria-label="Antwort innerhalb der Organisation"
                  />
                ) : (
                  <>
                    <Checkbox
                      disabled={!an}
                      checked={d.extern !== 'none'}
                      onChange={(_, x) => setze({ extern: x.checked ? 'all' : 'none' })}
                      label="Automatische Antworten an Personen ausserhalb meiner Organisation senden"
                    />
                    <RadioGroup
                      disabled={!an || d.extern === 'none'}
                      value={d.extern === 'contactsOnly' ? 'kontakte' : 'alle'}
                      onChange={(_, x) => setze({ extern: x.value === 'kontakte' ? 'contactsOnly' : 'all' })}
                      layout="horizontal"
                    >
                      <Radio value="kontakte" label="Nur meine Kontakte" />
                      <Radio value="alle" label="Alle Personen ausserhalb meiner Organisation" />
                    </RadioGroup>
                    <Textarea
                      disabled={!an || d.extern === 'none'}
                      value={extern}
                      onChange={(_, x) => setExtern(x.value)}
                      resize="vertical"
                      rows={6}
                      aria-label="Antwort ausserhalb der Organisation"
                    />
                  </>
                )}
              </div>
            )}
            {fehler && <p className="aw-fehler" role="alert">{fehler}</p>}
          </DialogContent>
          <DialogActions>
            <Button appearance="primary" onClick={speichern} disabled={!d || laeuft}>
              OK
            </Button>
            <Button onClick={p.onSchliessen}>Abbrechen</Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
