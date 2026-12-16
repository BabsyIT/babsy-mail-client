/// Reine Hilfen für die Aufgaben, ohne Flutter.
library;

import 'package:intl/intl.dart';

import '../daten/aufgaben_modelle.dart';

DateTime? _tag(String? jjjjmmtt) => jjjjmmtt == null ? null : DateTime.tryParse(jjjjmmtt);

/// Fälligkeit wie in den Aufgaben-Apps: «Heute», «Morgen», «Gestern»,
/// sonst das Datum.
String faelligText(String? faellig, DateTime jetzt) {
  final f = _tag(faellig);
  if (f == null) return '';
  final heute = DateTime(jetzt.year, jetzt.month, jetzt.day);
  final tage = DateTime(f.year, f.month, f.day).difference(heute).inDays;
  // Über die Sommerzeit kann `inDays` um eine Stunde danebenliegen; gerundet
  // über die Kalendertage vergleichen.
  if (tage == 0) return 'Heute';
  if (tage == 1) return 'Morgen';
  if (tage == -1) return 'Gestern';
  return DateFormat(f.year == jetzt.year ? 'EEE, d. MMM' : 'EEE, d. MMM y', 'de_CH').format(f);
}

/// Offen und das Fälligkeitsdatum liegt vor heute.
bool ueberfaellig(Aufgabe a, DateTime jetzt) {
  final f = _tag(a.faellig);
  if (f == null || a.erledigt) return false;
  return f.isBefore(DateTime(jetzt.year, jetzt.month, jetzt.day));
}

/// Offene zuerst (in der Reihenfolge des Cockpits), erledigte danach, die
/// zuletzt erledigten oben.
List<Aufgabe> geordnet(Iterable<Aufgabe> aufgaben) {
  final offen = aufgaben.where((a) => !a.erledigt).toList();
  final erledigt = aufgaben.where((a) => a.erledigt).toList()..sort((a, b) => (b.erledigtAm ?? '').compareTo(a.erledigtAm ?? ''));
  return [...offen, ...erledigt];
}
