import 'package:material_ui/material_ui.dart';

import '../logik/anzeige.dart';

/// Das Babsy-Mail-Zeichen: Briefumschlag auf Mint, wie im Desktopprogramm.
class AppZeichen extends StatelessWidget {
  const AppZeichen({super.key, this.groesse = 56});
  final double groesse;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: groesse,
      height: groesse,
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF009FAD), Color(0xFF00808B)],
        ),
        borderRadius: BorderRadius.circular(groesse * 0.22),
      ),
      child: Icon(Icons.mail_outline_rounded, color: Colors.white, size: groesse * 0.58),
    );
  }
}

/// Rundes Bild mit Anfangsbuchstaben, Farbe fest je Name oder Adresse.
class Avatar extends StatelessWidget {
  const Avatar({super.key, required this.name, required this.schluessel, this.radius = 20});
  final String name;
  final String schluessel;
  final double radius;

  @override
  Widget build(BuildContext context) {
    return CircleAvatar(
      radius: radius,
      backgroundColor: Color(avatarFarbe(schluessel.isEmpty ? name : schluessel)),
      child: Text(
        initialen(name),
        style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: radius * 0.8),
      ),
    );
  }
}

/// Fehlertext ohne «Exception:» davor.
String fehlertext(Object e) => e.toString().replaceFirst(RegExp(r'^Exception:\s*'), '');

void meldung(BuildContext context, String text, {String? aktion, VoidCallback? beiAktion}) {
  final m = ScaffoldMessenger.of(context);
  m.hideCurrentSnackBar();
  m.showSnackBar(
    SnackBar(
      content: Text(text),
      behavior: SnackBarBehavior.floating,
      action: aktion != null && beiAktion != null ? SnackBarAction(label: aktion, onPressed: beiAktion) : null,
    ),
  );
}
