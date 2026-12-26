import 'package:babsy_mail/daten/personen_modelle.dart';
import 'package:babsy_mail/logik/personen.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('Telefonnummer zum Anrufen', () {
    expect(telefonUri('+41 79 123 45 67').toString(), 'tel:+41791234567');
    expect(telefonUri('079 / 123 45 67').toString(), 'tel:0791234567');
    expect(telefonUri('12;ext=9\n').toString(), 'tel:129');
    expect(telefonUri('–'), isNull);
  });

  test('Kontakt aus dem Cockpit und zurück', () {
    final k = Kontakt.fromJson({
      'id': '1',
      'vorname': 'Anna',
      'nachname': 'Müller',
      'emails': [
        {'name': 'Anna', 'adresse': 'anna@babsy.ch'},
        {'name': '', 'adresse': ''},
      ],
      'adresseGeschaeftlich': {'strasse': 'Weg 1', 'plz': '8000', 'ort': 'Zürich', 'land': ''},
      'geburtstag': '1990-02-03',
    });
    expect(k.name, 'Anna Müller');
    expect(k.emails.length, 1);
    expect(k.adresseGeschaeftlich.text, 'Weg 1\n8000 Zürich');
    expect(k.adressePrivat.leer, isTrue);
    final e = k.toEingabe();
    expect(e.containsKey('id'), isFalse);
    expect(e['emails'], [
      {'name': 'Anna', 'adresse': 'anna@babsy.ch'},
    ]);
    expect(e['geburtstag'], '1990-02-03');
  });

  test('Adressbuch nach Buchstaben, Umlaute beim Grundbuchstaben, # am Ende', () {
    final g = nachBuchstaben([
      const Kontakt(vorname: 'Zoe', nachname: 'Zürcher'),
      const Kontakt(vorname: 'Ö', nachname: 'Özil'),
      const Kontakt(firma: '3M'),
      const Kontakt(vorname: 'Otto', nachname: 'Ober'),
    ]);
    expect(g.map((x) => x.$1), ['O', 'Z', '#']);
    expect(g.first.$2.map((k) => k.nachname), ['Ober', 'Özil']);
  });

  test('Suche ohne Akzente, Wort für Wort', () {
    const k = Kontakt(vorname: 'René', nachname: 'Müller', firma: 'Babsy');
    expect(kontaktPasst(k, 'rene mul'), isTrue);
    expect(kontaktPasst(k, 'babsy  rené'), isTrue);
    expect(kontaktPasst(k, 'rene x'), isFalse);
  });

  test('Anzeigename beim Ändern', () {
    expect(anzeigenameNach(const Kontakt(anzeigename: 'Anna Muster', vorname: 'Anna', nachname: 'Muster')), '');
    expect(anzeigenameNach(const Kontakt(anzeigename: 'Chefin', vorname: 'Anna', nachname: 'Muster')), 'Chefin');
  });

  test('Verzeichnis', () {
    final s = Verzeichnisseite.fromJson({
      'erlaubt': true,
      'personen': [
        {'id': 'p', 'name': 'Ben Meier', 'email': 'ben@babsy.ch', 'arten': ['staff', 'unbekannt'], 'mobil': '079'},
      ],
      'weiter': 'abc',
      'gesamt': 120,
    });
    expect(s.personen.single.arten, [Verzeichnisart.mitarbeitende]);
    expect(s.weiter, 'abc');
    final k = kontaktAus(s.personen.single);
    expect([k.vorname, k.nachname, k.ersteAdresse, k.telefonMobil], ['Ben', 'Meier', 'ben@babsy.ch', '079']);
    expect(Verzeichnisseite.fromJson({'erlaubt': false}).erlaubt, isFalse);
  });

  group('Verzeichnis: Eltern und Babysitter nur als Suchtreffer', () {
    Verzeichnisperson person(String id, List<String> arten) =>
        Verzeichnisperson.fromJson({'id': id, 'name': 'Person $id', 'mobil': '079', 'arten': arten});

    test('Wer geschützt ist', () {
      expect(geschuetzt(person('1', ['parent'])), isTrue);
      expect(geschuetzt(person('2', ['babysitter'])), isTrue);
      expect(geschuetzt(person('3', ['babysitter', 'parent'])), isTrue);
      // Wer im Team ist, bleibt Kollegin, auch als Mutter.
      expect(geschuetzt(person('4', ['staff', 'parent'])), isFalse);
      expect(geschuetzt(person('5', ['staff'])), isFalse);
      expect(geschuetzt(person('6', ['contact'])), isFalse);
    });

    test('Übernehmen nur für Mitarbeitende und Kontakte', () {
      expect(uebernehmenErlaubt(person('1', ['parent'])), isFalse);
      expect(uebernehmenErlaubt(person('2', ['babysitter'])), isFalse);
      expect(uebernehmenErlaubt(person('3', ['staff'])), isTrue);
      expect(uebernehmenErlaubt(person('4', ['contact'])), isTrue);
      expect(uebernehmenErlaubt(person('5', ['staff', 'babysitter'])), isTrue);
    });

    test('Eltern und Babysitter erst ab drei Zeichen, höchstens 20 Treffer', () {
      for (final art in [Verzeichnisart.eltern, Verzeichnisart.babysitter]) {
        expect(verzeichnisplan('', art).fragen, isFalse);
        expect(verzeichnisplan('mü', art).fragen, isFalse);
        expect(verzeichnisplan('  mü  ', art).fragen, isFalse);
        expect(verzeichnisplan('mül', art), (fragen: true, art: art, seite: 20, blaettern: false));
      }
    });

    test('«Alle» ohne Suche nur Mitarbeitende, mit Suche gedeckelt', () {
      expect(verzeichnisplan('', null), (fragen: true, art: Verzeichnisart.mitarbeitende, seite: 100, blaettern: true));
      expect(verzeichnisplan('ab', null), (fragen: true, art: Verzeichnisart.mitarbeitende, seite: 100, blaettern: true));
      expect(verzeichnisplan('abc', null), (fragen: true, art: null, seite: 20, blaettern: false));
    });

    test('Mitarbeitende und Kontakte blättern wie bisher', () {
      for (final art in [Verzeichnisart.mitarbeitende, Verzeichnisart.kontakte]) {
        expect(verzeichnisplan('', art), (fragen: true, art: art, seite: 100, blaettern: true));
        expect(verzeichnisplan('abc', art), (fragen: true, art: art, seite: 100, blaettern: true));
      }
    });

    test('Mehr Treffer: neues Feld «mehr», sonst Cursor oder Anzahl', () {
      Verzeichnisseite s(Map<String, dynamic> j) => Verzeichnisseite.fromJson({'erlaubt': true, ...j});
      final viele = [for (var i = 0; i < 21; i++) {'id': '$i', 'arten': ['parent']}];
      // Neueres Cockpit: Suchtreffer ohne Cursor, «mehr» sagt es.
      expect(s({'personen': [], 'weiter': null, 'mehr': true, 'familien': true}).mehr, isTrue);
      expect(s({'familien': false}).familien, isFalse);
      expect(mehrTreffer(s({'personen': [], 'weiter': null, 'mehr': true})), isTrue);
      expect(mehrTreffer(s({'personen': viele, 'weiter': 'x', 'mehr': false})), isFalse);
      // Älteres Cockpit ohne «mehr»: wie bisher.
      expect(s({}).mehr, isNull);
      expect(s({}).familien, isNull);
      expect(mehrTreffer(s({'personen': [], 'weiter': 'x'})), isTrue);
      expect(mehrTreffer(s({'personen': viele})), isTrue);
      expect(mehrTreffer(s({'personen': viele.take(3).toList()})), isFalse);
    });

    test('Anzeige: gedeckelt oder ohne Geschützte', () {
      final viele = [for (var i = 0; i < 30; i++) person('$i', i.isEven ? ['parent'] : ['staff'])];
      final gesucht = verzeichnisAnzeige(viele, verzeichnisplan('abc', null));
      expect(gesucht, hasLength(20));
      expect(gesucht.first.id, '0');
      final geblaettert = verzeichnisAnzeige(viele, verzeichnisplan('', null));
      expect(geblaettert, hasLength(15));
      expect(geblaettert.any(geschuetzt), isFalse);
    });
  });
}
