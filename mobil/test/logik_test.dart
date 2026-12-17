import 'dart:math';

import 'package:babsy_mail/daten/cockpit.dart';
import 'package:babsy_mail/daten/modelle.dart';
import 'package:babsy_mail/logik/anzeige.dart';
import 'package:babsy_mail/logik/pkce.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

void main() {
  setUpAll(() => initializeDateFormatting('de_CH'));

  group('PKCE', () {
    test('Prüfwert nach RFC 7636, Anhang B', () {
      expect(pruefwert('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
    });
    test('Zufall ist URL-sicher ohne Füllzeichen', () {
      final z = zufall(32, Random(1));
      expect(z, matches(RegExp(r'^[A-Za-z0-9_-]{43}$')));
    });
    test('Anmeldeadresse trägt PKCE und state', () {
      final u = autorisierung(challenge: 'abc', state: 'xyz');
      expect(u.host, 'login.microsoftonline.com');
      expect(u.queryParameters['code_challenge_method'], 'S256');
      expect(u.queryParameters['code_challenge'], 'abc');
      expect(u.queryParameters['state'], 'xyz');
      // Wie ANMELDE_BEREICHE im Cockpit, sonst AADSTS65001 beim Einlösen.
      final bereiche = u.queryParameters['scope']!.split(' ');
      for (final b in ['Contacts.ReadWrite', 'Tasks.ReadWrite', 'Mail.ReadWrite.Shared', 'offline_access']) {
        expect(bereiche, contains(b));
      }
      expect(bereiche, isNot(contains('')));
    });
    test('Rückleitung wird erkannt', () {
      expect(istRueckleitung(Uri.parse('https://login.microsoftonline.com/common/oauth2/nativeclient?code=1')), isTrue);
      expect(istRueckleitung(Uri.parse('https://login.microsoftonline.com/common/oauth2/v2.0/authorize')), isFalse);
      expect(istRueckleitung(Uri.parse('https://boese.example/common/oauth2/nativeclient')), isFalse);
    });
  });

  group('Anzeige', () {
    final jetzt = DateTime(2026, 12, 16, 15);
    test('Zeit in der Liste', () {
      expect(zeitKurz(DateTime(2026, 12, 16, 9, 5), jetzt), '09:05');
      expect(zeitKurz(DateTime(2026, 12, 15, 9), jetzt), 'Gestern');
      expect(zeitKurz(DateTime(2026, 12, 12, 9), jetzt), 'Samstag');
      expect(zeitKurz(DateTime(2025, 1, 3), jetzt), '3.1.25');
      expect(zeitKurz(null, jetzt), '');
    });
    test('Initialen', () {
      expect(initialen('Stefan Müller'), 'SM');
      expect(initialen('info@babsy.ch'), 'I');
      expect(initialen('anna.muster@babsy.ch'), 'AM');
      expect(initialen('Anna Muster <anna@babsy.ch>'), 'AM');
      expect(initialen('Anna'), 'A');
      expect(initialen(''), '?');
    });
    test('Grösse', () {
      expect(groesse(500), '500 B');
      expect(groesse(2048), '2 KB');
      expect(groesse(1572864), '1,5 MB');
    });
    test('Ausführbares wird erkannt', () {
      for (final n in ['setup.exe', 'App.APK', 'profil.mobileconfig', 'x.pdf.exe', 'rechnung.html', 'a.js. ']) {
        expect(ausfuehrbar(n), isTrue, reason: n);
      }
      for (final n in ['rechnung.pdf', 'bild.jpg', 'ohne_endung', 'exe']) {
        expect(ausfuehrbar(n), isFalse, reason: n);
      }
    });
    test('CSP sperrt Skripte, Bilder aus dem Netz erst auf Wunsch', () {
      expect(mailCsp(false), contains("default-src 'none'"));
      expect(mailCsp(false), isNot(contains('https:')));
      expect(mailCsp(true), contains('https:'));
      expect(mailDokument(html: '<p>x</p>', css: '', dunkel: false, bilder: false), contains(mailCsp(false)));
    });
    test('Getippter Text wird nie als HTML gelesen', () {
      expect(textAlsHtml('<b>a</b>\nb\n\nc'), '<p>&lt;b&gt;a&lt;/b&gt;<br>b</p><p>c</p>');
    });
    test('Eigener Text kommt vor das Zitat', () {
      expect(mitText('<html><body class="x"><p>Zitat</p></body></html>', 'Hallo'),
          '<html><body class="x"><div><p>Hallo</p></div><p>Zitat</p></body></html>');
      expect(mitText('<p>Zitat</p>', 'Hallo'), '<div><p>Hallo</p></div><p>Zitat</p>');
    });
    test('Adressen aus dem Eingabefeld', () {
      expect(adressenAus('Anna <anna@babsy.ch>, ben@babsy.ch; ANNA@babsy.ch  kein-mail'), ['anna@babsy.ch', 'ben@babsy.ch']);
      expect(adressenAus(''), isEmpty);
    });
  });

  group('Modelle', () {
    test('Nachricht aus dem Cockpit', () {
      final n = Nachricht.fromJson({
        'id': '1',
        'subject': 'Hallo',
        'from': {'name': 'Anna', 'address': 'anna@babsy.ch'},
        'toRecipients': ['ben@babsy.ch'],
        'receivedAt': '2026-12-16T08:00:00Z',
        'isRead': false,
        'hasAttachments': true,
        'preview': 'Text',
        'importance': 'high',
        'flag': 'flagged',
      });
      expect(n.von?.anzeige, 'Anna');
      expect(n.wichtig, isTrue);
      expect(n.kennzeichnung, Kennzeichnung.gekennzeichnet);
      expect(n.empfangen, isNotNull);
      expect(n.ordnerId, isNull);
      final k = n.kopie(gelesen: true);
      expect(k.gelesen, isTrue);
      expect(k.kennzeichnung, Kennzeichnung.gekennzeichnet);
    });
    test('Fehlende Felder älterer Cockpits', () {
      final n = Nachricht.fromJson({'id': '2'});
      expect(n.betreff, '');
      expect(n.von, isNull);
      expect(n.kennzeichnung, Kennzeichnung.keine);
      final o = Ordner.fromJson({'id': 'i', 'displayName': 'Posteingang', 'isInbox': true});
      expect(o.wellKnown, 'inbox');
    });
    test('Entwurf mit Anlagen', () {
      final e = Entwurf.fromJson({
        'id': 'e',
        'to': ['a@b.ch'],
        'cc': [],
        'subject': 'AW: x',
        'html': '<p/>',
        'attachments': [
          {'id': 'a1', 'name': 'x.pdf', 'size': 10},
        ],
      });
      expect(e.an, ['a@b.ch']);
      expect(e.anlagen.single.name, 'x.pdf');
      expect(EntwurfArt.allen.wert, 'replyAll');
    });
  });

  test('Nur erlaubte Pfade im Cockpit', () {
    expect(erlaubterPfad('/api/mailbox-client/messages'), isTrue);
    expect(erlaubterPfad('/api/mailbox-client/../admin'), isFalse);
    expect(erlaubterPfad('/api/admin/users'), isFalse);
    expect(erlaubterPfad('https://boese.example/api/mailbox-client/x'), isFalse);
  });
}
