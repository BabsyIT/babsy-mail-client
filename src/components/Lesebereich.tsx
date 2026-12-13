import { Avatar, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, Tooltip } from '@fluentui/react-components'
import {
  ArrowForward20Regular,
  ArrowReply20Regular,
  ArrowReplyAll20Regular,
  ChevronDown12Regular,
  Delete20Regular,
  ImageOff20Regular,
  Document20Regular,
  DocumentPdf20Regular,
  Important16Filled,
  MailRead20Regular,
} from '@fluentui/react-icons'
import type { ReactNode } from 'react'
import type { Anlage, MessageDetail } from '../data/types.ts'
import { groesse, langzeit } from '../lib/darstellung.ts'
import { useKategorien } from '../lib/einstellungen.ts'
import { kategorieFarbe, mailCsp, type Kategorie } from '../lib/mailansicht.ts'

interface Props {
  nachricht: MessageDetail | null
  laedt: boolean
  dunkel: boolean
  /** Prozent, aus dem Regler in der Statusleiste. Wirkt wie in Outlook nur auf den Mailtext. */
  zoom: number
  onAntworten: () => void
  onAllenAntworten: () => void
  onWeiterleiten: () => void
  onLoeschen: () => void
  /** Öffnen mit dem zuständigen Programm oder «Speichern unter». */
  onAnlage: (a: Anlage, speichern: boolean) => void
  /** Blockierte Bilder dieser Nachricht nachladen. */
  onBilderLaden?: () => void
  /** Die Person hat «Bilder herunterladen» gewählt: Bilder über https erlaubt. */
  bilderErlaubt?: boolean
  /** Im eigenen Fenster ohne Rahmen um den Kopf. */
  imFenster?: boolean
  /** Kategorien mit Farben aus dem Postfach; fehlt im eigenen Fenster, dann die eigene Liste. */
  kategorien?: Kategorie[]
  /** Unter dem Kopf, etwa die Einladungsleiste einer Besprechungsanfrage. */
  zusatz?: ReactNode
}

/**
 * Der Mailtext läuft in einem `iframe` ohne Skriptrechte (`sandbox` ohne
 * `allow-scripts`). Das Cockpit bereinigt das HTML schon serverseitig; die
 * Sandbox ist die zweite Wand, falls dort etwas durchrutscht. Die eigene
 * CSP (vor allem anderen im Kopf, damit sie für alles danach gilt) hält
 * fremde Bilder zurück, bis die Person sie freigibt.
 */
export function mailDokument(n: MessageDetail, dunkel: boolean, zoom: number, bilderErlaubt: boolean): string {
  // Durchsichtig statt fest: Sonst stünde der Text in «Dunkelgrau» in einem
  // schwarzen Kasten auf grauem Grund.
  const farben = dunkel ? 'background:transparent;color:#e8e8e8;' : 'background:transparent;color:#1f2323;'
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${mailCsp(bilderErlaubt)}"><base target="_blank">
<style>
  html,body{margin:0;${farben}}
  html{zoom:${zoom / 100}}
  body{padding:4px 2px 24px;font:11pt/1.45 Calibri,Carlito,"Segoe UI",sans-serif;word-wrap:break-word}
  p{margin:0 0 .9em}
  a{color:${dunkel ? '#66cbd2' : '#00808b'}}
  img{max-width:100%;height:auto}
  blockquote{margin:0 0 0 .6em;padding-left:.8em;border-left:2px solid #89cdd3;color:${dunkel ? '#bbb' : '#555'}}
  ${n.css}
</style></head><body>${n.html}</body></html>`
}

export function Lesebereich(p: Props) {
  const [eigene] = useKategorien()
  const kategorien = p.kategorien ?? eigene
  const n = p.nachricht
  if (!n) {
    return (
      <section className="lesebereich leer" aria-label="Lesebereich">
        <MailRead20Regular className="lb-leer-symbol" />
        <div className="lb-leer-titel">Wählen Sie ein Element zum Lesen aus</div>
        <div className="lb-leer-text">Klicken Sie hier, um festzulegen, dass immer die erste Nachricht in der Liste angezeigt wird.</div>
      </section>
    )
  }

  const von = n.from ?? { name: '(unbekannt)', address: '' }
  return (
    <section className={`lesebereich ${p.imFenster ? 'im-fenster' : ''}`} aria-label="Lesebereich" aria-busy={p.laedt}>
      <div className="lb-betreffzeile">
        <h1 className="lb-betreff">{n.subject}</h1>
        {(n.categories?.length ?? 0) > 0 && (
          <div className="lb-kategorien">
            {n.categories!.map((k) => (
              <span key={k} className="kategorie" style={{ ['--kat' as string]: kategorieFarbe(k, kategorien) }}>
                {k}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="lb-kopf">
        <Avatar name={von.name} size={40} color="colorful" />
        <div className="lb-absender">
          <div className="lb-vonzeile">
            <span className="lb-von">{von.name}</span>
            {von.address && <span className="lb-adresse">&lt;{von.address}&gt;</span>}
          </div>
          <div className="lb-an">
            <span className="lb-feld">An:</span> {n.toRecipients.join('; ')}
          </div>
          {n.ccRecipients.length > 0 && (
            <div className="lb-an">
              <span className="lb-feld">Cc:</span> {n.ccRecipients.join('; ')}
            </div>
          )}
          {n.importance === 'high' && (
            <div className="lb-hinweis">
              <Important16Filled /> Diese Nachricht wurde mit hoher Wichtigkeit gesendet.
            </div>
          )}
        </div>
        <div className="lb-rechts">
          <div className="lb-aktionen">
            <Tooltip content="Antworten (Strg+R)" relationship="label">
              <button type="button" onClick={p.onAntworten}>
                <ArrowReply20Regular />
              </button>
            </Tooltip>
            <Tooltip content="Allen antworten (Strg+Umschalt+R)" relationship="label">
              <button type="button" onClick={p.onAllenAntworten}>
                <ArrowReplyAll20Regular />
              </button>
            </Tooltip>
            <Tooltip content="Weiterleiten (Strg+F)" relationship="label">
              <button type="button" onClick={p.onWeiterleiten}>
                <ArrowForward20Regular />
              </button>
            </Tooltip>
            <Tooltip content="Löschen (Entf)" relationship="label">
              <button type="button" onClick={p.onLoeschen}>
                <Delete20Regular />
              </button>
            </Tooltip>
          </div>
          <div className="lb-datum">{langzeit(new Date(n.receivedAt))}</div>
        </div>
      </div>
      {p.zusatz}
      {n.blockedImages > 0 && p.onBilderLaden && (
        <button type="button" className="lb-bilder" onClick={p.onBilderLaden}>
          <ImageOff20Regular />
          Klicken Sie hier, um Bilder herunterzuladen. Zum Schutz Ihrer Privatsphäre wurde der automatische Download von {n.blockedImages === 1 ? 'einem Bild' : `${n.blockedImages} Bildern`} in dieser Nachricht verhindert.
        </button>
      )}
      {n.attachments.length > 0 && (
        <div className="lb-anlagen">
          {n.attachments.map((a) => (
            <span key={a.id} className="lb-anlage">
              <button type="button" className="lb-anlage-oeffnen" onClick={() => p.onAnlage(a, false)} title={`${a.name} öffnen`}>
                {a.contentType === 'application/pdf' ? <DocumentPdf20Regular className="pdf" /> : <Document20Regular />}
                <span className="lb-anlage-text">
                  <span className="lb-anlage-name">{a.name}</span>
                  <span className="lb-anlage-groesse">{groesse(a.size)}</span>
                </span>
              </button>
              <Menu>
                <MenuTrigger disableButtonEnhancement>
                  <button type="button" className="lb-anlage-menue" aria-label={`Weitere Aktionen für ${a.name}`}>
                    <ChevronDown12Regular />
                  </button>
                </MenuTrigger>
                <MenuPopover>
                  <MenuList>
                    <MenuItem onClick={() => p.onAnlage(a, false)}>Öffnen</MenuItem>
                    <MenuItem onClick={() => p.onAnlage(a, true)}>Speichern unter</MenuItem>
                  </MenuList>
                </MenuPopover>
              </Menu>
            </span>
          ))}
        </div>
      )}
      <iframe
        className="lb-text"
        title="Nachrichtentext"
        sandbox="allow-popups allow-popups-to-escape-sandbox"
        srcDoc={mailDokument(n, p.dunkel, p.zoom, p.bilderErlaubt ?? false)}
      />
    </section>
  )
}
