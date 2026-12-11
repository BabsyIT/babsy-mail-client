/**
 * Fensteraktionen für die eigene Titelleiste. Im Browser (Modell, `npm run dev`)
 * gibt es kein Tauri — dann tun die Knöpfe nichts, statt einen Fehler zu werfen.
 */
const inTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

async function fenster() {
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  return getCurrentWindow()
}

export const fensterAktionen = {
  minimieren: async () => inTauri() && (await fenster()).minimize(),
  maximieren: async () => inTauri() && (await fenster()).toggleMaximize(),
  schliessen: async () => inTauri() && (await fenster()).close(),
}
