import { Delete20Regular, Save20Regular } from '@fluentui/react-icons'
import { useState } from 'react'
import type { Anschrift, KontaktEingabe } from '../../data/types.ts'
import { anzeigenameVorschlag, kontaktFehler } from '../../lib/personen.ts'
import { Fenster } from '../Fenster.tsx'
import type { OffenerKontakt } from './usePersonen.ts'

/**
 * Kontakt bearbeiten — die Felder des Outlook-Kontaktformulars, die Graph
 * kennt. «Anzeigen als» folgt dem Namen, bis jemand es selbst ändert.
 */
export function KontaktFenster({
  offen,
  onSpeichern,
  onLoeschen,
  onSchliessen,
}: {
  offen: OffenerKontakt
  onSpeichern: (o: OffenerKontakt, e: KontaktEingabe) => Promise<boolean>
  onLoeschen: () => void
  onSchliessen: () => void
}) {
  const [e, setE] = useState<KontaktEingabe>(offen.eingabe)
  const [eigenerName, setEigenerName] = useState(!!offen.kontakt && offen.eingabe.anzeigename !== anzeigenameVorschlag(offen.eingabe))
  const [meldung, setMeldung] = useState<string | null>(null)
  const [speichert, setSpeichert] = useState(false)

  const setze = <K extends keyof KontaktEingabe>(k: K, v: KontaktEingabe[K]) =>
    setE((x) => {
      const neu = { ...x, [k]: v }
      if (!eigenerName && (k === 'vorname' || k === 'nachname' || k === 'firma')) neu.anzeigename = anzeigenameVorschlag(neu)
      return neu
    })
  const mail = (i: number, adresse: string) => {
    const emails = [0, 1, 2].map((j) => ({ name: e.emails[j]?.name ?? '', adresse: j === i ? adresse : (e.emails[j]?.adresse ?? '') }))
    setE((x) => ({ ...x, emails: emails.filter((m) => m.adresse.trim()) }))
  }
  const adresse = (k: 'adresseGeschaeftlich' | 'adressePrivat', feld: keyof Anschrift, v: string) =>
    setE((x) => ({ ...x, [k]: { ...x[k], [feld]: v } }))

  const speichern = async () => {
    const f = kontaktFehler(e)
    if (f) return setMeldung(f)
    setSpeichert(true)
    const ok = await onSpeichern(offen, { ...e, anzeigename: e.anzeigename.trim() || anzeigenameVorschlag(e) })
    if (!ok) setSpeichert(false)
  }

  const titel = `${e.anzeigename || 'Unbenannt'} – Kontakt`
  const feld = (label: string, k: 'vorname' | 'nachname' | 'firma' | 'abteilung' | 'position' | 'telefonGeschaeftlich' | 'telefonMobil' | 'telefonPrivat') => (
    <label className="tf-zeile">
      <span>{label}</span>
      <input value={e[k]} onChange={(ev) => setze(k, ev.target.value)} />
    </label>
  )
  const adressfelder = (titel: string, k: 'adresseGeschaeftlich' | 'adressePrivat') => (
    <fieldset className="kf-adresse">
      <legend>{titel}</legend>
      <input aria-label={`${titel}: Strasse`} placeholder="Strasse" value={e[k].strasse} onChange={(ev) => adresse(k, 'strasse', ev.target.value)} />
      <div className="kf-ort">
        <input aria-label={`${titel}: PLZ`} placeholder="PLZ" value={e[k].plz} onChange={(ev) => adresse(k, 'plz', ev.target.value)} />
        <input aria-label={`${titel}: Ort`} placeholder="Ort" value={e[k].ort} onChange={(ev) => adresse(k, 'ort', ev.target.value)} />
      </div>
      <input aria-label={`${titel}: Land`} placeholder="Land/Region" value={e[k].land} onChange={(ev) => adresse(k, 'land', ev.target.value)} />
    </fieldset>
  )

  return (
    <Fenster titel={titel} onSchliessen={onSchliessen} breite={760} hoehe={620}>
      <div
        className="terminfenster kontakt-fenster"
        onKeyDown={(ev) => {
          if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') {
            ev.preventDefault()
            void speichern()
          }
        }}
      >
        <div className="tf-band" role="toolbar">
          <button type="button" className="tf-haupt" onClick={speichern} disabled={speichert}>
            <Save20Regular /> Speichern & schliessen
          </button>
          {offen.kontakt && (
            <>
              <span className="tf-trenner" />
              <button type="button" onClick={onLoeschen}>
                <Delete20Regular /> Löschen
              </button>
            </>
          )}
        </div>
        {meldung && (
          <div className="tf-fehler" role="alert">
            {meldung}
          </div>
        )}
        <div className="kf-formular">
          <div className="kf-spalte">
            {feld('Vorname', 'vorname')}
            {feld('Nachname', 'nachname')}
            {feld('Firma', 'firma')}
            {feld('Abteilung', 'abteilung')}
            {feld('Position', 'position')}
            <label className="tf-zeile">
              <span>Anzeigen als</span>
              <input
                value={e.anzeigename}
                onChange={(ev) => {
                  setEigenerName(true)
                  setE((x) => ({ ...x, anzeigename: ev.target.value }))
                }}
              />
            </label>
            {[0, 1, 2].map((i) => (
              <label key={i} className="tf-zeile">
                <span>E-Mail {i + 1}</span>
                <input type="email" value={e.emails[i]?.adresse ?? ''} onChange={(ev) => mail(i, ev.target.value)} />
              </label>
            ))}
            {feld('Geschäftlich', 'telefonGeschaeftlich')}
            {feld('Mobil', 'telefonMobil')}
            {feld('Privat', 'telefonPrivat')}
            <label className="tf-zeile">
              <span>Geburtstag</span>
              <input type="date" value={e.geburtstag ?? ''} onChange={(ev) => setE((x) => ({ ...x, geburtstag: ev.target.value || null }))} />
            </label>
          </div>
          <div className="kf-spalte">
            {adressfelder('Geschäftsadresse', 'adresseGeschaeftlich')}
            {adressfelder('Privatadresse', 'adressePrivat')}
            <label className="kf-notizen">
              <span>Notizen</span>
              <textarea value={e.notizen} onChange={(ev) => setE((x) => ({ ...x, notizen: ev.target.value }))} />
            </label>
          </div>
        </div>
      </div>
    </Fenster>
  )
}
