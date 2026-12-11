/**
 * Brücke zu den Rust-Befehlen. Im Browser (`npm run dev`) gibt es kein
 * Tauri — dort läuft das Modell mit Beispieldaten und ruft nichts hiervon auf.
 */
export const inTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

export async function aufruf<T>(befehl: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(befehl, args)
}

export type Server = 'test' | 'prod'

export const SERVER: Record<Server, { name: string; host: string }> = {
  test: { name: 'Testsystem', host: 'cockpit.test.babsy.ch' },
  prod: { name: 'Produktiv', host: 'cockpit.babsy.ch' },
}

export interface SitzungInfo {
  server: Server
  email: string
}

/** Windows zeigt die Anmeldung im eigenen Fenster; die anderen im Browser. */
export const anmeldungImFenster = typeof navigator !== 'undefined' && /Win/.test(navigator.platform)

export const sitzung = {
  laden: () => aufruf<SitzungInfo | null>('sitzung'),
  anmelden: (server: Server, weg: 'fenster' | 'browser') => aufruf<SitzungInfo>('anmelden', { server, weg }),
  abbrechen: () => aufruf<void>('anmeldung_abbrechen'),
  abmelden: () => aufruf<void>('abmelden'),
}
