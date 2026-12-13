import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { MailFolder } from '../data/types.ts'
import { ablauf, beschreibung, brauchtNachricht, fehlendeEmpfaenger, findeOrdner, mitEmpfaengern, quickstepFehler, STANDARD_QUICKSTEPS, type QuickStep } from './quicksteps.ts'

const ordner = (id: string, displayName: string, wellKnown: MailFolder['wellKnown'] = null): MailFolder => ({
  id,
  displayName,
  unreadItemCount: 0,
  totalItemCount: 0,
  isInbox: false,
  bearbeitbar: !wellKnown,
  parentId: null,
  ebene: 0,
  wellKnown,
})

test('Standard-QuickSteps wie Outlook', () => {
  assert.deepEqual(
    STANDARD_QUICKSTEPS.map((q) => q.name),
    ['Verschieben in: Archiv', 'An Vorgesetzte(n)', 'Erledigt', 'Teamnachricht', 'Antworten und löschen'],
  )
  const erledigt = STANDARD_QUICKSTEPS.find((q) => q.id === 'erledigt')!
  assert.equal(beschreibung(erledigt, () => 'Archiv'), 'Als gelesen markieren, Als erledigt markieren, In Ordner verschieben (Archiv)')
})

test('Empfänger beim ersten Mal', () => {
  const vg = STANDARD_QUICKSTEPS.find((q) => q.id === 'vorgesetzte')!
  assert.ok(fehlendeEmpfaenger(vg))
  const fertig = mitEmpfaengern(vg, ['chefin@babsy.ch'])
  assert.ok(!fehlendeEmpfaenger(fertig))
  assert.equal(beschreibung(fertig), 'Weiterleiten an chefin@babsy.ch')
  assert.ok(!brauchtNachricht(STANDARD_QUICKSTEPS.find((q) => q.id === 'team')!))
  assert.ok(brauchtNachricht(vg))
})

test('Ordner nach Kennung, dann nach Name', () => {
  const l = [ordner('1', 'Archiv', 'archive'), ordner('2', 'Erledigt'), ordner('3', 'archive')]
  assert.equal(findeOrdner('archive', l)?.id, '1')
  assert.equal(findeOrdner('erledigt', l)?.id, '2')
  assert.equal(findeOrdner('Fehlt', l), null)
})

test('Verschieben und Löschen zuletzt', () => {
  const q: QuickStep = { id: 'x', name: 'x', aktionen: [{ art: 'verschieben', ordner: 'archive' }, { art: 'gelesen' }, { art: 'antworten' }] }
  assert.deepEqual(ablauf(q).map((a) => a.art), ['gelesen', 'antworten', 'verschieben'])
})

test('Editor prüft', () => {
  assert.equal(quickstepFehler({ id: 'x', name: ' ', aktionen: [{ art: 'gelesen' }] }), 'Geben Sie einen Namen ein.')
  assert.equal(quickstepFehler({ id: 'x', name: 'a', aktionen: [] }), 'Wählen Sie mindestens eine Aktion.')
  assert.match(quickstepFehler({ id: 'x', name: 'a', aktionen: [{ art: 'loeschen' }, { art: 'verschieben', ordner: 'x' }] })!, /nur einmal/)
  assert.equal(quickstepFehler({ id: 'x', name: 'a', aktionen: [{ art: 'verschieben', ordner: '' }] }), 'Wählen Sie einen Ordner.')
  assert.equal(quickstepFehler({ id: 'x', name: 'a', aktionen: [{ art: 'gelesen' }] }), null)
})
