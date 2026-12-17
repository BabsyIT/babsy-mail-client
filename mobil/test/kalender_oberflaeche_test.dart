import 'package:babsy_mail/daten/cockpit.dart';
import 'package:babsy_mail/daten/kalender_modelle.dart';
import 'package:babsy_mail/daten/modelle.dart';
import 'package:babsy_mail/logik/kalender.dart';
import 'package:babsy_mail/oberflaeche/kalender.dart';
import 'package:babsy_mail/oberflaeche/termin.dart';
import 'package:babsy_mail/oberflaeche/termin_bearbeiten.dart';
import 'package:cupertino_ui/cupertino_ui.dart' show GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart' show GlobalWidgetsLocalizations;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

final heute = tagVon(DateTime.now());
String w(DateTime t) => wandzeitText(t);

Map<String, dynamic> roh(String id, DateTime b, DateTime e, {bool ganz = false, bool einladung = false}) => {
  'id': id,
  'betreff': 'Termin $id',
  'beginn': w(b),
  'ende': w(e),
  'ganztaegig': ganz,
  'ort': 'Sitzungszimmer',
  'organisator': einladung ? {'name': 'Anna', 'address': 'anna@babsy.ch'} : null,
  'istOrganisator': !einladung,
  'teilnehmende': einladung
      ? [
          {'name': 'Ben', 'address': 'ben@babsy.ch', 'art': 'required', 'antwort': 'accepted'},
        ]
      : [],
  'meineAntwort': einladung ? 'notResponded' : 'organizer',
  'onlineBesprechung': einladung,
  'teamsLink': einladung ? 'https://besprechung.example/x' : null,
  'erinnerung': 15,
  'text': '<p>Agenda:<br>1. Start https://babsy.ch/info.</p>',
};

class FalschesCockpit extends Cockpit {
  FalschesCockpit() : super('t', () {});
  final aufrufe = <String>[];

  @override
  Future<List<Postfach>> postfaecher() async => const [
    Postfach(address: 'ich@babsy.ch', name: 'Ich', canSendAs: true, eigenes: true),
  ];

  @override
  Future<List<Kalender>> kalender(String postfach) async => const [
    Kalender(id: 'k1', name: 'Kalender', farbe: null, standard: true, bearbeitbar: true),
  ];

  @override
  Future<List<Termin>> termine(String postfach, String kalenderId, DateTime von, DateTime bis) async {
    aufrufe.add('termine ${datumText(von)} ${datumText(bis)}');
    final h = heute;
    return [
      Termin.fromJson(roh('a', h.add(const Duration(hours: 9)), h.add(const Duration(hours: 10))), kalenderId: kalenderId)!,
      Termin.fromJson(roh('b', h.add(const Duration(hours: 9, minutes: 30)), h.add(const Duration(hours: 11)), einladung: true), kalenderId: kalenderId)!,
      Termin.fromJson(roh('c', h, plusTage(h, 1), ganz: true), kalenderId: kalenderId)!,
    ];
  }

  @override
  Future<Termin> termin(String postfach, String id, {String? kalenderId}) async =>
      Termin.fromJson(roh(id, heute.add(const Duration(hours: 9)), heute.add(const Duration(hours: 10)), einladung: true), kalenderId: kalenderId)!;

  @override
  Future<List<Empfaenger>> empfaenger() async => const [];
}

Widget app(Widget kind, FalschesCockpit c) => ProviderScope(
  overrides: [cockpitProvider.overrideWithValue(c)],
  child: MaterialApp(
    locale: const Locale('de', 'CH'),
    supportedLocales: const [Locale('de', 'CH')],
    localizationsDelegates: const [GlobalMaterialLocalizations.delegate, GlobalWidgetsLocalizations.delegate, GlobalCupertinoLocalizations.delegate],
    home: kind,
  ),
);

void main() {
  setUpAll(() => initializeDateFormatting('de_CH'));

  testWidgets('Agenda und Tagesraster zeigen die Termine', (tester) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final c = FalschesCockpit();
    await tester.pumpWidget(app(const KalenderSeite(), c));
    await tester.pumpAndSettle();

    expect(c.aufrufe.single, startsWith('termine ${datumText(wochenBeginn(heute))}'));
    expect(find.textContaining('Heute ·'), findsOneWidget);
    expect(find.text('Termin a'), findsOneWidget);
    expect(find.text('Antwort ausstehend'), findsOneWidget);
    expect(find.text('Ganztägig'), findsOneWidget);

    await tester.tap(find.byTooltip('Tagesansicht'));
    await tester.pumpAndSettle();
    expect(find.text('Termin c'), findsOneWidget); // ganztägig oben
    expect(find.textContaining('Termin a'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Geöffnete Einladung mit Antwort und Link', (tester) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final c = FalschesCockpit();
    final kopf = (await c.termine('', 'k1', heute, plusTage(heute, 1)))[1];
    await tester.pumpWidget(
      app(
        TerminSeite(
          postfach: const Postfach(address: 'ich@babsy.ch', name: 'Ich', canSendAs: true, eigenes: true),
          kopf: kopf,
          kalender: const Kalender(id: 'k1', name: 'Kalender', farbe: null, standard: true, bearbeitbar: true),
        ),
        c,
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Zusagen'), findsOneWidget);
    expect(find.text('Online-Besprechung beitreten'), findsOneWidget);
    expect(find.text('Ihre Antwort steht noch aus.'), findsOneWidget);
    final text = find.byWidgetPredicate((w) => w is SelectableText && (w.textSpan?.toPlainText() ?? '').startsWith('Agenda:\n1. Start'));
    await tester.scrollUntilVisible(text, 300, scrollable: find.byType(Scrollable).first);
    expect(text, findsOneWidget);
    expect(find.byTooltip('Bearbeiten'), findsNothing); // fremde Einladung
    expect(tester.takeException(), isNull);
  });

  testWidgets('Formular: ganztägig zeigt den letzten Tag', (tester) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      app(
        TerminBearbeitenSeite(
          postfach: const Postfach(address: 'ich@babsy.ch', name: 'Ich', canSendAs: true, eigenes: true),
          kalender: const [Kalender(id: 'k1', name: 'Kalender', farbe: null, standard: true, bearbeitbar: true)],
          beginn: DateTime(2026, 12, 14, 9),
        ),
        FalschesCockpit(),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('09:00'), findsOneWidget);
    expect(find.text('09:30'), findsOneWidget);
    await tester.tap(find.text('Ganztägig'));
    await tester.pumpAndSettle();
    // Ein Tag: Beginn und Ende zeigen dasselbe Datum, keine Uhrzeit.
    expect(find.text('Mo., 14. Dez. 2026'), findsNWidgets(2));
    expect(find.text('09:00'), findsNothing);
    expect(tester.takeException(), isNull);
  });
}
