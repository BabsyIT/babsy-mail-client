// Die Version steht an drei Orten; Tauri nimmt sie aus tauri.conf.json, npm
// und Cargo aus ihren eigenen Dateien. Laufen sie auseinander, trägt der
// Installer eine andere Nummer als das Release. Dieses Skript prüft, dass sie
// gleich sind, und gibt die Version aus.
import { readFileSync } from 'node:fs'

const lies = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const versionen = {
  'src-tauri/tauri.conf.json': JSON.parse(lies('src-tauri/tauri.conf.json')).version,
  'package.json': JSON.parse(lies('package.json')).version,
  'src-tauri/Cargo.toml': lies('src-tauri/Cargo.toml').match(/^version\s*=\s*"([^"]+)"/m)?.[1],
}

const verschieden = new Set(Object.values(versionen))
if (verschieden.size !== 1) {
  console.error('Die Versionsnummern stimmen nicht überein:')
  for (const [datei, v] of Object.entries(versionen)) console.error(`  ${datei}: ${v}`)
  process.exit(1)
}
console.log([...verschieden][0])
