import 'package:file_picker/file_picker.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../daten/cockpit.dart';
import '../daten/modelle.dart';
import '../logik/anzeige.dart';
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

/// Neue Mail, Antwort oder Weiterleitung. Geschrieben wird immer in einen
/// Entwurf im Postfach: Antwort und Weiterleitung (samt Zitat) baut Graph,
/// und ein geschlossenes Fenster verliert nichts.
class VerfassenSeite extends ConsumerStatefulWidget {
  const VerfassenSeite({super.key, required this.postfach, required this.art, this.bezug, this.an = const []});
  final Postfach postfach;
  final EntwurfArt art;
  final Nachricht? bezug;
  final List<String> an;

  @override
  ConsumerState<VerfassenSeite> createState() => _VerfassenSeiteState();
}

class _VerfassenSeiteState extends ConsumerState<VerfassenSeite> {
  final _an = TextEditingController();
  final _cc = TextEditingController();
  final _betreff = TextEditingController();
  final _text = TextEditingController();
  bool _ccOffen = false;

  Entwurf? _entwurf;
  String? _fehler;
  bool _sendet = false;
  bool _fuegtAn = false;

  Cockpit get _cockpit => ref.read(cockpitProvider)!;
  String get _mb => widget.postfach.address;

  @override
  void initState() {
    super.initState();
    _anlegen();
  }

  @override
  void dispose() {
    for (final c in [_an, _cc, _betreff, _text]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _anlegen() async {
    try {
      final id = await _cockpit.entwurfAnlegen(_mb, widget.art, bezugId: widget.bezug?.id);
      final e = await _cockpit.entwurf(_mb, id);
      if (!mounted) {
        // Schon wieder zu: keinen leeren Entwurf liegen lassen.
        _cockpit.entwurfVerwerfen(_mb, id).ignore();
        return;
      }
      setState(() {
        _entwurf = e;
        _an.text = [...e.an, ...widget.an].join(', ');
        _cc.text = e.cc.join(', ');
        _ccOffen = e.cc.isNotEmpty;
        _betreff.text = e.betreff;
      });
    } catch (e) {
      if (mounted) setState(() => _fehler = fehlertext(e));
    }
  }

  bool get _istLeer => _text.text.trim().isEmpty && adressenAus(_an.text).isEmpty && _betreff.text.trim().isEmpty;

  Future<void> _speichern() async {
    final e = _entwurf!;
    await _cockpit.entwurfSpeichern(
      _mb,
      e.id,
      an: adressenAus(_an.text),
      cc: adressenAus(_cc.text),
      betreff: _betreff.text.trim(),
      html: _text.text.trim().isEmpty ? e.html : mitText(e.html, _text.text),
    );
  }

  Future<void> _senden() async {
    if (adressenAus(_an.text).isEmpty && adressenAus(_cc.text).isEmpty) {
      meldung(context, 'Bitte mindestens eine Adresse bei «An» eintragen.');
      return;
    }
    if (_betreff.text.trim().isEmpty) {
      final trotzdem = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: const Text('Ohne Betreff senden?'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Abbrechen')),
            FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Senden')),
          ],
        ),
      );
      if (trotzdem != true) return;
    }
    setState(() => _sendet = true);
    try {
      await _speichern();
      await _cockpit.entwurfSenden(_mb, _entwurf!.id);
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) {
        setState(() => _sendet = false);
        meldung(context, fehlertext(e));
      }
    }
  }

  Future<void> _anfuegen() async {
    final e = _entwurf;
    if (e == null) return;
    final wahl = await FilePicker.pickFiles();
    if (wahl.isEmpty) return;
    setState(() => _fuegtAn = true);
    try {
      for (final f in wahl) {
        await _cockpit.anlageAnfuegen(_mb, e.id, f.name, await f.readAsBytes());
      }
      final neu = await _cockpit.entwurf(_mb, e.id);
      if (mounted) setState(() => _entwurf = Entwurf(id: e.id, an: e.an, cc: e.cc, betreff: e.betreff, html: e.html, anlagen: neu.anlagen));
    } catch (x) {
      if (mounted) meldung(context, fehlertext(x));
    } finally {
      if (mounted) setState(() => _fuegtAn = false);
    }
  }

  Future<void> _anlageEntfernen(Anlage a) async {
    final e = _entwurf!;
    try {
      await _cockpit.anlageEntfernen(_mb, e.id, a.id);
      if (mounted) {
        setState(() => _entwurf = Entwurf(id: e.id, an: e.an, cc: e.cc, betreff: e.betreff, html: e.html, anlagen: e.anlagen.where((x) => x.id != a.id).toList()));
      }
    } catch (x) {
      if (mounted) meldung(context, fehlertext(x));
    }
  }

  /// Schliessen wie in Outlook mobil: speichern oder verwerfen.
  Future<void> _schliessen() async {
    final e = _entwurf;
    if (e == null) {
      Navigator.of(context).pop(false);
      return;
    }
    if (_istLeer && widget.art == EntwurfArt.neu) {
      _cockpit.entwurfVerwerfen(_mb, e.id).ignore();
      Navigator.of(context).pop(false);
      return;
    }
    final wahl = await showModalBottomSheet<String>(
      context: context,
      builder: (c) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(leading: const Icon(Icons.save_outlined), title: const Text('Entwurf speichern'), onTap: () => Navigator.pop(c, 'speichern')),
            ListTile(leading: const Icon(Icons.delete_outline), title: const Text('Verwerfen'), onTap: () => Navigator.pop(c, 'verwerfen')),
            ListTile(leading: const Icon(Icons.edit_outlined), title: const Text('Weiter schreiben'), onTap: () => Navigator.pop(c)),
          ],
        ),
      ),
    );
    if (wahl == null || !mounted) return;
    try {
      if (wahl == 'speichern') {
        await _speichern();
      } else {
        await _cockpit.entwurfVerwerfen(_mb, e.id);
      }
      if (mounted) Navigator.of(context).pop(false);
    } catch (x) {
      if (mounted) meldung(context, fehlertext(x));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final e = _entwurf;
    final vorschlaege = ref.watch(empfaengerProvider).value ?? const [];
    final titel = switch (widget.art) {
      EntwurfArt.neu => 'Neue E-Mail',
      EntwurfArt.antworten || EntwurfArt.allen => 'Antworten',
      EntwurfArt.weiterleiten => 'Weiterleiten',
    };
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (weg, _) {
        if (!weg) _schliessen();
      },
      child: Scaffold(
        appBar: AppBar(
          leading: IconButton(icon: const Icon(Icons.close), tooltip: 'Schliessen', onPressed: _schliessen),
          title: Text(titel),
          actions: [
            IconButton(
              tooltip: 'Datei anfügen',
              icon: _fuegtAn ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.attach_file),
              onPressed: e == null || _fuegtAn ? null : _anfuegen,
            ),
            IconButton(
              tooltip: 'Senden',
              icon: _sendet ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.send),
              onPressed: e == null || _sendet ? null : _senden,
            ),
          ],
        ),
        body: _fehler != null
            ? Center(child: Padding(padding: const EdgeInsets.all(24), child: Text(_fehler!, textAlign: TextAlign.center)))
            : e == null
            ? const Center(child: CircularProgressIndicator())
            : ListView(
                children: [
                  _Zeile(beschriftung: 'Von', kind: Text(widget.postfach.address, style: t.textTheme.bodyLarge)),
                  const Divider(height: 1),
                  _Zeile(
                    beschriftung: 'An',
                    kind: _Adressfeld(steuerung: _an, vorschlaege: vorschlaege),
                    nachher: _ccOffen
                        ? null
                        : IconButton(icon: const Icon(Icons.expand_more), tooltip: 'Cc', onPressed: () => setState(() => _ccOffen = true)),
                  ),
                  const Divider(height: 1),
                  if (_ccOffen) ...[
                    _Zeile(beschriftung: 'Cc', kind: _Adressfeld(steuerung: _cc, vorschlaege: vorschlaege)),
                    const Divider(height: 1),
                  ],
                  _Zeile(
                    beschriftung: 'Betreff',
                    kind: TextField(
                      controller: _betreff,
                      textCapitalization: TextCapitalization.sentences,
                      decoration: const InputDecoration(border: InputBorder.none, isDense: true),
                    ),
                  ),
                  const Divider(height: 1),
                  if (e.anlagen.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
                      child: Wrap(
                        spacing: 8,
                        children: [
                          for (final a in e.anlagen)
                            InputChip(label: Text(a.groesse > 0 ? '${a.name} · ${groesse(a.groesse)}' : a.name), onDeleted: () => _anlageEntfernen(a)),
                        ],
                      ),
                    ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
                    child: TextField(
                      controller: _text,
                      autofocus: widget.art != EntwurfArt.neu,
                      keyboardType: TextInputType.multiline,
                      textCapitalization: TextCapitalization.sentences,
                      minLines: 8,
                      maxLines: null,
                      decoration: const InputDecoration(border: InputBorder.none, hintText: 'Nachricht'),
                    ),
                  ),
                  if (widget.art != EntwurfArt.neu)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                      child: Text(
                        widget.art == EntwurfArt.weiterleiten
                            ? 'Die weitergeleitete Nachricht samt Anlagen wird angehängt.'
                            : 'Die ursprüngliche Nachricht wird unter Ihrem Text angehängt.',
                        style: t.textTheme.bodySmall,
                      ),
                    ),
                ],
              ),
      ),
    );
  }
}

class _Zeile extends StatelessWidget {
  const _Zeile({required this.beschriftung, required this.kind, this.nachher});
  final String beschriftung;
  final Widget kind;
  final Widget? nachher;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(left: 16),
      child: Row(
        children: [
          SizedBox(width: 64, child: Text(beschriftung, style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant))),
          Expanded(child: Padding(padding: const EdgeInsets.symmetric(vertical: 12), child: kind)),
          ?nachher,
          if (nachher == null) const SizedBox(width: 16),
        ],
      ),
    );
  }
}

/// Adressen, getrennt mit Komma. Vorschläge für das Wort, das gerade
/// getippt wird, aus den Babsy-Leuten im Cockpit.
class _Adressfeld extends StatefulWidget {
  const _Adressfeld({required this.steuerung, required this.vorschlaege});
  final TextEditingController steuerung;
  final List<Empfaenger> vorschlaege;

  @override
  State<_Adressfeld> createState() => _AdressfeldState();
}

class _AdressfeldState extends State<_Adressfeld> {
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
        decoration: const InputDecoration(border: InputBorder.none, isDense: true),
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
