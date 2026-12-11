/**
 * Wie viele Gruppen des Menübands von rechts her zuklappen müssen, damit der
 * Rest in `verfuegbar` Pixel passt. `breiten` sind die Breiten der offenen
 * Gruppen in ihrer Reihenfolge.
 *
 * Im klassischen Menüband wird jede Gruppe zu einer eigenen Schaltfläche
 * (`zuBreite` je Gruppe); im vereinfachten landen alle zusammen hinter einem
 * einzigen «⋯» (`gemeinsam`).
 */
export function zuzuklappen(breiten: number[], verfuegbar: number, zuBreite: number, gemeinsam: boolean): number {
  const n = breiten.length
  for (let k = 0; k <= n; k++) {
    const offen = breiten.slice(0, n - k).reduce((a, b) => a + b, 0)
    const zu = k === 0 ? 0 : gemeinsam ? zuBreite : k * zuBreite
    if (offen + zu <= verfuegbar) return k
  }
  return n
}
