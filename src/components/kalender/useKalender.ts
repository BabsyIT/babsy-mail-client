import { useCallback, useEffect, useMemo, useState } from 'react'
import type { KalenderQuelle } from '../../data/kalenderquelle.ts'
import type { Einladungsantwort, Kalender, Mailbox, Termin, TerminEingabe } from '../../data/types.ts'
import { useGemerkt } from '../../lib/einstellungen.ts'
import {
  ausWandzeit,
  blaettern,
  datum,
  eingabeAusTermin,
  faelligeErinnerungen,
  kalenderFarbe,
  leereEingabe,
  naechsteHalbeStunde,
  plusMinuten,
  plusTage,
  tagesbeginn,
  wandzeit,
  zeitraum,
  zurueckgestelltAufraeumen,
  type Ansicht,
} from '../../lib/kalender.ts'

/** Ein Kalender in der Liste links: Postfach, Kalender, Farbe. */
export interface Kalendereintrag {
  schluessel: string
  mailbox: string
  kalender: Kalender
  farbe: string
}

/** Ein Termin samt Herkunft — mehrere Kalender liegen übereinander. */
export interface AngezeigterTermin extends Termin {
  schluessel: string
  mailbox: string
  farbe: string
}

export interface OffenerTermin {
  mailbox: string
  kalenderId: string
  eingabe: TerminEingabe
  /** Vorhanden beim Bearbeiten; fehlt beim neuen Termin. */
  termin?: Termin
  /** Mit Teilnehmerzeilen und «Senden» statt «Speichern». */
  besprechung: boolean
}

/** Rückfrage bei Serien, wie Outlook: «Nur dieses Vorkommen oder die Serie?» */
export interface Serienfrage {
  termin: AngezeigterTermin
  zweck: 'oeffnen' | 'loeschen'
}

const schluessel = (mailbox: string, kalenderId: string) => `${mailbox}|${kalenderId}`

export function useKalender({
  quelle,
  postfaecher,
  bereit,
  aktiv,
  versuche,
  hinweis,
  jetzt,
}: {
  quelle: KalenderQuelle
  postfaecher: Mailbox[]
  bereit: boolean
  /** Das Kalendermodul ist sichtbar — erst dann alle Kalender laden. */
  aktiv: boolean
  versuche: (f: () => Promise<unknown>) => Promise<void>
  hinweis: (text: string) => void
  jetzt: Date
}) {
  const [ansicht, setAnsicht] = useGemerkt<Ansicht>('kalender.ansicht', 'arbeitswoche')
  const [tag, setTag] = useState(() => tagesbeginn(new Date()))
  const [gewaehlt, setGewaehlt] = useGemerkt<string[]>('kalender.gewaehlt', [])
  const [kalenderJe, setKalenderJe] = useState<Record<string, Kalender[]>>({})
  /** Warum der eigene Kalender fehlt — etwa ein Cockpit vor PR #538. */
  const [kalenderFehler, setKalenderFehler] = useState<string | null>(null)
  const [termine, setTermine] = useState<AngezeigterTermin[]>([])
  const [laedt, setLaedt] = useState(false)
  const [stand, setStand] = useState(0)
  const [ausgewaehlt, setAusgewaehlt] = useState<string | null>(null)
  /** Gewählte leere Zeit im Raster — Beginn für «Neuer Termin». */
  const [zeitwahl, setZeitwahl] = useState<{ beginn: string; ende: string } | null>(null)
  const [offen, setOffen] = useState<OffenerTermin | null>(null)
  const [serienfrage, setSerienfrage] = useState<Serienfrage | null>(null)
  const [eigeneTermine, setEigeneTermine] = useState<Termin[]>([])
  const [zurueckgestellt, setZurueckgestellt] = useGemerkt<Record<string, string>>('kalender.erinnerungen', {})

  const neuLaden = useCallback(() => setStand((s) => s + 1), [])
  const eigenes = postfaecher.find((p) => p.eigenes)

  // Kalenderlisten: das eigene Postfach sofort (für Erinnerungen), die
  // geteilten erst, wenn jemand den Kalender öffnet — das sind sonst bei
  // jedem Start ein Dutzend Anfragen, die niemand braucht.
  useEffect(() => {
    if (!bereit) return
    const offen = postfaecher.filter((p) => (aktiv || p.eigenes) && !kalenderJe[p.address])
    if (!offen.length) return
    let aktuell = true
    Promise.all(
      offen.map(async (p) => {
        try {
          return [p.address, await quelle.kalender(p.address)] as const
        } catch (e) {
          // Nur fürs eigene Postfach melden — sonst käme bei einem Cockpit ohne
          // Kalender (vor PR #538) dieselbe Meldung ein Dutzend Mal.
          if (p.eigenes) setKalenderFehler(e instanceof Error ? e.message : String(e))
          return [p.address, [] as Kalender[]] as const
        }
      }),
    ).then(
      (paare) => aktuell && setKalenderJe((k) => ({ ...k, ...Object.fromEntries(paare) })),
    )
    return () => {
      aktuell = false
    }
  }, [bereit, aktiv, postfaecher, quelle, kalenderJe])

  const eintraege: Kalendereintrag[] = useMemo(() => {
    let i = 0
    return postfaecher.flatMap((p) =>
      (kalenderJe[p.address] ?? []).map((k) => ({
        schluessel: schluessel(p.address, k.id),
        mailbox: p.address,
        kalender: k,
        farbe: kalenderFarbe(k.farbe, i++),
      })),
    )
  }, [postfaecher, kalenderJe])

  // Ohne Auswahl: der Standardkalender des eigenen Postfachs, wie in Outlook.
  const sichtbar = useMemo(() => {
    const vorhanden = gewaehlt.filter((s) => eintraege.some((e) => e.schluessel === s))
    if (vorhanden.length) return vorhanden
    const standard = eintraege.find((e) => e.mailbox === eigenes?.address && e.kalender.standard) ?? eintraege[0]
    return standard ? [standard.schluessel] : []
  }, [gewaehlt, eintraege, eigenes])

  const bereich = useMemo(() => zeitraum(ansicht, tag), [ansicht, tag])

  useEffect(() => {
    if (!bereit || !aktiv || !sichtbar.length) {
      if (!sichtbar.length) setTermine([])
      return
    }
    let aktuell = true
    setLaedt(true)
    Promise.all(
      sichtbar.map(async (s) => {
        const e = eintraege.find((x) => x.schluessel === s)!
        try {
          const liste = await quelle.termine(e.mailbox, e.kalender.id, bereich.start, bereich.ende)
          return liste.map((t) => ({ ...t, schluessel: s, mailbox: e.mailbox, farbe: e.farbe }))
        } catch (err) {
          if (aktuell) hinweis(`${e.kalender.name} (${e.mailbox}): ${err instanceof Error ? err.message : String(err)}`)
          return []
        }
      }),
    ).then((listen) => {
      if (!aktuell) return
      setTermine(listen.flat())
      setLaedt(false)
    })
    return () => {
      aktuell = false
    }
  }, [bereit, aktiv, sichtbar, eintraege, bereich, quelle, stand, hinweis])

  // Erinnerungen: Standardkalender des eigenen Postfachs, heute und morgen,
  // alle fünf Minuten neu — unabhängig davon, welches Modul offen ist.
  const standardEigen = eintraege.find((e) => e.mailbox === eigenes?.address && e.kalender.standard)
  const fuenfMinuten = Math.floor(jetzt.getTime() / 300_000)
  useEffect(() => {
    if (!bereit || !standardEigen) return
    let aktuell = true
    const heute = tagesbeginn(new Date())
    quelle
      .termine(standardEigen.mailbox, standardEigen.kalender.id, datum(heute), datum(plusTage(heute, 2)))
      .then((l) => aktuell && setEigeneTermine(l))
      .catch(() => {})
    return () => {
      aktuell = false
    }
  }, [bereit, standardEigen, quelle, fuenfMinuten, stand])

  const erinnerungen = useMemo(
    () => faelligeErinnerungen(eigeneTermine, jetzt, zurueckgestellt),
    [eigeneTermine, jetzt, zurueckgestellt],
  )

  const erinnerungSchliessen = (schluesselListe: string[]) =>
    setZurueckgestellt((z) => zurueckgestelltAufraeumen({ ...z, ...Object.fromEntries(schluesselListe.map((s) => [s, 'aus'])) }, new Date()))

  const erinnerungZurueckstellen = (schluesselListe: string[], minuten: number) => {
    const bis = wandzeit(plusMinuten(new Date(), minuten))
    setZurueckgestellt((z) => zurueckgestelltAufraeumen({ ...z, ...Object.fromEntries(schluesselListe.map((s) => [s, bis])) }, new Date()))
  }

  // ── Handlungen ─────────────────────────────────────────────

  const gewaehlterTermin = termine.find((t) => `${t.schluessel}|${t.id}` === ausgewaehlt) ?? null

  const kalenderUmschalten = (s: string) =>
    setGewaehlt(sichtbar.includes(s) ? sichtbar.filter((x) => x !== s) : [...sichtbar, s])

  /** Wohin ein neuer Termin kommt: der gewählte Kalender, sonst der eigene Standard. */
  const zielkalender = (): Kalendereintrag | undefined => {
    const auswahl = gewaehlterTermin && eintraege.find((e) => e.schluessel === gewaehlterTermin.schluessel)
    if (auswahl?.kalender.bearbeitbar) return auswahl
    return (
      eintraege.find((e) => e.schluessel === sichtbar[0] && e.kalender.bearbeitbar) ??
      standardEigen ??
      eintraege.find((e) => e.kalender.bearbeitbar)
    )
  }

  const neu = (
    besprechung = false,
    vorgabe?: { beginn: string; ende: string; ganztaegig?: boolean },
    inhalt?: Partial<TerminEingabe>,
  ) => {
    const ziel = zielkalender()
    if (!ziel) return hinweis('Kein Kalender, in den Sie schreiben dürfen.')
    const wahl = vorgabe ?? zeitwahl
    const basis = wahl
      ? { ...leereEingabe(ausWandzeit(wahl.beginn), 30, !!vorgabe?.ganztaegig), beginn: wahl.beginn, ende: wahl.ende }
      : leereEingabe(naechsteHalbeStunde(sameDayOrNow(tag)), 30)
    setOffen({ mailbox: ziel.mailbox, kalenderId: ziel.kalender.id, eingabe: { ...basis, ...inhalt }, besprechung })
  }

  const laden = async (t: AngezeigterTermin, id: string) => {
    const voll = await quelle.termin(t.mailbox, id)
    setOffen({
      mailbox: t.mailbox,
      kalenderId: t.schluessel.split('|')[1],
      eingabe: eingabeAusTermin(voll),
      termin: voll,
      besprechung: voll.teilnehmende.length > 0,
    })
  }

  const oeffnen = (t: AngezeigterTermin, serie?: boolean) => {
    if (serie === undefined && t.serieId && (t.art === 'occurrence' || t.art === 'exception')) {
      return setSerienfrage({ termin: t, zweck: 'oeffnen' })
    }
    void versuche(() => laden(t, serie && t.serieId ? t.serieId : t.id))
  }

  const nachAenderung = (text: string) => {
    hinweis(text)
    neuLaden()
  }

  const speichern = (o: OffenerTermin) =>
    versuche(async () => {
      if (o.termin) await quelle.aendern(o.mailbox, o.termin.id, o.eingabe)
      else await quelle.anlegen(o.mailbox, o.kalenderId, o.eingabe)
      setOffen(null)
      nachAenderung(o.eingabe.teilnehmende.length ? 'Die Besprechungsanfrage wurde gesendet.' : 'Der Termin wurde gespeichert.')
    })

  /** Löschen wie Outlook: Organisator mit Gästen sagt ab, Gast lehnt ab, sonst weg. */
  const loeschen = (t: Termin & { mailbox: string }, kommentar = '', serie?: boolean) =>
    versuche(async () => {
      const id = serie && t.serieId ? t.serieId : t.id
      if (t.teilnehmende.length && t.istOrganisator) {
        await quelle.absagen(t.mailbox, id, kommentar)
        nachAenderung('Die Absage wurde gesendet.')
      } else if (!t.istOrganisator && t.meineAntwort !== 'declined') {
        await quelle.antworten(t.mailbox, id, 'decline', kommentar, true)
        nachAenderung('Sie haben abgelehnt; der Termin ist aus dem Kalender entfernt.')
      } else {
        await quelle.loeschen(t.mailbox, id)
        nachAenderung('Der Termin wurde gelöscht.')
      }
      setOffen(null)
      setAusgewaehlt(null)
    })

  const loeschenGewaehlt = () => {
    if (!gewaehlterTermin) return
    if (gewaehlterTermin.serieId && (gewaehlterTermin.art === 'occurrence' || gewaehlterTermin.art === 'exception')) {
      return setSerienfrage({ termin: gewaehlterTermin, zweck: 'loeschen' })
    }
    void loeschen(gewaehlterTermin)
  }

  const antworten = (mailbox: string, t: Termin, antwort: Einladungsantwort, kommentar = '', senden = true) =>
    versuche(async () => {
      await quelle.antworten(mailbox, t.id, antwort, kommentar, senden)
      setOffen(null)
      nachAenderung({ accept: 'Zugesagt.', tentativelyAccept: 'Mit Vorbehalt zugesagt.', decline: 'Abgelehnt.' }[antwort])
    })

  /** Termin im Raster verschieben (Ziehen). Holt erst den ganzen Termin, damit der Text bleibt. */
  const verschieben = (t: AngezeigterTermin, beginn: string) =>
    versuche(async () => {
      if (!t.istOrganisator && t.teilnehmende.length) return hinweis('Nur die Organisation kann eine Besprechung verschieben.')
      const voll = await quelle.termin(t.mailbox, t.id)
      const dauer = ausWandzeit(voll.ende).getTime() - ausWandzeit(voll.beginn).getTime()
      const e = eingabeAusTermin(voll)
      await quelle.aendern(t.mailbox, t.id, { ...e, beginn, ende: wandzeit(new Date(ausWandzeit(beginn).getTime() + dauer)), serie: null })
      nachAenderung(`«${t.betreff}» verschoben.`)
    })

  const geheZu = (d: Date) => {
    setTag(tagesbeginn(d))
    setZeitwahl(null)
  }

  return {
    ansicht,
    setAnsicht: (a: Ansicht) => (setAnsicht(a), setZeitwahl(null)),
    tag,
    geheZu,
    heute: () => geheZu(new Date()),
    blaettern: (r: 1 | -1) => geheZu(blaettern(ansicht, tag, r)),
    eintraege,
    kalenderFehler,
    /** Kalenderlisten neu holen, etwa nach einem Cockpit-Update. */
    kalenderNeu: () => (setKalenderFehler(null), setKalenderJe({})),
    sichtbar,
    kalenderUmschalten,
    termine,
    laedt,
    ausgewaehlt,
    setAusgewaehlt,
    gewaehlterTermin,
    zeitwahl,
    setZeitwahl,
    offen,
    setOffen,
    serienfrage,
    setSerienfrage,
    neu,
    oeffnen,
    speichern,
    loeschen,
    loeschenGewaehlt,
    antworten,
    verschieben,
    neuLaden,
    erinnerungen,
    erinnerungSchliessen,
    erinnerungZurueckstellen,
    eigeneTermine,
  }
}

export type KalenderZustand = ReturnType<typeof useKalender>

/** Heute: jetzt; sonst 8 Uhr am gezeigten Tag — so fängt Outlook einen neuen Termin an. */
function sameDayOrNow(tag: Date): Date {
  const jetzt = new Date()
  if (datum(tag) === datum(jetzt)) return jetzt
  return new Date(tag.getFullYear(), tag.getMonth(), tag.getDate(), 8)
}
