import 'package:babsy_mail/daten/aufgaben_modelle.dart';
import 'package:babsy_mail/logik/aufgaben.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

Aufgabe a(String id, {String status = 'notStarted', String? faellig, String? erledigtAm}) =>
    Aufgabe.fromJson({'id': id, 'titel': id, 'status': status, 'faellig': faellig, 'erledigtAm': erledigtAm});

void main() {
  setUpAll(() => initializeDateFormatting('de_CH'));
  final jetzt = DateTime(2026, 3, 30, 10);

  test('Fälligkeit', () {
    expect(faelligText('2026-03-30', jetzt), 'Heute');
    expect(faelligText('2026-03-31', jetzt), 'Morgen');
    // Über die Umstellung auf Sommerzeit (29. März) hinweg
    expect(faelligText('2026-03-29', jetzt), 'Gestern');
    expect(faelligText('2026-04-03', jetzt), 'Fr., 3. Apr.');
    expect(faelligText(null, jetzt), '');
  });

  test('Überfällig nur, wenn offen und vor heute', () {
    expect(ueberfaellig(a('x', faellig: '2026-03-29'), jetzt), isTrue);
    expect(ueberfaellig(a('x', faellig: '2026-03-30'), jetzt), isFalse);
    expect(ueberfaellig(a('x', faellig: '2026-03-01', status: 'completed'), jetzt), isFalse);
  });

  test('Erledigte ans Ende, zuletzt erledigte oben', () {
    final l = geordnet([
      a('e1', status: 'completed', erledigtAm: '2026-03-01'),
      a('o1'),
      a('e2', status: 'completed', erledigtAm: '2026-03-20'),
      a('o2'),
    ]);
    expect(l.map((x) => x.id), ['o1', 'o2', 'e2', 'e1']);
  });

  test('Eingabe für POST und PATCH', () {
    expect(aufgabeEingabe(status: Aufgabenstatus.erledigt), {'status': 'completed'});
    expect(aufgabeEingabe(wichtig: false), {'wichtigkeit': 'normal'});
    expect(aufgabeEingabe(ohneFaellig: true, faellig: '2026-01-01'), {'faellig': null});
    expect(aufgabeEingabe(titel: 'A', faellig: '2026-01-01'), {'titel': 'A', 'faellig': '2026-01-01'});
  });

  test('Aus dem Cockpit', () {
    final x = Aufgabe.fromJson({
      'id': '1',
      'titel': 'Offerte',
      'wichtigkeit': 'high',
      'erinnerung': '2026-03-30T09:00:00',
      'verknuepfung': {'titel': 'Mail', 'url': 'javascript:alert(1)'},
    });
    expect(x.wichtig, isTrue);
    expect(x.erinnerung, '2026-03-30T09:00:00');
    expect(x.verknuepfung, isNull);
    expect(CockpitAufgabe.fromJson({'titel': 'Spesen', 'anzahl': 2, 'url': 'https://boese.example/x'}), isNull);
    expect(CockpitAufgabe.fromJson({'titel': 'Spesen', 'anzahl': 2, 'url': 'https://cockpit.babsy.ch/spesen'})?.anzahl, 2);
    expect(Aufgabenliste.fromJson({'id': 'l', 'name': 'Aufgaben', 'art': 'defaultList'}).aenderbar, isFalse);
  });
}
