// Baut aus den Dateien eines Releases die `latest.json`, die das
// installierte Programm nach Updates fragt (Endpunkt in tauri.conf.json).
//
// Warum nicht tauri-action? Die Bauläufe für Windows, macOS, Linux und Linux
// ARM laufen gleichzeitig, und jeder würde dieselbe Datei im Release lesen,
// ergänzen und zurückschreiben — wer zuletzt schreibt, löscht die anderen.
// Hier entsteht sie einmal, nachdem alle fertig sind.
//
// Mac-Installationen aus früheren GitHub-Releases (bis 0.7.x) finden hier
// nichts mehr und bleiben stehen; die Mac-Fassung kommt aus dem App Store.
//
// Aufruf: node scripts/latest-json.mjs <tag> <repo>  (braucht gh und GH_TOKEN)

import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

/**
 * Plattformschlüssel des Updaters je Datei. Der Updater sucht zuerst
 * `<os>-<arch>-<installer>`, dann `<os>-<arch>` — so aktualisiert sich jede
 * Installation mit ihrer eigenen Art (deb bleibt deb, msi bleibt msi).
 */
export function plattformen(name) {
  const n = name.toLowerCase()
  if (n.endsWith('.app.tar.gz')) {
    // Universal: dieselbe Datei für Apple-Chip und Intel.
    return ['darwin-aarch64', 'darwin-x86_64', 'darwin-aarch64-app', 'darwin-x86_64-app']
  }
  const arch = /(aarch64|arm64)/.test(n) ? 'aarch64' : /(amd64|x86_64|x64)/.test(n) ? 'x86_64' : null
  if (!arch) return []
  if (n.endsWith('.appimage')) return [`linux-${arch}`, `linux-${arch}-appimage`]
  if (n.endsWith('.deb')) return [`linux-${arch}-deb`]
  if (n.endsWith('.rpm')) return [`linux-${arch}-rpm`]
  if (n.endsWith('-setup.exe')) return [`windows-${arch}`, `windows-${arch}-nsis`]
  if (n.endsWith('.msi')) return [`windows-${arch}-msi`]
  return []
}

/** `latest.json` aus Dateinamen und dem Inhalt ihrer `.sig`-Dateien. */
export function latestJson({ version, notizen, datum, basis, dateien, signaturen }) {
  const platforms = {}
  for (const name of dateien) {
    const signature = signaturen[`${name}.sig`]
    if (!signature) continue
    for (const p of plattformen(name)) platforms[p] = { signature: signature.trim(), url: `${basis}/${encodeURIComponent(name)}` }
  }
  return { version, notes: notizen, pub_date: datum, platforms }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [tag, repo] = process.argv.slice(2)
  const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8' })
  const release = JSON.parse(gh('release', 'view', tag, '--repo', repo, '--json', 'assets,body'))
  const namen = release.assets.map((a) => a.name)
  const signaturen = {}
  for (const s of namen.filter((n) => n.endsWith('.sig'))) {
    signaturen[s] = gh('release', 'download', tag, '--repo', repo, '--pattern', s, '--output', '-')
  }
  const json = latestJson({
    version: tag.replace(/^v/, ''),
    notizen: `Babsy Mail ${tag.replace(/^v/, '')} – Änderungen: https://github.com/${repo}/releases/tag/${tag}`,
    datum: new Date().toISOString(),
    basis: `https://github.com/${repo}/releases/download/${tag}`,
    dateien: namen.filter((n) => !n.endsWith('.sig')),
    signaturen,
  })
  // Kein darwin: Der Mac aktualisiert über den App Store (siehe release.yml).
  const fehlen = ['windows-x86_64', 'linux-x86_64'].filter((p) => !json.platforms[p])
  if (fehlen.length) {
    console.error(`Ohne Signatur: ${fehlen.join(', ')} — ist TAURI_SIGNING_PRIVATE_KEY gesetzt?`)
    process.exit(1)
  }
  writeFileSync('latest.json', JSON.stringify(json, null, 2))
  console.log(Object.keys(json.platforms).sort().join('\n'))
}
