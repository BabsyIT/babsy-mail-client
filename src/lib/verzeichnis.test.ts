import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { Verzeichnisabfrage, Verzeichnisart, Verzeichnisperson, Verzeichnisseite } from '../data/types.ts'
import type { PersonenQuelle } from '../data/personenquelle.ts'
import { adressbuchLader } from '../data/adressbuch.ts'
import { adressenVereinen } from './personen.ts'
import {
  familienOrdner,
  familienSuche,
  geschuetzt,
  mehrTreffer,
  sucheReicht,
  verzeichnisSuchen,
  verzeichnisVorladen,
  zusammenfuehren,
} from './verzeichnis.ts'

const person = (id: string, arten: Verzeichnisart[], name = `Person ${id}`): Verzeichnisperson => ({
  id,
  name,
  vorname: '',
  nachname: '',
  email: `${id}@example.ch`,
  telefon: '',
  mobil: '',
  funktion: '',
  abteilung: '',
  arten,
})

const seite = (personen: Verzeichnisperson[], mehr: Partial<Verzeichnisseite> = {}): Verzeichnisseite => ({
  erlaubt: true,
  personen,
  weiter: null,
  gesamt: personen.length,
  ...mehr,
})

/** Ein Cockpit zum Mitschreiben: `antwort` je Anfrage, `anfragen` was gefragt wurde. */
function cockpit(antwort: (a: Verzeichnisabfrage) => Verzeichnisseite) {
  const anfragen: Verzeichnisabfrage[] = []
  return {
    anfragen,
    abruf: async (a: Verzeichnisabfrage) => {
      anfragen.push(a)
      return antwort(a)
    },
  }
}

describe('Verzeichnis: Regeln', () => {
  it('Suche reicht ab drei Zeichen ohne Leerzeichen', () => {
    assert.equal(sucheReicht('mü'), false)
    assert.equal(sucheReicht(' a b '), false)
    assert.equal(sucheReicht('mül'), true)
    assert.equal(sucheReicht('a b c'), true)
  })

  it('geschützt sind Eltern und Babysitter, die nicht im Team sind', () => {
    assert.equal(geschuetzt(person('1', ['parent'])), true)
    assert.equal(geschuetzt(person('2', ['babysitter', 'contact'])), true)
    assert.equal(geschuetzt(person('3', ['staff', 'parent'])), false)
    assert.equal(geschuetzt(person('4', ['contact'])), false)
  })

  it('mehr: neues Cockpit sagt es, älteres am Cursor oder an der Gesamtzahl', () => {
    assert.equal(mehrTreffer(seite([], { mehr: true })), true)
    assert.equal(mehrTreffer(seite([], { mehr: false, weiter: 'x' })), false)
    assert.equal(mehrTreffer(seite([person('1', ['parent'])], { weiter: 'x' })), true)
    assert.equal(mehrTreffer(seite([person('1', ['parent'])], { gesamt: 30 })), true)
    assert.equal(mehrTreffer(seite([person('1', ['parent'])])), false)
  })

  it('Ordner für Familien nur bei familien: true, Suche nach Familien ausser bei familien: false', () => {
    assert.equal(familienOrdner({ familien: true }), true)
    assert.equal(familienOrdner({ familien: undefined }), false)
    assert.equal(familienOrdner(null), false)
    assert.equal(familienSuche({ erlaubt: true, familien: undefined }), true)
    assert.equal(familienSuche({ erlaubt: true, familien: false }), false)
    assert.equal(familienSuche({ erlaubt: false, familien: true }), false)
  })

  it('zusammenführen: jede Person einmal, Arten vereint', () => {
    const l = zusammenfuehren([person('1', ['staff'])], [person('1', ['contact']), person('2', ['parent'])])
    assert.deepEqual(
      l.map((p) => [p.id, p.arten]),
      [
        ['1', ['staff', 'contact']],
        ['2', ['parent']],
      ],
    )
  })
})

describe('Verzeichnis vorladen', () => {
  it('Mitarbeitende und Kontakte je Art, alle Seiten, nie Familien', async () => {
    const mitarbeitende = Array.from({ length: 150 }, (_, i) => person(`s${i}`, ['staff']))
    const c = cockpit((a) => {
      if (a.art === 'staff') {
        const ab = Number(a.cursor ?? 0)
        return seite(mitarbeitende.slice(ab, ab + (a.limit ?? 100)), {
          weiter: ab + 100 < mitarbeitende.length ? String(ab + 100) : null,
          gesamt: mitarbeitende.length,
          familien: true,
        })
      }
      // Ein älteres Cockpit könnte Kontakte schicken, die zugleich Eltern sind.
      return seite([person('k1', ['contact']), person('k2', ['contact', 'parent'])], { familien: true })
    })
    const v = await verzeichnisVorladen(c.abruf)
    assert.equal(v.erlaubt, true)
    assert.equal(v.familien, true)
    assert.equal(v.personen.filter((p) => p.arten.includes('staff')).length, 150)
    assert.deepEqual(
      v.personen.filter((p) => p.arten.includes('contact')).map((p) => p.id),
      ['k1'],
    )
    assert.ok(c.anfragen.every((a) => (a.art === 'staff' || a.art === 'contact') && a.limit === 100 && !a.q))
    assert.deepEqual(
      c.anfragen.filter((a) => a.art === 'staff').map((a) => a.cursor),
      [null, '100'],
    )
  })

  it('älteres Cockpit: familien bleibt offen', async () => {
    const v = await verzeichnisVorladen(cockpit(() => seite([person('s', ['staff'])])).abruf)
    assert.equal(v.familien, undefined)
    assert.equal(familienOrdner(v), false)
    assert.equal(familienSuche(v), true)
  })

  it('ohne Leserecht: nichts', async () => {
    const v = await verzeichnisVorladen(cockpit(() => ({ erlaubt: false, personen: [], weiter: null, gesamt: 0 })).abruf)
    assert.deepEqual(v, { erlaubt: false, familien: undefined, personen: [] })
  })

  it('ein Cursor, der sich wiederholt, beendet das Blättern', async () => {
    const c = cockpit(() => seite([person('s', ['staff'])], { weiter: 'immer' }))
    await verzeichnisVorladen(c.abruf)
    assert.equal(c.anfragen.filter((a) => a.art === 'staff').length, 2)
  })
})

describe('Verzeichnis suchen', () => {
  it('unter drei Zeichen fragt es nicht', async () => {
    const c = cockpit(() => seite([]))
    assert.deepEqual(await verzeichnisSuchen(c.abruf, 'mü'), { personen: [], mehr: false })
    assert.equal(c.anfragen.length, 0)
  })

  it('neues Cockpit: q, höchstens 20, mehr aus der Antwort', async () => {
    const c = cockpit(() => seite([person('e', ['parent'])], { familien: true, mehr: true, gesamt: 40 }))
    const s = await verzeichnisSuchen(c.abruf, ' Müller ', 'parent')
    assert.deepEqual(c.anfragen, [{ q: 'Müller', art: 'parent', limit: 20 }])
    assert.equal(s.personen.length, 1)
    assert.equal(s.mehr, true)
  })

  it('neues Cockpit ohne Recht auf Familien: keine Treffer', async () => {
    const c = cockpit(() => seite([person('s', ['staff'])], { familien: false, weiter: 'x' }))
    assert.deepEqual(await verzeichnisSuchen(c.abruf, 'mül'), { personen: [], mehr: false })
  })

  it('älteres Cockpit: zeigt die Treffer, kürzt auf 20, mehr am Cursor', async () => {
    const viele = Array.from({ length: 25 }, (_, i) => person(`p${i}`, ['parent']))
    const c = cockpit(() => seite(viele, { weiter: 'abc', gesamt: 80 }))
    const s = await verzeichnisSuchen(c.abruf, 'mül')
    assert.equal(s.personen.length, 20)
    assert.equal(s.mehr, true)
  })
})

describe('Adressbuch im Verfassen-Fenster', () => {
  function quelle(antwort: (a: Verzeichnisabfrage) => Verzeichnisseite) {
    const c = cockpit(antwort)
    const q = {
      kontaktordner: async () => [],
      kontakte: async () => [],
      benutzer: async () => [{ name: 'Max Muster', email: 'max@babsy.ch' }],
      verzeichnisSeite: c.abruf,
    } as unknown as PersonenQuelle
    return { q, anfragen: c.anfragen }
  }

  it('lädt nur Mitarbeitende und Kontakte vor, Familien erst beim Tippen', async () => {
    const { q, anfragen } = quelle((a) =>
      a.q
        ? seite([person('e', ['parent'], 'Eva Müller')], { familien: true })
        : seite([person(a.art ?? 'x', [a.art ?? 'staff'])], { familien: true }),
    )
    const laden = adressbuchLader(q)
    const buch = await laden('ich@babsy.ch')
    assert.ok(anfragen.every((a) => !a.q && (a.art === 'staff' || a.art === 'contact')))
    assert.ok(!buch.some((e) => e.name === 'Eva Müller'))

    assert.deepEqual(await laden.suchen('Mü'), [])
    const treffer = await laden.suchen('Müll')
    assert.deepEqual(
      treffer.map((e) => [e.name, e.quelle]),
      [['Eva Müller', 'verzeichnis']],
    )
    // Dieselbe Eingabe noch einmal: aus dem Speicher.
    const vorher = anfragen.length
    await laden.suchen('müll')
    assert.equal(anfragen.length, vorher)
  })

  it('fragt nicht nach Familien, wenn das Cockpit sie verweigert', async () => {
    const { q, anfragen } = quelle(() => seite([person('s', ['staff'])], { familien: false }))
    const laden = adressbuchLader(q)
    await laden('ich@babsy.ch')
    const vorher = anfragen.length
    assert.deepEqual(await laden.suchen('Müller'), [])
    assert.equal(anfragen.length, vorher)
  })

  it('vereint Suchtreffer mit dem Adressbuch, jede Adresse einmal', () => {
    const a = [{ name: 'Anna', adresse: 'anna@x.ch', quelle: 'kontakte' as const, zusatz: '' }]
    const b = [
      { name: 'Anna K.', adresse: 'ANNA@x.ch', quelle: 'verzeichnis' as const, zusatz: '' },
      { name: 'Eva', adresse: 'eva@x.ch', quelle: 'verzeichnis' as const, zusatz: '' },
    ]
    assert.deepEqual(
      adressenVereinen(a, b).map((e) => e.name),
      ['Anna', 'Eva'],
    )
    assert.equal(adressenVereinen(a, []), a)
  })
})
