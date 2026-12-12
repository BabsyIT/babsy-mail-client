import { aufruf, inTauri } from './tauri.ts'

/**
 * Fensteraktionen und Nachrichten zwischen den Fenstern. Im Browser (Modell,
 * `npm run dev`) gibt es kein Tauri — dann tun die Aufrufe nichts, statt
 * einen Fehler zu werfen.
 */
async function fenster() {
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  return getCurrentWindow()
}

export const fensterAktionen = {
  minimieren: async () => inTauri() && (await fenster()).minimize(),
  maximieren: async () => inTauri() && (await fenster()).toggleMaximize(),
  /** Fragt wie ein Klick auf das Kreuz des Systems: `beimSchliessen` darf ablehnen. */
  schliessen: async () => inTauri() && (await fenster()).close(),
  /** Schliesst ohne Rückfrage — nach dem Senden oder wenn schon gefragt wurde. */
  zerstoeren: async () => inTauri() && (await fenster()).destroy(),
  titel: async (t: string) => {
    document.title = t
    if (inTauri()) await (await fenster()).setTitle(t)
  },
}

export type Fensterart = 'lesen' | 'verfassen'

/** Öffnet ein eigenes Systemfenster; die Parameter landen in dessen Adresse. */
export const oeffneFenster = (art: Fensterart, parameter: Record<string, string>) =>
  aufruf<void>('fenster_oeffnen', { art, parameter })

/** Liest die Parameter, mit denen dieses Fenster geöffnet wurde. */
export function fensterParameter(): { art: Fensterart | null; werte: URLSearchParams } {
  const werte = new URLSearchParams(window.location.search)
  const art = werte.get('fenster')
  return { art: art === 'lesen' || art === 'verfassen' ? art : null, werte }
}

/**
 * Ein Nebenfenster hat etwas am Postfach geändert (gesendet, gelöscht,
 * gekennzeichnet). Das Hauptfenster lädt daraufhin neu.
 */
export interface Aenderung {
  hinweis?: string
  /** Eine Mail wartet jetzt im Postausgang — das Hauptfenster zählt neu. */
  postausgang?: boolean
}

const EREIGNIS = 'babsy:geaendert'

export async function meldeAenderung(a: Aenderung = {}) {
  if (!inTauri()) return
  const { emit } = await import('@tauri-apps/api/event')
  await emit(EREIGNIS, a)
}

export async function aufAenderung(f: (a: Aenderung) => void): Promise<() => void> {
  if (!inTauri()) return () => {}
  const { listen } = await import('@tauri-apps/api/event')
  return listen<Aenderung>(EREIGNIS, (e) => f(e.payload))
}

/**
 * Das Kreuz des Systems (oder Alt+F4) abfangen. `f` entscheidet, ob und wann
 * das Fenster wirklich zugeht — es ruft dafür `fensterAktionen.zerstoeren`.
 */
export async function beimSchliessen(f: () => void): Promise<() => void> {
  if (!inTauri()) return () => {}
  return (await fenster()).onCloseRequested((e) => {
    e.preventDefault()
    f()
  })
}
