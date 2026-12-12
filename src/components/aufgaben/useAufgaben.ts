import { useCallback, useEffect, useState } from 'react'
import type { PersonenQuelle } from '../../data/personenquelle.ts'
import type { Aufgabe, AufgabeEingabe, Aufgabenliste, CockpitAufgabe } from '../../data/types.ts'
import { useGemerkt } from '../../lib/einstellungen.ts'

/** «Cockpit» ist keine To-Do-Liste, steht aber wie eine in der Leiste links. */
export const COCKPIT = 'cockpit'

export function useAufgaben({
  quelle,
  bereit,
  aktiv,
  versuche,
  hinweis,
}: {
  quelle: PersonenQuelle
  bereit: boolean
  aktiv: boolean
  versuche: (f: () => Promise<unknown>) => Promise<void>
  hinweis: (text: string) => void
}) {
  const [listen, setListen] = useState<Aufgabenliste[]>([])
  const [listenFehler, setListenFehler] = useState<string | null>(null)
  const [gemerkt, setGemerkt] = useGemerkt<string>('aufgaben.liste', '')
  const [erledigte, setErledigte] = useGemerkt('aufgaben.erledigte', false)
  const [aufgaben, setAufgaben] = useState<Aufgabe[]>([])
  const [cockpit, setCockpit] = useState<CockpitAufgabe[]>([])
  const [laedt, setLaedt] = useState(false)
  const [gewaehlt, setGewaehlt] = useState<string | null>(null)
  const [stand, setStand] = useState(0)
  /** Zähler, der das Eingabefeld «Neue Aufgabe» fokussiert. */
  const [neuFokus, setNeuFokus] = useState(0)
  /** Liste, deren Name links gerade als Eingabefeld steht; 'neu' für eine neue. */
  const [listeEdit, setListeEdit] = useState<string | null>(null)
  /** Rückfrage vor dem Löschen einer Liste — sie nimmt alle ihre Aufgaben mit. */
  const [listeFrage, setListeFrage] = useState<Aufgabenliste | null>(null)
  const neuLaden = useCallback(() => setStand((s) => s + 1), [])

  useEffect(() => {
    if (!bereit || !aktiv) return
    let lebt = true
    quelle.listen().then(
      (l) => {
        if (!lebt) return
        setListen(l)
        setListenFehler(null)
      },
      (e) => lebt && setListenFehler(e instanceof Error ? e.message : String(e)),
    )
    // Die Cockpit-Zahlen still: Fehlen sie, fehlt nur der Eintrag links.
    quelle.cockpitAufgaben().then(
      (c) => lebt && setCockpit(c),
      () => lebt && setCockpit([]),
    )
    return () => {
      lebt = false
    }
  }, [bereit, aktiv, quelle, stand])

  const standard = listen.find((l) => l.art === 'defaultList') ?? listen[0]
  const listeId = gemerkt === COCKPIT || listen.some((l) => l.id === gemerkt) ? gemerkt : (standard?.id ?? '')
  const liste = listen.find((l) => l.id === listeId) ?? null

  useEffect(() => {
    if (!bereit || !aktiv || !listeId || listeId === COCKPIT) return
    let lebt = true
    setLaedt(true)
    quelle
      .aufgaben(listeId, erledigte)
      .then(
        (l) => lebt && setAufgaben(l),
        (e) => lebt && (setAufgaben([]), hinweis(e instanceof Error ? e.message : String(e))),
      )
      .finally(() => lebt && setLaedt(false))
    return () => {
      lebt = false
    }
  }, [bereit, aktiv, listeId, erledigte, quelle, stand, hinweis])

  const gewaehlteAufgabe = aufgaben.find((a) => a.id === gewaehlt) ?? null

  const waehleListe = (id: string) => {
    setGemerkt(id)
    setGewaehlt(null)
  }

  /** Sofort in der Liste ändern, dann speichern — wie To Do, das nicht wartet. */
  const aendern = (a: Aufgabe, e: AufgabeEingabe, meldung?: string) =>
    versuche(async () => {
      setAufgaben((l) => l.map((x) => (x.id === a.id ? { ...x, ...e } : x)))
      try {
        const neu = await quelle.aufgabeAendern(a.listeId, a.id, e)
        setAufgaben((l) => l.map((x) => (x.id === a.id ? neu : x)))
        if (meldung) hinweis(meldung)
      } catch (f) {
        setAufgaben((l) => l.map((x) => (x.id === a.id ? a : x)))
        throw f
      }
    })

  const erledigen = (a: Aufgabe) =>
    aendern(a, { status: a.status === 'completed' ? 'notStarted' : 'completed' }, a.status === 'completed' ? undefined : `«${a.titel}» erledigt.`)

  const anlegen = (titel: string, mehr: AufgabeEingabe = {}) =>
    liste &&
    versuche(async () => {
      const a = await quelle.aufgabeAnlegen(liste.id, { ...mehr, titel })
      setAufgaben((l) => [...l, a])
      setGewaehlt(a.id)
    })

  const loeschen = (a: Aufgabe) =>
    versuche(async () => {
      await quelle.aufgabeLoeschen(a.listeId, a.id)
      setAufgaben((l) => l.filter((x) => x.id !== a.id))
      setGewaehlt(null)
      hinweis(`«${a.titel}» gelöscht.`)
    })

  const listeAnlegen = (name: string) =>
    versuche(async () => {
      const l = await quelle.listeAnlegen(name)
      setListen((x) => [...x, l])
      waehleListe(l.id)
    })

  const listeUmbenennen = (l: Aufgabenliste, name: string) =>
    versuche(async () => {
      const neu = await quelle.listeUmbenennen(l.id, name)
      setListen((x) => x.map((y) => (y.id === l.id ? neu : y)))
    })

  const listeLoeschen = (l: Aufgabenliste) =>
    versuche(async () => {
      await quelle.listeLoeschen(l.id)
      setListen((x) => x.filter((y) => y.id !== l.id))
      setListeFrage(null)
      setGemerkt('')
      hinweis(`Liste «${l.name}» gelöscht.`)
    })

  /** Neue Aufgabe: in die gewählte Liste (oder die Standardliste) und ins Eingabefeld. */
  const neu = () => {
    if (!liste && standard) waehleListe(standard.id)
    setNeuFokus((n) => n + 1)
  }

  return {
    listen,
    listenFehler,
    listeId,
    liste,
    waehleListe,
    erledigte,
    setErledigte,
    aufgaben,
    cockpit,
    laedt,
    gewaehlt,
    setGewaehlt,
    gewaehlteAufgabe,
    aendern,
    erledigen,
    anlegen,
    loeschen,
    listeAnlegen,
    listeUmbenennen,
    listeLoeschen,
    neu,
    neuFokus,
    neuLaden,
    listeEdit,
    setListeEdit,
    listeFrage,
    setListeFrage,
  }
}

export type AufgabenZustand = ReturnType<typeof useAufgaben>
