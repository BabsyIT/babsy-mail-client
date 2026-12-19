// Legt die neueste Fassung von Babsy Mail in die SharePoint-Bibliothek
// der Mitarbeitenden: die Installer unter festem Namen (aus dem neuesten
// Desktop-Release und dem Release `mobil-android`) und die Anleitung als
// Word-Datei (anleitung.mjs). Vorhandene Dateien werden ersetzt, die
// Spalte «Version» (falls in der Bibliothek angelegt) nachgeführt.
//
// Läuft nur in GitHub Actions (.github/workflows/sharepoint.yml). Anmeldung
// ohne Secret: Das OIDC-Token des Laufs wird bei Entra gegen ein
// Graph-Token getauscht (föderierte Anmeldung der App, nur für die
// Umgebung `sharepoint`). Die App hat nur «Sites.Selected» und Schreibrecht
// auf diese eine Website. Einrichtung: docs/sharepoint.md.
//
// Umgebung: SHAREPOINT_SITE (z. B. babsyadmin.sharepoint.com:/sites/Crew),
// SHAREPOINT_ORDNER (Ordner in der Bibliothek, z. B. «Babsy Mail»),
// optional SHAREPOINT_BIBLIOTHEK (sonst die Standardbibliothek),
// AZURE_CLIENT_ID, AZURE_TENANT_ID, GH_TOKEN, GITHUB_REPOSITORY.

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ANLEITUNG, DATEIEN, anleitungDocx } from './anleitung.mjs'
import { SEITE, seitenRumpf } from './seite.mjs'

const GRAPH = 'https://graph.microsoft.com/v1.0'
// Graph verlangt Stücke in Vielfachen von 320 KiB, höchstens 60 MiB.
export const STUECK = 320 * 1024 * 32 // 10 MiB

/** Byte-Bereiche [von, bis] (bis einschliesslich) für eine Hochlade-Sitzung. */
export function abschnitte(groesse, stueck = STUECK) {
  const out = []
  for (let von = 0; von < groesse; von += stueck) out.push([von, Math.min(von + stueck, groesse) - 1])
  return out
}

/** Version aus dem Titel des Releases `mobil-android` («Babsy Mail Android 1.0.0 (12)»). */
export function androidVersion(titel) {
  const m = /(\d+\.\d+\.\d+)\s*\((\d+)\)/.exec(titel ?? '')
  return m ? `${m[1]} (${m[2]})` : undefined
}

/** Pfad in der Bibliothek, jedes Segment kodiert (Leerzeichen, Umlaute). */
export function bibliothekPfad(ordner, datei) {
  return [...ordner.split('/').filter(Boolean), datei].map(encodeURIComponent).join('/')
}

/** Datum wie in der Schweiz üblich, in Schweizer Zeit. */
export function standText(datum = new Date()) {
  return datum.toLocaleDateString('de-CH', { timeZone: 'Europe/Zurich', day: '2-digit', month: '2-digit', year: 'numeric' })
}

function noetig(name) {
  const v = process.env[name]
  if (!v) throw new Error(`${name} fehlt (siehe docs/sharepoint.md)`)
  return v
}

async function graphToken() {
  // 1. OIDC-Token des Laufs, für Entra bestimmt
  const url = `${noetig('ACTIONS_ID_TOKEN_REQUEST_URL')}&audience=${encodeURIComponent('api://AzureADTokenExchange')}`
  const oidc = await fetch(url, { headers: { Authorization: `Bearer ${noetig('ACTIONS_ID_TOKEN_REQUEST_TOKEN')}` } })
  if (!oidc.ok) throw new Error(`OIDC-Token: ${oidc.status}`)
  const { value } = await oidc.json()
  // 2. gegen ein Graph-Token tauschen
  const antwort = await fetch(`https://login.microsoftonline.com/${noetig('AZURE_TENANT_ID')}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: noetig('AZURE_CLIENT_ID'),
      scope: 'https://graph.microsoft.com/.default',
      grant_type: 'client_credentials',
      client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
      client_assertion: value,
    }),
  })
  const j = await antwort.json()
  // Nur Code und Beschreibung ausgeben, nie das Token.
  if (!antwort.ok) throw new Error(`Entra: ${j.error} ${j.error_description?.split('\n')[0] ?? ''}`)
  return j.access_token
}

function graph(token) {
  return async (pfad, init = {}) => {
    const r = await fetch(pfad.startsWith('https://') ? pfad : GRAPH + pfad, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...init.headers },
    })
    if (!r.ok) {
      const text = await r.text()
      const fehler = new Error(`Graph ${init.method ?? 'GET'} ${pfad}: ${r.status} ${text.slice(0, 300)}`)
      fehler.status = r.status
      throw fehler
    }
    return r.status === 204 ? null : r.json()
  }
}

// Bis 4 MB lässt Graph eine Datei in einem Stück ersetzen.
export const DIREKT_BIS = 4 * 1024 * 1024

async function hochladen(g, laufwerk, ordner, name, inhalt) {
  if (inhalt.length < DIREKT_BIS) {
    // Kleine Dateien (die Anleitung) direkt ersetzen, ohne Hochlade-Sitzung:
    // Bricht ein Lauf mitten in einer Sitzung ab, blockiert sie den Namen
    // eine Weile (409 nameAlreadyExists) — so am 18.12.2026 nach einem 423,
    // weil die Anleitung gerade offen war.
    const element = await g(
      `/drives/${laufwerk}/root:/${bibliothekPfad(ordner, name)}:/content?@microsoft.graph.conflictBehavior=replace`,
      { method: 'PUT', body: inhalt, headers: { 'Content-Type': 'application/octet-stream' } },
    )
    console.log(`  ${name} (${(inhalt.length / 1048576).toFixed(1)} MB)`)
    return element
  }
  const sitzung = await g(`/drives/${laufwerk}/root:/${bibliothekPfad(ordner, name)}:/createUploadSession`, {
    method: 'POST',
    body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': 'replace' } }),
  })
  let element
  for (const [von, bis] of abschnitte(inhalt.length)) {
    // Die Hochlade-URL ist schon berechtigt; ein Authorization-Kopf wäre falsch.
    const r = await fetch(sitzung.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Length': String(bis - von + 1), 'Content-Range': `bytes ${von}-${bis}/${inhalt.length}` },
      body: inhalt.subarray(von, bis + 1),
    })
    if (!r.ok) throw new Error(`Hochladen ${name}: ${r.status} ${(await r.text()).slice(0, 300)}`)
    if (r.status === 200 || r.status === 201) element = await r.json()
  }
  console.log(`  ${name} (${(inhalt.length / 1048576).toFixed(1)} MB)`)
  return element
}

async function versionSetzen(g, laufwerk, element, version) {
  try {
    await g(`/drives/${laufwerk}/items/${element.id}/listItem/fields`, { method: 'PATCH', body: JSON.stringify({ Version: version }) })
  } catch (e) {
    if (e.status === 400) return false // Spalte «Version» nicht angelegt: kein Fehler
    throw e
  }
  return true
}

/**
 * Die Unterseite neu schreiben: alte löschen, neu anlegen, veröffentlichen.
 *
 * Löschen statt ändern, weil Graph den Seiteninhalt (canvasLayout) nicht
 * per PATCH ersetzt. Der Name bleibt gleich, also auch die Adresse.
 * Scheitert es (etwa weil die Berechtigung für Seiten fehlt), bleiben die
 * Dateien trotzdem gültig: nur eine Warnung, kein Abbruch.
 */
async function seiteSchreiben(g, siteId, rumpf) {
  try {
    const { value } = await g(`/sites/${siteId}/pages/microsoft.graph.sitePage?$select=id,name`)
    for (const alt of value.filter((p) => p.name?.toLowerCase() === SEITE.toLowerCase())) {
      await g(`/sites/${siteId}/pages/${alt.id}`, { method: 'DELETE' })
    }
    const neu = await g(`/sites/${siteId}/pages`, { method: 'POST', body: JSON.stringify(rumpf) })
    await g(`/sites/${siteId}/pages/${neu.id}/microsoft.graph.sitePage/publish`, { method: 'POST' })
    console.log(`Seite: ${neu.webUrl}`)
  } catch (e) {
    console.log(`::warning::Seite ${SEITE} nicht geschrieben: ${e.message}`)
  }
}

// Die Aufnahme des Hauptfensters aus der Doku (Beispieldaten, kein echtes
// Postfach). Bei jedem Lauf neu hochgeladen und in die Seite gesetzt: Die
// Seite wird jedes Mal neu erzeugt, das Bild muss also immer mitkommen.
export const BILD = { quelle: 'docs/bilder/hauptfenster.png', name: 'babsy-mail-computer.png', breite: 2880, hoehe: 1800 }

/** Lädt das Bild in «<Ordner>/Bilder»; null, wenn es nicht geht (Seite dann ohne Bild). */
async function bildHochladen(g, laufwerk, ordner) {
  try {
    const pfad = new URL(`../${BILD.quelle}`, import.meta.url)
    const element = await hochladen(g, laufwerk, `${ordner}/Bilder`, BILD.name, readFileSync(pfad))
    const mitIds = await g(`/drives/${laufwerk}/items/${element.id}?$select=webUrl,sharepointIds`)
    const s = mitIds.sharepointIds
    return {
      pfad: decodeURIComponent(new URL(mitIds.webUrl).pathname),
      siteId: s.siteId,
      webId: s.webId,
      listId: s.listId,
      uniqueId: s.listItemUniqueId,
      breite: BILD.breite,
      hoehe: BILD.hoehe,
    }
  } catch (e) {
    console.log(`::warning::Bild nicht hochgeladen, Seite ohne Bild: ${e.message}`)
    return null
  }
}

async function main() {
  const repo = noetig('GITHUB_REPOSITORY')
  const ordner = noetig('SHAREPOINT_ORDNER')
  const gh = (...a) => execFileSync('gh', [...a, '--repo', repo], { encoding: 'utf8' })
  const ablage = mkdtempSync(join(tmpdir(), 'sharepoint-'))

  const desktopTag = JSON.parse(gh('release', 'view', '--json', 'tagName')).tagName
  const desktop = desktopTag.replace(/^v/, '')
  let android
  try {
    android = androidVersion(JSON.parse(gh('release', 'view', 'mobil-android', '--json', 'name')).name)
  } catch {
    console.log('Noch kein Release mobil-android: Android fehlt vorerst.')
  }

  for (const d of DATEIEN) {
    const tag = d.art === 'android' ? 'mobil-android' : desktopTag
    if (d.art === 'android' && !android) continue
    try {
      gh('release', 'download', tag, '--pattern', d.name, '--dir', ablage, '--clobber')
    } catch {
      console.log(`::warning::${d.name} fehlt im Release ${tag}`)
    }
  }

  const g = graph(await graphToken())
  const site = await g(`/sites/${noetig('SHAREPOINT_SITE')}`)
  let laufwerk
  if (process.env.SHAREPOINT_BIBLIOTHEK) {
    const { value } = await g(`/sites/${site.id}/drives?$select=id,name`)
    laufwerk = value.find((x) => x.name === process.env.SHAREPOINT_BIBLIOTHEK)?.id
    if (!laufwerk) throw new Error(`Bibliothek «${process.env.SHAREPOINT_BIBLIOTHEK}» nicht gefunden: ${value.map((x) => x.name).join(', ')}`)
  } else {
    laufwerk = (await g(`/sites/${site.id}/drive?$select=id`)).id
  }

  console.log(`Nach ${site.webUrl}, Ordner «${ordner}»:`)
  const links = {}
  let spalte = true
  for (const d of DATEIEN) {
    const pfad = join(ablage, d.name)
    if (!existsSync(pfad)) continue
    const element = await hochladen(g, laufwerk, ordner, d.name, readFileSync(pfad))
    links[d.name] = element.webUrl
    spalte = (await versionSetzen(g, laufwerk, element, d.art === 'android' ? android : desktop)) && spalte
  }

  const docx = await anleitungDocx({ desktop, android, stand: standText(), links })
  // Ist die Anleitung gerade offen (423 resourceLocked), bleibt die alte
  // stehen; Installer und Seite sollen trotzdem nachgeführt werden.
  try {
    const element = await hochladen(g, laufwerk, ordner, ANLEITUNG, docx)
    if (spalte) await versionSetzen(g, laufwerk, element, `${desktop} / ${android ?? '–'}`)
    else console.log('::notice::Die Bibliothek hat keine Textspalte «Version»; die Versionen stehen nur in der Anleitung.')
    console.log(`Anleitung: ${element.webUrl}`)
    links[ANLEITUNG] = element.webUrl
  } catch (e) {
    console.log(`::warning::Anleitung nicht ersetzt (offen in Word oder im Browser?): ${e.message}`)
    try {
      links[ANLEITUNG] = (await g(`/drives/${laufwerk}/root:/${bibliothekPfad(ordner, ANLEITUNG)}?$select=webUrl`)).webUrl
    } catch {
      // Dann ohne Link auf die Anleitung.
    }
  }

  let ordnerUrl
  try {
    ordnerUrl = (await g(`/drives/${laufwerk}/root:/${bibliothekPfad(ordner, '').replace(/\/$/, '')}?$select=webUrl`)).webUrl
  } catch {
    // Ohne Ordnerlink geht die Seite auch.
  }
  const bild = await bildHochladen(g, laufwerk, ordner)
  await seiteSchreiben(g, site.id, seitenRumpf({ desktop, android, stand: standText(), links, ordnerUrl, bild }))
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.log(`::error::${e.message}`)
    process.exit(1)
  })
}
