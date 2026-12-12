import { CalendarLtr16Regular, Checkmark16Regular, Dismiss16Regular, Question16Regular } from '@fluentui/react-icons'
import type { Einladung, Einladungsantwort } from '../../data/types.ts'
import { ANTWORTEN, zeitspanne } from '../../lib/kalender.ts'

/**
 * Über dem Text einer Besprechungsanfrage: Zeit, Ort und die Knöpfe
 * Zusagen, Mit Vorbehalt, Ablehnen — wie im Lesebereich von Outlook.
 * Bei einer Absage: «Aus Kalender entfernen».
 */
export function Einladungsleiste({
  einladung,
  onAntworten,
  onEntfernen,
  onKalender,
}: {
  einladung: Einladung
  onAntworten: (a: Einladungsantwort) => void
  onEntfernen: () => void
  onKalender: () => void
}) {
  const t = einladung.termin
  if (einladung.art === 'meetingCancelled') {
    return (
      <div className="einladung einladung-abgesagt" role="region" aria-label="Besprechung">
        <span>Die Besprechung wurde abgesagt.</span>
        {t && (
          <button type="button" onClick={onEntfernen}>
            <Dismiss16Regular /> Aus Kalender entfernen
          </button>
        )}
      </div>
    )
  }
  if (einladung.art !== 'meetingRequest') {
    return t ? (
      <div className="einladung" role="region" aria-label="Besprechung">
        <CalendarLtr16Regular /> <span>{zeitspanne(t)}</span>
        {t.ort && <span>· {t.ort}</span>}
      </div>
    ) : null
  }
  if (!t) {
    return (
      <div className="einladung" role="region" aria-label="Besprechung">
        <span>Besprechungsanfrage — der Termin ist im Kalender nicht zu finden. Antworten Sie im Kalender.</span>
        <button type="button" onClick={onKalender}>
          <CalendarLtr16Regular /> Kalender
        </button>
      </div>
    )
  }
  const beantwortet = t.meineAntwort !== 'none' && t.meineAntwort !== 'notResponded'
  return (
    <div className="einladung" role="region" aria-label="Besprechungsanfrage">
      <div className="einladung-zeit">
        <CalendarLtr16Regular />
        <span>
          {zeitspanne(t)}
          {t.ort && ` · ${t.ort}`}
        </span>
        {beantwortet && <em>{ANTWORTEN[t.meineAntwort]}</em>}
      </div>
      <div className="einladung-knoepfe">
        <button type="button" onClick={() => onAntworten('accept')} aria-pressed={t.meineAntwort === 'accepted'}>
          <Checkmark16Regular /> Zusagen
        </button>
        <button type="button" onClick={() => onAntworten('tentativelyAccept')} aria-pressed={t.meineAntwort === 'tentativelyAccepted'}>
          <Question16Regular /> Mit Vorbehalt
        </button>
        <button type="button" onClick={() => onAntworten('decline')}>
          <Dismiss16Regular /> Ablehnen
        </button>
        <button type="button" onClick={onKalender}>
          <CalendarLtr16Regular /> Kalender
        </button>
      </div>
    </div>
  )
}
