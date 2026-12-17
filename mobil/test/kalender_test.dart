import 'package:babsy_mail/daten/kalender_modelle.dart';
import 'package:babsy_mail/logik/kalender.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

Termin t(String beginn, String ende, {bool ganz = false, String id = 'x'}) => Termin.fromJson({
  'id': id,
  'betreff': id,
  'beginn': beginn,
  'ende': ende,
  'ganztaegig': ganz,
})!;

void main() {
  setUpAll(() => initializeDateFormatting('de_CH'));

  test('Wandzeit bleibt Wandzeit, auch mit Nachkommastellen', () {
    final d = wandzeitAus('2026-03-29T02:30:00.0000000')!;
    expect([d.year, d.month, d.day, d.hour, d.minute], [2026, 3, 29, 2, 30]);
    expect(wandzeitText(DateTime(2026, 12, 14, 9)), '2026-12-14T09:00:00');
    expect(datumText(DateTime(2026, 1, 5)), '2026-01-05');
    expect(wandzeitAus('kaputt'), isNull);
  });

  test('Termin aus dem Cockpit', () {
    final x = Termin.fromJson({
      'id': '1',
      'betreff': 'Team',
      'beginn': '2026-12-14T09:00:00',
      'ende': '2026-12-14T10:00:00',
      'organisator': {'name': 'Anna', 'address': 'anna@babsy.ch'},
      'teilnehmende': [
        {'name': 'Ben', 'address': 'ben@babsy.ch', 'art': 'optional', 'antwort': 'accepted'},
      ],
      'anzeigenAls': 'tentative',
      'meineAntwort': 'notResponded',
      'erinnerung': 15,
      'art': 'occurrence',
      'teamsLink': '',
    })!;
    expect(x.teilnehmende.single.antwort, Antwortstatus.zugesagt);
    expect(x.anzeigenAls, AnzeigenAls.mitVorbehalt);
    expect(x.antwortMoeglich, isTrue);
    expect(x.istSerie, isTrue);
    expect(x.teamsLink, isNull);
    expect(x.erinnerung, 15);
  });

  test('Eingabe für das Cockpit', () {
    final e = TerminEingabe(
      betreff: 'A',
      beginn: DateTime(2026, 12, 14),
      ende: DateTime(2026, 12, 15),
      ganztaegig: true,
      ort: '',
      text: '',
      teilnehmende: const [(address: 'a@b.ch', name: '', art: 'required')],
      onlineBesprechung: false,
      anzeigenAls: AnzeigenAls.frei,
      privat: false,
      kategorien: const [],
      erinnerung: null,
      serie: null,
    ).toJson();
    expect(e['beginn'], '2026-12-14T00:00:00');
    expect(e['ende'], '2026-12-15T00:00:00');
    expect(e['anzeigenAls'], 'free');
    expect(e['teilnehmende'], [
      {'address': 'a@b.ch', 'art': 'required'},
    ]);
    expect(e.containsKey('erinnerung'), isTrue);
  });

  test('Ganztägig endet ausschliesslich', () {
    expect(tageDes(t('2026-12-14T00:00:00', '2026-12-15T00:00:00', ganz: true)), [DateTime.utc(2026, 12, 14)]);
    expect(tageDes(t('2026-12-14T00:00:00', '2026-12-17T00:00:00', ganz: true)).length, 3);
    expect(tageDes(t('2026-12-14T22:00:00', '2026-12-15T00:00:00')), [DateTime.utc(2026, 12, 14)]);
    expect(tageDes(t('2026-12-14T22:00:00', '2026-12-15T08:00:00')).length, 2);
  });

  test('Tage über die Umstellung auf Sommerzeit', () {
    final tage = tageDes(t('2026-03-28T00:00:00', '2026-03-31T00:00:00', ganz: true));
    expect(tage, [DateTime.utc(2026, 3, 28), DateTime.utc(2026, 3, 29), DateTime.utc(2026, 3, 30)]);
    expect(wochenBeginn(DateTime.utc(2026, 12, 20)), DateTime.utc(2026, 12, 14));
    expect(wochenBeginn(DateTime.utc(2026, 12, 14, 15)), DateTime.utc(2026, 12, 14));
  });

  test('Zeitspanne je Tag', () {
    final ueber = t('2026-12-14T22:00:00', '2026-12-15T08:00:00');
    expect(zeitspanne(ueber, DateTime.utc(2026, 12, 14)), 'ab 22:00');
    expect(zeitspanne(ueber, DateTime.utc(2026, 12, 15)), 'bis 08:00');
    expect(zeitspanne(t('2026-12-14T09:00:00', '2026-12-14T10:30:00'), DateTime.utc(2026, 12, 14)), '09:00 – 10:30');
    expect(zeitspanne(t('2026-12-13T09:00:00', '2026-12-16T10:00:00'), DateTime.utc(2026, 12, 14)), 'Ganztägig');
  });

  test('Nach Tagen, ganztägig zuerst', () {
    final m = nachTagen([
      t('2026-12-14T09:00:00', '2026-12-14T10:00:00', id: 'b'),
      t('2026-12-14T00:00:00', '2026-12-15T00:00:00', ganz: true, id: 'a'),
      t('2026-12-20T09:00:00', '2026-12-20T10:00:00', id: 'draussen'),
    ], DateTime.utc(2026, 12, 14), DateTime.utc(2026, 12, 15));
    expect(m.keys, [DateTime.utc(2026, 12, 14)]);
    expect(m[DateTime.utc(2026, 12, 14)]!.map((x) => x.id), ['a', 'b']);
  });

  test('Überlappende Termine nebeneinander', () {
    final a = t('2026-12-14T09:00:00', '2026-12-14T10:00:00', id: 'a');
    final b = t('2026-12-14T09:30:00', '2026-12-14T11:00:00', id: 'b');
    final c = t('2026-12-14T10:00:00', '2026-12-14T10:30:00', id: 'c');
    final d = t('2026-12-14T12:00:00', '2026-12-14T13:00:00', id: 'd');
    final p = plaetze([d, c, b, a]);
    expect([p[a]!.spalte, p[b]!.spalte, p[c]!.spalte], [0, 1, 0]);
    expect(p[a]!.spalten, 2);
    expect(p[d]!.spalten, 1);
  });

  test('Beschriftungen', () {
    expect(erinnerungText(null), 'Keine Erinnerung');
    expect(erinnerungText(15), '15 Minuten vorher');
    expect(erinnerungText(120), '2 Stunden vorher');
    expect(erinnerungText(1440), '1 Tag vorher');
    expect(erinnerungText(10080), '1 Woche vorher');
    expect(tagesKopf(DateTime(2026, 12, 16), DateTime(2026, 12, 16, 10)), 'Heute · Mittwoch, 16. Dezember');
    expect(kalenderFarbe('#a71a80', 0), 0xFFA71A80);
    expect(kalenderFarbe(null, 1), 0xFFA71A80);
  });

  test('Termintext ohne HTML', () {
    expect(
      htmlAlsText('<html><head><style>p{}</style></head><body><p>Hallo&nbsp;Team</p><p>Zeile 1<br>Zeile&#32;2 &amp; mehr</p><ul><li>A</li></ul><script>x()</script></body></html>'),
      'Hallo Team\nZeile 1\nZeile 2 & mehr\n• A',
    );
    expect(htmlAlsText('&lt;b&gt;'), '<b>');
  });

  test('Links im Text', () {
    final l = linksIn('Beitreten: https://teams.example/x?a=1. Sonst http://b.ch)').toList();
    expect(l.map((x) => x.url), ['https://teams.example/x?a=1', 'http://b.ch']);
    expect(linksIn('javascript:alert(1) ftp://x'), isEmpty);
  });
}
