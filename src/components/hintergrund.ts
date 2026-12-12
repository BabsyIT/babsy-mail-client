import { useCallback, useEffect, useRef, useState } from 'react'
import { Abgemeldet, Offline } from '../data/cockpit.ts'
import { postausgang } from '../data/postausgang.ts'
import type { MailQuelle } from '../data/quelle.ts'
import type { Mailbox, MailFolder } from '../data/types.ts'
import { erinnerungsSchluessel, zeitspanne, type Erinnerung } from '../lib/kalender.ts'
import { hinweisAn, hinweisTexte, juengster, neueNachrichten, type PostausgangEintrag } from '../lib/offline.ts'
import { useGemerkt } from '../lib/einstellungen.ts'
import { desktopHinweis, sucheAktualisierung, type Aktualisierung } from '../lib/system.ts'

/**
 * Was im Hauptfenster still im Hintergrund läuft: Postausgang leeren, neue
 * Mail melden, Erinnerungen als Desktop-Hinweis, nach Updates suchen.
 */

const meldung = (e: unknown) => (e instanceof Error ? e.message : String(e))

// ── Postausgang ─────────────────────────────────────────────────

export function usePostausgang({ quelle, bereit, offline, hinweis }: { quelle: MailQuelle; bereit: boolean; offline: string | null; hinweis: (t: string) => void }) {
  const [liste, setListe] = useState<PostausgangEintrag[]>([])
  const laeuft = useRef(false)

  const laden = useCallback(() => {
    if (bereit) postausgang.liste().then(setListe, () => {})
  }, [bereit])

  /**
   * Alles im Postausgang senden, ältestes zuerst. Bricht beim ersten «keine
   * Verbindung» ab; andere Fehler bleiben am Eintrag stehen, damit eine
   * kaputte Mail die übrigen nicht aufhält.
   */
  const senden = useCallback(async () => {
    if (laeuft.current || !bereit) return
    laeuft.current = true
    let gesendet = 0
    try {
      const l = await postausgang.liste()
      for (const e of [...l].sort((a, b) => a.zeit.localeCompare(b.zeit))) {
        try {
          const id = e.entwurfId ?? (await quelle.entwurfAnlegen(e.mailbox, e.art, e.bezugId))
          // Ab hier gibt es den Entwurf im Postfach: merken, damit ein
          // Abbruch beim nächsten Versuch keinen zweiten anlegt.
          if (!e.entwurfId) await postausgang.ablegen({ ...e, entwurfId: id })
          await quelle.entwurfSpeichern(e.mailbox, id, e.inhalt)
          await quelle.entwurfSenden(e.mailbox, id)
          await postausgang.entfernen(e.id)
          gesendet++
        } catch (f) {
          if (f instanceof Offline || f instanceof Abgemeldet) break
          await postausgang.ablegen({ ...e, fehler: meldung(f) })
        }
      }
    } finally {
      laeuft.current = false
      laden()
    }
    if (gesendet) hinweis(gesendet === 1 ? 'Die Nachricht aus dem Postausgang ist gesendet.' : `${gesendet} Nachrichten aus dem Postausgang sind gesendet.`)
  }, [bereit, quelle, laden, hinweis])

  const loeschen = useCallback(async (id: string) => {
    await postausgang.entfernen(id)
    laden()
  }, [laden])

  useEffect(laden, [laden])

  // Verbindung wieder da: gleich losschicken, nicht erst beim nächsten Takt.
  const warOffline = useRef(false)
  useEffect(() => {
    if (offline !== null) warOffline.current = true
    else if (warOffline.current) {
      warOffline.current = false
      void senden()
    }
  }, [offline, senden])

  // Jede Minute, solange etwas wartet.
  useEffect(() => {
    if (!liste.length) return
    const t = setInterval(() => void senden(), 60_000)
    return () => clearInterval(t)
  }, [liste.length, senden])

  return { liste, laden, senden, loeschen }
}

// ── Neue Mail ───────────────────────────────────────────────────

/**
 * Sieht bei jedem Takt (`stand`, alle zwei Minuten) in den Posteingängen der
 * eingeschalteten Postfächer nach und meldet Neues als Desktop-Hinweis. Der
 * Merkpunkt je Postfach überlebt einen Neustart: Was während der Pause kam,
 * meldet der erste Blick danach.
 */
export function useNeueMail({
  quelle,
  postfaecher,
  ordnerJe,
  einstellung,
  ohneInhalt,
  bereit,
  stand,
}: {
  quelle: MailQuelle
  postfaecher: Mailbox[]
  ordnerJe: Record<string, MailFolder[]>
  einstellung: Record<string, boolean>
  /** «Inhalt in Benachrichtigungen ausblenden» */
  ohneInhalt: boolean
  bereit: boolean
  stand: number
}) {
  const [gesehen, setGesehen] = useGemerkt<Record<string, string>>('hinweise.gesehen', {})
  const gesehenRef = useRef(gesehen)
  gesehenRef.current = gesehen

  useEffect(() => {
    if (!bereit) return
    let aktiv = true
    for (const b of postfaecher) {
      if (!hinweisAn(b, einstellung)) continue
      const eingang = ordnerJe[b.address]?.find((o) => o.isInbox)
      if (!eingang) continue
      const k = b.address.toLowerCase()
      quelle
        .nachrichten(b.address, eingang.id, { top: 25 })
        .then(({ nachrichten }) => {
          if (!aktiv) return
          const seit = gesehenRef.current[k]
          for (const h of hinweisTexte(neueNachrichten(nachrichten, seit), b, ohneInhalt)) void desktopHinweis(h.titel, h.text)
          const neu = juengster(nachrichten, seit)
          // Auch ohne Mail einen Merkpunkt setzen: ab jetzt zählt alles Neue.
          const punkt = neu ?? new Date().toISOString()
          if (punkt !== seit) setGesehen((g) => ({ ...g, [k]: punkt }))
        })
        .catch(() => {})
    }
    return () => {
      aktiv = false
    }
    // Absichtlich nur am Takt und bei neuen Postfächern, nicht bei jeder Änderung der Ordnerzahlen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stand, bereit, postfaecher, einstellung, ohneInhalt, Object.keys(ordnerJe).length])
}

// ── Erinnerungen ────────────────────────────────────────────────

/** Jede fällige Erinnerung einmal als Desktop-Hinweis — das Fenster im Programm sieht man nicht, wenn es hinten liegt. */
export function useErinnerungsHinweise(liste: Erinnerung[], an: boolean, ohneInhalt: boolean) {
  const gemeldet = useRef(new Set<string>())
  useEffect(() => {
    if (!an) return
    for (const e of liste) {
      const k = erinnerungsSchluessel(e.termin)
      if (gemeldet.current.has(k)) continue
      gemeldet.current.add(k)
      // Ohne Inhalt nur die Zeit: Betreff und Ort bleiben vom Sperrbildschirm fern.
      if (ohneInhalt) void desktopHinweis('Erinnerung', zeitspanne(e.termin))
      else void desktopHinweis(`Erinnerung: ${e.termin.betreff || '(kein Betreff)'}`, [zeitspanne(e.termin), e.termin.ort].filter(Boolean).join('\n'))
    }
  }, [liste, an, ohneInhalt])
}

// ── Updates ─────────────────────────────────────────────────────

const ALLE_SECHS_STUNDEN = 6 * 60 * 60 * 1000

export function useAktualisierung(aktiv: boolean) {
  const [neu, setNeu] = useState<Aktualisierung | null>(null)
  const [fortschritt, setFortschritt] = useState<number | null | undefined>(undefined)
  const [spaeter, setSpaeter] = useState(false)

  /** Die gefundene Aktualisierung oder `null`; wirft nur bei ausdrücklicher Suche. */
  const suchen = useCallback(async (ausdruecklich = false) => {
    try {
      const u = await sucheAktualisierung()
      setNeu(u)
      if (u) setSpaeter(false)
      return u
    } catch (e) {
      if (ausdruecklich) throw new Error(`Nach Updates suchen ging nicht: ${meldung(e)}`)
      return null
    }
  }, [])

  useEffect(() => {
    if (!aktiv) return
    // Nicht gleich beim Start: Zuerst sollen die Postfächer laden.
    const erst = setTimeout(() => void suchen(), 20_000)
    const t = setInterval(() => void suchen(), ALLE_SECHS_STUNDEN)
    return () => (clearTimeout(erst), clearInterval(t))
  }, [aktiv, suchen])

  const installieren = useCallback(async () => {
    if (!neu) return
    setFortschritt(null)
    try {
      await neu.installieren(setFortschritt)
    } catch (e) {
      setFortschritt(undefined)
      throw e
    }
  }, [neu])

  return { neu: spaeter ? null : neu, fortschritt, suchen, installieren, spaeter: () => setSpaeter(true) }
}
