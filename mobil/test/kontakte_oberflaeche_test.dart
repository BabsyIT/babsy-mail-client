import 'package:babsy_mail/daten/cockpit.dart';
import 'package:babsy_mail/daten/modelle.dart';
import 'package:babsy_mail/daten/personen_modelle.dart';
import 'package:babsy_mail/oberflaeche/bildschirmschutz.dart';
import 'package:babsy_mail/oberflaeche/kontakt.dart';
import 'package:babsy_mail/oberflaeche/kontakt_bearbeiten.dart';
import 'package:babsy_mail/oberflaeche/kontakte.dart';
import 'package:cupertino_ui/cupertino_ui.dart' show GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart' show GlobalWidgetsLocalizations;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

const ich = Postfach(address: 'ich@babsy.ch', name: 'Ich', canSendAs: true, eigenes: true);

class FalschesCockpit extends Cockpit {
  FalschesCockpit({this.erlaubt = true, this.personen, this.neueApi = false}) : super('t', () {});
  final bool erlaubt;

  /// Wie das Cockpit mit Schutz der Familien: Suchtreffer ohne Cursor, dafür `mehr`.
  final bool neueApi;

  /// Antwort des Verzeichnisses; ohne: nur Ben Meier.
  final List<Map<String, dynamic>> Function(String suche, Verzeichnisart? art)? personen;
  final suchen = <String>[];
  final anfragen = <({String suche, Verzeichnisart? art, String? weiter, int seite})>[];
  Kontakt? angelegt;

  @override
  Future<List<Postfach>> postfaecher() async => const [ich];

  @override
  Future<List<Kontaktordner>> kontaktordner(String postfach) async => const [Kontaktordner(id: '', name: 'Kontakte', standard: true)];

  @override
  Future<List<Kontakt>> kontakte(String postfach, String ordnerId) async => [
    Kontakt.fromJson({'id': '1', 'vorname': 'Zoe', 'nachname': 'Zürcher', 'emails': [{'adresse': 'zoe@x.ch'}]}),
    Kontakt.fromJson({'id': '2', 'vorname': 'Anna', 'nachname': 'Amrein', 'firma': 'Babsy', 'telefonMobil': '+41 79 000 00 00'}),
  ];

  @override
  Future<Verzeichnisseite> verzeichnis({String suche = '', Verzeichnisart? art, String? weiter, int seite = 100}) async {
    suchen.add(suche);
    anfragen.add((suche: suche, art: art, weiter: weiter, seite: seite));
    final alle = personen?.call(suche, art) ??
        [
          {'id': 'p', 'name': 'Ben Meier', 'email': 'ben@babsy.ch', 'funktion': 'Leitung', 'arten': ['staff']},
        ];
    final ab = weiter == null ? 0 : int.parse(weiter);
    if (neueApi && seite <= 20) {
      return Verzeichnisseite.fromJson({
        'erlaubt': erlaubt,
        'familien': true,
        'personen': alle.take(seite).toList(),
        'weiter': null,
        'gesamt': alle.length,
        'mehr': alle.length > seite,
      });
    }
    return Verzeichnisseite.fromJson({
      'erlaubt': erlaubt,
      'personen': erlaubt ? alle.skip(ab).take(seite).toList() : [],
      'weiter': erlaubt && ab + seite < alle.length ? '${ab + seite}' : null,
      'gesamt': alle.length,
    });
  }

  @override
  Future<Kontakt> kontaktAnlegen(String postfach, String ordnerId, Kontakt k) async => angelegt = k;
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

void groesse(WidgetTester tester) {
  tester.view.physicalSize = const Size(1080, 2340);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

void main() {
  setUpAll(() => initializeDateFormatting('de_CH'));

  testWidgets('Adressbuch nach Buchstaben und Verzeichnis mit Suche', (tester) async {
    groesse(tester);
    final c = FalschesCockpit();
    await tester.pumpWidget(app(const KontakteSeite(), c));
    await tester.pumpAndSettle();
    expect(find.text('A'), findsOneWidget);
    expect(find.text('Z'), findsOneWidget);
    expect(tester.getTopLeft(find.text('Anna Amrein')).dy, lessThan(tester.getTopLeft(find.text('Zoe Zürcher')).dy));

    await tester.tap(find.byTooltip('Suchen'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'zur');
    await tester.pumpAndSettle(const Duration(milliseconds: 400));
    expect(find.text('Anna Amrein'), findsNothing);
    expect(find.text('Zoe Zürcher'), findsOneWidget);
    // Das Verzeichnis fragt einmal nach der Pause, nicht pro Buchstabe.
    expect(c.suchen, ['', 'zur']);

    await tester.tap(find.text('Babsy-Verzeichnis'));
    await tester.pumpAndSettle();
    expect(find.text('Ben Meier'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Ohne Leserecht ein Hinweis statt einer leeren Liste', (tester) async {
    groesse(tester);
    await tester.pumpWidget(app(const KontakteSeite(), FalschesCockpit(erlaubt: false)));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Babsy-Verzeichnis'));
    await tester.pumpAndSettle();
    expect(find.textContaining('keinen Zugriff'), findsOneWidget);
  });

  testWidgets('Person aus dem Verzeichnis übernehmen', (tester) async {
    groesse(tester);
    final c = FalschesCockpit();
    const k = Kontakt(vorname: 'Ben', nachname: 'Meier', emails: [(name: 'Ben Meier', adresse: 'ben@babsy.ch')], telefonMobil: '079 1');
    await tester.pumpWidget(app(const KontaktSeite(kontakt: k, postfach: ich, absender: ich, ordnerId: '', eigen: false), c));
    await tester.pumpAndSettle();
    expect(find.byTooltip('Bearbeiten'), findsNothing);
    await tester.tap(find.byTooltip('Zu meinen Kontakten hinzufügen'));
    await tester.pumpAndSettle();
    expect(c.angelegt?.ersteAdresse, 'ben@babsy.ch');
    expect(find.text('Mobil'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Formular verlangt Name und gültige Adresse', (tester) async {
    groesse(tester);
    final c = FalschesCockpit();
    await tester.pumpWidget(app(const KontaktBearbeitenSeite(postfach: ich, ordnerId: ''), c));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Speichern'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Namen oder eine Firma'), findsOneWidget);
    await tester.enterText(find.widgetWithText(TextField, 'Vorname'), 'Eva');
    await tester.enterText(find.widgetWithText(TextField, 'E-Mail'), 'kaputt');
    await tester.tap(find.text('Speichern'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Keine gültige'), findsOneWidget);
    expect(c.angelegt, isNull);
    await tester.enterText(find.widgetWithText(TextField, 'E-Mail'), 'eva@babsy.ch');
    await tester.tap(find.text('Speichern'));
    await tester.pumpAndSettle();
    expect(c.angelegt?.vorname, 'Eva');
    expect(tester.takeException(), isNull);
  });

  group('Babsy-Verzeichnis: Datenschutz', () {
    final schutz = <Object?>[];

    setUp(() {
      schutz.clear();
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(Bildschirmschutz.kanal, (m) async {
        if (m.method == 'setzen') schutz.add(m.arguments);
        return null;
      });
    });
    tearDown(() => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(Bildschirmschutz.kanal, null));

    List<Map<String, dynamic>> familien(String suche, Verzeichnisart? art) => [
      for (var i = 0; i < 45; i++) {'id': 'e$i', 'name': 'Eva Müller $i', 'mobil': '079 000 00 ${i.toString().padLeft(2, '0')}', 'arten': ['parent']},
    ];

    Future<void> zumVerzeichnis(WidgetTester tester) async {
      await tester.tap(find.text('Babsy-Verzeichnis'));
      await tester.pumpAndSettle();
    }

    Future<void> suchen(WidgetTester tester, String text) async {
      if (find.byType(TextField).evaluate().isEmpty) {
        await tester.tap(find.byTooltip('Suchen'));
        await tester.pumpAndSettle();
      }
      await tester.enterText(find.byType(TextField), text);
      await tester.pumpAndSettle(const Duration(milliseconds: 400));
    }

    testWidgets('«Alle» ohne Suche fragt nur nach Mitarbeitenden', (tester) async {
      groesse(tester);
      final c = FalschesCockpit();
      await tester.pumpWidget(app(const KontakteSeite(), c));
      await tester.pumpAndSettle();
      expect(c.anfragen.single.art, Verzeichnisart.mitarbeitende);
      expect(c.anfragen.single.seite, 100);
      await zumVerzeichnis(tester);
      expect(find.textContaining('Ohne Suche nur Mitarbeitende'), findsOneWidget);
      expect(find.text('Ben Meier'), findsOneWidget);
    });

    testWidgets('Eltern erst ab drei Zeichen, höchstens 20, kein Blättern', (tester) async {
      groesse(tester);
      final c = FalschesCockpit(personen: familien);
      await tester.pumpWidget(app(const KontakteSeite(), c));
      await tester.pumpAndSettle();
      await zumVerzeichnis(tester);
      c.anfragen.clear();

      await tester.ensureVisible(find.widgetWithText(ChoiceChip, 'Eltern'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(ChoiceChip, 'Eltern'));
      await tester.pumpAndSettle();
      expect(c.anfragen, isEmpty);
      expect(find.textContaining('mindestens 3 Zeichen'), findsOneWidget);
      expect(find.textContaining('Eva Müller'), findsNothing);

      await suchen(tester, 'mü');
      expect(c.anfragen, isEmpty);
      expect(find.textContaining('Eva Müller'), findsNothing);

      await suchen(tester, 'mül');
      expect(c.anfragen.single, (suche: 'mül', art: Verzeichnisart.eltern, weiter: null, seite: 20));
      expect(find.textContaining('Suche verfeinern'), findsNothing);
      await tester.drag(find.byType(ListView), const Offset(0, -5000));
      await tester.pumpAndSettle();
      expect(find.textContaining('Mehr als 20 Treffer'), findsOneWidget);
      expect(find.text('Eva Müller 19'), findsOneWidget);
      expect(find.text('Eva Müller 20'), findsNothing);
      // Am Ende der Liste lädt nichts nach.
      expect(c.anfragen, hasLength(1));
      expect(tester.takeException(), isNull);
    });

    testWidgets('«Alle» mit Suche ist ebenfalls gedeckelt', (tester) async {
      groesse(tester);
      final c = FalschesCockpit(personen: familien);
      await tester.pumpWidget(app(const KontakteSeite(), c));
      await tester.pumpAndSettle();
      await zumVerzeichnis(tester);
      await suchen(tester, 'eva');
      expect(c.anfragen.last, (suche: 'eva', art: null, weiter: null, seite: 20));
      await tester.drag(find.byType(ListView), const Offset(0, -5000));
      await tester.pumpAndSettle();
      expect(find.textContaining('Suche verfeinern'), findsOneWidget);
      expect(c.anfragen.where((a) => a.weiter != null), isEmpty);
    });

    testWidgets('Neueres Cockpit: «mehr» ohne Cursor zeigt den Hinweis', (tester) async {
      groesse(tester);
      final c = FalschesCockpit(personen: familien, neueApi: true);
      await tester.pumpWidget(app(const KontakteSeite(), c));
      await tester.pumpAndSettle();
      await zumVerzeichnis(tester);
      await suchen(tester, 'eva');
      expect(c.anfragen.last, (suche: 'eva', art: null, weiter: null, seite: 20));
      await tester.drag(find.byType(ListView), const Offset(0, -5000));
      await tester.pumpAndSettle();
      expect(find.textContaining('Mehr als 20 Treffer'), findsOneWidget);
    });

    testWidgets('Mitarbeitende blättern weiter', (tester) async {
      groesse(tester);
      final c = FalschesCockpit(
        personen: (s, a) => [
          for (var i = 0; i < 150; i++) {'id': 's$i', 'name': 'Team $i', 'arten': ['staff']},
        ],
      );
      await tester.pumpWidget(app(const KontakteSeite(), c));
      await tester.pumpAndSettle();
      await zumVerzeichnis(tester);
      await tester.drag(find.byType(ListView), const Offset(0, -8000));
      await tester.pumpAndSettle();
      expect(c.anfragen.last.weiter, '100');
      expect(find.textContaining('Suche verfeinern'), findsNothing);
    });

    testWidgets('Bildschirmschutz nur im Verzeichnis', (tester) async {
      groesse(tester);
      await tester.pumpWidget(app(const KontakteSeite(), FalschesCockpit()));
      await tester.pumpAndSettle();
      expect(schutz, isEmpty);
      await zumVerzeichnis(tester);
      expect(schutz, [true]);
      await tester.tap(find.text('Meine Kontakte'));
      await tester.pumpAndSettle();
      expect(schutz, [true, false]);
      expect(Bildschirmschutz.anzahl, 0);
    });

    testWidgets('Eltern und Babysitter lassen sich nicht übernehmen', (tester) async {
      groesse(tester);
      final c = FalschesCockpit();
      const k = Kontakt(vorname: 'Eva', nachname: 'Müller', telefonMobil: '079 1');
      await tester.pumpWidget(app(const KontaktSeite(kontakt: k, postfach: ich, absender: ich, ordnerId: '', eigen: false, uebernehmen: false), c));
      await tester.pumpAndSettle();
      expect(find.byTooltip('Zu meinen Kontakten hinzufügen'), findsNothing);
      expect(find.textContaining('Datenschutzgründen'), findsOneWidget);
      expect(find.text('Mobil'), findsOneWidget);
      expect(schutz, [true]);
      await tester.pumpWidget(const SizedBox());
      expect(schutz, [true, false]);
      expect(c.angelegt, isNull);
    });

    testWidgets('Aus der Liste: Eltern ohne, Mitarbeitende mit Übernehmen', (tester) async {
      groesse(tester);
      final c = FalschesCockpit(
        personen: (s, a) => [
          {'id': 'e', 'name': 'Eva Müller', 'mobil': '079 1', 'arten': ['parent']},
          {'id': 'b', 'name': 'Ben Müller', 'email': 'ben@babsy.ch', 'arten': ['staff']},
        ],
      );
      await tester.pumpWidget(app(const KontakteSeite(), c));
      await tester.pumpAndSettle();
      await zumVerzeichnis(tester);
      await suchen(tester, 'müller');
      await tester.tap(find.text('Eva Müller'));
      await tester.pumpAndSettle();
      expect(find.byTooltip('Zu meinen Kontakten hinzufügen'), findsNothing);
      await tester.tap(find.byType(BackButton));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Ben Müller'));
      await tester.pumpAndSettle();
      expect(find.byTooltip('Zu meinen Kontakten hinzufügen'), findsOneWidget);
      expect(Bildschirmschutz.anzahl, 2);
    });
  });
}
