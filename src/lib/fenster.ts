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

export type Fensterart = 'lesen' | 'verfassen' | 'drucken'

/**
 * Öffnet ein eigenes Systemfenster; die Parameter landen in dessen Adresse.
 * Im Modell (Browser) gibt es nur das Druckfenster, als Browserfenster.
 */
export const oeffneFenster = async (art: Fensterart, parameter: Record<string, string>) => {
  if (inTauri()) return aufruf<void>('fenster_oeffnen', { art, parameter })
  if (art === 'drucken') window.open(`?${new URLSearchParams({ fenster: art, ...parameter })}`, '_blank', 'width=820,height=900')
}

/** Druckt das eigene Fenster mit dem Druckdialog des Systems. */
export const druckeFenster = () => (inTauri() ? aufruf<void>('drucken') : Promise.resolve(window.print()))

/** Liest die Parameter, mit denen dieses Fenster geöffnet wurde. */
export function fensterParameter(): { art: Fensterart | null; werte: URLSearchParams } {
  const werte = new URLSearchParams(window.location.search)
  const art = werte.get('fenster')
  return { art: art === 'lesen' || art === 'verfassen' || art === 'drucken' ? art : null, werte }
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
