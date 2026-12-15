import {
  FluentProvider,
  Toast,
  Toaster,
  ToastTitle,
  useId,
  useToastController,
} from '@fluentui/react-components'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Backstage } from './components/Backstage.tsx'
import { Fenster } from './components/Fenster.tsx'
import { Lesebereich } from './components/Lesebereich.tsx'
import { Mailliste } from './components/Mailliste.tsx'
import { Kategorienliste } from './components/Kategorienliste.tsx'
import { Abwesenheit } from './components/Abwesenheit.tsx'
import { Regeln } from './components/Regeln.tsx'
import { Menueband, type KeytipStufe, type Reiter } from './components/Menueband.tsx'
import { hauptReiter, type Lesebereich as LesebereichLage, type Sortierung } from './components/menuebandInhalt.tsx'
import { Navigationsleiste, type Modul } from './components/Navigationsleiste.tsx'
import { Ordnerbereich, type Auswahl } from './components/Ordnerbereich.tsx'
import { OrdnerFenster, type OrdnerAuftrag } from './components/OrdnerFenster.tsx'
import { EmpfaengerFrage, QuickStepFenster } from './components/QuickStepFenster.tsx'
import { SignaturFenster } from './components/SignaturFenster.tsx'
import { Statusleiste } from './components/Statusleiste.tsx'
import { Titelleiste } from './components/Titelleiste.tsx'
import { Anmeldung } from './components/Anmeldung.tsx'
import { Verfassen, type OffenerEntwurf } from './components/Verfassen.tsx'
import { Kalenderansicht } from './components/kalender/Kalenderansicht.tsx'
import { TerminFenster } from './components/kalender/TerminFenster.tsx'
import { Erinnerungen } from './components/kalender/Erinnerungen.tsx'
import { Einladungsleiste } from './components/kalender/Einladungsleiste.tsx'
import { kalenderReiter } from './components/kalender/kalenderReiter.tsx'
import { useKalender } from './components/kalender/useKalender.ts'
import { Personenansicht } from './components/personen/Personenansicht.tsx'
import { KontaktFenster } from './components/personen/KontaktFenster.tsx'
import { personenReiter } from './components/personen/personenReiter.tsx'
import { usePersonen } from './components/personen/usePersonen.ts'
import { Aufgabenansicht } from './components/aufgaben/Aufgabenansicht.tsx'
import { aufgabenReiter } from './components/aufgaben/aufgabenReiter.tsx'
import { useAufgaben, COCKPIT } from './components/aufgaben/useAufgaben.ts'
import { Beispielpersonen, CockpitPersonen, type PersonenQuelle } from './data/personenquelle.ts'
import { adressbuchLader } from './data/adressbuch.ts'
import { Beispielkalender, CockpitKalender, type KalenderQuelle } from './data/kalenderquelle.ts'
import { Abgemeldet, CockpitQuelle, Offline } from './data/cockpit.ts'
import { Postausgang } from './components/Postausgang.tsx'
import { useAktualisierung, useErinnerungsHinweise, useNeueMail, usePostausgang } from './components/hintergrund.ts'
import { lokaleId, standText } from './lib/offline.ts'
import { Beispielquelle, type EntwurfArt, type MailQuelle } from './data/quelle.ts'
import type { Anlage, Einladung, Kennzeichnung, Mailbox, MailFolder, MessageDetail, MessageSummary } from './data/types.ts'
import { aufruf, inTauri, SERVER, sitzung, type SitzungInfo } from './lib/tauri.ts'
import { ablauf, brauchtNachricht, fehlendeEmpfaenger, findeOrdner, mitEmpfaengern, STANDARD_QUICKSTEPS, type QuickStep } from './lib/quicksteps.ts'
import { KEINE_SIGNATUREN, type Signaturen } from './lib/signaturen.ts'
import { feedbackAdresse, HILFE_ADRESSE, vorlesetext } from './lib/hilfe.ts'
import { istMac, useGemerkt, useKategorien, useSchema } from './lib/einstellungen.ts'
import { alleKategorien, FILTERNAMEN, kategorieUmschalten, type Kategorie, type MailFilter } from './lib/mailansicht.ts'
import { presetFuer, regelAusNachricht, type PostfachKategorie, type RegelEingabe } from './lib/postfachEinstellungen.ts'
import { aufAenderung, oeffneFenster } from './lib/fenster.ts'
import { selbstUpdate } from './lib/system.ts'
import { verfassenImFenster } from './Nebenfenster.tsx'
import type { Farbschema } from './theme.ts'

function istEingabe(el: EventTarget | null) {
  const e = el as HTMLElement | null
  return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.isContentEditable)
}

export function App() {
  const toasterId = useId('hinweise')
  const { dispatchToast } = useToastController(toasterId)
  const hinweis = useCallback(
    (text: string) =>
      dispatchToast(
        <Toast>
          <ToastTitle>{text}</ToastTitle>
        </Toast>,
        { intent: 'info', timeout: 3500 },
      ),
    [dispatchToast],
  )

  // ── Anmeldung ────────────────────────────────────────────────
  // Im Desktopprogramm kommen die Daten aus dem Cockpit, im Browser aus den
  // Beispielen. `undefined` heisst: Wir wissen noch nicht, ob eine Sitzung da ist.
  const desktop = inTauri()
  /** Windows/Linux: eigene Updates. Mac: App Store (siehe selbstUpdate). */
  const [selbstUpd, setSelbstUpd] = useState(true)
  useEffect(() => {
    if (desktop) void selbstUpdate().then(setSelbstUpd)
  }, [desktop])
  const [angemeldet, setAngemeldet] = useState<SitzungInfo | null | undefined>(desktop ? undefined : null)
  const [abgelaufen, setAbgelaufen] = useState<string | undefined>()
  /** `null`: das Cockpit antwortet. Sonst Stand der gezeigten Daten (`''` ohne). */
  const [offline, setOffline] = useState<string | null>(null)
  const quelle: MailQuelle = useMemo(
    () =>
      desktop
        ? new CockpitQuelle(
            () => {
              setAngemeldet(null)
              setAbgelaufen('Ihre Anmeldung ist abgelaufen. Bitte melden Sie sich neu an.')
            },
            // Mehrere Anfragen melden gleichzeitig; den ältesten Stand zeigen.
            (o) => setOffline((alt) => (o === null ? null : alt && o && alt < o ? alt : o)),
          )
        : new Beispielquelle(),
    [desktop],
  )
  const kalenderQuelle: KalenderQuelle = useMemo(
    () => (quelle instanceof CockpitQuelle ? new CockpitKalender(quelle) : new Beispielkalender()),
    [quelle],
  )
  const personenQuelle: PersonenQuelle = useMemo(
    () => (quelle instanceof CockpitQuelle ? new CockpitPersonen(quelle) : new Beispielpersonen()),
    [quelle],
  )
  const adressbuch = useMemo(() => adressbuchLader(personenQuelle), [personenQuelle])
  const bereit = !desktop || !!angemeldet

  useEffect(() => {
    if (desktop) sitzung.laden().then(setAngemeldet, () => setAngemeldet(null))
  }, [desktop])

  /** Fehler aus dem Cockpit als Hinweis zeigen statt still zu schlucken. */
  const versuche = useCallback(
    async (f: () => Promise<unknown>) => {
      try {
        await f()
      } catch (e) {
        if (!(e instanceof Abgemeldet)) hinweis(e instanceof Error ? e.message : String(e))
      }
    },
    [hinweis],
  )

  // ── Einstellungen ────────────────────────────────────────────
  const [farbschema, setFarbschema] = useGemerkt<Farbschema>('farbschema', 'bunt')
  const [menuebandLayout, setMenuebandLayout] = useGemerkt<'klassisch' | 'vereinfacht'>('menueband', 'klassisch')
  const [lesebereich, setLesebereich] = useGemerkt<LesebereichLage>('lesebereich', 'rechts')
  const [ordnerbereichZu, setOrdnerbereichZu] = useGemerkt('ordnerbereichZu', false)
  const [zoom, setZoom] = useGemerkt('zoom', 100)
  const [unterhaltungen, setUnterhaltungen] = useGemerkt('unterhaltungen', true)
  const [eigeneKategorien, setEigeneKategorien] = useKategorien()
  const [favoriten, setFavoriten] = useGemerkt<string[]>(
    desktop ? 'favoriten.cockpit' : 'favoriten',
    desktop ? [] : ['max.muster@babsy.ch::inbox', 'max.muster@babsy.ch::sentitems', 'administration@babsy.ch::inbox'],
  )
  const [zugeklappt, setZugeklappt] = useGemerkt<string[]>('zugeklappt', desktop ? [] : ['hr@babsy.ch', 'it@babsy.ch'])

  const { schema, dunkel, theme } = useSchema(farbschema)

  // ── Daten ────────────────────────────────────────────────────
  const [postfaecher, setPostfaecher] = useState<Mailbox[]>([])
  const [ordnerJe, setOrdnerJe] = useState<Record<string, MailFolder[]>>({})
  const [auswahl, setAuswahl] = useState<Auswahl>(
    desktop ? { mailbox: '', ordnerId: '' } : { mailbox: 'max.muster@babsy.ch', ordnerId: 'max.muster@babsy.ch::inbox' },
  )
  const [nachrichten, setNachrichten] = useState<MessageSummary[]>([])
  const [weitere, setWeitere] = useState(false)
  const [naechste, setNaechste] = useState(0)
  /** Fäden aus dem ganzen Postfach, nach conversationId — nur die aufgeklappten. */
  const [faeden, setFaeden] = useState<Record<string, MessageSummary[]>>({})
  const [kategorienOffen, setKategorienOffen] = useState(false)
  const [abwesenheitOffen, setAbwesenheitOffen] = useState(false)
  const [regelnOffen, setRegelnOffen] = useState<{ neu?: RegelEingabe } | null>(null)
  /** Kategorienliste je Postfach; «lokal», wenn das Cockpit sie noch nicht kennt. */
  const [postfachKategorien, setPostfachKategorien] = useState<Record<string, PostfachKategorie[] | 'lokal'>>({})
  /** Läuft im Postfach eine Abwesenheitsnotiz? Für den gelben Balken wie in Outlook. */
  const [abwesend, setAbwesend] = useState<Record<string, boolean>>({})
  const [bilderFuer, setBilderFuer] = useState<string | null>(null)
  const [ausgewaehlt, setAusgewaehlt] = useState<string | null>(null)
  const [detail, setDetail] = useState<MessageDetail | null>(null)
  const [laedt, setLaedt] = useState(false)
  const [suche, setSuche] = useState('')
  // Jede Suche ist eine Anfrage an Graph — erst suchen, wenn das Tippen ruht.
  const [gesucht, setGesucht] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setGesucht(suche.trim()), suche ? 400 : 0)
    return () => clearTimeout(t)
  }, [suche])
  const [filter, setFilter] = useState<MailFilter | null>(null)
  const [sortierung, setSortierung] = useState<Sortierung>('datum')
  const [absteigend, setAbsteigend] = useState(true)
  const [stand, setStand] = useState(0)
  const [status, setStatus] = useState('Alle Ordner sind auf dem neuesten Stand.')
  const [jetzt, setJetzt] = useState(() => new Date())
  const [rueckgaengig, setRueckgaengig] = useState<{ mailbox: string; id: string; ordnerId: string } | null>(null)

  // ── Oberfläche ───────────────────────────────────────────────
  const [modul, setModul] = useState<Modul>('mail')
  const [reiter, setReiter] = useState('start')
  const [backstage, setBackstage] = useState(false)
  const [entwurf, setEntwurf] = useState<OffenerEntwurf | null>(null)
  const [geoeffnet, setGeoeffnet] = useState<MessageDetail | null>(null)
  const [tastenhilfe, setTastenhilfe] = useState(false)
  const [keytips, setKeytips] = useState<KeytipStufe>(null)
  const sucheRef = useRef<HTMLInputElement>(null)

  // ── Kalender ─────────────────────────────────────────────────
  // Läuft immer mit: Erinnerungen kommen auch, während die E-Mail offen ist.
  const k = useKalender({ quelle: kalenderQuelle, postfaecher, bereit, aktiv: modul === 'kalender', versuche, hinweis, jetzt })
  const [einladung, setEinladung] = useState<Einladung | null>(null)

  // ── Personen und Aufgaben ────────────────────────────────────
  const p = usePersonen({ quelle: personenQuelle, postfaecher, bereit, aktiv: modul === 'personen', versuche, hinweis })
  const a = useAufgaben({ quelle: personenQuelle, bereit, aktiv: modul === 'aufgaben', versuche, hinweis })

  const neuLaden = useCallback(() => setStand((s) => s + 1), [])

  // ── Im Hintergrund: Postausgang, Hinweise, Updates ──────────
  const ausgang = usePostausgang({ quelle, bereit, offline, hinweis })
  const [postausgangOffen, setPostausgangOffen] = useState(false)
  const [hinweisEinstellung, setHinweisEinstellung] = useGemerkt<Record<string, boolean>>('hinweise.postfaecher', {})
  const [erinnerungsHinweise, setErinnerungsHinweise] = useGemerkt('hinweise.erinnerungen', true)
  // Von Anfang an ohne Inhalt: Benachrichtigungen stehen auch auf dem Sperrbildschirm.
  const [hinweiseOhneInhalt, setHinweiseOhneInhalt] = useGemerkt('hinweise.ohneInhalt', true)
  useNeueMail({ quelle, postfaecher, ordnerJe, einstellung: hinweisEinstellung, ohneInhalt: hinweiseOhneInhalt, bereit: desktop && bereit, stand })
  useErinnerungsHinweise(k.erinnerungen, desktop && erinnerungsHinweise, hinweiseOhneInhalt)
  const update = useAktualisierung(desktop && bereit)
  const [updateFehler, setUpdateFehler] = useState<string | null>(null)

  useEffect(() => {
    const t = setInterval(() => setJetzt(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])

  // Wie Outlook im Hintergrund: alle zwei Minuten nachsehen.
  useEffect(() => {
    if (!desktop || !bereit) return
    const t = setInterval(() => setStand((s) => s + 1), 120_000)
    return () => clearInterval(t)
  }, [desktop, bereit])

  useEffect(() => {
    if (!bereit) return
    let aktiv = true
    ;(async () => {
      const boxen = await quelle.postfaecher()
      // Ein Postfach, das gerade nicht antwortet, soll die anderen nicht verstecken.
      const je = Object.fromEntries(
        await Promise.all(boxen.map(async (b) => [b.address, await quelle.ordner(b.address).catch(() => [])] as const)),
      )
      if (!aktiv) return
      setPostfaecher(boxen)
      setOrdnerJe(je)
      // Beim ersten Laden (oder wenn das gewählte Postfach weg ist): Posteingang des eigenen Postfachs.
      setAuswahl((a) => {
        if (boxen.some((b) => b.address === a.mailbox)) return a
        const box = boxen.find((b) => b.eigenes) ?? boxen[0]
        const eingang = box && je[box.address]?.find((o: MailFolder) => o.isInbox)
        return box && eingang ? { mailbox: box.address, ordnerId: eingang.id } : a
      })
    })().catch((e) => !(e instanceof Abgemeldet) && hinweis(e instanceof Error ? e.message : String(e)))
    return () => {
      aktiv = false
    }
  }, [stand, bereit, quelle, hinweis])

  // Beim Aktualisieren so viele Nachrichten holen, wie schon zu sehen sind —
  // sonst verschwänden nachgeladene ältere wieder.
  const geladen = useRef(0)
  const letzteListe = useRef('')
  useEffect(() => {
    if (!bereit || !auswahl.mailbox) return
    const schluessel = `${auswahl.mailbox}|${auswahl.ordnerId}|${gesucht}|${filter}`
    if (schluessel !== letzteListe.current) {
      geladen.current = 0
      setFaeden({})
    }
    letzteListe.current = schluessel
    let aktiv = true
    quelle
      .nachrichten(auswahl.mailbox, auswahl.ordnerId, { suche: gesucht, filter, top: Math.min(100, Math.max(25, geladen.current)) })
      .then((s) => {
        if (!aktiv) return
        setNachrichten(s.nachrichten)
        setWeitere(s.weitere)
        setNaechste(s.naechste)
        geladen.current = s.naechste
      })
      .catch((e) => aktiv && !(e instanceof Abgemeldet) && hinweis(e instanceof Error ? e.message : String(e)))
    return () => {
      aktiv = false
    }
  }, [auswahl, gesucht, filter, stand, bereit, quelle, hinweis])

  const weitereLaden = () =>
    versuche(async () => {
      const s = await quelle.nachrichten(auswahl.mailbox, auswahl.ordnerId, { suche: gesucht, filter, skip: naechste })
      setNachrichten((l) => [...l, ...s.nachrichten.filter((n) => !l.some((x) => x.id === n.id))])
      setWeitere(s.weitere)
      setNaechste(s.naechste)
      geladen.current = s.naechste
    })

  const fadenLaden = useCallback(
    (conversationId: string) =>
      quelle
        .unterhaltung(auswahl.mailbox, conversationId)
        .then((l) => setFaeden((f) => ({ ...f, [conversationId]: l })))
        .catch((e) => !(e instanceof Abgemeldet) && hinweis(e instanceof Error ? e.message : String(e))),
    [quelle, auswahl.mailbox, hinweis],
  )

  // Aufgeklappte Fäden beim Aktualisieren mitnehmen — sonst fehlte dort eine
  // eben eingegangene Antwort, bis man zu- und wieder aufklappt.
  const offeneFaeden = useRef<string[]>([])
  offeneFaeden.current = Object.keys(faeden)
  useEffect(() => {
    if (bereit) offeneFaeden.current.forEach(fadenLaden)
  }, [stand, bereit, fadenLaden])

  // Kategorienliste und Abwesenheit des gewählten Postfachs. Ältere Cockpits
  // kennen beides nicht: dann die eigene Liste und kein Balken.
  const ladeEinstellungen = useCallback(
    (mailbox: string) => {
      quelle
        .kategorienliste(mailbox)
        .then((l) => setPostfachKategorien((k) => ({ ...k, [mailbox]: l })))
        .catch((e) => !(e instanceof Abgemeldet) && setPostfachKategorien((k) => ({ ...k, [mailbox]: 'lokal' })))
      quelle
        .abwesenheit(mailbox)
        .then((a) => setAbwesend((x) => ({ ...x, [mailbox]: a.status !== 'disabled' })))
        .catch(() => {})
    },
    [quelle],
  )
  useEffect(() => {
    if (bereit && auswahl.mailbox) ladeEinstellungen(auswahl.mailbox)
  }, [bereit, auswahl.mailbox, ladeEinstellungen])

  // Nicht bei jedem Aktualisieren neu laden: Der Text bliebe gleich, flackerte aber.
  useEffect(() => {
    if (!ausgewaehlt || !bereit) return setDetail(null)
    let aktiv = true
    setLaedt(true)
    quelle
      .nachricht(auswahl.mailbox, ausgewaehlt, { bilder: bilderFuer === ausgewaehlt })
      .then((n) => aktiv && setDetail(n))
      .catch(() => aktiv && setDetail(null))
      .finally(() => aktiv && setLaedt(false))
    return () => {
      aktiv = false
    }
  }, [ausgewaehlt, auswahl.mailbox, bilderFuer, bereit, quelle])

  // Besprechungsanfrage im Lesebereich: den Termin dazu holen, für Zusagen/Ablehnen.
  useEffect(() => {
    setEinladung(null)
    if (!detail?.einladung || !bereit) return
    let aktiv = true
    kalenderQuelle
      .einladung(auswahl.mailbox, detail.id)
      .then((e) => aktiv && setEinladung(e))
      .catch(() => {})
    return () => {
      aktiv = false
    }
  }, [detail, auswahl.mailbox, bereit, kalenderQuelle])

  const einladungBeantworten = (a: 'accept' | 'tentativelyAccept' | 'decline') =>
    einladung?.termin &&
    versuche(async () => {
      await kalenderQuelle.antworten(auswahl.mailbox, einladung.termin!.id, a, '', true)
      hinweis({ accept: 'Zugesagt.', tentativelyAccept: 'Mit Vorbehalt zugesagt.', decline: 'Abgelehnt.' }[a])
      setEinladung({ ...einladung, termin: a === 'decline' ? null : { ...einladung.termin!, meineAntwort: a === 'accept' ? 'accepted' : 'tentativelyAccepted' } })
      k.neuLaden()
    })

  const zumTermin = () => {
    if (einladung?.termin) k.geheZu(new Date(einladung.termin.beginn))
    setModul('kalender')
  }

  const ordnerListe = ordnerJe[auswahl.mailbox] ?? []
  const aktuellerOrdner = ordnerListe.find((o) => o.id === auswahl.ordnerId)
  const aktuelleBox = postfaecher.find((b) => b.address === auswahl.mailbox)
  const eigenes = postfaecher.find((b) => b.eigenes) ?? postfaecher[0]
  const posteingangUngelesen = (ordnerJe[eigenes?.address ?? ''] ?? []).find((o) => o.isInbox)?.unreadItemCount ?? 0
  /** Eine Nachricht aus der Liste oder aus einem aufgeklappten Faden. */
  const zusammenfassung = (id: string | null) =>
    (id && (nachrichten.find((n) => n.id === id) ?? Object.values(faeden).flat().find((n) => n.id === id))) || null
  const gewaehlteZusammenfassung = zusammenfassung(ausgewaehlt)
  const ausPostfach = postfachKategorien[auswahl.mailbox]
  const imPostfach = Array.isArray(ausPostfach)
  const listeKategorien: Kategorie[] = imPostfach ? ausPostfach : eigeneKategorien
  const kategorien = alleKategorien(listeKategorien, [...nachrichten, ...Object.values(faeden).flat()])

  // Die Liste ändern: im Postfach, sonst in der eigenen Liste.
  const kategorieAnlegen = (name: string, farbe: string) =>
    imPostfach
      ? versuche(async () => {
          await quelle.kategorieAnlegen(auswahl.mailbox, name, presetFuer(farbe))
          ladeEinstellungen(auswahl.mailbox)
        })
      : setEigeneKategorien((l) => [...l, { name, farbe }])
  const kategorieFaerben = (k: Kategorie, farbe: string) => {
    const pk = imPostfach && ausPostfach.find((x) => x.name === k.name)
    if (!pk) return setEigeneKategorien((l) => l.map((x) => (x.name === k.name ? { ...x, farbe } : x)))
    return versuche(async () => {
      await quelle.kategorieFaerben(auswahl.mailbox, pk.id, presetFuer(farbe))
      ladeEinstellungen(auswahl.mailbox)
    })
  }
  const kategorieEntfernen = (k: Kategorie) => {
    const pk = imPostfach && ausPostfach.find((x) => x.name === k.name)
    if (!pk) return setEigeneKategorien((l) => l.filter((x) => x.name !== k.name))
    return versuche(async () => {
      await quelle.kategorieEntfernen(auswahl.mailbox, pk.id)
      ladeEinstellungen(auswahl.mailbox)
    })
  }

  const regelQuelle = useMemo(
    () => ({
      regeln: () => quelle.regeln(auswahl.mailbox),
      anlegen: (r: RegelEingabe) => quelle.regelAnlegen(auswahl.mailbox, r),
      aendern: (id: string, r: RegelEingabe | { aktiv: boolean }) => quelle.regelAendern(auswahl.mailbox, id, r),
      loeschen: (id: string) => quelle.regelLoeschen(auswahl.mailbox, id),
    }),
    [quelle, auswahl.mailbox],
  )
  const abwesenheitLaden = useCallback(() => quelle.abwesenheit(auswahl.mailbox), [quelle, auswahl.mailbox])

  const abwesenheitAus = () =>
    versuche(async () => {
      const a = await quelle.abwesenheit(auswahl.mailbox)
      await quelle.abwesenheitSetzen(auswahl.mailbox, { ...a, status: 'disabled' })
      setAbwesend((x) => ({ ...x, [auswahl.mailbox]: false }))
      setStatus('Automatische Antworten ausgeschaltet.')
    })

  /** Ändert eine Nachricht sofort in Liste und Fäden; das Cockpit folgt. */
  const aendere = (id: string, f: (n: MessageSummary) => MessageSummary) => {
    setNachrichten((l) => l.map((x) => (x.id === id ? f(x) : x)))
    setFaeden((alt) => Object.fromEntries(Object.entries(alt).map(([k, l]) => [k, l.map((x) => (x.id === id ? f(x) : x))])))
  }

  // ── Handlungen ───────────────────────────────────────────────
  const waehleOrdner = (a: Auswahl) => {
    setAuswahl(a)
    setAusgewaehlt(null)
    setSuche('')
  }

  const waehleNachricht = async (id: string) => {
    setAusgewaehlt(id)
    const n = zusammenfassung(id)
    // Outlook markiert beim Anzeigen im Lesebereich als gelesen.
    if (n && !n.isRead) {
      aendere(id, (x) => ({ ...x, isRead: true }))
      await versuche(() => quelle.alsGelesen(auswahl.mailbox, id, true))
      neuLaden()
    }
  }

  const naechsteNach = (id: string) => {
    const i = nachrichten.findIndex((n) => n.id === id)
    return nachrichten[i + 1]?.id ?? nachrichten[i - 1]?.id ?? null
  }

  const verschiebe = async (id: string, zielId: string, meldung: string) => {
    const herkunft = auswahl.ordnerId
    if (herkunft === zielId) return
    const neueId = await quelle.verschieben(auswahl.mailbox, id, zielId)
    setRueckgaengig({ mailbox: auswahl.mailbox, id: neueId, ordnerId: herkunft })
    if (id === ausgewaehlt) setAusgewaehlt(naechsteNach(id))
    setNachrichten((l) => l.filter((n) => n.id !== id))
    setStatus(meldung)
    neuLaden()
  }

  const loesche = async (id = ausgewaehlt) => {
    if (!id) return
    const papierkorb = ordnerListe.find((o) => o.wellKnown === 'deleteditems')
    if (auswahl.ordnerId === papierkorb?.id) {
      // Das Cockpit kennt kein endgültiges Löschen; im Modell geht es.
      if (desktop) return hinweis('Endgültig löschen kommt in einer späteren Etappe.')
      if (!window.confirm('Das Element wird endgültig gelöscht. Fortfahren?')) return
      await quelle.loeschen(auswahl.mailbox, id)
      setAusgewaehlt(naechsteNach(id))
      neuLaden()
      return
    }
    await versuche(async () => {
      // Über «Verschieben», damit Strg+Z es zurückholen kann. Ältere Cockpits
      // kennen das noch nicht — dann wenigstens löschen, ohne Rückgängig.
      if (papierkorb) {
        try {
          return await verschiebe(id, papierkorb.id, '1 Element gelöscht.')
        } catch (e) {
          if (e instanceof Abgemeldet) throw e
        }
      }
      await quelle.loeschen(auswahl.mailbox, id)
      if (id === ausgewaehlt) setAusgewaehlt(naechsteNach(id))
      setNachrichten((l) => l.filter((n) => n.id !== id))
      setStatus('1 Element gelöscht.')
      neuLaden()
    })
  }

  const archiviere = async () => {
    const archiv = ordnerListe.find((o) => o.wellKnown === 'archive')
    if (ausgewaehlt && archiv) await versuche(() => verschiebe(ausgewaehlt, archiv.id, '1 Element archiviert.'))
  }

  const setzeGelesen = async (id: string, gelesen: boolean) => {
    aendere(id, (x) => ({ ...x, isRead: gelesen }))
    await versuche(() => quelle.alsGelesen(auswahl.mailbox, id, gelesen))
    neuLaden()
  }

  const kennzeichne = async (id: string, f: Kennzeichnung) => {
    aendere(id, (x) => ({ ...x, flag: f }))
    await versuche(() => quelle.kennzeichnen(auswahl.mailbox, id, f))
    neuLaden()
  }

  const kategorisiere = async (id: string, neu: string[]) => {
    aendere(id, (x) => ({ ...x, categories: neu }))
    setDetail((d) => (d && d.id === id ? { ...d, categories: neu } : d))
    await versuche(() => quelle.kategorisieren(auswahl.mailbox, id, neu))
    neuLaden()
  }

  const filtere = (f: MailFilter | null) => {
    setFilter(f)
    setStatus(f ? `Filter angewendet: ${FILTERNAMEN[f]}` : 'Alle Ordner sind auf dem neuesten Stand.')
  }

  const machRueckgaengig = async () => {
    if (!rueckgaengig) return
    await versuche(async () => {
      await quelle.verschieben(rueckgaengig.mailbox, rueckgaengig.id, rueckgaengig.ordnerId)
      setRueckgaengig(null)
      setStatus('Rückgängig gemacht.')
      neuLaden()
    })
  }

  const sendenEmpfangen = () => {
    setStatus('Senden/Empfangen …')
    neuLaden()
    void ausgang.senden()
    setTimeout(() => setStatus('Alle Ordner sind auf dem neuesten Stand.'), 700)
  }

  /** Von welchem Postfach aus geantwortet wird: dem, in dem die Mail liegt — sofern man dort senden darf. */
  const absenderFuer = () => (aktuelleBox?.canSendAs ? aktuelleBox.address : (eigenes?.address ?? ''))

  // Im Desktopprogramm öffnen Lesen und Verfassen eigene Fenster wie in
  // Outlook — beliebig viele nebeneinander. Im Modell (Browser) bleibt es
  // beim Fenster im Fenster.
  const verfassen = (mailbox: string, art: EntwurfArt, bezugId?: string, an?: string[]) => {
    if (!desktop && entwurf) return hinweis('Es ist bereits eine Nachricht in Bearbeitung.')
    return versuche(async () => {
      setStatus('Entwurf wird angelegt …')
      if (an?.length) {
        // Aus «Personen»: Der Entwurf trägt die Adresse schon, bevor das Fenster aufgeht.
        const id = await quelle.entwurfAnlegen(mailbox, art, bezugId)
        const d = await quelle.entwurf(mailbox, id)
        await quelle.entwurfSpeichern(mailbox, id, { to: an, cc: [], subject: d.subject, html: d.html })
        if (desktop) await oeffneFenster('verfassen', { mailbox, id, art })
        else setEntwurf({ mailbox, id, art })
      } else if (desktop) await verfassenImFenster(quelle, mailbox, art, bezugId)
      else {
        const id = await quelle.entwurfAnlegen(mailbox, art, bezugId).catch((e) => {
          if (e instanceof Offline) return lokaleId()
          throw e
        })
        setEntwurf({ mailbox, id, art, bezugId })
      }
      setStatus('Bereit.')
    })
  }

  const neueMail = () => verfassen(absenderFuer(), 'new')
  const mailAn = (adresse: string) => verfassen(eigenes?.address ?? absenderFuer(), 'new', undefined, [adresse])
  const besprechungMit = (adresse: string, name: string) =>
    k.neu(true, undefined, { teilnehmende: [{ address: adresse, name, art: 'required' as const }] })

  /** Antworten aus dem Postfach, in dem die Nachricht liegt — sonst zerfiele der Strang. */
  const antworte = (art: 'antworten' | 'allen' | 'weiterleiten', n = detail) => {
    if (!n) return
    return verfassen(auswahl.mailbox, art === 'antworten' ? 'reply' : art === 'allen' ? 'replyAll' : 'forward', n.id)
  }

  const gesendet = (von: string, wartet?: boolean) => {
    setEntwurf(null)
    if (wartet) {
      setStatus('Nachricht im Postausgang.')
      hinweis('Keine Verbindung: Die Nachricht liegt im Postausgang und geht raus, sobald das Cockpit wieder antwortet.')
      return ausgang.laden()
    }
    setStatus(`Gesendet von ${von}.`)
    hinweis(`Nachricht gesendet (von ${von}).`)
    neuLaden()
  }

  const entwurfZu = (gespeichert: boolean) => {
    setEntwurf(null)
    if (gespeichert) hinweis('Der Entwurf liegt im Ordner «Entwürfe».')
    neuLaden()
  }

  const anlage = (nachrichtId: string) => (a: Anlage, speichern: boolean) =>
    versuche(async () => {
      setStatus(speichern ? `«${a.name}» wird gespeichert …` : `«${a.name}» wird geöffnet …`)
      await quelle.anlageOeffnen(auswahl.mailbox, nachrichtId, a, speichern)
      setStatus('Bereit.')
    })

  /** Ungesendete Mails im Postausgang: Anzahl, solange die Rückfrage offen ist. */
  const [abmeldeFrage, setAbmeldeFrage] = useState<number | null>(null)

  const abmelden = (trotzdem = false) =>
    versuche(async () => {
      try {
        await sitzung.abmelden(trotzdem)
      } catch (f) {
        // Abmelden löscht die Ablage samt Postausgang — erst nachfragen.
        const offen = /^postausgang:(\d+)$/.exec(String(f))
        if (offen) return setAbmeldeFrage(Number(offen[1]))
        throw f
      }
      setAbmeldeFrage(null)
      setBackstage(false)
      setAbgelaufen(undefined)
      setAngemeldet(null)
      setPostfaecher([])
      setOrdnerJe({})
      setNachrichten([])
      setAusgewaehlt(null)
    })

  const alleAlsGelesen = (a: Auswahl) =>
    versuche(async () => {
      const { nachrichten: liste } = await quelle.nachrichten(a.mailbox, a.ordnerId, { top: 100 })
      await Promise.all(liste.filter((n) => !n.isRead).map((n) => quelle.alsGelesen(a.mailbox, n.id, true)))
      neuLaden()
    })

  const favoritUmschalten = (id: string) =>
    setFavoriten((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]))

  const klappen = (id: string) => setZugeklappt((z) => (z.includes(id) ? z.filter((x) => x !== id) : [...z, id]))

  const oeffnen = (id: string) =>
    versuche(async () =>
      desktop ? oeffneFenster('lesen', { mailbox: auswahl.mailbox, id }) : setGeoeffnet(await quelle.nachricht(auswahl.mailbox, id)),
    )

  // Was Lese- und Verfassen-Fenster ändern, zeigt das Hauptfenster gleich an.
  useEffect(() => {
    let ab: (() => void) | undefined
    let aktiv = true
    aufAenderung((a) => {
      if (a.postausgang) ausgang.laden()
      if (a.hinweis) {
        hinweis(a.hinweis)
        setStatus(a.hinweis)
      }
      neuLaden()
    }).then((f) => (aktiv ? (ab = f) : f()))
    return () => {
      aktiv = false
      ab?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hinweis, neuLaden])


  // ── Ordner anlegen, umbenennen, löschen ──────────────────────
  const [ordnerAuftrag, setOrdnerAuftrag] = useState<OrdnerAuftrag | null>(null)
  const ordnerAusfuehren = async (name: string) => {
    const o = ordnerAuftrag
    if (!o) return
    if (o.art === 'neu') {
      await quelle.ordnerAnlegen(o.mailbox, name, o.eltern?.id ?? null)
      // Wie Outlook: Der Elternordner klappt auf, damit man den neuen sieht.
      if (o.eltern) setZugeklappt((z) => z.filter((x) => x !== `${o.mailbox}/${o.eltern!.id}`))
      setStatus(`Ordner «${name}» erstellt.`)
    } else if (o.art === 'umbenennen') {
      await quelle.ordnerUmbenennen(o.mailbox, o.ordner.id, name)
      setStatus(`Ordner in «${name}» umbenannt.`)
    } else {
      await quelle.ordnerLoeschen(o.mailbox, o.ordner.id)
      // Der gelöschte Ordner war gewählt: zurück in den Posteingang.
      if (auswahl.ordnerId === o.ordner.id) {
        const eingang = (ordnerJe[o.mailbox] ?? []).find((x) => x.isInbox)
        if (eingang) waehleOrdner({ mailbox: o.mailbox, ordnerId: eingang.id })
      }
      setStatus(`Ordner «${o.ordner.displayName}» gelöscht.`)
    }
    setOrdnerAuftrag(null)
    neuLaden()
  }

  // ── Drucken ──────────────────────────────────────────────────
  // Wie Outlook im Memoformat; das Druckfenster öffnet den Druckdialog selbst.
  const drucken = (id = ausgewaehlt) =>
    // Fremde Bilder nur, wenn sie für diese Nachricht schon freigegeben sind.
    id && versuche(() => oeffneFenster('drucken', { mailbox: auswahl.mailbox, id, bilder: bilderFuer === id ? '1' : '' }))

  // ── Laut vorlesen ────────────────────────────────────────────
  const [liestVor, setLiestVor] = useState(false)
  const vorlesenBeenden = useCallback(() => {
    window.speechSynthesis?.cancel()
    setLiestVor(false)
  }, [])
  const vorlesen = () => {
    const sprache = window.speechSynthesis
    if (!sprache || typeof SpeechSynthesisUtterance === 'undefined')
      return hinweis('Vorlesen geht hier nicht: Auf diesem System ist keine Sprachausgabe eingerichtet.')
    if (liestVor) return vorlesenBeenden()
    if (!detail) return
    const u = new SpeechSynthesisUtterance(vorlesetext(detail))
    const stimmen = sprache.getVoices()
    u.voice = stimmen.find((v) => v.lang === 'de-CH') ?? stimmen.find((v) => v.lang.startsWith('de')) ?? null
    u.lang = u.voice?.lang ?? 'de-CH'
    u.onend = () => setLiestVor(false)
    u.onerror = (e) => {
      setLiestVor(false)
      // Abgebrochen (andere Nachricht, «Beenden») ist kein Fehler.
      if (e.error !== 'interrupted' && e.error !== 'canceled') hinweis('Vorlesen ging nicht: Die Sprachausgabe des Systems hat abgelehnt.')
    }
    sprache.cancel()
    sprache.speak(u)
    setLiestVor(true)
  }
  // Eine andere Nachricht gewählt: nicht weiter die alte vorlesen.
  useEffect(() => vorlesenBeenden, [ausgewaehlt, vorlesenBeenden])

  // ── Offline arbeiten ─────────────────────────────────────────
  const [offlineArbeiten, setOfflineArbeiten] = useGemerkt('offlineArbeiten', false)
  useEffect(() => {
    if (!desktop) return
    aufruf('offline_arbeiten', { an: offlineArbeiten })
      .then(() => setStand((s) => s + 1))
      .catch((e) => hinweis(e instanceof Error ? e.message : String(e)))
  }, [desktop, offlineArbeiten, hinweis])
  const offlineUmschalten = () => {
    if (!desktop) return hinweis('Offline arbeiten gibt es nur im Desktopprogramm.')
    setOfflineArbeiten((o) => !o)
    setStatus(offlineArbeiten ? 'Verbindung wird hergestellt …' : 'Offline arbeiten: Neue Mails warten im Postausgang.')
  }

  // ── QuickSteps ───────────────────────────────────────────────
  const [quicksteps, setQuicksteps] = useGemerkt<QuickStep[]>('quicksteps', STANDARD_QUICKSTEPS)
  const [quickstepsOffen, setQuickstepsOffen] = useState<{ neu: boolean } | null>(null)
  const [empfaengerFrage, setEmpfaengerFrage] = useState<QuickStep | null>(null)
  const [signaturen, setSignaturen] = useGemerkt<Signaturen>('signaturen', KEINE_SIGNATUREN)
  const [signaturenOffen, setSignaturenOffen] = useState(false)

  const quickstepAusfuehren = (q: QuickStep) => {
    if (fehlendeEmpfaenger(q)) return setEmpfaengerFrage(q)
    const n = gewaehlteZusammenfassung
    if (brauchtNachricht(q) && !n) return hinweis('Wählen Sie zuerst eine Nachricht aus.')
    const mailbox = auswahl.mailbox
    return versuche(async () => {
      for (const a of ablauf(q)) {
        if (a.art === 'neueMail') {
          await verfassen(absenderFuer(), 'new', undefined, a.an)
          continue
        }
        if (!n) continue
        switch (a.art) {
          case 'gelesen':
            if (!n.isRead) {
              aendere(n.id, (x) => ({ ...x, isRead: true }))
              await quelle.alsGelesen(mailbox, n.id, true)
            }
            break
          case 'kennzeichnen':
            aendere(n.id, (x) => ({ ...x, flag: a.status }))
            await quelle.kennzeichnen(mailbox, n.id, a.status)
            break
          case 'kategorie': {
            const alt = n.categories ?? []
            if (!alt.some((c) => c.toLowerCase() === a.name.toLowerCase())) await quelle.kategorisieren(mailbox, n.id, [...alt, a.name])
            break
          }
          case 'antworten':
            await verfassen(mailbox, 'reply', n.id)
            break
          case 'weiterleiten':
            await verfassen(mailbox, 'forward', n.id, a.an)
            break
          case 'verschieben': {
            const ziel = findeOrdner(a.ordner, ordnerListe)
            if (!ziel) throw new Error(`Den Ordner «${a.ordner}» gibt es in ${mailbox} nicht.`)
            await verschiebe(n.id, ziel.id, `QuickStep «${q.name}» ausgeführt.`)
            break
          }
          case 'loeschen':
            await loesche(n.id)
            break
        }
      }
      setStatus(`QuickStep «${q.name}» ausgeführt.`)
      neuLaden()
    })
  }

  // ── Hilfe ────────────────────────────────────────────────────
  // Im Desktopprogramm gehen neue Fenster mit http(s) in den Browser des Systems.
  const hilfe = () => void window.open(HILFE_ADRESSE, '_blank', 'noopener')
  const feedback = () => void window.open(feedbackAdresse(__VERSION__, navigator.userAgent), '_blank', 'noopener')

  const mailReiter: Reiter[] = hauptReiter({
    hatAuswahl: !!ausgewaehlt,
    istGelesen: gewaehlteZusammenfassung?.isRead ?? true,
    flag: gewaehlteZusammenfassung?.flag ?? 'notFlagged',
    lesebereich,
    ordnerbereichZu,
    sortierung,
    absteigend,
    istFavorit: favoriten.includes(auswahl.ordnerId),
    zielordner: ordnerListe.filter((o) => o.id !== auswahl.ordnerId),
    neueMail,
    neuerTermin: () => k.neu(false),
    neueBesprechung: () => k.neu(true),
    neuerKontakt: () => p.neu(),
    neueAufgabe: () => (setModul('aufgaben'), a.neu()),
    adressbuch: () => setModul('personen'),
    mitBesprechungAntworten: () => {
      if (!detail) return
      const ich = eigenes?.address.toLowerCase()
      const adressen = [detail.from?.address, ...detail.toRecipients, ...detail.ccRecipients].filter(
        (a): a is string => !!a && a.toLowerCase() !== ich && a.toLowerCase() !== auswahl.mailbox.toLowerCase(),
      )
      k.neu(true, undefined, {
        betreff: detail.subject.replace(/^((AW|WG|RE|FW)\s*:\s*)+/i, ''),
        teilnehmende: [...new Set(adressen.map((a) => a.toLowerCase()))].map((address) => ({ address, art: 'required' as const })),
      })
    },
    antworten: () => antworte('antworten'),
    allenAntworten: () => antworte('allen'),
    weiterleiten: () => antworte('weiterleiten'),
    loeschen: () => loesche(),
    archivieren: archiviere,
    gelesenUmschalten: () => gewaehlteZusammenfassung && setzeGelesen(gewaehlteZusammenfassung.id, !gewaehlteZusammenfassung.isRead),
    kennzeichnen: (f) => ausgewaehlt && kennzeichne(ausgewaehlt, f),
    verschieben: (ziel) => ausgewaehlt && versuche(() => verschiebe(ausgewaehlt, ziel, '1 Element verschoben.')),
    sendenEmpfangen,
    sucheFokussieren: () => sucheRef.current?.focus(),
    setLesebereich,
    ordnerbereichUmschalten: () => setOrdnerbereichZu((z) => !z),
    setSortierung,
    sortierungUmkehren: () => setAbsteigend((a) => !a),
    alleAlsGelesen: () => alleAlsGelesen(auswahl),
    favoritUmschalten: () => favoritUmschalten(auswahl.ordnerId),
    kategorien: kategorien.map((k) => ({ ...k, gesetzt: !!gewaehlteZusammenfassung?.categories?.some((c) => c.toLowerCase() === k.name.toLowerCase()) })),
    kategorieUmschalten: (name) =>
      gewaehlteZusammenfassung && kategorisiere(gewaehlteZusammenfassung.id, kategorieUmschalten(gewaehlteZusammenfassung.categories ?? [], name)),
    kategorienLoeschen: () => gewaehlteZusammenfassung && kategorisiere(gewaehlteZusammenfassung.id, []),
    kategorienVerwalten: () => setKategorienOffen(true),
    regelErstellen: () => gewaehlteZusammenfassung && setRegelnOffen({ neu: regelAusNachricht(gewaehlteZusammenfassung) }),
    regelnVerwalten: () => setRegelnOffen({}),
    filter,
    setFilter: filtere,
    unterhaltungen,
    unterhaltungenUmschalten: () => setUnterhaltungen((u) => !u),
    tastenkombinationen: () => setTastenhilfe(true),
    quicksteps,
    quickstepAusfuehren: (id) => {
      const q = quicksteps.find((x) => x.id === id)
      if (q) void quickstepAusfuehren(q)
    },
    quickstepsVerwalten: (neu) => setQuickstepsOffen({ neu: !!neu }),
    drucken: () => void drucken(),
    liestVor,
    vorlesen,
    offline: offlineArbeiten,
    offlineUmschalten,
    ordnerBearbeitbar: !!aktuellerOrdner?.bearbeitbar,
    neuerOrdner: () => setOrdnerAuftrag({ art: 'neu', mailbox: auswahl.mailbox, eltern: aktuellerOrdner ?? null }),
    ordnerUmbenennen: () => aktuellerOrdner && setOrdnerAuftrag({ art: 'umbenennen', mailbox: auswahl.mailbox, ordner: aktuellerOrdner }),
    ordnerLoeschen: () => aktuellerOrdner && setOrdnerAuftrag({ art: 'loeschen', mailbox: auswahl.mailbox, ordner: aktuellerOrdner }),
    hilfe,
    feedback,
  })
  const ordnerbereichUmschalten = () => setOrdnerbereichZu((z) => !z)
  const hilfeReiter = mailReiter.filter((r) => r.id === 'hilfe')
  const reiterListe: Reiter[] =
    modul === 'kalender'
      ? [...kalenderReiter(k, { ordnerbereichZu, ordnerbereichUmschalten, aktualisieren: () => (k.kalenderNeu(), k.neuLaden()) }), ...hilfeReiter]
      : modul === 'personen'
        ? [...personenReiter(p, { ordnerbereichZu, ordnerbereichUmschalten, mail: mailAn, besprechung: besprechungMit }), ...hilfeReiter]
        : modul === 'aufgaben'
          ? [...aufgabenReiter(a, { ordnerbereichZu, ordnerbereichUmschalten, jetzt }), ...hilfeReiter]
          : mailReiter
  // Gibt es den gewählten Reiter im anderen Modul nicht, gilt «Start».
  const aktiverReiter = reiterListe.some((r) => r.id === reiter) ? reiter : 'start'

  // ── Tastatur ─────────────────────────────────────────────────
  // Die Handler ändern sich mit jedem Rendern; über eine Referenz bleibt der
  // Listener einmal angemeldet und ruft trotzdem immer die aktuellen auf.
  const tasten = useRef<(e: KeyboardEvent) => void>(() => {})
  const nurAlt = useRef(false)
  tasten.current = (e: KeyboardEvent) => {
    if (backstage || entwurf || geoeffnet || k.offen || k.serienfrage || p.offen || a.listeFrage) return
    const strg = istMac ? e.metaKey : e.ctrlKey
    const taste = e.key.length === 1 ? e.key.toUpperCase() : e.key

    // KeyTips: Alt allein zeigt die Buchstaben, ein Buchstabe wählt.
    if (keytips) {
      e.preventDefault()
      if (taste === 'Escape') return setKeytips(keytips === 'reiter' ? null : 'reiter')
      if (keytips === 'reiter') {
        if (taste === 'D') return setKeytips(null), setBackstage(true)
        const r = reiterListe.find((x) => x.keytip === taste)
        if (r) return setReiter(r.id), setKeytips({ reiter: r.id })
        return setKeytips(null)
      }
      const r = reiterListe.find((x) => x.id === keytips.reiter)
      const b = r?.gruppen.flatMap((g) => g.befehle).find((x) => x.keytip === taste)
      setKeytips(null)
      if (b && !b.deaktiviert) {
        if (b.aktion) b.aktion()
        else document.querySelector<HTMLButtonElement>(`[data-befehl="${b.id}"]`)?.click()
      }
      return
    }
    if (e.key === 'Alt') {
      nurAlt.current = true
      return
    }
    nurAlt.current = false

    if (taste === 'F9') return e.preventDefault(), sendenEmpfangen()
    if (strg && taste === 'E') return e.preventDefault(), sucheRef.current?.focus()
    if (strg && !e.shiftKey && taste === 'N') {
      e.preventDefault()
      return modul === 'kalender' ? k.neu(false) : modul === 'personen' ? p.neu() : modul === 'aufgaben' ? a.neu() : neueMail()
    }
    // Wie Outlook, aus jedem Modul: Strg+Umschalt+C Kontakt, Strg+Umschalt+K Aufgabe.
    if (strg && e.shiftKey && taste === 'C') return e.preventDefault(), p.neu()
    if (strg && e.shiftKey && taste === 'K') return e.preventDefault(), setModul('aufgaben'), a.neu()
    if (strg && ['1', '2', '3', '4'].includes(taste)) {
      e.preventDefault()
      return setModul((['mail', 'kalender', 'personen', 'aufgaben'] as Modul[])[Number(taste) - 1])
    }
    if (istEingabe(e.target)) return

    if (modul === 'kalender') {
      // Wie Outlook: Strg+N Termin, Strg+Umschalt+Q Besprechung, Strg+Alt+1…4 Ansicht.
      if (strg && e.shiftKey && taste === 'Q') return e.preventDefault(), k.neu(true)
      if (strg && e.altKey && ['1', '2', '3', '4'].includes(taste)) {
        e.preventDefault()
        return k.setAnsicht((['tag', 'arbeitswoche', 'woche', 'monat'] as const)[Number(taste) - 1])
      }
      if (taste === 'Delete' && k.gewaehlterTermin) return e.preventDefault(), k.loeschenGewaehlt()
      if (taste === 'Enter' && k.gewaehlterTermin) return e.preventDefault(), k.oeffnen(k.gewaehlterTermin)
      if (taste === 'Enter' && k.zeitwahl) return e.preventDefault(), k.neu(false)
      if ((taste === 'ArrowLeft' || taste === 'ArrowRight') && e.altKey) return e.preventDefault(), k.blaettern(taste === 'ArrowLeft' ? -1 : 1)
      if (taste === 'Escape') return k.setAusgewaehlt(null), k.setZeitwahl(null)
      return
    }

    if (modul === 'personen' || modul === 'aufgaben') {
      const personen = modul === 'personen'
      const attr = personen ? 'person' : 'aufgabe'
      const gewaehlt = personen ? p.gewaehlt : a.gewaehlt
      if (taste === 'Delete') {
        e.preventDefault()
        if (personen && p.gewaehlterEintrag?.art === 'kontakt') return p.loeschen(p.gewaehlterEintrag.kontakt)
        if (!personen && a.gewaehlteAufgabe) return a.loeschen(a.gewaehlteAufgabe)
        return
      }
      if (taste === 'Enter' && personen && p.gewaehlterEintrag?.art === 'kontakt') return e.preventDefault(), p.bearbeiten(p.gewaehlterEintrag.kontakt)
      if (taste === 'ArrowDown' || taste === 'ArrowUp') {
        e.preventDefault()
        const ids = [...document.querySelectorAll<HTMLElement>(`[data-${attr}]`)].map((el) => el.dataset[attr]!)
        const i = gewaehlt ? ids.indexOf(gewaehlt) : -1
        const neu = ids[taste === 'ArrowDown' ? Math.min(ids.length - 1, i + 1) : Math.max(0, i - 1)]
        if (neu) {
          if (personen) p.setGewaehlt(neu)
          else a.setGewaehlt(neu)
          document.querySelector(`[data-${attr}="${CSS.escape(neu)}"]`)?.scrollIntoView({ block: 'nearest' })
        }
      }
      return
    }

    if (strg && e.shiftKey && taste === 'R') return e.preventDefault(), antworte('allen')
    if (strg && taste === 'R') return e.preventDefault(), antworte('antworten')
    if (strg && taste === 'F') return e.preventDefault(), antworte('weiterleiten')
    if (strg && taste === 'Q' && ausgewaehlt) return e.preventDefault(), setzeGelesen(ausgewaehlt, true)
    if (strg && taste === 'U' && ausgewaehlt) return e.preventDefault(), setzeGelesen(ausgewaehlt, false)
    if (strg && taste === 'Z') return e.preventDefault(), machRueckgaengig()
    if (strg && taste === 'P') return e.preventDefault(), void drucken()
    if (taste === 'Delete') return e.preventDefault(), loesche()
    if (taste === 'Backspace') return e.preventDefault(), archiviere()
    if (taste === 'Insert' && ausgewaehlt) {
      e.preventDefault()
      return kennzeichne(ausgewaehlt, gewaehlteZusammenfassung?.flag === 'flagged' ? 'notFlagged' : 'flagged')
    }
    if (taste === 'Enter' && ausgewaehlt) return e.preventDefault(), oeffnen(ausgewaehlt)
    if (taste === 'ArrowDown' || taste === 'ArrowUp') {
      e.preventDefault()
      // Reihenfolge wie angezeigt, nicht wie geliefert — die Liste gruppiert und sortiert um.
      const ids = [...document.querySelectorAll<HTMLElement>('.ml-eintrag')].map((el) => el.dataset.nachricht!)
      const i = ausgewaehlt ? ids.indexOf(ausgewaehlt) : -1
      const neu = ids[taste === 'ArrowDown' ? Math.min(ids.length - 1, i + 1) : Math.max(0, i - 1)]
      if (neu) {
        waehleNachricht(neu)
        document.querySelector(`[data-nachricht="${neu}"]`)?.scrollIntoView({ block: 'nearest' })
      }
    }
  }

  useEffect(() => {
    const runter = (e: KeyboardEvent) => tasten.current(e)
    const hoch = (e: KeyboardEvent) => {
      if (e.key === 'Alt' && nurAlt.current) {
        e.preventDefault()
        nurAlt.current = false
        setKeytips((k) => (k ? null : 'reiter'))
      }
    }
    const klick = () => setKeytips(null)
    window.addEventListener('keydown', runter)
    window.addEventListener('keyup', hoch)
    window.addEventListener('mousedown', klick)
    return () => {
      window.removeEventListener('keydown', runter)
      window.removeEventListener('keyup', hoch)
      window.removeEventListener('mousedown', klick)
    }
  }, [])

  // ── Darstellung ──────────────────────────────────────────────
  const titel = modul === 'kalender'
    ? `Kalender – ${eigenes?.address ?? ''} – Babsy Mail`
    : modul === 'personen'
    ? `${p.ordnerName} – Babsy Mail`
    : modul === 'aufgaben'
    ? `${a.listeId === COCKPIT ? 'Cockpit' : (a.liste?.name ?? 'Aufgaben')} – Babsy Mail`
    : aktuellerOrdner
    ? `${aktuellerOrdner.displayName} – ${aktuelleBox?.eigenes ? aktuelleBox.address : (aktuelleBox?.name ?? '')} – Babsy Mail`
    : 'Babsy Mail'

  useEffect(() => {
    document.title = titel
  }, [titel])

  if (desktop && !angemeldet) {
    return (
      <FluentProvider theme={theme} className={`schema schema-${schema}`}>
        {angemeldet === null && (
          <Anmeldung
            hinweis={abgelaufen}
            fensterknoepfe={!istMac}
            onAngemeldet={(s) => {
              setAbgelaufen(undefined)
              setAngemeldet(s)
              neuLaden()
            }}
          />
        )}
      </FluentProvider>
    )
  }

  return (
    // Das Farbschema sitzt am Provider, das Layout in einem eigenen Element:
    // Fluent gibt die Klassen des Providers an Menüs und Hinweise weiter, die
    // es ausserhalb rendert. Stünde dort «app», legte sich jedes offene Menü
    // als unsichtbares Raster über das ganze Fenster.
    <FluentProvider theme={theme} className={`schema schema-${schema}`}>
      <Toaster toasterId={toasterId} position="bottom-end" />
      <div className="app">
      <Titelleiste
        titel={titel}
        suche={suche}
        onSuche={setSuche}
        sucheRef={sucheRef}
        onSendenEmpfangen={sendenEmpfangen}
        onRueckgaengig={machRueckgaengig}
        rueckgaengigMoeglich={!!rueckgaengig}
        fensterknoepfe={!istMac}
      />
      <Menueband
        reiter={reiterListe}
        aktiv={aktiverReiter}
        onReiter={setReiter}
        datei={{ label: 'Datei', keytip: 'D', aktion: () => setBackstage(true) }}
        layout={menuebandLayout}
        onLayout={setMenuebandLayout}
        keytips={keytips}
      />
      {/* Immer da, auch leer: Das Raster der App zählt die Zeilen fest. */}
      <div className="infoleisten">
      {abwesend[auswahl.mailbox] && (
        <div className="infoleiste" role="status">
          <strong>Automatische Antworten</strong>
          <span>Für {auswahl.mailbox} werden automatische Antworten gesendet.</span>
          <button type="button" onClick={abwesenheitAus}>
            Deaktivieren
          </button>
          <button type="button" onClick={() => setAbwesenheitOffen(true)}>
            Bearbeiten
          </button>
        </div>
      )}
      {update.neu && (
        <div className="infoleiste infoleiste-update" role="status">
          <strong>Update verfügbar</strong>
          <span>
            {update.fortschritt === undefined
              ? `Babsy Mail ${update.neu.version} ist bereit. Das Programm startet danach neu; Entwürfe sind im Postfach gesichert.`
              : `Babsy Mail ${update.neu.version} wird installiert … ${update.fortschritt ?? ''}${update.fortschritt != null ? ' %' : ''}`}
            {updateFehler && ` ${updateFehler}`}
          </span>
          {update.fortschritt === undefined && (
            <>
              <button
                type="button"
                onClick={() => {
                  setUpdateFehler(null)
                  update.installieren().catch((e) => setUpdateFehler(`Das ging nicht: ${e instanceof Error ? e.message : String(e)}`))
                }}
              >
                Jetzt aktualisieren
              </button>
              <button type="button" onClick={update.spaeter}>
                Später
              </button>
            </>
          )}
        </div>
      )}
      </div>
      <div className={`hauptbereich lesebereich-${lesebereich}`}>
        <Navigationsleiste modul={modul} onModul={setModul} ungelesen={posteingangUngelesen} />
        {modul === 'mail' ? (
          <>
            <Ordnerbereich
              postfaecher={postfaecher}
              ordnerJe={ordnerJe}
              auswahl={auswahl}
              onWaehle={waehleOrdner}
              favoriten={favoriten}
              zugeklappt={new Set(zugeklappt)}
              onKlappen={klappen}
              onAblegen={(id, ziel) => versuche(() => verschiebe(id, ziel.ordnerId, '1 Element verschoben.'))}
              onAlleGelesen={alleAlsGelesen}
              onFavorit={favoritUmschalten}
              minimiert={ordnerbereichZu}
              onMinimieren={() => setOrdnerbereichZu((z) => !z)}
              onOrdner={setOrdnerAuftrag}
            />
            <div className="liste-und-lesen">
              <Mailliste
                // Neuer Ordner, Suche oder Filter: aufgeklappte Fäden zu, wie in Outlook.
                key={`${auswahl.mailbox}|${auswahl.ordnerId}|${gesucht}|${filter}`}
                mailbox={auswahl.mailbox}
                ordnerName={aktuellerOrdner?.displayName ?? ''}
                nachrichten={nachrichten}
                jetzt={jetzt}
                ausgewaehlt={ausgewaehlt}
                onWaehle={waehleNachricht}
                onOeffnen={oeffnen}
                onLoeschen={loesche}
                onGelesen={setzeGelesen}
                onKennzeichnen={kennzeichne}
                filter={filter}
                onFilter={filtere}
                unterhaltungen={unterhaltungen && !gesucht}
                faeden={faeden}
                onFadenLaden={fadenLaden}
                nameVonOrdner={(id) => ordnerListe.find((o) => o.id === id)?.displayName ?? null}
                aktuellerOrdnerId={auswahl.ordnerId}
                kategorien={kategorien}
                sortierung={sortierung}
                absteigend={absteigend}
                onSortierung={setSortierung}
                onUmkehren={() => setAbsteigend((a) => !a)}
                suche={suche}
                onWeitere={weitere ? weitereLaden : undefined}
              />
              {lesebereich !== 'aus' && (
                <Lesebereich
                  kategorien={kategorien}
                  nachricht={detail}
                  laedt={laedt}
                  dunkel={dunkel}
                  zoom={zoom}
                  onAntworten={() => antworte('antworten')}
                  onAllenAntworten={() => antworte('allen')}
                  onWeiterleiten={() => antworte('weiterleiten')}
                  onLoeschen={() => loesche()}
                  onAnlage={anlage(detail?.id ?? '')}
                  onBilderLaden={() => setBilderFuer(ausgewaehlt)}
                  bilderErlaubt={!!detail && bilderFuer === detail.id}
                  zusatz={
                    einladung && (
                      <Einladungsleiste
                        einladung={einladung}
                        onAntworten={einladungBeantworten}
                        onEntfernen={() =>
                          einladung.termin &&
                          versuche(async () => {
                            await kalenderQuelle.loeschen(auswahl.mailbox, einladung.termin!.id)
                            hinweis('Aus dem Kalender entfernt.')
                            setEinladung({ ...einladung, termin: null })
                            k.neuLaden()
                          })
                        }
                        onKalender={zumTermin}
                      />
                    )
                  }
                />
              )}
            </div>
          </>
        ) : modul === 'kalender' ? (
          <Kalenderansicht k={k} postfaecher={postfaecher} kategorien={kategorien} jetzt={jetzt} ordnerbereichZu={ordnerbereichZu} />
        ) : modul === 'personen' ? (
          <Personenansicht p={p} postfaecher={postfaecher} ordnerbereichZu={ordnerbereichZu} onMail={mailAn} onBesprechung={besprechungMit} />
        ) : (
          <Aufgabenansicht a={a} jetzt={jetzt} ordnerbereichZu={ordnerbereichZu} />
        )}
      </div>
      <Statusleiste
        elemente={
          modul === 'kalender'
            ? k.termine.length
            : modul === 'personen'
              ? p.eintraege.length
              : modul === 'aufgaben'
                ? a.listeId === COCKPIT
                  ? a.cockpit.length
                  : a.aufgaben.length
                : nachrichten.length
        }
        ungelesen={modul === 'mail' ? nachrichten.filter((n) => !n.isRead).length : 0}
        status={status}
        quelle={angemeldet ? SERVER[angemeldet.server].host : 'Beispieldaten (Modell)'}
        lesebereich={lesebereich}
        onLesebereich={setLesebereich}
        zoom={zoom}
        onZoom={setZoom}
        offline={offlineArbeiten ? 'Offline arbeiten' : offline === null ? undefined : offline ? standText(offline, jetzt) : 'Offline'}
        postausgang={ausgang.liste.length}
        onPostausgang={() => setPostausgangOffen(true)}
      />
      {backstage && eigenes && (
        <Backstage
          angemeldetAls={{ name: eigenes.name, address: angemeldet?.email ?? eigenes.address }}
          verbunden={angemeldet ? SERVER[angemeldet.server].host : undefined}
          onAbmelden={desktop ? () => abmelden() : undefined}
          farbschema={farbschema}
          onFarbschema={setFarbschema}
          onZurueck={() => setBackstage(false)}
          postfach={auswahl.mailbox}
          abwesend={!!abwesend[auswahl.mailbox]}
          onAbwesenheit={() => (setBackstage(false), setAbwesenheitOffen(true))}
          onRegeln={() => (setBackstage(false), setRegelnOffen({}))}
          postfaecher={postfaecher}
          hinweise={hinweisEinstellung}
          onHinweise={setHinweisEinstellung}
          erinnerungsHinweise={erinnerungsHinweise}
          onErinnerungsHinweise={setErinnerungsHinweise}
          hinweiseOhneInhalt={hinweiseOhneInhalt}
          onHinweiseOhneInhalt={setHinweiseOhneInhalt}
          version={__VERSION__}
          updatesUeberAppStore={desktop && !selbstUpd}
          onUpdatesSuchen={
            desktop && selbstUpd
              ? async () => {
                  try {
                    const u = await update.suchen(true)
                    if (u) return `Babsy Mail ${u.version} ist verfügbar — siehe Leiste oben.`
                    return 'Sie haben die neueste Version.'
                  } catch (e) {
                    return e instanceof Error ? e.message : String(e)
                  }
                }
              : undefined
          }
          onDrucken={ausgewaehlt ? () => (setBackstage(false), void drucken()) : undefined}
          onSignaturen={() => (setBackstage(false), setSignaturenOffen(true))}
          onQuickSteps={() => (setBackstage(false), setQuickstepsOffen({ neu: false }))}
        />
      )}
      {ordnerAuftrag && <OrdnerFenster auftrag={ordnerAuftrag} onAusfuehren={ordnerAusfuehren} onSchliessen={() => setOrdnerAuftrag(null)} />}
      {quickstepsOffen && (
        <QuickStepFenster
          wert={quicksteps}
          neu={quickstepsOffen.neu}
          ordner={ordnerListe}
          kategorien={kategorien.map((k) => k.name)}
          onSpeichern={(l) => (setQuicksteps(l), setQuickstepsOffen(null))}
          onSchliessen={() => setQuickstepsOffen(null)}
        />
      )}
      {empfaengerFrage && (
        <EmpfaengerFrage
          quickstep={empfaengerFrage}
          onSchliessen={() => setEmpfaengerFrage(null)}
          onOk={(an) => {
            const q = mitEmpfaengern(empfaengerFrage, an)
            setQuicksteps((l) => l.map((x) => (x.id === q.id ? q : x)))
            setEmpfaengerFrage(null)
            void quickstepAusfuehren(q)
          }}
        />
      )}
      {signaturenOffen && (
        <SignaturFenster
          wert={signaturen}
          postfaecher={postfaecher}
          onSpeichern={(s) => (setSignaturen(s), setSignaturenOffen(false))}
          onSchliessen={() => setSignaturenOffen(false)}
        />
      )}
      {postausgangOffen && (
        <Postausgang
          liste={ausgang.liste}
          offline={offline !== null}
          onSenden={() => void ausgang.senden()}
          onLoeschen={(id) => void ausgang.loeschen(id)}
          onSchliessen={() => setPostausgangOffen(false)}
        />
      )}
      {geoeffnet && (
        <Fenster titel={`${geoeffnet.subject} – Nachricht (HTML)`} onSchliessen={() => setGeoeffnet(null)} breite={820} hoehe={600}>
          <Lesebereich
            nachricht={geoeffnet}
            laedt={false}
            dunkel={dunkel}
            zoom={zoom}
            imFenster
            onAntworten={() => (antworte('antworten', geoeffnet), setGeoeffnet(null))}
            onAllenAntworten={() => (antworte('allen', geoeffnet), setGeoeffnet(null))}
            onWeiterleiten={() => (antworte('weiterleiten', geoeffnet), setGeoeffnet(null))}
            onLoeschen={() => (loesche(geoeffnet.id), setGeoeffnet(null))}
            onAnlage={anlage(geoeffnet.id)}
          />
        </Fenster>
      )}
      {entwurf && (
        <Verfassen
          quelle={quelle}
          postfaecher={postfaecher}
          entwurf={entwurf}
          onGesendet={gesendet}
          onSchliessen={entwurfZu}
          onHinweis={hinweis}
          adressbuch={adressbuch}
        />
      )}
      {abwesenheitOffen && (
        <Abwesenheit
          mailbox={auswahl.mailbox}
          laden={abwesenheitLaden}
          speichern={(a) => quelle.abwesenheitSetzen(auswahl.mailbox, a)}
          onGespeichert={(a) => {
            setAbwesenheitOffen(false)
            setAbwesend((x) => ({ ...x, [auswahl.mailbox]: a.status !== 'disabled' }))
            hinweis(a.status === 'disabled' ? 'Automatische Antworten ausgeschaltet.' : 'Automatische Antworten eingeschaltet.')
          }}
          onSchliessen={() => setAbwesenheitOffen(false)}
        />
      )}
      {regelnOffen && (
        <Regeln
          mailbox={auswahl.mailbox}
          quelle={regelQuelle}
          ordner={ordnerListe}
          kategorien={kategorien}
          neu={regelnOffen.neu}
          onGeaendert={setStatus}
          onSchliessen={() => setRegelnOffen(null)}
        />
      )}
      {kategorienOffen && (
        <Kategorienliste
          liste={listeKategorien}
          alle={kategorien}
          gesetzt={gewaehlteZusammenfassung ? (gewaehlteZusammenfassung.categories ?? []) : null}
          imPostfach={imPostfach}
          onAnlegen={kategorieAnlegen}
          onFaerben={kategorieFaerben}
          onEntfernen={kategorieEntfernen}
          onUmschalten={(name) =>
            gewaehlteZusammenfassung &&
            kategorisiere(gewaehlteZusammenfassung.id, kategorieUmschalten(gewaehlteZusammenfassung.categories ?? [], name))
          }
          onSchliessen={() => setKategorienOffen(false)}
        />
      )}
      {k.offen && (
        <TerminFenster
          key={k.offen.termin?.id ?? 'neu'}
          offen={k.offen}
          quelle={kalenderQuelle}
          kategorien={kategorien}
          onSpeichern={k.speichern}
          onLoeschen={(o, kommentar) => o.termin && k.loeschen({ ...o.termin, mailbox: o.mailbox }, kommentar)}
          onAntworten={(o, a, kommentar, senden) => o.termin && k.antworten(o.mailbox, o.termin, a, kommentar, senden)}
          onSchliessen={() => k.setOffen(null)}
        />
      )}
      {p.offen && (
        <KontaktFenster
          key={p.offen.kontakt?.id ?? 'neu'}
          offen={p.offen}
          onSpeichern={p.speichern}
          onLoeschen={() => p.offen?.kontakt && p.loeschen(p.offen.kontakt)}
          onSchliessen={() => p.setOffen(null)}
        />
      )}
      {abmeldeFrage !== null && (
        <Fenster titel="Abmelden" onSchliessen={() => setAbmeldeFrage(null)} breite={460} hoehe={230}>
          <div className="serienfrage">
            <p>
              Im Postausgang {abmeldeFrage === 1 ? 'liegt eine Nachricht, die' : `liegen ${abmeldeFrage} Nachrichten, die`} noch nicht gesendet{' '}
              {abmeldeFrage === 1 ? 'wurde' : 'wurden'}. Beim Abmelden {abmeldeFrage === 1 ? 'geht sie' : 'gehen sie'} verloren.
            </p>
            <div className="sf-knoepfe">
              <button
                type="button"
                onClick={() => {
                  setAbmeldeFrage(null)
                  setBackstage(false)
                  setPostausgangOffen(true)
                }}
              >
                Postausgang anzeigen
              </button>
              <button type="button" onClick={() => void abmelden(true)}>
                Trotzdem abmelden
              </button>
              <button type="button" className="tf-haupt" onClick={() => setAbmeldeFrage(null)}>
                Abbrechen
              </button>
            </div>
          </div>
        </Fenster>
      )}
      {a.listeFrage && (
        <Fenster titel="Liste löschen" onSchliessen={() => a.setListeFrage(null)} breite={420} hoehe={200}>
          <div className="serienfrage">
            <p>«{a.listeFrage.name}» und alle Aufgaben darin werden endgültig gelöscht.</p>
            <div className="sf-knoepfe">
              <button type="button" className="tf-haupt" onClick={() => a.listeFrage && a.listeLoeschen(a.listeFrage)}>
                Löschen
              </button>
              <button type="button" onClick={() => a.setListeFrage(null)}>
                Abbrechen
              </button>
            </div>
          </div>
        </Fenster>
      )}
      {k.serienfrage && (
        <Fenster
          titel={k.serienfrage.zweck === 'oeffnen' ? 'Serienelement öffnen' : 'Serienelement löschen'}
          onSchliessen={() => k.setSerienfrage(null)}
          breite={420}
          hoehe={220}
        >
          <SerienFrage
            text={`«${k.serienfrage.termin.betreff}» ist ein Serienelement. Möchten Sie nur dieses Vorkommen oder die ganze Serie ${k.serienfrage.zweck === 'oeffnen' ? 'öffnen' : 'löschen'}?`}
            onWahl={(serie) => {
              const f = k.serienfrage!
              k.setSerienfrage(null)
              if (f.zweck === 'oeffnen') k.oeffnen(f.termin, serie)
              else void k.loeschen(f.termin, '', serie)
            }}
            onAbbrechen={() => k.setSerienfrage(null)}
          />
        </Fenster>
      )}
      {k.erinnerungen.length > 0 && !k.offen && (
        <Erinnerungen
          liste={k.erinnerungen}
          jetzt={jetzt}
          onOeffnen={(e) => {
            setModul('kalender')
            k.geheZu(new Date(e.termin.beginn))
            const eintrag = k.eintraege.find((x) => x.mailbox === eigenes?.address && x.kalender.standard)
            if (eintrag) k.oeffnen({ ...e.termin, schluessel: eintrag.schluessel, mailbox: eintrag.mailbox, farbe: eintrag.farbe }, false)
          }}
          onSchliessen={k.erinnerungSchliessen}
          onZurueckstellen={k.erinnerungZurueckstellen}
        />
      )}
      {tastenhilfe && (
        <Fenster titel="Tastenkombinationen" onSchliessen={() => setTastenhilfe(false)} breite={520} hoehe={520}>
          <table className="tastenhilfe">
            <tbody>
              {[
                ['Strg+N', 'Neue E-Mail'],
                ['Strg+R', 'Antworten'],
                ['Strg+Umschalt+R', 'Allen antworten'],
                ['Strg+F', 'Weiterleiten'],
                ['Strg+Q / Strg+U', 'Als gelesen / ungelesen markieren'],
                ['Entf', 'Löschen'],
                ['Rücktaste', 'Archivieren'],
                ['Einfg', 'Zur Nachverfolgung kennzeichnen'],
                ['Eingabe', 'Im eigenen Fenster öffnen'],
                ['Strg+E', 'Suchen'],
                ['F9', 'Alle Ordner senden/empfangen'],
                ['Strg+Z', 'Rückgängig'],
                ['Strg+1 … 4', 'E-Mail, Kalender, Personen, Aufgaben'],
                ['Strg+N (Kalender)', 'Neuer Termin'],
                ['Strg+Umschalt+Q', 'Neue Besprechung'],
                ['Strg+Alt+1 … 4', 'Tag, Arbeitswoche, Woche, Monat'],
                ['Alt+← / Alt+→', 'Zurück / weiter im Kalender'],
                ['Strg+Umschalt+C', 'Neuer Kontakt'],
                ['Strg+Umschalt+K', 'Neue Aufgabe'],
                ['Strg+N (Personen, Aufgaben)', 'Neuer Kontakt, neue Aufgabe'],
                ['Alt', 'Zugriffstasten im Menüband einblenden'],
                ['Strg+Eingabe / Alt+S', 'Senden (im Verfassen-Fenster)'],
              ].map(([k, w]) => (
                <tr key={k}>
                  <td>
                    <kbd>{istMac ? k.replaceAll('Strg', '⌘') : k}</kbd>
                  </td>
                  <td>{w}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Fenster>
      )}
      </div>
    </FluentProvider>
  )
}

/** «Nur dieses Vorkommen» oder «Die ganze Serie» — die Rückfrage aus Outlook. */
function SerienFrage({ text, onWahl, onAbbrechen }: { text: string; onWahl: (serie: boolean) => void; onAbbrechen: () => void }) {
  const [serie, setSerie] = useState(false)
  return (
    <div className="serienfrage">
      <p>{text}</p>
      <label>
        <input type="radio" checked={!serie} onChange={() => setSerie(false)} /> Nur dieses Vorkommen
      </label>
      <label>
        <input type="radio" checked={serie} onChange={() => setSerie(true)} /> Die ganze Serie
      </label>
      <div className="sf-knoepfe">
        <button type="button" className="tf-haupt" onClick={() => onWahl(serie)}>
          OK
        </button>
        <button type="button" onClick={onAbbrechen}>
          Abbrechen
        </button>
      </div>
    </div>
  )
}
