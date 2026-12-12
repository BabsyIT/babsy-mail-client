/**
 * Brücke zu den Rust-Befehlen. Im Browser (`npm run dev`) gibt es kein
 * Tauri — dort läuft das Modell mit Beispieldaten und ruft nichts hiervon auf.
 */
export const inTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

export async function aufruf<T>(befehl: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(befehl, args)
}

/** Nur das produktive Cockpit — siehe `src-tauri/src/sitzung.rs`. */
export type Server = 'prod'

export const SERVER: Record<Server, { name: string; host: string }> = {
  prod: { name: 'Produktiv', host: 'cockpit.babsy.ch' },
}

export interface SitzungInfo {
  server: Server
  email: string
}

/**
 * Passkeys gehen im Anmeldefenster nur unter Windows (WebView2 mit Windows
 * Hello). Unter macOS und Linux braucht es dafür den Browser.
 */
export const passkeyImFenster = typeof navigator !== 'undefined' && /Win/.test(navigator.platform)

export const sitzung = {
  laden: () => aufruf<SitzungInfo | null>('sitzung'),
  anmelden: (server: Server, weg: 'fenster' | 'browser') => aufruf<SitzungInfo>('anmelden', { server, weg }),
  abbrechen: () => aufruf<void>('anmeldung_abbrechen'),
  /** Wirft `postausgang:<Anzahl>`, solange ungesendete Mails liegen und `trotzdem` fehlt. */
  abmelden: (trotzdem = false) => aufruf<void>('abmelden', { trotzdem }),
}
