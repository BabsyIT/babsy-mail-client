// Zeitumstellung in der Schweiz 2026: Sommerzeit ab 29. März (02:00 → 03:00),
// Winterzeit ab 25. Oktober (03:00 → 02:00). Aussagekräftig nur mit
// `TZ=Europe/Zurich` (so in `mobil.yml`); in UTC haben alle Tage 24 Stunden.
import 'package:babsy_mail/logik/anzeige.dart';
import 'package:babsy_mail/logik/aufgaben.dart';
import 'package:babsy_mail/logik/kalender.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

void main() {
  setUpAll(() => initializeDateFormatting('de_CH'));

  group('Ganztägig verschieben', () {
    test('auf den Tag der Sommerzeit', () {
      // Ein Tag am 27. März → 29. März; die Datumswahl liefert lokale Zeit.
      final (b, e) = aufTagVerschoben(
        DateTime.utc(2026, 3, 27),
        DateTime.utc(2026, 3, 28),
        ganztaegig: true,
        tag: DateTime(2026, 3, 29),
      );
      expect(b, DateTime.utc(2026, 3, 29));
      expect(e, DateTime.utc(2026, 3, 30));
    });

    test('über die Sommerzeit hinweg, mehrtägig', () {
      final (b, e) = aufTagVerschoben(
        DateTime.utc(2026, 3, 28),
        DateTime.utc(2026, 3, 31),
        ganztaegig: true,
        tag: DateTime(2026, 4, 1),
      );
      expect(b, DateTime.utc(2026, 4, 1));
      expect(e, DateTime.utc(2026, 4, 4));
    });

    test('auf den Tag der Winterzeit', () {
      final (b, e) = aufTagVerschoben(
        DateTime.utc(2026, 10, 24),
        DateTime.utc(2026, 10, 25),
        ganztaegig: true,
        tag: DateTime(2026, 10, 25),
      );
      expect(b, DateTime.utc(2026, 10, 25));
      expect(e, DateTime.utc(2026, 10, 26));
      final (b2, e2) = aufTagVerschoben(b, e, ganztaegig: true, tag: DateTime(2026, 10, 26));
      expect([b2, e2], [DateTime.utc(2026, 10, 26), DateTime.utc(2026, 10, 27)]);
    });
  });

  group('Mit Uhrzeit verschieben', () {
    test('über die Nacht der Sommerzeit: Uhrzeiten bleiben', () {
      final (b, e) = aufTagVerschoben(
        DateTime.utc(2026, 3, 28, 22),
        DateTime.utc(2026, 3, 29, 6),
        ganztaegig: false,
        tag: DateTime(2026, 3, 27),
      );
      expect(b, DateTime.utc(2026, 3, 27, 22));
      expect(e, DateTime.utc(2026, 3, 28, 6));
    });

    test('in die Nacht der Winterzeit: Uhrzeiten bleiben', () {
      final (b, e) = aufTagVerschoben(
        DateTime.utc(2026, 10, 23, 22),
        DateTime.utc(2026, 10, 24, 6),
        ganztaegig: false,
        tag: DateTime(2026, 10, 24),
      );
      expect(b, DateTime.utc(2026, 10, 24, 22));
      expect(e, DateTime.utc(2026, 10, 25, 6));
    });

    test('Beginnzeit ändern über die Umstellung: Ende folgt in Wandzeit', () {
      final (b, e) = aufZeitVerschoben(DateTime.utc(2026, 3, 28, 23), DateTime.utc(2026, 3, 29, 7), stunde: 22, minute: 0);
      expect(b, DateTime.utc(2026, 3, 28, 22));
      expect(e, DateTime.utc(2026, 3, 29, 6));
    });

    test('Tage im Raster über die Umstellung', () {
      expect(plusTage(DateTime(2026, 3, 29), 1), DateTime.utc(2026, 3, 30));
      expect(plusTage(DateTime.utc(2026, 10, 25), 1), DateTime.utc(2026, 10, 26));
      expect(tageZwischen(DateTime(2026, 3, 28), DateTime(2026, 3, 31)), 3);
      expect(tageZwischen(DateTime(2026, 10, 24), DateTime(2026, 10, 27)), 3);
    });
  });

  group('Aufgaben: Heute, Morgen, Gestern', () {
    test('am Tag der Sommerzeit', () {
      final jetzt = DateTime(2026, 3, 29, 10);
      expect(faelligText('2026-03-29', jetzt), 'Heute');
      expect(faelligText('2026-03-30', jetzt), 'Morgen');
      expect(faelligText('2026-03-28', jetzt), 'Gestern');
      expect(faelligText('2026-03-30', DateTime(2026, 3, 29, 23, 30)), 'Morgen');
      expect(faelligText('2026-03-29', DateTime(2026, 3, 28, 0, 30)), 'Morgen');
    });

    test('am Tag der Winterzeit', () {
      final jetzt = DateTime(2026, 10, 25, 10);
      expect(faelligText('2026-10-25', jetzt), 'Heute');
      expect(faelligText('2026-10-26', jetzt), 'Morgen');
      expect(faelligText('2026-10-25', DateTime(2026, 10, 26, 0, 30)), 'Gestern');
      expect(faelligText('2026-10-27', DateTime(2026, 10, 26, 23, 30)), 'Morgen');
    });
  });

  group('Mailliste: Gestern', () {
    test('am Tag nach der Sommerzeit', () {
      final jetzt = DateTime(2026, 3, 30, 8);
      expect(zeitKurz(DateTime(2026, 3, 29, 9), jetzt), 'Gestern');
      expect(zeitKurz(DateTime(2026, 3, 29, 23, 50), DateTime(2026, 3, 30, 0, 10)), 'Gestern');
      expect(zeitKurz(DateTime(2026, 3, 30, 7), jetzt), '07:00');
    });

    test('am Tag nach der Winterzeit', () {
      final jetzt = DateTime(2026, 10, 26, 8);
      expect(zeitKurz(DateTime(2026, 10, 25, 9), jetzt), 'Gestern');
      expect(zeitKurz(DateTime(2026, 10, 24, 9), jetzt), 'Samstag');
    });
  });
}
