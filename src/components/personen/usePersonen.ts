import { useCallback, useEffect, useMemo, useState } from 'react'
import type { PersonenQuelle } from '../../data/personenquelle.ts'
import type { Kontakt, KontaktEingabe, Kontaktordner, Mailbox, Verzeichnis, Verzeichnisart, Verzeichnisperson } from '../../data/types.ts'
import { useGemerkt } from '../../lib/einstellungen.ts'
import { ablagename, eingabeAusKontakt, eingabeAusVerzeichnis, kontaktPasst, leererKontakt, passt } from '../../lib/personen.ts'

/** Was links gewählt ist: ein Kontaktordner eines Postfachs oder ein Teil des Verzeichnisses. */
export type Personenauswahl =
  | { art: 'kontakte'; mailbox: string; ordnerId: string }
  | { art: 'verzeichnis'; filter: Verzeichnisart | 'alle' }

export interface OffenerKontakt {
  mailbox: string
  ordnerId: string
  eingabe: KontaktEingabe
  /** Vorhanden beim Bearbeiten. */
  kontakt?: Kontakt
}

/** Eintrag der mittleren Liste — Kontakt oder Person aus dem Verzeichnis, gleich dargestellt. */
export type Personeneintrag = { art: 'kontakt'; kontakt: Kontakt } | { art: 'verzeichnis'; person: Verzeichnisperson }

export const eintragId = (e: Personeneintrag) => (e.art === 'kontakt' ? e.kontakt.id : `v:${e.person.id}`)
export const eintragName = (e: Personeneintrag) => (e.art === 'kontakt' ? ablagename(e.kontakt) : e.person.name)

export function usePersonen({
  quelle,
  postfaecher,
  bereit,
  aktiv,
  versuche,
  hinweis,
}: {
  quelle: PersonenQuelle
  postfaecher: Mailbox[]
  bereit: boolean
  aktiv: boolean
  versuche: (f: () => Promise<unknown>) => Promise<void>
  hinweis: (text: string) => void
}) {
  const eigenes = postfaecher.find((b) => b.eigenes) ?? postfaecher[0]
  const [gemerkt, setGemerkt] = useGemerkt<Personenauswahl | null>('personen.auswahl', null)
  const [ordnerJe, setOrdnerJe] = useState<Record<string, Kontaktordner[] | string>>({})
  const [kontakte, setKontakte] = useState<Kontakt[]>([])
  const [verzeichnis, setVerzeichnis] = useState<Verzeichnis | null>(null)
  const [fehler, setFehler] = useState<string | null>(null)
  const [laedt, setLaedt] = useState(false)
  const [suche, setSuche] = useState('')
  const [gewaehlt, setGewaehlt] = useState<string | null>(null)
  const [offen, setOffen] = useState<OffenerKontakt | null>(null)
  const [stand, setStand] = useState(0)
  const neuLaden = useCallback(() => setStand((s) => s + 1), [])

  // Gemerkte Wahl nur, solange es das Postfach noch gibt.
  const auswahl: Personenauswahl | null =
    gemerkt && (gemerkt.art === 'verzeichnis' || postfaecher.some((b) => b.address === gemerkt.mailbox))
      ? gemerkt
      : eigenes
        ? { art: 'kontakte', mailbox: eigenes.address, ordnerId: '' }
        : null

  // Ordner aller Postfächer und das Verzeichnis — einmal, wenn das Modul aufgeht.
  useEffect(() => {
    if (!bereit || !aktiv || !postfaecher.length) return
    let lebt = true
    for (const b of postfaecher) {
      quelle.kontaktordner(b.address).then(
        (o) => lebt && setOrdnerJe((x) => ({ ...x, [b.address]: o })),
        (e) => lebt && setOrdnerJe((x) => ({ ...x, [b.address]: e instanceof Error ? e.message : String(e) })),
      )
    }
    quelle.verzeichnis().then(
      (v) => lebt && setVerzeichnis(v),
      () => lebt && setVerzeichnis({ erlaubt: false, personen: [] }),
    )
    return () => {
      lebt = false
    }
  }, [bereit, aktiv, postfaecher, quelle, stand])

  // Kontakte des gewählten Ordners.
  const kontaktSchluessel = auswahl?.art === 'kontakte' ? `${auswahl.mailbox}|${auswahl.ordnerId}` : ''
  useEffect(() => {
    if (!bereit || !aktiv || !auswahl || auswahl.art !== 'kontakte') return
    let lebt = true
    setLaedt(true)
    quelle
      .kontakte(auswahl.mailbox, auswahl.ordnerId)
      .then(
        (l) => {
          if (!lebt) return
          setKontakte(l)
          setFehler(null)
        },
        (e) => {
          if (!lebt) return
          setKontakte([])
          setFehler(e instanceof Error ? e.message : String(e))
        },
      )
      .finally(() => lebt && setLaedt(false))
    return () => {
      lebt = false
    }
  }, [bereit, aktiv, kontaktSchluessel, quelle, stand])

  const eintraege: Personeneintrag[] = useMemo(() => {
    if (!auswahl) return []
    if (auswahl.art === 'kontakte') {
      return kontakte.filter((k) => kontaktPasst(k, suche)).map((kontakt) => ({ art: 'kontakt' as const, kontakt }))
    }
    return (verzeichnis?.personen ?? [])
      .filter((p) => auswahl.filter === 'alle' || p.arten.includes(auswahl.filter))
      .filter((p) => passt(suche, p.name, p.email, p.funktion, p.abteilung, p.telefon, p.mobil))
      .map((person) => ({ art: 'verzeichnis' as const, person }))
  }, [auswahl, kontakte, verzeichnis, suche])

  const gewaehlterEintrag = eintraege.find((e) => eintragId(e) === gewaehlt) ?? null

  const waehle = (a: Personenauswahl) => {
    setGemerkt(a)
    setGewaehlt(null)
    setSuche('')
  }

  /** Neuer Kontakt im gewählten Ordner — oder im eigenen, wenn das Verzeichnis offen ist. */
  const neu = (vorlage?: KontaktEingabe) => {
    const ziel = auswahl?.art === 'kontakte' ? auswahl : eigenes ? { mailbox: eigenes.address, ordnerId: '' } : null
    if (!ziel) return
    setOffen({ mailbox: ziel.mailbox, ordnerId: ziel.ordnerId, eingabe: vorlage ?? leererKontakt() })
  }

  const bearbeiten = (k: Kontakt) => {
    if (auswahl?.art !== 'kontakte') return
    setOffen({ mailbox: auswahl.mailbox, ordnerId: k.ordnerId, eingabe: eingabeAusKontakt(k), kontakt: k })
  }

  const speichern = async (o: OffenerKontakt, e: KontaktEingabe) => {
    let fertig = false
    await versuche(async () => {
      const k = o.kontakt ? await quelle.kontaktAendern(o.mailbox, o.kontakt.id, e) : await quelle.kontaktAnlegen(o.mailbox, o.ordnerId, e)
      setOffen(null)
      hinweis(o.kontakt ? 'Kontakt gespeichert.' : 'Kontakt angelegt.')
      if (auswahl?.art === 'kontakte' && auswahl.mailbox === o.mailbox && auswahl.ordnerId === o.ordnerId) setGewaehlt(k.id)
      fertig = true
      neuLaden()
    })
    return fertig
  }

  const loeschen = (k: Kontakt) =>
    auswahl?.art === 'kontakte' &&
    versuche(async () => {
      await quelle.kontaktLoeschen(auswahl.mailbox, k.id)
      setOffen(null)
      setGewaehlt(null)
      hinweis(`«${k.anzeigename}» gelöscht.`)
      neuLaden()
    })

  const inKontakte = (p: Verzeichnisperson) => neu(eingabeAusVerzeichnis(p))

  /** Für die Statusleiste und den Titel. */
  const ordnerName =
    auswahl?.art === 'verzeichnis'
      ? 'Babsy-Verzeichnis'
      : (() => {
          const l = auswahl ? ordnerJe[auswahl.mailbox] : undefined
          return (Array.isArray(l) ? l.find((o) => o.id === auswahl?.ordnerId)?.name : undefined) ?? 'Kontakte'
        })()

  return {
    auswahl,
    waehle,
    ordnerJe,
    verzeichnis,
    eintraege,
    gewaehlt,
    setGewaehlt,
    gewaehlterEintrag,
    suche,
    setSuche,
    fehler,
    laedt,
    offen,
    setOffen,
    neu,
    bearbeiten,
    speichern,
    loeschen,
    inKontakte,
    neuLaden,
    ordnerName,
    eigenes,
  }
}

export type PersonenZustand = ReturnType<typeof usePersonen>
