/// Reine Hilfsfunktionen für die Anzeige — ohne Flutter, damit sie sich
/// einfach testen lassen.
library;

import 'package:intl/intl.dart';

/// Zeit in der Liste wie Outlook mobil: heute die Uhrzeit, gestern
/// «Gestern», in den letzten sechs Tagen der Wochentag, sonst das Datum.
String zeitKurz(DateTime? t, DateTime jetzt) {
  if (t == null) return '';
  // Tage als `DateTime.utc` zählen: Lokal hat der Tag der Zeitumstellung 23
  // oder 25 Stunden, und `inDays` läge danach um einen Tag daneben.
  final heute = DateTime.utc(jetzt.year, jetzt.month, jetzt.day);
  final tag = DateTime.utc(t.year, t.month, t.day);
  final tage = heute.difference(tag).inDays;
  if (tage <= 0) return DateFormat.Hm('de_CH').format(t);
  if (tage == 1) return 'Gestern';
  if (tage < 7) return DateFormat.EEEE('de_CH').format(t);
  if (t.year == jetzt.year) return DateFormat('d. MMM', 'de_CH').format(t);
  return DateFormat('d.M.yy', 'de_CH').format(t);
}

/// Datum und Zeit im Kopf der geöffneten Mail.
String zeitLang(DateTime? t) => t == null ? '' : DateFormat("EEEE, d. MMMM y 'um' HH:mm", 'de_CH').format(t);

/// Bis zu zwei Anfangsbuchstaben für das runde Bild.
String initialen(String name) {
  final teile = name
      // «Name <adresse>»: nur der Name. Bei einer reinen Adresse zählt die
      // Domain nicht: anna.muster@babsy.ch → AM.
      .replaceAll(RegExp(r'\s*[<(].*$'), '')
      .replaceAll(RegExp(r'@\S*'), ' ')
      .replaceAll(RegExp(r'[<>"(),.@_-]'), ' ')
      .split(RegExp(r'\s+'))
      .where((t) => t.isNotEmpty && RegExp(r'[A-Za-zÀ-ÿ0-9]').hasMatch(t[0]))
      .toList();
  if (teile.isEmpty) return '?';
  if (teile.length == 1) return teile.first.substring(0, 1).toUpperCase();
  return (teile.first[0] + teile.last[0]).toUpperCase();
}

/// Feste Farbe je Name, damit dieselbe Person immer gleich aussieht. Nur
/// Farben, auf denen weisse Schrift lesbar bleibt.
const avatarFarben = [0xFF00808B, 0xFFA71A80, 0xFF2F6B9A, 0xFF6B5B95, 0xFF8A5A00, 0xFF3D7A3D, 0xFFB03A48, 0xFF505A64];

int avatarFarbe(String schluessel) {
  var h = 0;
  for (final c in schluessel.toLowerCase().codeUnits) {
    h = (h * 31 + c) & 0x7fffffff;
  }
  return avatarFarben[h % avatarFarben.length];
}

String groesse(int bytes) {
  if (bytes < 1024) return '$bytes B';
  if (bytes < 1024 * 1024) return '${(bytes / 1024).round()} KB';
  return '${(bytes / 1024 / 1024).toStringAsFixed(1).replaceAll('.', ',')} MB';
}

String betreffOderLeer(String betreff) => betreff.trim().isEmpty ? '(Kein Betreff)' : betreff;

/// Wie `ausfuehrbar()` in `src-tauri/src/cockpit.rs`, dazu Android- und
/// iOS-Pakete und Profile: Solche Anlagen öffnet die App nie.
bool ausfuehrbar(String name) {
  const endungen = {
    'exe', 'com', 'bat', 'cmd', 'msi', 'msix', 'msixbundle', 'appx', 'appxbundle', 'msp', 'mst', 'ps1',
    'ps1xml', 'psm1', 'psd1', 'psc1', 'vb', 'vbs', 'vbe', 'js', 'jse', 'ws', 'wsf', 'wsh', 'hta', 'scr',
    'sct', 'pif', 'cpl', 'msc', 'gadget', 'diagcab', 'xbap', 'application', 'appref-ms', 'xll', 'jar',
    'lnk', 'url', 'website', 'scf', 'settingcontent-ms', 'library-ms', 'reg', 'inf', 'chm', 'vhd', 'vhdx',
    'img', 'iso',
    'app', 'command', 'terminal', 'webloc', 'inetloc', 'fileloc', 'workflow', 'pkg', 'dmg',
    'sh', 'desktop', 'appimage', 'deb', 'rpm',
    'py', 'pyw', 'pl', 'rb',
    'html', 'htm', 'xhtml', 'mht', 'mhtml', 'svg',
    // Telefon: Android-Pakete, iOS-Apps und Konfigurationsprofile
    'apk', 'apks', 'aab', 'xapk', 'ipa', 'mobileconfig',
  };
  final n = name.replaceAll(RegExp(r'[. ]+$'), '');
  final punkt = n.lastIndexOf('.');
  if (punkt < 0) return false;
  return endungen.contains(n.substring(punkt + 1).toLowerCase());
}

/// Inhaltssicherheit für den Mailtext: keine Skripte, keine Verbindungen,
/// Bilder aus dem Netz erst nach «Bilder herunterladen». Wie `mailCsp` im
/// Desktopprogramm.
String mailCsp(bool bilder) {
  final img = bilder ? 'data: cid: blob: https:' : 'data: cid: blob:';
  return "default-src 'none'; img-src $img; style-src 'unsafe-inline'; font-src data:";
}

/// Das Dokument für den Lesebereich. HTML und CSS kommen vom Cockpit schon
/// bereinigt; die CSP sperrt trotzdem alles, was nicht Text und Bild ist.
String mailDokument({required String html, required String css, required bool dunkel, required bool bilder}) {
  final text = dunkel ? '#e8e8e8' : '#1f2323';
  final link = dunkel ? '#66cbd2' : '#00808b';
  final zitat = dunkel ? '#bbb' : '#555';
  return '<!doctype html><html><head><meta charset="utf-8">'
      '<meta http-equiv="Content-Security-Policy" content="${mailCsp(bilder)}">'
      '<meta name="viewport" content="width=device-width, initial-scale=1">'
      '<style>'
      'html,body{margin:0;background:transparent;color:$text}'
      'body{padding:4px 16px 32px;font:16px/1.45 Calibri,Carlito,sans-serif;word-wrap:break-word;overflow-wrap:anywhere}'
      'p{margin:0 0 .9em}a{color:$link}img{max-width:100%;height:auto}'
      'table{max-width:100%}'
      'blockquote{margin:0 0 0 .6em;padding-left:.8em;border-left:2px solid #89cdd3;color:$zitat}'
      '$css'
      '</style></head><body>$html</body></html>';
}

String _escape(String s) =>
    s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/// Getippter Text als HTML: Absätze und Zeilenumbrüche bleiben, nichts wird
/// als Auszeichnung gelesen.
String textAlsHtml(String text) {
  final absaetze = text.trimRight().split(RegExp(r'\n{2,}'));
  return absaetze.map((a) => '<p>${_escape(a).replaceAll('\n', '<br>')}</p>').join();
}

/// Der eigene Text vor dem Zitat, das Graph für Antwort und Weiterleitung in
/// den Entwurf legt. Steht im Entwurf ein ganzes Dokument, kommt der Text an
/// den Anfang des `body`.
String mitText(String entwurfHtml, String text) {
  final eigen = '<div>${textAlsHtml(text)}</div>';
  final body = RegExp(r'<body[^>]*>', caseSensitive: false).firstMatch(entwurfHtml);
  if (body == null) return eigen + entwurfHtml;
  return entwurfHtml.substring(0, body.end) + eigen + entwurfHtml.substring(body.end);
}

/// Adressen aus einem Eingabefeld: getrennt mit Komma, Strichpunkt oder
/// Leerzeichen; `Name <a@b.ch>` ergibt `a@b.ch`.
List<String> adressenAus(String eingabe) {
  final treffer = RegExp(r'[^\s<>,;"]+@[^\s<>,;"]+\.[^\s<>,;"]+').allMatches(eingabe);
  final gesehen = <String>{};
  return [
    for (final t in treffer)
      if (gesehen.add(t.group(0)!.toLowerCase())) t.group(0)!,
  ];
}
