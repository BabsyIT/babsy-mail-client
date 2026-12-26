import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

/// Schützt, was [child] zeigt, solange [aktiv]: Android setzt `FLAG_SECURE`
/// (keine Bildschirmfotos und -aufnahmen, leeres Bild in der App-Übersicht),
/// iOS deckt den Inhalt in der App-Übersicht ab. Bildschirmfotos kann iOS
/// nicht verhindern.
///
/// Mehrere geschützte Seiten übereinander zählen mit: Der Schutz endet erst,
/// wenn die letzte weg ist.
class Bildschirmschutz extends StatefulWidget {
  const Bildschirmschutz({super.key, required this.aktiv, required this.child});
  final bool aktiv;
  final Widget child;

  static const kanal = MethodChannel('ch.babsy.mail.mobil/bildschirmschutz');

  /// Wie viele geschützte Seiten gerade offen sind.
  static int get anzahl => _anzahl;
  static int _anzahl = 0;

  static void _aendern(int um) {
    final vorher = _anzahl > 0;
    _anzahl += um;
    final nachher = _anzahl > 0;
    if (vorher == nachher) return;
    kanal.invokeMethod<void>('setzen', nachher).catchError((Object _) {
      // Ohne Plattform (Tests, Desktop) gibt es nichts zu schützen.
    });
  }

  @override
  State<Bildschirmschutz> createState() => _BildschirmschutzState();
}

class _BildschirmschutzState extends State<Bildschirmschutz> {
  bool _an = false;

  void _setzen(bool an) {
    if (an == _an) return;
    _an = an;
    Bildschirmschutz._aendern(an ? 1 : -1);
  }

  @override
  void initState() {
    super.initState();
    _setzen(widget.aktiv);
  }

  @override
  void didUpdateWidget(Bildschirmschutz alt) {
    super.didUpdateWidget(alt);
    _setzen(widget.aktiv);
  }

  @override
  void dispose() {
    _setzen(false);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
