import { useEffect, useMemo, useState } from 'react'
import { dunklesTheme, hellesTheme, type Farbschema } from '../theme.ts'
import { STANDARDKATEGORIEN, type Kategorie } from './mailansicht.ts'

/** Ereignis, wenn sich ein gemerkter Wert in diesem Fenster ändert. */
const GEMERKT = 'babsy-mail-gemerkt'

/**
 * Merkt sich Einstellungen über einen Neustart hinweg — wie Outlook. Alle
 * Fenster des Programms teilen sich denselben Speicher, darum öffnet ein
 * Lesefenster im selben Farbschema und Zoom wie das Hauptfenster.
 */
export function useGemerkt<T>(schluessel: string, anfang: T) {
  const [wert, setWert] = useState<T>(() => {
    try {
      const roh = localStorage.getItem(`babsy-mail.${schluessel}`)
      return roh ? (JSON.parse(roh) as T) : anfang
    } catch {
      return anfang
    }
  })
  useEffect(() => {
    const k = `babsy-mail.${schluessel}`
    const roh = JSON.stringify(wert)
    if (localStorage.getItem(k) === roh) return
    localStorage.setItem(k, roh)
    window.dispatchEvent(new CustomEvent(GEMERKT, { detail: k }))
  }, [schluessel, wert])
  // Mitziehen, was ein anderer Teil dieses Fensters (eigenes Ereignis) oder
  // ein anderes Fenster (`storage`) ändert — etwa neue Signaturen oder
  // QuickSteps, während Haupt- und Verfassen-Fenster offen sind.
  useEffect(() => {
    const k = `babsy-mail.${schluessel}`
    const nachladen = (geaendert: string | null) => {
      if (geaendert !== k) return
      const roh = localStorage.getItem(k)
      if (roh === null) return
      try {
        const neu = JSON.parse(roh) as T
        setWert((alt) => (JSON.stringify(alt) === roh ? alt : neu))
      } catch {
        // Kaputter Eintrag: beim eigenen Wert bleiben.
      }
    }
    const hier = (e: Event) => nachladen((e as CustomEvent<string>).detail)
    const anderswo = (e: StorageEvent) => nachladen(e.key)
    window.addEventListener(GEMERKT, hier)
    window.addEventListener('storage', anderswo)
    return () => {
      window.removeEventListener(GEMERKT, hier)
      window.removeEventListener('storage', anderswo)
    }
  }, [schluessel])
  return [wert, setWert] as const
}

/** Das wirksame Farbschema: «System» folgt der Einstellung des Betriebssystems. */
export function useSchema(farbschema: Farbschema) {
  const systemDunkel = useMemo(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false, [])
  const schema = farbschema === 'system' ? (systemDunkel ? 'schwarz' : 'bunt') : farbschema
  const dunkel = schema === 'dunkelgrau' || schema === 'schwarz'
  return { schema, dunkel, theme: dunkel ? dunklesTheme : hellesTheme }
}

export const istMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform)

/**
 * Die eigene Kategorienliste mit Farben. Graph hält sie in den
 * Postfacheinstellungen, an die das Cockpit delegiert nicht herankommt; bis
 * dahin lebt sie hier, für alle Fenster gemeinsam.
 */
export const useKategorien = () => useGemerkt<Kategorie[]>('kategorien', STANDARDKATEGORIEN)
