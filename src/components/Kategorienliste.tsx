import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Input,
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
} from '@fluentui/react-components'
import { Delete16Regular } from '@fluentui/react-icons'
import { useState } from 'react'
import { KATEGORIEFARBEN, type Kategorie } from '../lib/mailansicht.ts'

/**
 * «Farbkategorien» wie in Outlook: die Liste verwalten und der gewählten
 * Nachricht Kategorien an- oder abhängen.
 *
 * Die Liste selbst lebt im Programm (siehe `useKategorien`), die Zuordnung
 * zur Nachricht im Postfach. Wer eine Kategorie aus der Liste löscht, nimmt
 * sie darum nicht von den Nachrichten; sie erscheint dort weiter, nur ohne
 * eigene Farbe.
 */
export function Kategorienliste(p: {
  liste: Kategorie[]
  /** Alle bekannten, auch die nur an Nachrichten hängen. */
  alle: Kategorie[]
  /** Kategorien der gewählten Nachricht; null ohne Auswahl. */
  gesetzt: string[] | null
  onListe: (l: Kategorie[]) => void
  onUmschalten: (name: string) => void
  onSchliessen: () => void
}) {
  const [neu, setNeu] = useState('')
  const [farbe, setFarbe] = useState<string>(KATEGORIEFARBEN[0])
  const istEigen = (name: string) => p.liste.some((k) => k.name.toLowerCase() === name.toLowerCase())
  const istGesetzt = (name: string) => !!p.gesetzt?.some((k) => k.toLowerCase() === name.toLowerCase())
  const doppelt = istEigen(neu.trim()) || p.alle.some((k) => k.name.toLowerCase() === neu.trim().toLowerCase())

  const faerben = (k: Kategorie, f: string) => {
    // Eine Kategorie, die nur an Nachrichten hing, kommt mit der Farbwahl in die eigene Liste.
    if (istEigen(k.name)) p.onListe(p.liste.map((x) => (x.name === k.name ? { ...x, farbe: f } : x)))
    else p.onListe([...p.liste, { name: k.name, farbe: f }])
  }

  const anlegen = () => {
    const name = neu.trim()
    if (!name || doppelt) return
    p.onListe([...p.liste, { name, farbe }])
    setNeu('')
  }

  return (
    <Dialog open onOpenChange={(_, d) => !d.open && p.onSchliessen()}>
      <DialogSurface className="kat-dialog">
        <DialogBody>
          <DialogTitle>Farbkategorien</DialogTitle>
          <DialogContent>
            <p className="kat-hinweis">
              {p.gesetzt
                ? 'Ein Häkchen weist die Kategorie der gewählten Nachricht zu.'
                : 'Wählen Sie eine Nachricht, um ihr Kategorien zuzuweisen.'}
            </p>
            <ul className="kat-liste">
              {p.alle.map((k) => (
                <li key={k.name}>
                  <Checkbox
                    checked={istGesetzt(k.name)}
                    disabled={!p.gesetzt}
                    onChange={() => p.onUmschalten(k.name)}
                    label={k.name}
                  />
                  <Farbwahl farbe={k.farbe} onFarbe={(f) => faerben(k, f)} />
                  <Button
                    appearance="subtle"
                    size="small"
                    icon={<Delete16Regular />}
                    aria-label={`«${k.name}» aus der Liste entfernen`}
                    disabled={!istEigen(k.name)}
                    onClick={() => p.onListe(p.liste.filter((x) => x.name !== k.name))}
                  />
                </li>
              ))}
            </ul>
            <div className="kat-neu">
              <Input
                value={neu}
                onChange={(_, d) => setNeu(d.value)}
                onKeyDown={(e) => e.key === 'Enter' && anlegen()}
                placeholder="Neue Kategorie"
                maxLength={255}
              />
              <Farbwahl farbe={farbe} onFarbe={setFarbe} />
              <Button onClick={anlegen} disabled={!neu.trim() || doppelt}>
                Neu
              </Button>
            </div>
            {doppelt && neu.trim() && <p className="kat-hinweis">Diese Kategorie gibt es schon.</p>}
          </DialogContent>
          <DialogActions>
            <Button appearance="primary" onClick={p.onSchliessen}>
              OK
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}

function Farbwahl({ farbe, onFarbe }: { farbe: string; onFarbe: (f: string) => void }) {
  return (
    <Menu>
      <MenuTrigger disableButtonEnhancement>
        <button type="button" className="kat-farbknopf" aria-label="Farbe wählen">
          <span className="mb-farbe" style={{ background: farbe }} />
        </button>
      </MenuTrigger>
      <MenuPopover>
        <MenuList className="kat-farben">
          {KATEGORIEFARBEN.map((f) => (
            <MenuItem key={f} onClick={() => onFarbe(f)} aria-label={f}>
              <span className="mb-farbe" style={{ background: f }} />
            </MenuItem>
          ))}
        </MenuList>
      </MenuPopover>
    </Menu>
  )
}
