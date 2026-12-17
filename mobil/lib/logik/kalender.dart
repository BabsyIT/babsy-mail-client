/// Reine Kalenderlogik ohne Flutter: Tage zuordnen, Zeiten beschriften,
/// Überlappungen im Tagesraster auflösen.
library;

import 'package:intl/intl.dart';

import '../daten/kalender_modelle.dart';

/// Mitternacht des Tages als Wandzeit (`DateTime.utc`, siehe
/// `kalender_modelle.dart`). Nimmt auch lokale Zeiten wie `DateTime.now()`
/// oder die Datumswahl und gibt dann dieselben Felder als Wandzeit zurück.
DateTime tagVon(DateTime t) => DateTime.utc(t.year, t.month, t.day);

/// Tage über Kalenderdaten zählen, nicht über Stunden; Ergebnis als Wandzeit.
DateTime plusTage(DateTime t, int n) => DateTime.utc(t.year, t.month, t.day + n, t.hour, t.minute);

/// Ganze Kalendertage von [a] bis [b] (nur das Datum zählt).
int tageZwischen(DateTime a, DateTime b) => tagVon(b).difference(tagVon(a)).inDays;

/// Termin auf den Tag [tag] verschieben, wie in Outlook: Ganztägiges behält
/// die Zahl der Tage, sonst bleiben Uhrzeit und Dauer (in Wandzeit).
(DateTime, DateTime) aufTagVerschoben(DateTime beginn, DateTime ende, {required bool ganztaegig, required DateTime tag}) {
  if (ganztaegig) {
    final neu = tagVon(tag);
    return (neu, plusTage(neu, tageZwischen(beginn, ende)));
  }
  final dauer = wandzeit(ende).difference(wandzeit(beginn));
  final neu = DateTime.utc(tag.year, tag.month, tag.day, beginn.hour, beginn.minute);
  return (neu, neu.add(dauer));
}

/// Beginnzeit ändern, die Dauer (in Wandzeit) bleibt.
(DateTime, DateTime) aufZeitVerschoben(DateTime beginn, DateTime ende, {required int stunde, required int minute}) {
  final dauer = wandzeit(ende).difference(wandzeit(beginn));
  final neu = DateTime.utc(beginn.year, beginn.month, beginn.day, stunde, minute);
  return (neu, neu.add(dauer));
}

/// Montag der Woche (wie im deutschen Kalender).
DateTime wochenBeginn(DateTime t) => tagVon(plusTage(t, -(t.weekday - DateTime.monday)));

bool gleicherTag(DateTime a, DateTime b) => a.year == b.year && a.month == b.month && a.day == b.day;

/// Die Tage, die ein Termin berührt. Das Ende zählt nicht mit: Ein ganztägiger
/// Termin am 14. endet am 15. um 00:00, einer bis 00:00 gehört nicht mehr
/// zum Folgetag.
List<DateTime> tageDes(Termin t) {
  final erster = tagVon(t.beginn);
  final letzterMoment = t.ende.isAfter(t.beginn) ? t.ende.subtract(const Duration(minutes: 1)) : t.beginn;
  final letzter = tagVon(letzterMoment);
  final tage = <DateTime>[];
  for (var d = erster; !d.isAfter(letzter); d = plusTage(d, 1)) {
    tage.add(d);
    if (tage.length > 400) break; // Schutz vor kaputten Daten
  }
  return tage;
}

/// Läuft über den ganzen Tag (ganztägig oder mehrtägig über Mitternacht).
bool ganzerTag(Termin t, DateTime tag) {
  if (t.ganztaegig) return true;
  final beginnTag = tagVon(tag);
  final endeTag = plusTage(beginnTag, 1);
  return !t.beginn.isAfter(beginnTag) && !t.ende.isBefore(endeTag);
}

/// Ganztägiges zuerst, dann nach Beginn, dann nach Ende.
int terminReihenfolge(Termin a, Termin b) {
  if (a.ganztaegig != b.ganztaegig) return a.ganztaegig ? -1 : 1;
  final c = a.beginn.compareTo(b.beginn);
  return c != 0 ? c : a.ende.compareTo(b.ende);
}

/// Termine je Tag, nur Tage in [von, bis).
Map<DateTime, List<Termin>> nachTagen(Iterable<Termin> termine, DateTime von, DateTime bis) {
  final m = <DateTime, List<Termin>>{};
  for (final t in termine) {
    for (final d in tageDes(t)) {
      if (d.isBefore(von) || !d.isBefore(bis)) continue;
      (m[d] ??= []).add(t);
    }
  }
  for (final l in m.values) {
    l.sort(terminReihenfolge);
  }
  return m;
}

String _hm(DateTime t) => DateFormat.Hm('de_CH').format(t);

/// Zeit in der Liste für einen Tag: «09:00 – 10:30», «Ganztägig», bei
/// mehrtägigen Terminen «ab 22:00» bzw. «bis 08:00».
String zeitspanne(Termin t, DateTime tag) {
  if (ganzerTag(t, tag)) return 'Ganztägig';
  final beginntHeute = gleicherTag(t.beginn, tag);
  final endetHeute = gleicherTag(t.ende, tag);
  if (beginntHeute && endetHeute) {
    return t.beginn == t.ende ? _hm(t.beginn) : '${_hm(t.beginn)} – ${_hm(t.ende)}';
  }
  if (beginntHeute) return 'ab ${_hm(t.beginn)}';
  return 'bis ${_hm(t.ende)}';
}

/// Lange Fassung im geöffneten Termin.
String zeitspanneLang(Termin t) {
  final datum = DateFormat('EEEE, d. MMMM y', 'de_CH');
  if (t.ganztaegig) {
    final letzter = plusTage(tagVon(t.ende), -1);
    if (!letzter.isAfter(tagVon(t.beginn))) return '${datum.format(t.beginn)}\nGanztägig';
    return '${datum.format(t.beginn)} –\n${datum.format(letzter)}\nGanztägig';
  }
  if (gleicherTag(t.beginn, t.ende)) return '${datum.format(t.beginn)}\n${_hm(t.beginn)} – ${_hm(t.ende)}';
  return '${datum.format(t.beginn)}, ${_hm(t.beginn)} –\n${datum.format(t.ende)}, ${_hm(t.ende)}';
}

/// Kopf eines Tages in der Agenda: «Heute · Mittwoch, 16. Dezember».
String tagesKopf(DateTime tag, DateTime heute) {
  final text = DateFormat(tag.year == heute.year ? 'EEEE, d. MMMM' : 'EEEE, d. MMMM y', 'de_CH').format(tag);
  final h = tagVon(heute);
  if (gleicherTag(tag, h)) return 'Heute · $text';
  if (gleicherTag(tag, plusTage(h, 1))) return 'Morgen · $text';
  if (gleicherTag(tag, plusTage(h, -1))) return 'Gestern · $text';
  return text;
}

String erinnerungText(int? minuten) {
  if (minuten == null) return 'Keine Erinnerung';
  if (minuten == 0) return 'Bei Beginn';
  if (minuten < 60) return '$minuten Minuten vorher';
  if (minuten % 10080 == 0) return minuten == 10080 ? '1 Woche vorher' : '${minuten ~/ 10080} Wochen vorher';
  if (minuten % 1440 == 0) return minuten == 1440 ? '1 Tag vorher' : '${minuten ~/ 1440} Tage vorher';
  if (minuten % 60 == 0) return minuten == 60 ? '1 Stunde vorher' : '${minuten ~/ 60} Stunden vorher';
  return '$minuten Minuten vorher';
}

/// Auswahl im Formular, wie in Outlook.
const erinnerungen = <int?>[null, 0, 5, 15, 30, 60, 120, 1440, 2880, 10080];

String antwortText(Antwortstatus a) => switch (a) {
  Antwortstatus.zugesagt => 'Zugesagt',
  Antwortstatus.vorlaeufig => 'Mit Vorbehalt',
  Antwortstatus.abgelehnt => 'Abgelehnt',
  Antwortstatus.organisator => 'Organisator',
  Antwortstatus.offen || Antwortstatus.keine => 'Keine Antwort',
};

/// Platz eines Termins im Tagesraster: Spalte und Spaltenzahl seiner Gruppe.
class Platz {
  const Platz(this.spalte, this.spalten);
  final int spalte;
  final int spalten;
}

/// Überlappende Termine nebeneinander, wie in Outlook: Termine, die sich
/// (auch über Dritte) überschneiden, bilden eine Gruppe; jeder bekommt die
/// erste freie Spalte, alle in der Gruppe teilen sich die Breite.
Map<Termin, Platz> plaetze(List<Termin> termine) {
  final sortiert = [...termine]..sort(terminReihenfolge);
  final ergebnis = <Termin, Platz>{};
  var gruppe = <Termin>[];
  var spaltenEnde = <DateTime>[];
  DateTime? gruppenEnde;
  final spalteVon = <Termin, int>{};

  void abschliessen() {
    for (final t in gruppe) {
      ergebnis[t] = Platz(spalteVon[t]!, spaltenEnde.length);
    }
    gruppe = [];
    spaltenEnde = [];
    gruppenEnde = null;
  }

  for (final t in sortiert) {
    // Kurze Termine brauchen im Raster trotzdem Platz für eine Zeile Text.
    final ende = t.ende.difference(t.beginn).inMinutes < 20 ? t.beginn.add(const Duration(minutes: 20)) : t.ende;
    if (gruppenEnde != null && !t.beginn.isBefore(gruppenEnde!)) abschliessen();
    var spalte = spaltenEnde.indexWhere((e) => !t.beginn.isBefore(e));
    if (spalte < 0) {
      spalte = spaltenEnde.length;
      spaltenEnde.add(ende);
    } else {
      spaltenEnde[spalte] = ende;
    }
    spalteVon[t] = spalte;
    gruppe.add(t);
    if (gruppenEnde == null || ende.isAfter(gruppenEnde!)) gruppenEnde = ende;
  }
  abschliessen();
  return ergebnis;
}

/// Farbe eines Kalenders: aus Outlook, sonst aus der Babsy-Reihe.
int kalenderFarbe(String? hex, int index) {
  const reihe = [0xFF009FAD, 0xFFA71A80, 0xFF2F6B9A, 0xFF8A5A00, 0xFF3D7A3D, 0xFFB03A48];
  final m = hex == null ? null : RegExp(r'^#?([0-9a-fA-F]{6})$').firstMatch(hex);
  if (m != null) return 0xFF000000 | int.parse(m.group(1)!, radix: 16);
  return reihe[index % reihe.length];
}

/// HTML eines Termins als lesbarer Text: Zeilen und Absätze bleiben, Tags
/// fallen weg. So wird nichts aus fremdem HTML ausgeführt oder geladen.
String htmlAlsText(String html) {
  var s = html
      .replaceAll(RegExp(r'<(head|style|script|title)[^>]*>.*?</\1\s*>', caseSensitive: false, dotAll: true), '')
      .replaceAll(RegExp(r'<!--.*?-->', dotAll: true), '')
      .replaceAll(RegExp(r'<br\s*/?>', caseSensitive: false), '\n')
      .replaceAll(RegExp(r'</(p|div|li|tr|h[1-6]|table|blockquote)\s*>', caseSensitive: false), '\n')
      .replaceAll(RegExp(r'<li[^>]*>', caseSensitive: false), '• ')
      .replaceAll(RegExp(r'<[^>]*>'), '');
  s = s.replaceAllMapped(RegExp(r'&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);'), (m) {
    final n = m.group(1)!;
    if (n.startsWith('#x') || n.startsWith('#X')) return _zeichen(int.tryParse(n.substring(2), radix: 16)) ?? m.group(0)!;
    if (n.startsWith('#')) return _zeichen(int.tryParse(n.substring(1))) ?? m.group(0)!;
    return const {'nbsp': ' ', 'amp': '&', 'lt': '<', 'gt': '>', 'quot': '"', 'apos': "'"}[n.toLowerCase()] ?? m.group(0)!;
  });
  return s
      .split('\n')
      .map((z) => z.replaceAll(RegExp(r'[ \t ]+'), ' ').trim())
      .join('\n')
      .replaceAll(RegExp(r'\n{3,}'), '\n\n')
      .trim();
}

String? _zeichen(int? c) => c == null || c <= 0 || c > 0x10FFFF ? null : String.fromCharCode(c);

/// Links im Text zum Antippen: nur `https://` und `http://`.
Iterable<({int start, int ende, String url})> linksIn(String text) => RegExp(r'https?://[^\s<>"]+')
    .allMatches(text)
    .map((m) {
      // Satzzeichen am Ende gehören meist nicht zum Link.
      var e = m.end;
      while (e > m.start && '.,;:!?)]'.contains(text[e - 1])) {
        e--;
      }
      return (start: m.start, ende: e, url: text.substring(m.start, e));
    });
