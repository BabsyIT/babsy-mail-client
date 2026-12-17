import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../daten/cockpit.dart';
import '../daten/modelle.dart';
import '../daten/sitzung.dart' show anlagenOrdner;
import '../logik/anzeige.dart';
import 'gemeinsam.dart';
import 'verfassen.dart';

/// Was die Liste nach dem Lesen nachführen muss.
enum LeseErgebnis { entfernt, ungelesen, geaendert }

class LesenSeite extends ConsumerStatefulWidget {
  const LesenSeite({super.key, required this.postfach, required this.postfaecher, required this.ordner, required this.kopf});
  final Postfach postfach;
  final List<Postfach> postfaecher;
  final List<Ordner> ordner;
  final Nachricht kopf;

  @override
  ConsumerState<LesenSeite> createState() => _LesenSeiteState();
}

class _LesenSeiteState extends ConsumerState<LesenSeite> {
  NachrichtDetail? _n;
  String? _fehler;
  bool _bilder = false;
  bool _kopfOffen = false;
  late Kennzeichnung _kennzeichnung = widget.kopf.kennzeichnung;
  late final WebViewController _web;

  Cockpit get _cockpit => ref.read(cockpitProvider)!;
  String get _mb => widget.postfach.address;

  @override
  void initState() {
    super.initState();
    _web = WebViewController()
      // Nie Skripte im Mailtext.
      ..setJavaScriptMode(JavaScriptMode.disabled)
      ..setBackgroundColor(Colors.transparent)
      ..setNavigationDelegate(
        NavigationDelegate(
          onNavigationRequest: (r) {
            final u = Uri.tryParse(r.url);
            if (u == null || u.scheme == 'about' || u.scheme == 'data') return NavigationDecision.navigate;
            // Links nie im Lesebereich öffnen: mailto im eigenen Verfassen,
            // alles andere ausserhalb.
            if (u.scheme == 'mailto') {
              _verfassen(EntwurfArt.neu, an: adressenAus(Uri.decodeComponent(u.path)));
            } else if (const {'http', 'https', 'tel'}.contains(u.scheme)) {
              launchUrl(u, mode: LaunchMode.externalApplication);
            }
            return NavigationDecision.prevent;
          },
        ),
      );
    _laden();
  }

  Future<void> _laden() async {
    setState(() => _fehler = null);
    try {
      final n = await _cockpit.nachricht(_mb, widget.kopf.id, bilder: _bilder);
      if (!mounted) return;
      setState(() => _n = n);
      _zeigen();
      if (!widget.kopf.gelesen) {
        // Wie Outlook: Öffnen heisst gelesen. Scheitert das, bleibt es halt ungelesen.
        _cockpit.alsGelesen(_mb, widget.kopf.id, true).ignore();
      }
    } catch (e) {
      if (mounted) setState(() => _fehler = fehlertext(e));
    }
  }

  void _zeigen() {
    final n = _n;
    if (n == null) return;
    final dunkel = Theme.of(context).brightness == Brightness.dark;
    _web.loadHtmlString(mailDokument(html: n.html, css: n.css, dunkel: dunkel, bilder: _bilder));
  }

  Future<void> _verfassen(EntwurfArt art, {List<String> an = const []}) async {
    final gesendet = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => VerfassenSeite(postfach: widget.postfach, art: art, bezug: art == EntwurfArt.neu ? null : _n?.kopf, an: an),
      ),
    );
    if (gesendet == true && mounted) meldung(context, 'Gesendet');
  }

  Future<void> _loeschen() async {
    try {
      await _cockpit.loeschen(_mb, widget.kopf.id);
      if (mounted) Navigator.of(context).pop(LeseErgebnis.entfernt);
    } catch (e) {
      if (mounted) meldung(context, fehlertext(e));
    }
  }

  Future<void> _verschieben() async {
    final ziel = await showModalBottomSheet<Ordner>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (c) => DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.6,
        builder: (c, scroll) => ListView(
          controller: scroll,
          children: [
            const Padding(padding: EdgeInsets.fromLTRB(16, 0, 16, 8), child: Text('Verschieben nach', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold))),
            for (final o in widget.ordner)
              if (o.id != widget.kopf.ordnerId)
                ListTile(
                  contentPadding: EdgeInsets.only(left: 16.0 + 14 * o.ebene, right: 16),
                  leading: const Icon(Icons.folder_outlined),
                  title: Text(o.name),
                  onTap: () => Navigator.pop(c, o),
                ),
          ],
        ),
      ),
    );
    if (ziel == null) return;
    try {
      await _cockpit.verschieben(_mb, widget.kopf.id, ziel.id);
      if (mounted) Navigator.of(context).pop(LeseErgebnis.entfernt);
    } catch (e) {
      if (mounted) meldung(context, fehlertext(e));
    }
  }

  Future<void> _kennzeichnen() async {
    final neu = _kennzeichnung == Kennzeichnung.gekennzeichnet ? Kennzeichnung.keine : Kennzeichnung.gekennzeichnet;
    try {
      await _cockpit.kennzeichnen(_mb, widget.kopf.id, neu);
      if (mounted) setState(() => _kennzeichnung = neu);
    } catch (e) {
      if (mounted) meldung(context, fehlertext(e));
    }
  }

  Future<void> _ungelesen() async {
    try {
      await _cockpit.alsGelesen(_mb, widget.kopf.id, false);
      if (mounted) Navigator.of(context).pop(LeseErgebnis.ungelesen);
    } catch (e) {
      if (mounted) meldung(context, fehlertext(e));
    }
  }

  Future<void> _anlageOeffnen(Anlage a) async {
    if (ausfuehrbar(a.name)) {
      meldung(context, '«${a.name}» kann Programme starten und wird aus Sicherheitsgründen nicht geöffnet.');
      return;
    }
    meldung(context, '«${a.name}» wird geladen …');
    try {
      final daten = await _cockpit.anlage(_mb, widget.kopf.id, a.id);
      // Eigener Ordner im Cache; beim Abmelden (`vergessen`) und vom System geräumt.
      final ordner = anlagenOrdner(await getTemporaryDirectory());
      await ordner.create(recursive: true);
      final name = a.name.replaceAll(RegExp(r'[/\\:*?"<>|]'), '_').trim();
      final datei = File('${ordner.path}/${name.isEmpty ? 'Anlage' : name}');
      await datei.writeAsBytes(daten, flush: true);
      final r = await OpenFilex.open(datei.path);
      if (!mounted) return;
      ScaffoldMessenger.of(context).hideCurrentSnackBar();
      if (r.type == ResultType.noAppToOpen) meldung(context, 'Für «${a.name}» ist keine App installiert.');
    } catch (e) {
      if (mounted) meldung(context, fehlertext(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final n = _n;
    final k = n?.kopf ?? widget.kopf;
    final von = k.von?.anzeige ?? '(unbekannt)';
    return Scaffold(
      appBar: AppBar(
        actions: [
          IconButton(
            tooltip: _kennzeichnung == Kennzeichnung.gekennzeichnet ? 'Kennzeichnung entfernen' : 'Kennzeichnen',
            icon: Icon(_kennzeichnung == Kennzeichnung.gekennzeichnet ? Icons.flag : Icons.outlined_flag),
            onPressed: _kennzeichnen,
          ),
          IconButton(tooltip: 'Löschen', icon: const Icon(Icons.delete_outline), onPressed: _loeschen),
          PopupMenuButton<String>(
            onSelected: (w) => switch (w) {
              'ungelesen' => _ungelesen(),
              'verschieben' => _verschieben(),
              _ => null,
            },
            itemBuilder: (_) => const [
              PopupMenuItem(value: 'ungelesen', child: Text('Als ungelesen markieren')),
              PopupMenuItem(value: 'verschieben', child: Text('Verschieben …')),
            ],
          ),
        ],
      ),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: Text(betreffOderLeer(k.betreff), style: t.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.bold)),
          ),
          InkWell(
            onTap: () => setState(() => _kopfOffen = !_kopfOffen),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Avatar(name: von, schluessel: k.von?.address ?? von),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(von, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                        if (_kopfOffen) ...[
                          if (k.von != null) SelectableText(k.von!.address, style: t.textTheme.bodySmall),
                          const SizedBox(height: 4),
                          Text('An: ${k.an.join(', ')}', style: t.textTheme.bodySmall),
                          if ((n?.cc ?? const []).isNotEmpty) Text('Cc: ${n!.cc.join(', ')}', style: t.textTheme.bodySmall),
                        ] else
                          Text('An: ${k.an.join(', ')}', maxLines: 1, overflow: TextOverflow.ellipsis, style: t.textTheme.bodySmall),
                        Text(zeitLang(k.empfangen), style: t.textTheme.bodySmall),
                      ],
                    ),
                  ),
                  Icon(_kopfOffen ? Icons.expand_less : Icons.expand_more, color: t.colorScheme.onSurfaceVariant),
                ],
              ),
            ),
          ),
          if (n != null && n.gesperrteBilder > 0 && !_bilder)
            Material(
              color: t.colorScheme.surfaceContainerHighest,
              child: ListTile(
                dense: true,
                leading: const Icon(Icons.image_not_supported_outlined),
                title: Text('${n.gesperrteBilder} Bilder wurden zum Schutz Ihrer Privatsphäre nicht geladen.'),
                trailing: TextButton(
                  onPressed: () {
                    setState(() => _bilder = true);
                    _laden();
                  },
                  child: const Text('Laden'),
                ),
              ),
            ),
          if (n != null && n.anlagen.isNotEmpty)
            SizedBox(
              height: 56,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                children: [
                  for (final a in n.anlagen)
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ActionChip(
                        avatar: Icon(ausfuehrbar(a.name) ? Icons.block : Icons.attach_file, size: 18),
                        label: Text('${a.name} · ${groesse(a.groesse)}'),
                        onPressed: () => _anlageOeffnen(a),
                      ),
                    ),
                ],
              ),
            ),
          const Divider(height: 1),
          Expanded(
            child: _fehler != null
                ? Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(_fehler!, textAlign: TextAlign.center),
                          const SizedBox(height: 12),
                          OutlinedButton(onPressed: _laden, child: const Text('Erneut versuchen')),
                        ],
                      ),
                    ),
                  )
                : n == null
                ? const Center(child: CircularProgressIndicator())
                : WebViewWidget(controller: _web),
          ),
        ],
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(8, 4, 8, 4),
          child: Row(
            children: [
              Expanded(
                child: TextButton.icon(onPressed: n == null ? null : () => _verfassen(EntwurfArt.antworten), icon: const Icon(Icons.reply), label: const Text('Antworten')),
              ),
              Expanded(
                child: TextButton.icon(onPressed: n == null ? null : () => _verfassen(EntwurfArt.allen), icon: const Icon(Icons.reply_all), label: const Text('Allen')),
              ),
              Expanded(
                child: TextButton.icon(onPressed: n == null ? null : () => _verfassen(EntwurfArt.weiterleiten), icon: const Icon(Icons.forward), label: const Text('Weiterleiten')),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
