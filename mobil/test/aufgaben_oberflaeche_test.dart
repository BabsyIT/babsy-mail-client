import 'package:babsy_mail/daten/aufgaben_modelle.dart';
import 'package:babsy_mail/daten/cockpit.dart';
import 'package:babsy_mail/oberflaeche/aufgabe.dart';
import 'package:babsy_mail/oberflaeche/aufgaben.dart';
import 'package:cupertino_ui/cupertino_ui.dart' show GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart' show GlobalWidgetsLocalizations;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

class FalschesCockpit extends Cockpit {
  FalschesCockpit({this.fehlerBeimAendern = false}) : super('t', () {});
  final bool fehlerBeimAendern;
  final aenderungen = <Map<String, dynamic>>[];
  final angelegt = <String>[];
  final _liste = [
    Aufgabe.fromJson({'id': '1', 'listeId': 'l1', 'titel': 'Offerte schreiben', 'faellig': '2020-01-01'}),
    Aufgabe.fromJson({'id': '2', 'listeId': 'l1', 'titel': 'Znüni bestellen', 'wichtigkeit': 'high'}),
  ];

  @override
  Future<List<Aufgabenliste>> aufgabenlisten() async => [
    Aufgabenliste.fromJson({'id': 'l2', 'name': 'Gekennzeichnete E-Mail', 'art': 'flaggedEmails'}),
    Aufgabenliste.fromJson({'id': 'l1', 'name': 'Aufgaben', 'art': 'defaultList'}),
  ];

  @override
  Future<List<Aufgabe>> aufgaben(String listeId, {bool erledigte = false}) async => listeId == 'l1' ? _liste : [];

  @override
  Future<List<CockpitAufgabe>> cockpitAufgaben() async => [
    CockpitAufgabe.fromJson({'art': 'spesen', 'titel': 'Spesenanträge bewilligen', 'anzahl': 3, 'url': 'https://cockpit.babsy.ch/spesen'})!,
  ];

  @override
  Future<Aufgabe> aufgabeAendern(String listeId, String id, Map<String, dynamic> aenderung) async {
    aenderungen.add(aenderung);
    if (fehlerBeimAendern) throw const CockpitFehler('Kaputt');
    final alt = _liste.firstWhere((a) => a.id == id);
    return Aufgabe.fromJson({
      'id': id,
      'listeId': listeId,
      'titel': aenderung['titel'] ?? alt.titel,
      'status': aenderung['status'] ?? alt.status.wert,
      'wichtigkeit': aenderung['wichtigkeit'] ?? (alt.wichtig ? 'high' : 'normal'),
    });
  }

  @override
  Future<Aufgabe> aufgabeAnlegen(String listeId, Map<String, dynamic> eingabe) async {
    angelegt.add(eingabe['titel'] as String);
    return Aufgabe.fromJson({'id': 'neu', 'listeId': listeId, 'titel': eingabe['titel']});
  }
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

  testWidgets('Standardliste, Cockpit-Karte, abhaken, wichtig, schnell anlegen', (tester) async {
    groesse(tester);
    final c = FalschesCockpit();
    await tester.pumpWidget(app(const AufgabenSeite(), c));
    await tester.pumpAndSettle();
    // Die Standardliste, nicht die erste in der Reihenfolge
    expect(find.text('Aufgaben'), findsOneWidget);
    expect(find.text('Offen im Cockpit'), findsOneWidget);
    expect(find.text('3'), findsOneWidget);
    expect(find.text('Offerte schreiben'), findsOneWidget);

    await tester.tap(find.byTooltip('Als erledigt markieren').first);
    await tester.pumpAndSettle();
    expect(c.aenderungen.last, {'status': 'completed'});
    // Ohne «Erledigte anzeigen» verschwindet sie.
    expect(find.text('Offerte schreiben'), findsNothing);

    await tester.tap(find.byTooltip('Nicht mehr wichtig'));
    await tester.pumpAndSettle();
    expect(c.aenderungen.last, {'wichtigkeit': 'normal'});

    await tester.enterText(find.widgetWithText(TextField, 'Aufgabe hinzufügen'), 'Neue Sache');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(c.angelegt, ['Neue Sache']);
    expect(find.text('Neue Sache'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Fehler beim Abhaken setzt zurück', (tester) async {
    groesse(tester);
    await tester.pumpWidget(app(const AufgabenSeite(), FalschesCockpit(fehlerBeimAendern: true)));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Als erledigt markieren').first);
    await tester.pumpAndSettle();
    expect(find.text('Offerte schreiben'), findsOneWidget);
    expect(find.text('Kaputt'), findsOneWidget);
  });

  testWidgets('Geöffnete Aufgabe speichert nur Geändertes beim Zurückgehen', (tester) async {
    groesse(tester);
    final c = FalschesCockpit();
    final a = Aufgabe.fromJson({'id': '1', 'listeId': 'l1', 'titel': 'Offerte schreiben', 'faellig': '2026-12-20', 'notiz': 'x'});
    Object? ergebnis = 'nichts';
    await tester.pumpWidget(
      app(
        Builder(
          builder: (context) => TextButton(
            onPressed: () async => ergebnis = await Navigator.of(context).push<Object>(MaterialPageRoute(builder: (_) => AufgabeSeite(aufgabe: a))),
            child: const Text('öffnen'),
          ),
        ),
        c,
      ),
    );
    await tester.tap(find.text('öffnen'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Fällig'), findsOneWidget);

    // Unverändert zurück: kein Aufruf
    await tester.tap(find.byType(BackButton));
    await tester.pumpAndSettle();
    expect(c.aenderungen, isEmpty);
    expect(ergebnis, isNull);

    await tester.tap(find.text('öffnen'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Fälligkeit entfernen'));
    await tester.tap(find.byTooltip('Als wichtig markieren'));
    await tester.pump();
    await tester.tap(find.byType(BackButton));
    await tester.pumpAndSettle();
    expect(c.aenderungen.single, {'wichtigkeit': 'high', 'faellig': null});
    expect(ergebnis, isA<Aufgabe>());
    expect(tester.takeException(), isNull);
  });
}
