import { createDarkTheme, createLightTheme, type BrandVariants, type Theme } from '@fluentui/react-components'

/**
 * Babsy-Farben als Fluent-Markenrampe. Quelle: Babsy Guidelines V2 | 2026,
 * `BabsyIT/design/css/babsy.css` (Mint #009fad, Hellmint #89cdd3,
 * Purpur #a71a80).
 *
 * Stufe 80 ist bei Fluent die Hauptfarbe — Schaltflächen mit weisser
 * Schrift. Dort steht Mint-600 (#00808b) statt Mint-500: Weiss auf #009fad
 * erreicht nur ein Kontrastverhältnis von etwa 3,2:1, zu wenig für Text
 * (WCAG AA verlangt 4,5:1). #00808b ist in der Rampe des Designsystems
 * enthalten und schafft es. Mint-500 bleibt für Linien, Markierungen und
 * Symbole, wo kein Text darauf steht.
 */
const babsyMint: BrandVariants = {
  10: '#001a1d',
  20: '#00282c',
  30: '#00353a',
  40: '#004047',
  50: '#004e56',
  60: '#006069',
  70: '#00707a',
  80: '#00808b',
  90: '#008f9c',
  100: '#009fad',
  110: '#33b5c0',
  120: '#66cbd2',
  130: '#89cdd3',
  140: '#99dde1',
  150: '#cceef0',
  160: '#e6f6f7',
}

export const PURPUR = '#a71a80'
export const PURPUR_HELL = '#cb76b3'

/** Calibri ist die Hausschrift; Carlito ist ihr metrisch gleicher Ersatz unter Linux. */
const SCHRIFT = '"Calibri", "Carlito", "Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", sans-serif'

function mitSchrift(t: Theme): Theme {
  return { ...t, fontFamilyBase: SCHRIFT }
}

export const hellesTheme: Theme = mitSchrift(createLightTheme(babsyMint))

export const dunklesTheme: Theme = mitSchrift({
  ...createDarkTheme(babsyMint),
  // Im Dunkeln wirkt die helle Rampe — wie bei Office, wo das Akzentblau im
  // schwarzen Design aufhellt statt abdunkelt.
  colorBrandForeground1: babsyMint[120],
  colorBrandForeground2: babsyMint[130],
})

export type Farbschema = 'bunt' | 'weiss' | 'dunkelgrau' | 'schwarz' | 'system'
