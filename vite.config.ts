import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Tauri erwartet einen festen Port und will die Fehlermeldungen von Rust
// selbst sehen — darum kein Wechsel auf einen freien Port und kein Leeren
// der Konsole.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: {
    target: 'es2022',
    sourcemap: true,
    // Ein Desktop-Programm lädt sein Paket von der Platte, nicht übers Netz —
    // die Grössenwarnung für Webseiten (500 kB) sagt hier nichts aus.
    chunkSizeWarningLimit: 2500,
  },
})
