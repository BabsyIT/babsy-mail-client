import type { PostausgangEintrag } from '../lib/offline.ts'
import { aufruf, inTauri } from '../lib/tauri.ts'

/**
 * Der Postausgang. Im Desktopprogramm verschlüsselt in Rust (siehe
 * `src-tauri/src/ablage.rs`), für alle Fenster gemeinsam; im Modell (Browser)
 * im localStorage.
 */
const SCHLUESSEL = 'babsy-mail.postausgang'

const lokal = {
  liste: (): PostausgangEintrag[] => JSON.parse(localStorage.getItem(SCHLUESSEL) ?? '[]'),
  setzen: (l: PostausgangEintrag[]) => localStorage.setItem(SCHLUESSEL, JSON.stringify(l)),
}

export const postausgang = {
  async liste(): Promise<PostausgangEintrag[]> {
    return inTauri() ? aufruf<PostausgangEintrag[]>('postausgang') : lokal.liste()
  },
  async ablegen(eintrag: PostausgangEintrag) {
    if (inTauri()) return aufruf<void>('postausgang_ablegen', { eintrag })
    lokal.setzen([...lokal.liste().filter((e) => e.id !== eintrag.id), eintrag])
  },
  async entfernen(id: string) {
    if (inTauri()) return aufruf<void>('postausgang_entfernen', { id })
    lokal.setzen(lokal.liste().filter((e) => e.id !== id))
  },
}
