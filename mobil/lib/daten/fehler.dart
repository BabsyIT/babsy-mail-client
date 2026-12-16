/// Ein Fehler, den die Oberfläche so zeigen kann, wie er ist.
class CockpitFehler implements Exception {
  const CockpitFehler(this.text);
  final String text;
  @override
  String toString() => text;
}

/// Sitzung abgelaufen oder im Cockpit gelöscht — die App zeigt die Anmeldung.
class Abgemeldet extends CockpitFehler {
  const Abgemeldet() : super('Ihre Anmeldung ist abgelaufen. Bitte melden Sie sich neu an.');
}

class Offline extends CockpitFehler {
  const Offline() : super('Keine Verbindung zum Cockpit. Bitte prüfen Sie das Netz.');
}
