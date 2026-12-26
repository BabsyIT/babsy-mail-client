import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../daten/cockpit.dart';
import '../daten/modelle.dart';
import '../daten/personen_modelle.dart';
import '../logik/personen.dart';
import 'bildschirmschutz.dart';
import 'gemeinsam.dart';
import 'kontakt_bearbeiten.dart';
import 'verfassen.dart';

/// Ein Kontakt. [eigen]: aus dem Postfach (bearbeitbar), sonst aus dem
/// Babsy-Verzeichnis (nur lesen, übernehmen möglich, ausser bei Eltern und
/// Babysittern: [uebernehmen] falsch). Gibt `true` zurück, wenn sich am
/// Adressbuch etwas geändert hat.
class KontaktSeite extends ConsumerStatefulWidget {
  const KontaktSeite({
    super.key,
    required this.kontakt,
    required this.postfach,
    required this.absender,
    required this.ordnerId,
    required this.eigen,
    this.uebernehmen = true,
  });
  final Kontakt kontakt;

  /// Postfach des Adressbuchs.
  final Postfach postfach;

  /// Aus diesem Postfach gehen Mails an den Kontakt.
  final Postfach absender;
  final String ordnerId;
  final bool eigen;

  /// Darf die Person aus dem Verzeichnis in die eigenen Kontakte?
  final bool uebernehmen;

  @override
  ConsumerState<KontaktSeite> createState() => _KontaktSeiteState();
}

class _KontaktSeiteState extends ConsumerState<KontaktSeite> {
  late Kontakt _k = widget.kontakt;
  bool _geaendert = false;
  bool _arbeitet = false;

  Cockpit get _cockpit => ref.read(cockpitProvider)!;

  void _mail(String adresse) => Navigator.of(context).push(
    MaterialPageRoute(
      fullscreenDialog: true,
      builder: (_) => VerfassenSeite(postfach: widget.absender, art: EntwurfArt.neu, an: [adresse]),
    ),
  );

  void _anrufen(String nummer) {
    final u = telefonUri(nummer);
    if (u != null) launchUrl(u);
  }

  void _kopieren(String text) {
    Clipboard.setData(ClipboardData(text: text));
    meldung(context, 'Kopiert');
  }

  Future<void> _bearbeiten() async {
    final neu = await Navigator.of(context).push<Kontakt>(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => KontaktBearbeitenSeite(postfach: widget.postfach, ordnerId: widget.ordnerId, bestehend: _k),
      ),
    );
    if (neu != null && mounted) {
      setState(() {
        _k = neu;
        _geaendert = true;
      });
    }
  }

  Future<void> _loeschen() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text('«${_k.name}» löschen?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Abbrechen')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Löschen')),
        ],
      ),
    );
    if (ok != true) return;
    setState(() => _arbeitet = true);
    try {
      await _cockpit.kontaktLoeschen(widget.postfach.address, _k.id);
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) {
        setState(() => _arbeitet = false);
        meldung(context, fehlertext(e));
      }
    }
  }

  Future<void> _uebernehmen() async {
    if (widget.eigen || !widget.uebernehmen) return;
    setState(() => _arbeitet = true);
    try {
      await _cockpit.kontaktAnlegen(widget.postfach.address, widget.ordnerId, _k);
      _geaendert = true;
      if (mounted) meldung(context, 'Zu «Meine Kontakte» hinzugefügt');
    } catch (e) {
      if (mounted) meldung(context, fehlertext(e));
    } finally {
      if (mounted) setState(() => _arbeitet = false);
    }
  }

  // Personen aus dem Verzeichnis: keine Bildschirmfotos, nichts in der
  // App-Übersicht.
  @override
  Widget build(BuildContext context) => Bildschirmschutz(aktiv: !widget.eigen, child: _seite(context));

  Widget _seite(BuildContext context) {
    final t = Theme.of(context);
    final k = _k;
    final telefone = [
      if (k.telefonMobil.isNotEmpty) ('Mobil', k.telefonMobil),
      if (k.telefonGeschaeftlich.isNotEmpty) ('Geschäftlich', k.telefonGeschaeftlich),
      if (k.telefonPrivat.isNotEmpty) ('Privat', k.telefonPrivat),
    ];
    final erstesTelefon = telefone.isEmpty ? null : telefone.first.$2;
    final unter = [k.position, k.abteilung, k.firma].where((s) => s.trim().isNotEmpty).join(' · ');
    final geburtstag = k.geburtstag == null ? null : DateTime.tryParse(k.geburtstag!);

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (weg, _) {
        if (!weg) Navigator.of(context).pop(_geaendert);
      },
      child: Scaffold(
        appBar: AppBar(
          leading: BackButton(onPressed: () => Navigator.of(context).pop(_geaendert)),
          actions: [
            if (widget.eigen) ...[
              IconButton(tooltip: 'Bearbeiten', icon: const Icon(Icons.edit_outlined), onPressed: _arbeitet ? null : _bearbeiten),
              IconButton(tooltip: 'Löschen', icon: const Icon(Icons.delete_outline), onPressed: _arbeitet ? null : _loeschen),
            ] else if (widget.uebernehmen)
              IconButton(
                tooltip: 'Zu meinen Kontakten hinzufügen',
                icon: const Icon(Icons.person_add_alt),
                onPressed: _arbeitet ? null : _uebernehmen,
              ),
          ],
        ),
        body: ListView(
          padding: const EdgeInsets.only(bottom: 32),
          children: [
            const SizedBox(height: 8),
            Center(child: Avatar(name: k.name, schluessel: k.ersteAdresse.isEmpty ? k.name : k.ersteAdresse, radius: 44)),
            const SizedBox(height: 12),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 24),
              child: SelectableText(k.name, textAlign: TextAlign.center, style: t.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w600)),
            ),
            if (unter.isNotEmpty)
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 4, 24, 0),
                child: Text(unter, textAlign: TextAlign.center, style: t.textTheme.bodyMedium?.copyWith(color: t.colorScheme.onSurfaceVariant)),
              ),
            const SizedBox(height: 16),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                _Schnell(symbol: Icons.mail_outline, text: 'E-Mail', beiTipp: k.ersteAdresse.isEmpty ? null : () => _mail(k.ersteAdresse)),
                _Schnell(symbol: Icons.call_outlined, text: 'Anrufen', beiTipp: erstesTelefon == null ? null : () => _anrufen(erstesTelefon)),
              ],
            ),
            const Divider(height: 32),
            for (final m in k.emails)
              ListTile(
                leading: const Icon(Icons.mail_outline),
                title: Text(m.adresse),
                subtitle: const Text('E-Mail'),
                onTap: () => _mail(m.adresse),
                onLongPress: () => _kopieren(m.adresse),
              ),
            for (final (art, nummer) in telefone)
              ListTile(
                leading: const Icon(Icons.call_outlined),
                title: Text(nummer),
                subtitle: Text(art),
                onTap: () => _anrufen(nummer),
                onLongPress: () => _kopieren(nummer),
              ),
            for (final (art, a) in [('Geschäftlich', k.adresseGeschaeftlich), ('Privat', k.adressePrivat)])
              if (!a.leer)
                ListTile(
                  leading: const Icon(Icons.place_outlined),
                  title: Text(a.text),
                  subtitle: Text(art),
                  onLongPress: () => _kopieren(a.text),
                ),
            if (geburtstag != null)
              ListTile(
                leading: const Icon(Icons.cake_outlined),
                title: Text(DateFormat('d. MMMM y', 'de_CH').format(geburtstag)),
                subtitle: const Text('Geburtstag'),
              ),
            if (k.notizen.trim().isNotEmpty)
              ListTile(
                leading: const Icon(Icons.notes),
                title: SelectableText(k.notizen.trim()),
                subtitle: const Text('Notizen'),
              ),
            if (!widget.eigen)
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 16, 24, 0),
                child: Text(
                  widget.uebernehmen
                      ? 'Aus dem Babsy-Verzeichnis im Cockpit.'
                      : 'Aus dem Babsy-Verzeichnis im Cockpit. Eltern und Babysitter lassen sich aus '
                            'Datenschutzgründen nicht in die eigenen Kontakte übernehmen.',
                  style: t.textTheme.bodySmall,
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _Schnell extends StatelessWidget {
  const _Schnell({required this.symbol, required this.text, required this.beiTipp});
  final IconData symbol;
  final String text;
  final VoidCallback? beiTipp;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: 12),
    child: Column(
      children: [
        IconButton.filledTonal(onPressed: beiTipp, icon: Icon(symbol), tooltip: text),
        Text(text, style: Theme.of(context).textTheme.labelSmall),
      ],
    ),
  );
}
