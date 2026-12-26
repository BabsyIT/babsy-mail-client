/// Reine Hilfen fürs Adressbuch, ohne Flutter.
library;

import '../daten/personen_modelle.dart';

/// `tel:`-Adresse aus einer getippten Nummer: nur Ziffern und ein
/// führendes Plus, sonst nichts (keine Steuerzeichen, kein `;`-Zusatz).
Uri? telefonUri(String nummer) {
  final n = nummer.trim();
  final ziffern = n.replaceAll(RegExp(r'[^0-9]'), '');
  if (ziffern.length < 3) return null;
  return Uri(scheme: 'tel', path: '${n.startsWith('+') ? '+' : ''}$ziffern');
}

/// Buchstabe für die Gruppen im Adressbuch; Umlaute zum Grundbuchstaben,
/// alles andere unter «#».
String anfangsbuchstabe(String s) {
  final t = s.trim();
  if (t.isEmpty) return '#';
  final c = t[0].toUpperCase();
  const umlaute = {'Ä': 'A', 'Ö': 'O', 'Ü': 'U', 'É': 'E', 'È': 'E', 'À': 'A', 'Ç': 'C'};
  final b = umlaute[c] ?? c;
  return RegExp(r'^[A-Z]$').hasMatch(b) ? b : '#';
}

/// Kontakte sortiert wie im Adressbuch und nach Anfangsbuchstaben gruppiert.
List<(String, List<Kontakt>)> nachBuchstaben(Iterable<Kontakt> kontakte) {
  // Ohne Akzente sortieren, sonst landet «Özil» hinter «Zürcher».
  final l = [...kontakte]..sort((a, b) => _fuerSuche(a.sortierschluessel).compareTo(_fuerSuche(b.sortierschluessel)));
  final gruppen = <(String, List<Kontakt>)>[];
  for (final k in l) {
    final b = anfangsbuchstabe(k.sortierschluessel);
    if (gruppen.isEmpty || gruppen.last.$1 != b) gruppen.add((b, []));
    gruppen.last.$2.add(k);
  }
  // «#» ans Ende, wie in den Adressbüchern der Telefone.
  final rest = gruppen.where((g) => g.$1 == '#').toList();
  return [...gruppen.where((g) => g.$1 != '#'), ...rest];
}

/// Passt der Kontakt zur Suche? Jedes Wort muss irgendwo vorkommen.
bool kontaktPasst(Kontakt k, String suche) {
  final woerter = _fuerSuche(suche).split(RegExp(r'\s+')).where((w) => w.isNotEmpty);
  if (woerter.isEmpty) return true;
  final heuhaufen = _fuerSuche([
    k.name,
    k.vorname,
    k.nachname,
    k.firma,
    k.position,
    k.abteilung,
    for (final m in k.emails) m.adresse,
    k.telefonMobil,
    k.telefonGeschaeftlich,
    k.telefonPrivat,
  ].join(' '));
  return woerter.every(heuhaufen.contains);
}

String _fuerSuche(String s) {
  const ersatz = {'ä': 'a', 'ö': 'o', 'ü': 'u', 'é': 'e', 'è': 'e', 'ê': 'e', 'à': 'a', 'â': 'a', 'ç': 'c', 'ï': 'i', 'ô': 'o'};
  return s.toLowerCase().split('').map((c) => ersatz[c] ?? c).join();
}

/// Beim Ändern: War der Anzeigename nur «Vorname Nachname», wird er aus den
/// neuen Namen gebildet (leer lassen, das Cockpit setzt ihn). Ein eigens
/// gesetzter Anzeigename bleibt.
String anzeigenameNach(Kontakt alt) {
  final automatisch = '${alt.vorname} ${alt.nachname}'.trim();
  if (alt.anzeigename.trim().isEmpty || alt.anzeigename.trim() == automatisch || alt.anzeigename.trim() == alt.firma.trim()) {
    return '';
  }
  return alt.anzeigename;
}

/// Eine Person aus dem Verzeichnis als Kontakt (zum Übernehmen).
Kontakt kontaktAus(Verzeichnisperson p) {
  final teile = p.name.trim().split(RegExp(r'\s+'));
  return Kontakt(
    anzeigename: p.name,
    vorname: teile.length > 1 ? teile.sublist(0, teile.length - 1).join(' ') : '',
    nachname: teile.length > 1 ? teile.last : p.name,
    position: p.funktion,
    abteilung: p.abteilung,
    emails: [if (p.email.isNotEmpty) (name: p.name, adresse: p.email)],
    telefonGeschaeftlich: p.telefon,
    telefonMobil: p.mobil,
  );
}

// ── Babsy-Verzeichnis: Eltern und Babysitter nur als Suchtreffer ─────────

/// Ab so vielen Zeichen erscheinen Eltern und Babysitter als Suchtreffer.
const verzeichnisMindestsuche = 3;

/// Höchstens so viele Treffer, solange Eltern und Babysitter darunter sein
/// können — kein Blättern durch alle Familien und ihre Nummern.
const verzeichnisHoechstens = 20;

/// Seitengrösse, wo nur Mitarbeitende und Kontakte kommen.
const verzeichnisSeite = 100;

/// Eltern und Babysitter (ohne Mitarbeitende: Wer auch im Team ist, darf
/// als Kollegin erscheinen wie bisher).
bool geschuetzt(Verzeichnisperson p) =>
    !p.arten.contains(Verzeichnisart.mitarbeitende) && (p.arten.contains(Verzeichnisart.eltern) || p.arten.contains(Verzeichnisart.babysitter));

/// Darf die Person in die eigenen Kontakte übernommen werden? Nicht Eltern
/// und Babysitter: Die eigenen Kontakte gleichen sich mit dem Telefonbuch ab.
bool uebernehmenErlaubt(Verzeichnisperson p) => !geschuetzt(p);

bool sucheReicht(String suche) => suche.trim().length >= verzeichnisMindestsuche;

/// Wie das Verzeichnis fragt: [fragen] falsch heisst «erst suchen»;
/// [art] geht ans Cockpit; [seite] Treffer je Anfrage; [blaettern] weiter
/// beim Scrollen.
typedef Verzeichnisplan = ({bool fragen, Verzeichnisart? art, int seite, bool blaettern});

Verzeichnisplan verzeichnisplan(String suche, Verzeichnisart? art) {
  final reicht = sucheReicht(suche);
  switch (art) {
    case Verzeichnisart.eltern || Verzeichnisart.babysitter:
      return reicht
          ? (fragen: true, art: art, seite: verzeichnisHoechstens, blaettern: false)
          : (fragen: false, art: art, seite: 0, blaettern: false);
    case null:
      // «Alle» ohne Suche zeigt nur die Mitarbeitenden.
      return reicht
          ? (fragen: true, art: null, seite: verzeichnisHoechstens, blaettern: false)
          : (fragen: true, art: Verzeichnisart.mitarbeitende, seite: verzeichnisSeite, blaettern: true);
    case Verzeichnisart.mitarbeitende || Verzeichnisart.kontakte:
      return (fragen: true, art: art, seite: verzeichnisSeite, blaettern: true);
  }
}

/// Was von einer Antwort angezeigt wird: beim Blättern nie Eltern oder
/// Babysitter (falls das Cockpit sie trotzdem schickt), sonst höchstens
/// [verzeichnisHoechstens] Treffer.
List<Verzeichnisperson> verzeichnisAnzeige(Iterable<Verzeichnisperson> personen, Verzeichnisplan plan) =>
    plan.blaettern ? personen.where((p) => !geschuetzt(p)).toList() : personen.take(verzeichnisHoechstens).toList();

/// Mehr Treffer als gezeigt? Neuere Cockpits sagen es mit `mehr` (dort ist
/// `weiter` bei Suchtreffern immer leer); ältere erkennt man am Cursor oder
/// an mehr als [verzeichnisHoechstens] Personen.
bool mehrTreffer(Verzeichnisseite s) => s.mehr ?? (s.weiter != null || s.personen.length > verzeichnisHoechstens);
