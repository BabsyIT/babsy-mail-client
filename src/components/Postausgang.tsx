import { postausgangZeile, type PostausgangEintrag } from '../lib/offline.ts'
import { Fenster } from './Fenster.tsx'

/**
 * Was ohne Verbindung gesendet wurde und noch wartet. Wie der Ordner
 * «Postausgang» in Outlook: Es geht von selbst raus, sobald das Cockpit
 * antwortet; F9 versucht es sofort.
 */
export function Postausgang({
  liste,
  offline,
  onSenden,
  onLoeschen,
  onSchliessen,
}: {
  liste: PostausgangEintrag[]
  offline: boolean
  onSenden: () => void
  onLoeschen: (id: string) => void
  onSchliessen: () => void
}) {
  return (
    <Fenster titel={`Postausgang (${liste.length})`} onSchliessen={onSchliessen} breite={640} hoehe={380}>
      <div className="postausgang">
        <p>
          {offline
            ? 'Keine Verbindung zum Cockpit. Diese Nachrichten gehen raus, sobald es wieder antwortet.'
            : 'Diese Nachrichten warten noch. «Alle senden» versucht es sofort.'}
        </p>
        {liste.length === 0 ? (
          <p className="pa-leer">Der Postausgang ist leer.</p>
        ) : (
          <table className="pa-liste">
            <thead>
              <tr>
                <th>Von</th>
                <th>An und Betreff</th>
                <th>Gesendet um</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {liste.map((e) => (
                <tr key={e.id}>
                  <td>{e.mailbox}</td>
                  <td>
                    {postausgangZeile(e)}
                    {e.fehler && <div className="pa-fehler">{e.fehler}</div>}
                  </td>
                  <td>{new Date(e.zeit).toLocaleString('de-CH', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                  <td>
                    <button type="button" onClick={() => onLoeschen(e.id)}>
                      Löschen
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="pa-knoepfe">
          <button type="button" disabled={!liste.length} onClick={onSenden}>
            Alle senden (F9)
          </button>
          <button type="button" onClick={onSchliessen}>
            Schliessen
          </button>
        </div>
      </div>
    </Fenster>
  )
}
