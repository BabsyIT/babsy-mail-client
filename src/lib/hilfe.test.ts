import assert from 'node:assert/strict'
import { test } from 'node:test'
import { feedbackAdresse, systemName, vorlesetext } from './hilfe.ts'

test('systemName erkennt die drei Desktops', () => {
  assert.equal(systemName('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'Windows')
  assert.equal(systemName('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)'), 'macOS')
  assert.equal(systemName('Mozilla/5.0 (X11; Linux x86_64)'), 'Linux')
})

test('feedbackAdresse füllt Version und System aus, sonst nichts', () => {
  const u = new URL(feedbackAdresse('0.7.0', 'X11; Linux x86_64'))
  assert.equal(u.origin + u.pathname, 'https://github.com/BabsyIT/babsy-mail-client/issues/new')
  assert.match(u.searchParams.get('body')!, /Babsy Mail 0\.7\.0, Linux$/)
})

test('vorlesetext: Absender und Betreff zuerst, Leerraum zusammengezogen', () => {
  const t = vorlesetext(
    { from: { name: 'Anna Muster', address: 'anna@babsy.ch' }, subject: 'Sitzung', html: 'x' },
    () => '  Hallo   Max \n\n  bis   morgen ',
  )
  assert.equal(t, 'Von Anna Muster. Betreff: Sitzung.\nHallo Max\nbis morgen')
})
