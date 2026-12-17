import 'package:babsy_mail/daten/cockpit.dart';
import 'package:babsy_mail/daten/modelle.dart';
import 'package:babsy_mail/daten/personen_modelle.dart';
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
  FalschesCockpit({this.erlaubt = true}) : super('t', () {});
  final bool erlaubt;
  final suchen = <String>[];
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
    return Verzeichnisseite.fromJson({
      'erlaubt': erlaubt,
      'personen': erlaubt
          ? [
              {'id': 'p', 'name': 'Ben Meier', 'email': 'ben@babsy.ch', 'funktion': 'Leitung', 'arten': ['staff']},
            ]
          : [],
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
}
