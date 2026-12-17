import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../daten/cockpit.dart';
import '../daten/modelle.dart';
import 'gemeinsam.dart';

/// Vorschläge fürs Adressfeld, einmal je Sitzung geladen.
final empfaengerProvider = FutureProvider<List<Empfaenger>>((ref) async {
  final c = ref.watch(cockpitProvider);
  if (c == null) return const [];
  try {
    return await c.empfaenger();
  } catch (_) {
    return const [];
  }
});

/// Adressen, getrennt mit Komma. Vorschläge für das Wort, das gerade
/// getippt wird, aus den Babsy-Leuten im Cockpit.
class Adressfeld extends StatefulWidget {
  const Adressfeld({super.key, required this.steuerung, required this.vorschlaege, this.hinweis});
  final String? hinweis;
  final TextEditingController steuerung;
  final List<Empfaenger> vorschlaege;

  @override
  State<Adressfeld> createState() => _AdressfeldState();
}

class _AdressfeldState extends State<Adressfeld> {
  // RawAutocomplete verlangt mit eigenem Controller auch einen eigenen
  // FocusNode; er muss Neuaufbauten überleben, sonst geht der Fokus verloren.
  final _fokus = FocusNode();

  @override
  void dispose() {
    _fokus.dispose();
    super.dispose();
  }

  static String _letztes(String text) => text.split(RegExp(r'[,;]')).last.trim();

  @override
  Widget build(BuildContext context) {
    final steuerung = widget.steuerung;
    final vorschlaege = widget.vorschlaege;
    return RawAutocomplete<Empfaenger>(
      textEditingController: steuerung,
      focusNode: _fokus,
      optionsBuilder: (v) {
        final w = _letztes(v.text).toLowerCase();
        if (w.length < 2) return const [];
        return vorschlaege.where((e) => e.name.toLowerCase().contains(w) || e.email.toLowerCase().contains(w)).take(6);
      },
      displayStringForOption: (e) => e.email,
      onSelected: (e) {
        // Nur das angefangene Wort ersetzen, die übrigen Adressen bleiben.
        final teile = steuerung.text.split(RegExp(r'[,;]'));
        teile[teile.length - 1] = ' ${e.email}';
        final neu = '${teile.join(',').trim()}, ';
        steuerung.value = TextEditingValue(text: neu, selection: TextSelection.collapsed(offset: neu.length));
      },
      fieldViewBuilder: (c, s, f, abschicken) => TextField(
        controller: s,
        focusNode: f,
        keyboardType: TextInputType.emailAddress,
        autocorrect: false,
        decoration: InputDecoration(border: InputBorder.none, isDense: true, hintText: widget.hinweis),
      ),
      optionsViewBuilder: (c, waehlen, optionen) => Align(
        alignment: Alignment.topLeft,
        child: Material(
          elevation: 4,
          borderRadius: BorderRadius.circular(8),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxHeight: 280, maxWidth: 360),
            child: ListView(
              padding: EdgeInsets.zero,
              shrinkWrap: true,
              children: [
                for (final e in optionen)
                  ListTile(
                    leading: Avatar(name: e.name, schluessel: e.email, radius: 16),
                    title: Text(e.name),
                    subtitle: Text(e.email),
                    onTap: () => waehlen(e),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
