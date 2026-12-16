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
}
