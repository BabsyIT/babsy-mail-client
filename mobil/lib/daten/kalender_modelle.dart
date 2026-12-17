/// Kalendertypen deckungsgleich mit `api/src/lib/services/postfach-kalender.ts`
/// im Cockpit und `src/data/types.ts` des Desktopprogramms.
///
/// Zeiten sind Schweizer Wandzeit ohne Versatz (`2026-12-14T09:00:00`), nie
/// UTC. Die App hält sie trotzdem als `DateTime.utc(j, m, t, h, min)`: Die
/// Felder sind die Wandzeit, und weil UTC keine Sommerzeit kennt, hat jeder
/// Tag 24 Stunden. Mit lokalem `DateTime` würde `add`/`difference` über die
/// Umstellung um eine Stunde danebenliegen (ganztägig verschoben endet dann
/// um 23:00 oder 01:00). 09:00 bleibt 09:00, auch wenn das Telefon gerade in
/// einer anderen Zone ist. Werte aus Datums- und Zeitwahl oder `DateTime.now()`
/// gehen darum durch [wandzeit].
/// Ganztägige Termine enden um Mitternacht des Folgetags (Ende ausschliesslich).
library;

import 'modelle.dart';

String _s(Object? v) => v is String ? v : '';

/// Uhrzeit auf dem Telefon (lokal) → Wandzeit wie in [wandzeitAus]: dieselben
/// Felder, als UTC.
DateTime wandzeit(DateTime t) => DateTime.utc(t.year, t.month, t.day, t.hour, t.minute);

/// `2026-12-14T09:00:00` → Wandzeit. Ungültiges ergibt `null`.
DateTime? wandzeitAus(Object? v) {
  if (v is! String) return null;
  final m = RegExp(r'^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})').firstMatch(v);
  if (m == null) return null;
  int g(int i) => int.parse(m.group(i)!);
  return DateTime.utc(g(1), g(2), g(3), g(4), g(5));
}

String _zwei(int n) => n.toString().padLeft(2, '0');

/// Wandzeit → `2026-12-14T09:00:00`.
String wandzeitText(DateTime t) =>
    '${t.year.toString().padLeft(4, '0')}-${_zwei(t.month)}-${_zwei(t.day)}T${_zwei(t.hour)}:${_zwei(t.minute)}:00';

/// Nur das Datum, `2026-12-14`, für `start`/`end` der Kalenderansicht.
String datumText(DateTime t) => '${t.year.toString().padLeft(4, '0')}-${_zwei(t.month)}-${_zwei(t.day)}';

enum Antwortstatus {
  keine('none'),
  organisator('organizer'),
  vorlaeufig('tentativelyAccepted'),
  zugesagt('accepted'),
  abgelehnt('declined'),
  offen('notResponded');

  const Antwortstatus(this.wert);
  final String wert;
  static Antwortstatus aus(Object? v) => values.firstWhere((a) => a.wert == v, orElse: () => keine);
}

/// Antwort auf eine Einladung (`POST /calendar/events/:id/respond`).
enum Einladungsantwort {
  zusagen('accept'),
  vorlaeufig('tentativelyAccept'),
  ablehnen('decline');

  const Einladungsantwort(this.wert);
  final String wert;
}

enum AnzeigenAls {
  frei('free', 'Frei'),
  mitVorbehalt('tentative', 'Mit Vorbehalt'),
  beschaeftigt('busy', 'Gebucht'),
  abwesend('oof', 'Abwesend'),
  anderswo('workingElsewhere', 'An anderem Ort tätig'),
  unbekannt('unknown', 'Unbekannt');

  const AnzeigenAls(this.wert, this.text);
  final String wert;
  final String text;
  static AnzeigenAls aus(Object? v) => values.firstWhere((a) => a.wert == v, orElse: () => beschaeftigt);
}

class Teilnehmer {
  const Teilnehmer({required this.name, required this.address, required this.art, required this.antwort});
  final String name;
  final String address;

  /// `required`, `optional` oder `resource`.
  final String art;
  final Antwortstatus antwort;

  String get anzeige => name.trim().isNotEmpty ? name.trim() : address;

  factory Teilnehmer.fromJson(Map<String, dynamic> j) => Teilnehmer(
    name: _s(j['name']),
    address: _s(j['address']),
    art: const ['required', 'optional', 'resource'].contains(j['art']) ? j['art'] as String : 'required',
    antwort: Antwortstatus.aus(j['antwort']),
  );
}

class Kalender {
  const Kalender({required this.id, required this.name, required this.farbe, required this.standard, required this.bearbeitbar});
  final String id;
  final String name;

  /// `#rrggbb` aus Outlook, falls gesetzt.
  final String? farbe;
  final bool standard;
  final bool bearbeitbar;

  factory Kalender.fromJson(Map<String, dynamic> j) => Kalender(
    id: _s(j['id']),
    name: _s(j['name']),
    farbe: j['farbe'] is String ? j['farbe'] as String : null,
    standard: j['standard'] == true,
    bearbeitbar: j['bearbeitbar'] == true,
  );
}

class Termin {
  const Termin({
    required this.id,
    required this.betreff,
    required this.beginn,
    required this.ende,
    required this.ganztaegig,
    required this.ort,
    required this.organisator,
    required this.istOrganisator,
    required this.teilnehmende,
    required this.anzeigenAls,
    required this.privat,
    required this.kategorien,
    required this.onlineBesprechung,
    required this.teamsLink,
    required this.art,
    required this.serieId,
    required this.serie,
    required this.meineAntwort,
    required this.erinnerung,
    required this.vorschau,
    required this.abgesagt,
    this.text,
    this.kalenderId,
  });
  final String id;
  final String betreff;
  final DateTime beginn;
  final DateTime ende;
  final bool ganztaegig;
  final String ort;
  final Adresse? organisator;
  final bool istOrganisator;
  final List<Teilnehmer> teilnehmende;
  final AnzeigenAls anzeigenAls;
  final bool privat;
  final List<String> kategorien;
  final bool onlineBesprechung;
  final String? teamsLink;

  /// `singleInstance`, `occurrence`, `exception` oder `seriesMaster`.
  final String art;
  final String? serieId;

  /// Serienmuster mit den Feldnamen von Graph; unverändert weitergereicht.
  final Map<String, dynamic>? serie;
  final Antwortstatus meineAntwort;

  /// Minuten vor Beginn; `null` = keine Erinnerung.
  final int? erinnerung;
  final String vorschau;
  final bool abgesagt;

  /// Nur beim einzelnen Termin (`GET /calendar/events/:id`), HTML.
  final String? text;

  /// Aus welchem Kalender die Ansicht den Termin hat (für die Farbe).
  final String? kalenderId;

  bool get istSerie => art == 'occurrence' || art == 'exception' || art == 'seriesMaster';

  /// Eine Einladung, auf die ich noch antworten kann.
  bool get antwortMoeglich => !istOrganisator && !abgesagt && organisator != null;

  static Termin? fromJson(Map<String, dynamic> j, {String? kalenderId}) {
    final beginn = wandzeitAus(j['beginn']);
    final ende = wandzeitAus(j['ende']);
    if (beginn == null || ende == null) return null;
    final erinnerung = j['erinnerung'];
    return Termin(
      id: _s(j['id']),
      betreff: _s(j['betreff']),
      beginn: beginn,
      ende: ende.isAfter(beginn) ? ende : beginn,
      ganztaegig: j['ganztaegig'] == true,
      ort: _s(j['ort']),
      organisator: Adresse.fromJson(j['organisator']),
      istOrganisator: j['istOrganisator'] == true,
      teilnehmende: (j['teilnehmende'] is List ? j['teilnehmende'] as List : const [])
          .whereType<Map<String, dynamic>>()
          .map(Teilnehmer.fromJson)
          .toList(),
      anzeigenAls: AnzeigenAls.aus(j['anzeigenAls']),
      privat: j['privat'] == true,
      kategorien: j['kategorien'] is List ? (j['kategorien'] as List).whereType<String>().toList() : const [],
      onlineBesprechung: j['onlineBesprechung'] == true,
      teamsLink: j['teamsLink'] is String && (j['teamsLink'] as String).isNotEmpty ? j['teamsLink'] as String : null,
      art: _s(j['art']).isEmpty ? 'singleInstance' : _s(j['art']),
      serieId: j['serieId'] is String ? j['serieId'] as String : null,
      serie: j['serie'] is Map<String, dynamic> ? j['serie'] as Map<String, dynamic> : null,
      meineAntwort: Antwortstatus.aus(j['meineAntwort']),
      erinnerung: erinnerung is num ? erinnerung.toInt() : null,
      vorschau: _s(j['vorschau']),
      abgesagt: j['abgesagt'] == true,
      text: j['text'] is String ? j['text'] as String : null,
      kalenderId: kalenderId,
    );
  }
}

/// Formular → `TerminEingabe` des Cockpits.
class TerminEingabe {
  const TerminEingabe({
    required this.betreff,
    required this.beginn,
    required this.ende,
    required this.ganztaegig,
    required this.ort,
    required this.text,
    required this.teilnehmende,
    required this.onlineBesprechung,
    required this.anzeigenAls,
    required this.privat,
    required this.kategorien,
    required this.erinnerung,
    required this.serie,
  });
  final String betreff;
  final DateTime beginn;
  final DateTime ende;
  final bool ganztaegig;
  final String ort;

  /// HTML.
  final String text;

  /// Adresse und Art (`required`/`optional`/`resource`).
  final List<({String address, String name, String art})> teilnehmende;
  final bool onlineBesprechung;
  final AnzeigenAls anzeigenAls;
  final bool privat;
  final List<String> kategorien;
  final int? erinnerung;
  final Map<String, dynamic>? serie;

  Map<String, dynamic> toJson() => {
    'betreff': betreff,
    'beginn': wandzeitText(beginn),
    'ende': wandzeitText(ende),
    'ganztaegig': ganztaegig,
    'ort': ort,
    'text': text,
    'teilnehmende': [
      for (final t in teilnehmende) {'address': t.address, if (t.name.isNotEmpty) 'name': t.name, 'art': t.art},
    ],
    'onlineBesprechung': onlineBesprechung,
    'anzeigenAls': anzeigenAls.wert,
    'privat': privat,
    'kategorien': kategorien,
    'erinnerung': erinnerung,
    'serie': serie,
  };
}
