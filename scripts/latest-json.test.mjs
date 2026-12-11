import assert from 'node:assert/strict'
import { test } from 'node:test'
import { latestJson, plattformen } from './latest-json.mjs'

test('Plattform je Installer', () => {
  assert.deepEqual(plattformen('Babsy.Mail_0.6.0_amd64.AppImage'), ['linux-x86_64', 'linux-x86_64-appimage'])
  assert.deepEqual(plattformen('Babsy.Mail_0.6.0_aarch64.AppImage'), ['linux-aarch64', 'linux-aarch64-appimage'])
  assert.deepEqual(plattformen('Babsy.Mail_0.6.0_arm64.deb'), ['linux-aarch64-deb'])
  assert.deepEqual(plattformen('Babsy.Mail-0.6.0-1.x86_64.rpm'), ['linux-x86_64-rpm'])
  assert.deepEqual(plattformen('Babsy.Mail_0.6.0_x64-setup.exe'), ['windows-x86_64', 'windows-x86_64-nsis'])
  assert.deepEqual(plattformen('Babsy.Mail_0.6.0_x64_en-US.msi'), ['windows-x86_64-msi'])
  assert.equal(plattformen('Babsy.Mail_universal.app.tar.gz').length, 4)
  assert.deepEqual(plattformen('Babsy.Mail_0.6.0_universal.dmg'), [])
})

test('latest.json nur mit Signatur', () => {
  const j = latestJson({
    version: '0.6.0',
    notizen: 'n',
    datum: 'd',
    basis: 'https://x/download/v0.6.0',
    dateien: ['Babsy.Mail_0.6.0_x64-setup.exe', 'Babsy.Mail_0.6.0_amd64.AppImage', 'Babsy.Mail_0.6.0_universal.dmg'],
    signaturen: { 'Babsy.Mail_0.6.0_x64-setup.exe.sig': 'SIG\n' },
  })
  assert.deepEqual(Object.keys(j.platforms).sort(), ['windows-x86_64', 'windows-x86_64-nsis'])
  assert.equal(j.platforms['windows-x86_64'].signature, 'SIG')
  assert.equal(j.platforms['windows-x86_64'].url, 'https://x/download/v0.6.0/Babsy.Mail_0.6.0_x64-setup.exe')
})
