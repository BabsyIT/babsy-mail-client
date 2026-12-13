import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import type { EntwurfArt } from './data/quelle.ts'
import { fensterParameter } from './lib/fenster.ts'
import { DruckFenster, LeseFenster, VerfassenFenster } from './Nebenfenster.tsx'
import './app.css'

// Alle Fenster laden dieselbe Seite; die Adresse sagt, welches es ist.
const { art, werte } = fensterParameter()
const p = (k: string) => werte.get(k) ?? ''

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {art === 'lesen' ? (
      <LeseFenster mailbox={p('mailbox')} id={p('id')} />
    ) : art === 'drucken' ? (
      <DruckFenster mailbox={p('mailbox')} id={p('id')} bilder={p('bilder') === '1'} />
    ) : art === 'verfassen' ? (
      <VerfassenFenster mailbox={p('mailbox')} id={p('id')} art={(p('art') || 'new') as EntwurfArt} bezugId={p('bezugId') || undefined} />
    ) : (
      <App />
    )}
  </StrictMode>,
)
