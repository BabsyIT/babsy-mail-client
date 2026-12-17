import 'dart:io';

import 'package:babsy_mail/daten/sitzung.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late Directory temp;
  late int webGeloescht;

  ProviderContainer behaelter({bool webScheitert = false}) {
    final c = ProviderContainer(
      overrides: [
        tempOrdnerProvider.overrideWithValue(() async => temp),
        webDatenLoeschenProvider.overrideWithValue(() async {
          webGeloescht++;
          if (webScheitert) throw StateError('kein Webview');
        }),
      ],
    );
    addTearDown(c.dispose);
    return c;
  }

  setUp(() async {
    temp = await Directory.systemTemp.createTemp('babsy_abmelden');
    webGeloescht = 0;
    FlutterSecureStorage.setMockInitialValues({'cockpit-sitzung': 'geheim', 'cockpit-email': 'anna@babsy.ch'});
  });
  tearDown(() async {
    if (await temp.exists()) await temp.delete(recursive: true);
  });

  test('Vergessen löscht Token, Anlagen und Webdaten', () async {
    final anlagen = anlagenOrdner(temp);
    await Directory('${anlagen.path}/unter').create(recursive: true);
    await File('${anlagen.path}/Lohnabrechnung.pdf').writeAsString('vertraulich');
    await File('${anlagen.path}/unter/b.txt').writeAsString('x');
    final andere = await File('${temp.path}/andere.txt').writeAsString('bleibt');

    final c = behaelter();
    expect((await c.read(sitzungProvider.future))?.email, 'anna@babsy.ch');
    await c.read(sitzungProvider.notifier).vergessen();

    expect(await anlagen.exists(), isFalse);
    expect(await andere.exists(), isTrue);
    expect(webGeloescht, 1);
    expect(c.read(sitzungProvider).value, isNull);
    expect(await const FlutterSecureStorage().read(key: 'cockpit-sitzung'), isNull);
  });

  test('Ohne Anlagenordner und mit scheiterndem Webview trotzdem abgemeldet', () async {
    final c = behaelter(webScheitert: true);
    await c.read(sitzungProvider.future);
    await c.read(sitzungProvider.notifier).vergessen();
    expect(webGeloescht, 1);
    expect(c.read(sitzungProvider).value, isNull);
    expect(await const FlutterSecureStorage().read(key: 'cockpit-sitzung'), isNull);
  });
}
