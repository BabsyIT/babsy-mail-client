/// Kontakte und Babsy-Verzeichnis, deckungsgleich mit
/// `api/src/lib/services/postfach-personen.ts` im Cockpit und
/// `src/data/types.ts` des Desktopprogramms.
library;

String _s(Object? v) => v is String ? v : '';

class Anschrift {
  const Anschrift({this.strasse = '', this.plz = '', this.ort = '', this.land = ''});
  final String strasse;
  final String plz;
  final String ort;
  final String land;

  bool get leer => '$strasse$plz$ort$land'.trim().isEmpty;

  /// Zum Anzeigen: Strasse, dann PLZ und Ort, dann Land.
  String get text => [strasse.trim(), '${plz.trim()} ${ort.trim()}'.trim(), land.trim()].where((z) => z.isNotEmpty).join('\n');

  factory Anschrift.fromJson(Object? j) {
    if (j is! Map) return const Anschrift();
    return Anschrift(strasse: _s(j['strasse']), plz: _s(j['plz']), ort: _s(j['ort']), land: _s(j['land']));
  }

  Map<String, dynamic> toJson() => {'strasse': strasse, 'plz': plz, 'ort': ort, 'land': land};
}

class Kontaktordner {
  const Kontaktordner({required this.id, required this.name, required this.standard});

  /// Leer für den Standardordner «Kontakte».
  final String id;
  final String name;
  final bool standard;

  factory Kontaktordner.fromJson(Map<String, dynamic> j) =>
      Kontaktordner(id: _s(j['id']), name: _s(j['name']), standard: j['standard'] == true);
}

class Kontakt {
  const Kontakt({
    this.id = '',
    this.ordnerId = '',
    this.anzeigename = '',
    this.vorname = '',
    this.nachname = '',
    this.firma = '',
    this.position = '',
    this.abteilung = '',
    this.emails = const [],
    this.telefonGeschaeftlich = '',
    this.telefonMobil = '',
    this.telefonPrivat = '',
    this.adresseGeschaeftlich = const Anschrift(),
    this.adressePrivat = const Anschrift(),
    this.notizen = '',
    this.geburtstag,
    this.kategorien = const [],
  });
  final String id;
  final String ordnerId;
  final String anzeigename;
  final String vorname;
  final String nachname;
  final String firma;
  final String position;
  final String abteilung;
  final List<({String name, String adresse})> emails;
  final String telefonGeschaeftlich;
  final String telefonMobil;
  final String telefonPrivat;
  final Anschrift adresseGeschaeftlich;
  final Anschrift adressePrivat;
  final String notizen;

  /// JJJJ-MM-TT
  final String? geburtstag;
  final List<String> kategorien;

  /// Name zum Anzeigen: Anzeigename, sonst Vor- und Nachname, sonst Firma,
  /// sonst die erste Adresse.
  String get name {
    for (final n in [anzeigename, '$vorname $nachname', firma, if (emails.isNotEmpty) emails.first.adresse]) {
      if (n.trim().isNotEmpty) return n.trim();
    }
    return '(Ohne Namen)';
  }

  /// Zum Sortieren nach Nachname wie im Adressbuch.
  String get sortierschluessel => (nachname.trim().isNotEmpty ? '$nachname $vorname' : name).toLowerCase();

  String get ersteAdresse => emails.isEmpty ? '' : emails.first.adresse;

  factory Kontakt.fromJson(Map<String, dynamic> j) => Kontakt(
    id: _s(j['id']),
    ordnerId: _s(j['ordnerId']),
    anzeigename: _s(j['anzeigename']),
    vorname: _s(j['vorname']),
    nachname: _s(j['nachname']),
    firma: _s(j['firma']),
    position: _s(j['position']),
    abteilung: _s(j['abteilung']),
    emails: [
      for (final m in (j['emails'] is List ? j['emails'] as List : const []).whereType<Map>())
        if (_s(m['adresse']).isNotEmpty) (name: _s(m['name']), adresse: _s(m['adresse'])),
    ],
    telefonGeschaeftlich: _s(j['telefonGeschaeftlich']),
    telefonMobil: _s(j['telefonMobil']),
    telefonPrivat: _s(j['telefonPrivat']),
    adresseGeschaeftlich: Anschrift.fromJson(j['adresseGeschaeftlich']),
    adressePrivat: Anschrift.fromJson(j['adressePrivat']),
    notizen: _s(j['notizen']),
    geburtstag: j['geburtstag'] is String && RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(j['geburtstag'] as String)
        ? j['geburtstag'] as String
        : null,
    kategorien: j['kategorien'] is List ? (j['kategorien'] as List).whereType<String>().toList() : const [],
  );

  /// `KontaktEingabe` des Cockpits (ohne id und ordnerId).
  Map<String, dynamic> toEingabe() => {
    'anzeigename': anzeigename,
    'vorname': vorname,
    'nachname': nachname,
    'firma': firma,
    'position': position,
    'abteilung': abteilung,
    'emails': [
      for (final m in emails) {'name': m.name, 'adresse': m.adresse},
    ],
    'telefonGeschaeftlich': telefonGeschaeftlich,
    'telefonMobil': telefonMobil,
    'telefonPrivat': telefonPrivat,
    'adresseGeschaeftlich': adresseGeschaeftlich.toJson(),
    'adressePrivat': adressePrivat.toJson(),
    'notizen': notizen,
    'geburtstag': geburtstag,
    'kategorien': kategorien,
  };
}

/// `staff`, `babysitter`, `parent`, `contact`
enum Verzeichnisart {
  mitarbeitende('staff', 'Mitarbeitende'),
  babysitter('babysitter', 'Babysitter'),
  eltern('parent', 'Eltern'),
  kontakte('contact', 'Kontakte');

  const Verzeichnisart(this.wert, this.text);
  final String wert;
  final String text;
}

class Verzeichnisperson {
  const Verzeichnisperson({
    required this.id,
    required this.name,
    required this.email,
    required this.telefon,
    required this.mobil,
    required this.funktion,
    required this.abteilung,
    required this.arten,
  });
  final String id;
  final String name;
  final String email;
  final String telefon;
  final String mobil;
  final String funktion;
  final String abteilung;
  final List<Verzeichnisart> arten;

  factory Verzeichnisperson.fromJson(Map<String, dynamic> j) {
    final name = _s(j['name']).trim().isNotEmpty ? _s(j['name']).trim() : '${_s(j['vorname'])} ${_s(j['nachname'])}'.trim();
    return Verzeichnisperson(
      id: _s(j['id']),
      name: name.isEmpty ? _s(j['email']) : name,
      email: _s(j['email']),
      telefon: _s(j['telefon']),
      mobil: _s(j['mobil']),
      funktion: _s(j['funktion']),
      abteilung: _s(j['abteilung']),
      arten: [
        for (final a in (j['arten'] is List ? j['arten'] as List : const []))
          ...Verzeichnisart.values.where((v) => v.wert == a),
      ],
    );
  }
}

/// Eine Seite aus dem Verzeichnis. Ohne Leserecht: `erlaubt` falsch.
class Verzeichnisseite {
  const Verzeichnisseite({
    required this.erlaubt,
    required this.personen,
    required this.weiter,
    required this.gesamt,
    this.mehr,
    this.familien,
  });
  final bool erlaubt;
  final List<Verzeichnisperson> personen;
  final String? weiter;
  final int gesamt;

  /// Mehr Treffer als geliefert — die Suche verfeinern. `null` bei älteren
  /// Cockpits, die das Feld nicht kennen.
  final bool? mehr;

  /// Darf die angemeldete Person Eltern und Babysitter sehen? `null` bei
  /// älteren Cockpits.
  final bool? familien;

  factory Verzeichnisseite.fromJson(Map<String, dynamic> j) {
    final personen = (j['personen'] is List ? j['personen'] as List : const [])
        .whereType<Map<String, dynamic>>()
        .map(Verzeichnisperson.fromJson)
        .toList();
    return Verzeichnisseite(
      erlaubt: j['erlaubt'] == true,
      personen: personen,
      weiter: j['weiter'] is String && (j['weiter'] as String).isNotEmpty ? j['weiter'] as String : null,
      gesamt: j['gesamt'] is num ? (j['gesamt'] as num).toInt() : personen.length,
      mehr: j['mehr'] is bool ? j['mehr'] as bool : null,
      familien: j['familien'] is bool ? j['familien'] as bool : null,
    );
  }
}
