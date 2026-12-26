import { Avatar } from '@fluentui/react-components'
import {
  Building16Regular,
  CalendarAdd20Regular,
  Call16Regular,
  ChevronDown12Regular,
  ChevronRight12Regular,
  Edit20Regular,
  Location16Regular,
  Mail16Regular,
  Mail20Regular,
  PersonAdd20Regular,
  Phone16Regular,
  Gift16Regular,
  Search16Regular,
} from '@fluentui/react-icons'
import { useState } from 'react'
import type { Anschrift, Kontakt, Mailbox, Verzeichnisart, Verzeichnisperson } from '../../data/types.ts'
import { ausWandzeit, datumLang } from '../../lib/kalender.ts'
import { nachBuchstaben, VERZEICHNISARTEN } from '../../lib/personen.ts'
import { VERZEICHNIS_MINDESTSUCHE } from '../../lib/verzeichnis.ts'
import { eintragId, eintragName, type Personeneintrag, type PersonenZustand } from './usePersonen.ts'

interface Props {
  p: PersonenZustand
  postfaecher: Mailbox[]
  ordnerbereichZu: boolean
  onMail: (adresse: string) => void
  onBesprechung: (adresse: string, name: string) => void
}

/**
 * Personen wie im klassischen Outlook: Ordner links, Liste mit Registern in
 * der Mitte, Visitenkarte rechts.
 */
export function Personenansicht({ p, postfaecher, ordnerbereichZu, onMail, onBesprechung }: Props) {
  const gruppen = nachBuchstaben(p.eintraege, eintragName)
  const e = p.gewaehlterEintrag
  return (
    <div className={`personen ${ordnerbereichZu ? 'ohne-ordner' : ''}`}>
      {!ordnerbereichZu && <Personenordner p={p} postfaecher={postfaecher} />}
      <section className="pers-liste" aria-busy={p.laedt}>
        <div className="pers-suche">
          <Search16Regular />
          <input
            value={p.suche}
            onChange={(ev) => p.setSuche(ev.target.value)}
            placeholder={p.auswahl?.art === 'verzeichnis' ? 'Babsy-Verzeichnis durchsuchen' : 'Kontakte durchsuchen'}
            aria-label="Personen durchsuchen"
          />
        </div>
        <h2 className="pers-titel">{p.ordnerName}</h2>
        {p.fehler && (
          <div className="infoleiste kal-fehler" role="status">
            <strong>Kontakte nicht verfügbar</strong>
            <span>{p.fehler}</span>
            <button type="button" onClick={p.neuLaden}>
              Erneut versuchen
            </button>
          </div>
        )}
        <div className="pers-eintraege" role="listbox" aria-label="Personen">
          {gruppen.map((g) => (
            <div key={g.titel} role="group" aria-label={g.titel}>
              <div className="pers-buchstabe">{g.titel}</div>
              {g.eintraege.map((x) => (
                <Listeneintrag key={eintragId(x)} e={x} gewaehlt={p.gewaehlt === eintragId(x)} p={p} />
              ))}
            </div>
          ))}
          {p.sucheNoetig ? (
            <p className="pers-leer">Zum Anzeigen suchen — mindestens {VERZEICHNIS_MINDESTSUCHE} Zeichen.</p>
          ) : (
            !p.laedt &&
            !p.fehler &&
            !gruppen.length && <p className="pers-leer">{p.suche ? 'Keine Treffer.' : 'In diesem Ordner sind keine Kontakte.'}</p>
          )}
          {p.mehrTreffer && (
            <p className="pers-leer" role="status">
              Mehr Treffer – Suche verfeinern.
            </p>
          )}
        </div>
      </section>
      <section className="pers-karte">
        {e ? (
          e.art === 'kontakt' ? (
            <Visitenkarte
              k={e.kontakt}
              onMail={onMail}
              onBesprechung={onBesprechung}
              onBearbeiten={() => p.bearbeiten(e.kontakt)}
            />
          ) : (
            <Verzeichniskarte person={e.person} onMail={onMail} onBesprechung={onBesprechung} onUebernehmen={() => p.inKontakte(e.person)} />
          )
        ) : (
          <p className="pers-leer">Wählen Sie eine Person aus, um die Details zu sehen.</p>
        )}
      </section>
    </div>
  )
}

function Listeneintrag({ e, gewaehlt, p }: { e: Personeneintrag; gewaehlt: boolean; p: PersonenZustand }) {
  const name = e.art === 'kontakt' ? e.kontakt.anzeigename : e.person.name
  const zusatz =
    e.art === 'kontakt'
      ? e.kontakt.firma || e.kontakt.position || e.kontakt.emails[0]?.adresse || e.kontakt.telefonMobil
      : e.person.funktion || e.person.arten.map((a) => VERZEICHNISARTEN[a]).join(', ')
  return (
    <div
      role="option"
      aria-selected={gewaehlt}
      tabIndex={gewaehlt ? 0 : -1}
      className={`pers-eintrag ${gewaehlt ? 'gewaehlt' : ''}`}
      data-person={eintragId(e)}
      onClick={() => p.setGewaehlt(eintragId(e))}
      onDoubleClick={() => e.art === 'kontakt' && p.bearbeiten(e.kontakt)}
    >
      <Avatar name={name} size={32} color="colorful" />
      <span className="pers-name">
        <span>{name}</span>
        {zusatz && <small>{zusatz}</small>}
      </span>
    </div>
  )
}

function Personenordner({ p, postfaecher }: { p: PersonenZustand; postfaecher: Mailbox[] }) {
  const [zu, setZu] = useState<string[]>([])
  const klappen = (s: string) => setZu((z) => (z.includes(s) ? z.filter((x) => x !== s) : [...z, s]))
  const a = p.auswahl
  const sortiert = [...postfaecher].sort((x, y) => Number(y.eigenes) - Number(x.eigenes))
  return (
    <aside className="kal-seite pers-ordner" aria-label="Kontaktordner">
      <div className="kl-titel">Meine Kontakte</div>
      {sortiert.map((b) => {
        const l = p.ordnerJe[b.address]
        const offen = !zu.includes(b.address)
        return (
          <div key={b.address}>
            <button type="button" className="po-postfach" onClick={() => klappen(b.address)} aria-expanded={offen}>
              {offen ? <ChevronDown12Regular /> : <ChevronRight12Regular />}
              <span>{b.eigenes ? b.address : b.name}</span>
            </button>
            {offen &&
              (typeof l === 'string' ? (
                <div className="po-fehler" title={l}>
                  Nicht verfügbar
                </div>
              ) : (
                (l ?? []).map((o) => {
                  const aktiv = a?.art === 'kontakte' && a.mailbox === b.address && a.ordnerId === o.id
                  return (
                    <button
                      key={o.id || 'standard'}
                      type="button"
                      className={`po-ordner ${aktiv ? 'aktiv' : ''}`}
                      aria-current={aktiv || undefined}
                      onClick={() => p.waehle({ art: 'kontakte', mailbox: b.address, ordnerId: o.id })}
                    >
                      {o.name}
                    </button>
                  )
                })
              ))}
          </div>
        )
      })}
      {p.verzeichnis?.erlaubt && (
        <>
          <div className="kl-titel">Babsy-Verzeichnis</div>
          {(['alle', 'staff', 'babysitter', 'parent', 'contact'] as (Verzeichnisart | 'alle')[])
            // Eltern und Babysitter nur mit ausdrücklichem Recht im Cockpit.
            .filter((f) => p.familienOrdner || (f !== 'babysitter' && f !== 'parent'))
            .map((f) => {
              const aktiv = a?.art === 'verzeichnis' && a.filter === f
              // Gezählt wird nur, was vorgeladen ist: Mitarbeitende und weitere
              // Kontakte. Wie viele Eltern und Babysitter es gibt, weiss das
              // Programm nicht, und «Alle» wäre ohne sie eine falsche Zahl.
              const anzahl =
                f === 'staff' || f === 'contact' ? (p.verzeichnis?.personen ?? []).filter((x) => x.arten.includes(f)).length : null
              return (
                <button
                  key={f}
                  type="button"
                  className={`po-ordner ${aktiv ? 'aktiv' : ''}`}
                  aria-current={aktiv || undefined}
                  onClick={() => p.waehle({ art: 'verzeichnis', filter: f })}
                >
                  {f === 'alle' ? 'Alle Personen' : VERZEICHNISARTEN[f]}
                  {anzahl !== null && <span className="po-zahl">{anzahl}</span>}
                </button>
              )
            })}
        </>
      )}
    </aside>
  )
}

function adresszeile(a: Anschrift): string {
  return [a.strasse, [a.plz, a.ort].filter(Boolean).join(' '), a.land].filter(Boolean).join(', ')
}

function Zeile({ icon, label, children }: { icon: React.ReactElement; label: string; children: React.ReactNode }) {
  return (
    <div className="vk-zeile">
      {icon}
      <span className="vk-label">{label}</span>
      <span className="vk-wert">{children}</span>
    </div>
  )
}

/** Nur Text zum Markieren: Das Programm öffnet ausser http, https und mailto nichts nach aussen. */
function Telefon({ nr }: { nr: string }) {
  return <span className="vk-telefon">{nr}</span>
}

function Kopf({
  name,
  unterzeile,
  adresse,
  onMail,
  onBesprechung,
  mehr,
}: {
  name: string
  unterzeile: string
  adresse: string | undefined
  onMail: (a: string) => void
  onBesprechung: (a: string, n: string) => void
  mehr: React.ReactNode
}) {
  return (
    <header className="vk-kopf">
      <Avatar name={name} size={72} color="colorful" />
      <div>
        <h2>{name}</h2>
        {unterzeile && <p>{unterzeile}</p>}
        <div className="vk-aktionen">
          <button type="button" disabled={!adresse} onClick={() => adresse && onMail(adresse)}>
            <Mail20Regular /> E-Mail
          </button>
          <button type="button" disabled={!adresse} onClick={() => adresse && onBesprechung(adresse, name)}>
            <CalendarAdd20Regular /> Besprechung
          </button>
          {mehr}
        </div>
      </div>
    </header>
  )
}

function Visitenkarte({
  k,
  onMail,
  onBesprechung,
  onBearbeiten,
}: {
  k: Kontakt
  onMail: (a: string) => void
  onBesprechung: (a: string, n: string) => void
  onBearbeiten: () => void
}) {
  const geschaeftlich = adresszeile(k.adresseGeschaeftlich)
  const privat = adresszeile(k.adressePrivat)
  return (
    <div className="visitenkarte">
      <Kopf
        name={k.anzeigename}
        unterzeile={[k.position, k.abteilung, k.firma].filter(Boolean).join(' · ')}
        adresse={k.emails[0]?.adresse}
        onMail={onMail}
        onBesprechung={onBesprechung}
        mehr={
          <button type="button" onClick={onBearbeiten}>
            <Edit20Regular /> Bearbeiten
          </button>
        }
      />
      <div className="vk-abschnitt">
        <h3>Kontaktinformationen</h3>
        {k.emails.map((m, i) => (
          <Zeile key={m.adresse} icon={<Mail16Regular />} label={k.emails.length > 1 ? `E-Mail ${i + 1}` : 'E-Mail'}>
            <button type="button" className="vk-link" onClick={() => onMail(m.adresse)}>
              {m.adresse}
            </button>
          </Zeile>
        ))}
        {k.telefonGeschaeftlich && (
          <Zeile icon={<Call16Regular />} label="Geschäftlich">
            <Telefon nr={k.telefonGeschaeftlich} />
          </Zeile>
        )}
        {k.telefonMobil && (
          <Zeile icon={<Phone16Regular />} label="Mobil">
            <Telefon nr={k.telefonMobil} />
          </Zeile>
        )}
        {k.telefonPrivat && (
          <Zeile icon={<Call16Regular />} label="Privat">
            <Telefon nr={k.telefonPrivat} />
          </Zeile>
        )}
        {!k.emails.length && !k.telefonGeschaeftlich && !k.telefonMobil && !k.telefonPrivat && <p className="vk-leer">Keine Angaben.</p>}
      </div>
      {(geschaeftlich || privat || k.geburtstag) && (
        <div className="vk-abschnitt">
          <h3>Weitere Angaben</h3>
          {geschaeftlich && (
            <Zeile icon={<Building16Regular />} label="Geschäftlich">
              {geschaeftlich}
            </Zeile>
          )}
          {privat && (
            <Zeile icon={<Location16Regular />} label="Privat">
              {privat}
            </Zeile>
          )}
          {k.geburtstag && (
            <Zeile icon={<Gift16Regular />} label="Geburtstag">
              {datumLang(ausWandzeit(k.geburtstag))}
            </Zeile>
          )}
        </div>
      )}
      {k.notizen && (
        <div className="vk-abschnitt">
          <h3>Notizen</h3>
          <p className="vk-notizen">{k.notizen}</p>
        </div>
      )}
    </div>
  )
}

function Verzeichniskarte({
  person,
  onMail,
  onBesprechung,
  onUebernehmen,
}: {
  person: Verzeichnisperson
  onMail: (a: string) => void
  onBesprechung: (a: string, n: string) => void
  onUebernehmen: () => void
}) {
  return (
    <div className="visitenkarte">
      <Kopf
        name={person.name}
        unterzeile={[person.funktion, person.abteilung].filter(Boolean).join(' · ') || person.arten.map((a) => VERZEICHNISARTEN[a]).join(', ')}
        adresse={person.email || undefined}
        onMail={onMail}
        onBesprechung={onBesprechung}
        mehr={
          <button type="button" onClick={onUebernehmen}>
            <PersonAdd20Regular /> Zu Kontakten hinzufügen
          </button>
        }
      />
      <div className="vk-abschnitt">
        <h3>Kontaktinformationen</h3>
        {person.email && (
          <Zeile icon={<Mail16Regular />} label="E-Mail">
            <button type="button" className="vk-link" onClick={() => onMail(person.email)}>
              {person.email}
            </button>
          </Zeile>
        )}
        {person.telefon && (
          <Zeile icon={<Call16Regular />} label="Telefon">
            <Telefon nr={person.telefon} />
          </Zeile>
        )}
        {person.mobil && (
          <Zeile icon={<Phone16Regular />} label="Mobil">
            <Telefon nr={person.mobil} />
          </Zeile>
        )}
        <Zeile icon={<Building16Regular />} label="Im Cockpit">
          {person.arten.map((a) => VERZEICHNISARTEN[a]).join(', ')}
        </Zeile>
      </div>
      <p className="vk-hinweis">Aus dem Kontaktverzeichnis des Cockpits. Ändern lässt es sich nur dort.</p>
    </div>
  )
}
