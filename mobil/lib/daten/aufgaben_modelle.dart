/// Aufgaben (Microsoft To Do über das Cockpit) und offene Cockpit-Aufgaben,
/// deckungsgleich mit `api/src/lib/services/postfach-personen.ts`.
library;

String _s(Object? v) => v is String ? v : '';
String? _datum(Object? v) => v is String && RegExp(r'^\d{4}-\d{2}-\d{2}').hasMatch(v) ? v.substring(0, 10) : null;

class Aufgabenliste {
  const Aufgabenliste({required this.id, required this.name, required this.art, required this.eigene, required this.geteilt});
  final String id;
  final String name;

  /// `defaultList` = «Aufgaben», `flaggedEmails` = «Gekennzeichnete E-Mail», sonst `none`.
  final String art;
  final bool eigene;
  final bool geteilt;

  /// Nur eigene, selbst angelegte Listen lassen sich umbenennen und löschen.
  bool get aenderbar => art == 'none' && eigene;

  factory Aufgabenliste.fromJson(Map<String, dynamic> j) => Aufgabenliste(
    id: _s(j['id']),
    name: _s(j['name']),
    art: const ['defaultList', 'flaggedEmails'].contains(j['art']) ? j['art'] as String : 'none',
    eigene: j['eigene'] != false,
    geteilt: j['geteilt'] == true,
  );
}

enum Aufgabenstatus {
  offen('notStarted', 'Nicht begonnen'),
  inArbeit('inProgress', 'In Bearbeitung'),
  erledigt('completed', 'Erledigt'),
  wartet('waitingOnOthers', 'Wartet auf andere'),
  zurueckgestellt('deferred', 'Zurückgestellt');

  const Aufgabenstatus(this.wert, this.text);
  final String wert;
  final String text;
  static Aufgabenstatus aus(Object? v) => values.firstWhere((s) => s.wert == v, orElse: () => offen);
}

class Aufgabe {
  const Aufgabe({
    required this.id,
    required this.listeId,
    required this.titel,
    required this.status,
    required this.wichtig,
    required this.faellig,
    required this.erinnerung,
    required this.erledigtAm,
    required this.notiz,
    required this.kategorien,
    required this.verknuepfung,
  });
  final String id;
  final String listeId;
  final String titel;
  final Aufgabenstatus status;

  /// Graph kennt `low`, `normal`, `high`; die App zeigt nur «wichtig» (high).
  final bool wichtig;

  /// JJJJ-MM-TT
  final String? faellig;

  /// Wandzeit `JJJJ-MM-TTTHH:mm:ss`
  final String? erinnerung;
  final String? erledigtAm;
  final String notiz;
  final List<String> kategorien;
  final ({String titel, String url})? verknuepfung;

  bool get erledigt => status == Aufgabenstatus.erledigt;

  factory Aufgabe.fromJson(Map<String, dynamic> j) {
    final v = j['verknuepfung'];
    final url = v is Map ? _s(v['url']) : '';
    return Aufgabe(
      id: _s(j['id']),
      listeId: _s(j['listeId']),
      titel: _s(j['titel']),
      status: Aufgabenstatus.aus(j['status']),
      wichtig: j['wichtigkeit'] == 'high',
      faellig: _datum(j['faellig']),
      erinnerung: j['erinnerung'] is String && RegExp(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}').hasMatch(j['erinnerung'] as String)
          ? j['erinnerung'] as String
          : null,
      erledigtAm: _datum(j['erledigtAm']),
      notiz: _s(j['notiz']),
      kategorien: j['kategorien'] is List ? (j['kategorien'] as List).whereType<String>().toList() : const [],
      // Nur https-Verknüpfungen (Webadresse der Mail) übernehmen.
      verknuepfung: v is Map && url.startsWith('https://') ? (titel: _s(v['titel']), url: url) : null,
    );
  }
}

/// Für POST alle Felder, für PATCH nur die geänderten (`null` heisst dann
/// «nicht ändern»; zum Löschen von Fälligkeit oder Erinnerung [ohneFaellig]
/// bzw. [ohneErinnerung]).
Map<String, dynamic> aufgabeEingabe({
  String? titel,
  Aufgabenstatus? status,
  bool? wichtig,
  String? faellig,
  bool ohneFaellig = false,
  String? erinnerung,
  bool ohneErinnerung = false,
  String? notiz,
}) => {
  'titel': ?titel,
  'status': ?status?.wert,
  if (wichtig != null) 'wichtigkeit': wichtig ? 'high' : 'normal',
  if (ohneFaellig) 'faellig': null else 'faellig': ?faellig,
  if (ohneErinnerung) 'erinnerung': null else 'erinnerung': ?erinnerung,
  'notiz': ?notiz,
};

/// Offenes im Cockpit (Bewilligungen u. a.), öffnet im Browser.
class CockpitAufgabe {
  const CockpitAufgabe({required this.art, required this.titel, required this.anzahl, required this.url});
  final String art;
  final String titel;
  final int anzahl;
  final String url;

  static CockpitAufgabe? fromJson(Map<String, dynamic> j) {
    final url = _s(j['url']);
    // Nur Adressen im produktiven Cockpit öffnen.
    if (!url.startsWith('https://cockpit.babsy.ch/')) return null;
    return CockpitAufgabe(art: _s(j['art']), titel: _s(j['titel']), anzahl: j['anzahl'] is num ? (j['anzahl'] as num).toInt() : 0, url: url);
  }
}
