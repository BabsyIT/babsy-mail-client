/// Woran die App hängt. Fest eingebaut, nicht wählbar: Eine frei eingegebene
/// Adresse bekäme das Sitzungstoken mitgeschickt.
///
/// Wie das Desktopprogramm (`src-tauri/src/anmeldung.rs`): nur das produktive
/// Cockpit, die produktive App-Registrierung «cockpit.babsy.ch» und die
/// Rückleitung `nativeclient`, die dort unter «Web» eingetragen ist. Darum
/// braucht die App keinen eigenen Eintrag in Entra.
class Konfig {
  static const cockpit = 'https://cockpit.babsy.ch';

  static const mandant = '81b6f446-f5a3-4811-98ea-1ab01e6adcfa';
  static const clientId = '8701ce18-87e2-4ace-914d-971f3c9d5539';
  static const nativeclient = 'https://login.microsoftonline.com/common/oauth2/nativeclient';

  /// Derselbe Satz wie die Web-Anmeldung des Cockpits (`ANMELDE_BEREICHE`):
  /// Das Cockpit löst den Code mit genau diesen Rechten ein und braucht sie
  /// später für Postfächer und Kalender.
  static const bereiche = 'openid email profile User.Read Calendars.ReadWrite Group.ReadWrite.All '
      'Mail.ReadWrite.Shared Mail.Send.Shared ChatMessage.Send '
      'Files.Read.All Sites.Read.All Mail.Read Chat.Read ChannelMessage.Read.All offline_access';
}
