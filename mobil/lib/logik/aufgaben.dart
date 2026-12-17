/// Reine Hilfen für die Aufgaben, ohne Flutter.
library;

import 'package:intl/intl.dart';

import '../daten/aufgaben_modelle.dart';

/// Kalendertage als `DateTime.utc`: Ohne Sommerzeit hat jeder Tag 24 Stunden,
/// `difference(…).inDays` zählt dann genau die Tage.
DateTime _datum(DateTime t) => DateTime.utc(t.year, t.month, t.day);

DateTime? _tag(String? jjjjmmtt) {
  final t = jjjjmmtt == null ? null : DateTime.tryParse(jjjjmmtt);
  return t == null ? null : _datum(t);
}

/// Fälligkeit wie in den Aufgaben-Apps: «Heute», «Morgen», «Gestern»,
/// sonst das Datum.
String faelligText(String? faellig, DateTime jetzt) {
  final f = _tag(faellig);
  if (f == null) return '';
  final tage = f.difference(_datum(jetzt)).inDays;
  if (tage == 0) return 'Heute';
  if (tage == 1) return 'Morgen';
  if (tage == -1) return 'Gestern';
  return DateFormat(f.year == jetzt.year ? 'EEE, d. MMM' : 'EEE, d. MMM y', 'de_CH').format(f);
}

/// Offen und das Fälligkeitsdatum liegt vor heute.
bool ueberfaellig(Aufgabe a, DateTime jetzt) {
  final f = _tag(a.faellig);
  if (f == null || a.erledigt) return false;
  return f.isBefore(_datum(jetzt));
}

/// Offene zuerst (in der Reihenfolge des Cockpits), erledigte danach, die
/// zuletzt erledigten oben.
List<Aufgabe> geordnet(Iterable<Aufgabe> aufgaben) {
  final offen = aufgaben.where((a) => !a.erledigt).toList();
  final erledigt = aufgaben.where((a) => a.erledigt).toList()..sort((a, b) => (b.erledigtAm ?? '').compareTo(a.erledigtAm ?? ''));
  return [...offen, ...erledigt];
}
