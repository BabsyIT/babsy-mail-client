import { useEffect, useMemo, useState } from 'react'
import { dunklesTheme, hellesTheme, type Farbschema } from '../theme.ts'
import { STANDARDKATEGORIEN, type Kategorie } from './mailansicht.ts'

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
    localStorage.setItem(`babsy-mail.${schluessel}`, JSON.stringify(wert))
  }, [schluessel, wert])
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
