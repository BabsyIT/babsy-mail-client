import { aufruf, inTauri } from './tauri.ts'

/**
 * Desktop-Hinweise des Systems (Windows-Info-Center, macOS-Mitteilungen,
 * Linux über D-Bus). Ein Klick darauf holt das Programm nach vorn, öffnet die
 * Mail aber nicht — das Plugin meldet Klicks auf dem Desktop nicht zurück.
 */
let erlaubt: boolean | undefined

export async function desktopHinweis(titel: string, text: string) {
  if (!inTauri()) return
  const n = await import('@tauri-apps/plugin-notification')
  if (erlaubt === undefined) {
    erlaubt = await n.isPermissionGranted()
    if (!erlaubt) erlaubt = (await n.requestPermission()) === 'granted'
  }
  if (erlaubt) n.sendNotification({ title: titel, body: text })
}

let selbst: Promise<boolean> | undefined

/**
 * Sucht das Programm selbst nach Updates (Windows, Linux)? Auf dem Mac kommt
 * es aus dem App Store, der auch aktualisiert; dort fehlt das Update-Plugin.
 */
export function selbstUpdate(): Promise<boolean> {
  if (!inTauri()) return Promise.resolve(false)
  selbst ??= aufruf<boolean>('selbst_update').catch(() => false)
  return selbst
}

export interface Aktualisierung {
  version: string
  notizen?: string
  installieren: (fortschritt: (prozent: number | null) => void) => Promise<void>
}

/**
 * Sucht ein neueres Release auf GitHub. Unterschrieben muss es mit dem
 * Schlüssel sein, dessen öffentliche Hälfte in tauri.conf.json steht — sonst
 * lehnt das Plugin es ab. `null`: aktuell, im Browser, oder nicht erreichbar.
 */
export async function sucheAktualisierung(): Promise<Aktualisierung | null> {
  if (!inTauri() || !(await selbstUpdate())) return null
  const { check } = await import('@tauri-apps/plugin-updater')
  const u = await check()
  if (!u) return null
  return {
    version: u.version,
    notizen: u.body,
    installieren: async (fortschritt) => {
      let gesamt = 0
      let geladen = 0
      await u.downloadAndInstall((e) => {
        if (e.event === 'Started') gesamt = e.data.contentLength ?? 0
        if (e.event === 'Progress') {
          geladen += e.data.chunkLength
          fortschritt(gesamt ? Math.round((geladen / gesamt) * 100) : null)
        }
      })
      // Unter Windows beendet der Installer das Programm selbst; sonst neu starten.
      const { relaunch } = await import('@tauri-apps/plugin-process')
      await relaunch()
    },
  }
}
