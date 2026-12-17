import 'package:flutter/gestures.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../daten/cockpit.dart';
import '../daten/kalender_modelle.dart';
import '../daten/modelle.dart';
import '../logik/kalender.dart';
import 'gemeinsam.dart';
import 'termin_bearbeiten.dart';

/// Ein geöffneter Termin. Gibt `true` zurück, wenn sich etwas geändert hat.
class TerminSeite extends ConsumerStatefulWidget {
  const TerminSeite({super.key, required this.postfach, required this.kopf, this.kalender});
  final Postfach postfach;

  /// Aus der Ansicht; der volle Termin (mit Text) wird nachgeladen.
  final Termin kopf;
  final Kalender? kalender;

  @override
  ConsumerState<TerminSeite> createState() => _TerminSeiteState();
}

class _TerminSeiteState extends ConsumerState<TerminSeite> {
  Termin? _termin;
  String? _fehler;
  bool _arbeitet = false;
  bool _geaendert = false;

  Cockpit get _cockpit => ref.read(cockpitProvider)!;
  String get _mb => widget.postfach.address;
  Termin get _t => _termin ?? widget.kopf;

  /// Bearbeiten darf, wer den Termin organisiert oder wem er allein gehört.
  bool get _bearbeitbar => (widget.kalender?.bearbeitbar ?? true) && (_t.istOrganisator || _t.teilnehmende.isEmpty) && !_t.abgesagt;

  @override
  void initState() {
    super.initState();
    _laden();
  }

  Future<void> _laden() async {
    setState(() => _fehler = null);
    try {
      final t = await _cockpit.termin(_mb, widget.kopf.id, kalenderId: widget.kopf.kalenderId);
      if (mounted) setState(() => _termin = t);
    } catch (e) {
      if (mounted) setState(() => _fehler = fehlertext(e));
    }
  }

  Future<void> _tun(Future<void> Function() aktion, String erledigt, {bool schliessen = false}) async {
    setState(() => _arbeitet = true);
    try {
      await aktion();
      _geaendert = true;
      if (!mounted) return;
      meldung(context, erledigt);
      if (schliessen) {
        Navigator.of(context).pop(true);
      } else {
        await _laden();
      }
    } catch (e) {
      if (mounted) meldung(context, fehlertext(e));
    } finally {
      if (mounted) setState(() => _arbeitet = false);
    }
  }

  Future<void> _antworten(Einladungsantwort a) async {
    final senden = await showModalBottomSheet<bool>(
      context: context,
      builder: (c) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(leading: const Icon(Icons.send_outlined), title: const Text('Antwort senden'), onTap: () => Navigator.pop(c, true)),
            ListTile(leading: const Icon(Icons.do_not_disturb_on_outlined), title: const Text('Keine Antwort senden'), onTap: () => Navigator.pop(c, false)),
          ],
        ),
      ),
    );
    if (senden == null) return;
    final text = switch (a) {
      Einladungsantwort.zusagen => 'Zugesagt',
      Einladungsantwort.vorlaeufig => 'Mit Vorbehalt zugesagt',
      Einladungsantwort.ablehnen => 'Abgelehnt',
    };
    await _tun(() => _cockpit.terminAntworten(_mb, _t.id, a, senden: senden), text, schliessen: a == Einladungsantwort.ablehnen);
  }

  Future<void> _loeschen() async {
    final t = _t;
    // Organisator mit Teilnehmenden: absagen, damit alle Bescheid bekommen.
    final absagen = t.istOrganisator && t.teilnehmende.isNotEmpty && !t.abgesagt;
    String? ziel = t.id;
    if (t.serieId != null) {
      ziel = await showModalBottomSheet<String>(
        context: context,
        builder: (c) => SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ListTile(leading: const Icon(Icons.event_outlined), title: const Text('Nur diesen Termin'), onTap: () => Navigator.pop(c, t.id)),
              ListTile(leading: const Icon(Icons.repeat), title: const Text('Die ganze Serie'), onTap: () => Navigator.pop(c, t.serieId)),
            ],
          ),
        ),
      );
      if (ziel == null) return;
    }
    if (!mounted) return;
    if (absagen) {
      final kommentar = TextEditingController();
      final ok = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: const Text('Termin absagen?'),
          content: TextField(
            controller: kommentar,
            maxLines: 3,
            decoration: const InputDecoration(hintText: 'Nachricht an die Teilnehmenden (freiwillig)'),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Abbrechen')),
            FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Absage senden')),
          ],
        ),
      );
      final text = kommentar.text;
      kommentar.dispose();
      if (ok != true) return;
      await _tun(() => _cockpit.terminAbsagen(_mb, ziel!, text), 'Absage gesendet', schliessen: true);
    } else {
      final ok = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: const Text('Termin löschen?'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Abbrechen')),
            FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Löschen')),
          ],
        ),
      );
      if (ok != true) return;
      await _tun(() => _cockpit.terminLoeschen(_mb, ziel!), 'Gelöscht', schliessen: true);
    }
  }

  Future<void> _bearbeiten() async {
    final t = _termin;
    if (t == null) return;
    final gespeichert = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => TerminBearbeitenSeite(
          postfach: widget.postfach,
          kalender: [?widget.kalender],
          kalenderId: widget.kalender?.id,
          bestehend: t,
          beginn: t.beginn,
        ),
      ),
    );
    if (gespeichert == true && mounted) {
      _geaendert = true;
      await _laden();
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final x = _t;
    final farbe = Color(widget.kalender == null ? 0xFF009FAD : kalenderFarbe(widget.kalender!.farbe, 0));
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (weg, _) {
        if (!weg) Navigator.of(context).pop(_geaendert);
      },
      child: Scaffold(
        appBar: AppBar(
          leading: BackButton(onPressed: () => Navigator.of(context).pop(_geaendert)),
          actions: [
            if (_bearbeitbar && _termin != null)
              IconButton(tooltip: 'Bearbeiten', icon: const Icon(Icons.edit_outlined), onPressed: _arbeitet ? null : _bearbeiten),
            if (widget.kalender?.bearbeitbar ?? true)
              IconButton(
                tooltip: x.istOrganisator && x.teilnehmende.isNotEmpty && !x.abgesagt ? 'Absagen' : 'Löschen',
                icon: const Icon(Icons.delete_outline),
                onPressed: _arbeitet ? null : _loeschen,
              ),
          ],
        ),
        body: RefreshIndicator(
          onRefresh: _laden,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 6,
                    height: 28,
                    margin: const EdgeInsets.only(right: 12, top: 4),
                    decoration: BoxDecoration(color: farbe, borderRadius: BorderRadius.circular(3)),
                  ),
                  Expanded(
                    child: SelectableText(
                      x.abgesagt ? 'Abgesagt: ${x.betreff}' : x.betreff,
                      style: t.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w600),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              _Angabe(symbol: Icons.schedule, text: zeitspanneLang(x)),
              if (x.istSerie) const _Angabe(symbol: Icons.repeat, text: 'Teil einer Serie'),
              if (x.ort.isNotEmpty) _Angabe(symbol: Icons.place_outlined, text: x.ort),
              if (x.teamsLink != null)
                Padding(
                  padding: const EdgeInsets.only(left: 36, bottom: 12),
                  child: Align(
                    alignment: Alignment.centerLeft,
                    child: FilledButton.icon(
                      icon: const Icon(Icons.videocam_outlined),
                      label: const Text('Online-Besprechung beitreten'),
                      onPressed: () => launchUrl(Uri.parse(x.teamsLink!), mode: LaunchMode.externalApplication),
                    ),
                  ),
                )
              else if (x.onlineBesprechung)
                const _Angabe(symbol: Icons.videocam_outlined, text: 'Online-Besprechung'),
              _Angabe(symbol: Icons.notifications_none, text: erinnerungText(x.erinnerung)),
              _Angabe(symbol: Icons.event_available_outlined, text: x.anzeigenAls.text),
              if (x.privat) const _Angabe(symbol: Icons.lock_outline, text: 'Privat'),
              if (widget.kalender != null) _Angabe(symbol: Icons.calendar_month_outlined, text: widget.kalender!.name),
              if (x.antwortMoeglich) ...[
                const Divider(height: 24),
                Text(
                  x.meineAntwort == Antwortstatus.offen || x.meineAntwort == Antwortstatus.keine
                      ? 'Ihre Antwort steht noch aus.'
                      : 'Ihre Antwort: ${antwortText(x.meineAntwort)}',
                  style: t.textTheme.bodyMedium,
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    _AntwortKnopf(
                      text: 'Zusagen',
                      symbol: Icons.check,
                      gewaehlt: x.meineAntwort == Antwortstatus.zugesagt,
                      beiTipp: _arbeitet ? null : () => _antworten(Einladungsantwort.zusagen),
                    ),
                    _AntwortKnopf(
                      text: 'Mit Vorbehalt',
                      symbol: Icons.help_outline,
                      gewaehlt: x.meineAntwort == Antwortstatus.vorlaeufig,
                      beiTipp: _arbeitet ? null : () => _antworten(Einladungsantwort.vorlaeufig),
                    ),
                    _AntwortKnopf(
                      text: 'Ablehnen',
                      symbol: Icons.close,
                      gewaehlt: x.meineAntwort == Antwortstatus.abgelehnt,
                      beiTipp: _arbeitet ? null : () => _antworten(Einladungsantwort.ablehnen),
                    ),
                  ],
                ),
              ],
              if (x.organisator != null || x.teilnehmende.isNotEmpty) ...[
                const Divider(height: 32),
                Text('Teilnehmende', style: t.textTheme.titleSmall),
                const SizedBox(height: 4),
                if (x.organisator != null)
                  _Person(name: x.organisator!.anzeige, adresse: x.organisator!.address, status: 'Organisator'),
                for (final p in x.teilnehmende)
                  if (p.address.toLowerCase() != x.organisator?.address.toLowerCase())
                    _Person(
                      name: p.anzeige,
                      adresse: p.address,
                      status: [antwortText(p.antwort), if (p.art == 'optional') 'optional', if (p.art == 'resource') 'Raum'].join(' · '),
                      symbol: switch (p.antwort) {
                        Antwortstatus.zugesagt => Icons.check_circle,
                        Antwortstatus.abgelehnt => Icons.cancel,
                        Antwortstatus.vorlaeufig => Icons.help,
                        _ => null,
                      },
                    ),
              ],
              if (_fehler != null) ...[
                const Divider(height: 32),
                Text(_fehler!, style: TextStyle(color: t.colorScheme.error)),
                TextButton(onPressed: _laden, child: const Text('Erneut versuchen')),
              ] else if (_termin == null) ...[
                const SizedBox(height: 24),
                const Center(child: CircularProgressIndicator()),
              ] else if ((x.text ?? '').trim().isNotEmpty) ...[
                const Divider(height: 32),
                _Text(htmlAlsText(x.text!)),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _Angabe extends StatelessWidget {
  const _Angabe({required this.symbol, required this.text});
  final IconData symbol;
  final String text;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(symbol, size: 22, color: t.colorScheme.onSurfaceVariant),
          const SizedBox(width: 14),
          Expanded(child: SelectableText(text, style: t.textTheme.bodyLarge)),
        ],
      ),
    );
  }
}

class _AntwortKnopf extends StatelessWidget {
  const _AntwortKnopf({required this.text, required this.symbol, required this.gewaehlt, required this.beiTipp});
  final String text;
  final IconData symbol;
  final bool gewaehlt;
  final VoidCallback? beiTipp;

  @override
  Widget build(BuildContext context) => gewaehlt
      ? FilledButton.tonalIcon(onPressed: beiTipp, icon: Icon(symbol), label: Text(text))
      : OutlinedButton.icon(onPressed: beiTipp, icon: Icon(symbol), label: Text(text));
}

class _Person extends StatelessWidget {
  const _Person({required this.name, required this.adresse, required this.status, this.symbol});
  final String name;
  final String adresse;
  final String status;
  final IconData? symbol;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return ListTile(
      contentPadding: EdgeInsets.zero,
      leading: Avatar(name: name, schluessel: adresse, radius: 18),
      title: Text(name),
      subtitle: Text(status),
      trailing: symbol == null ? null : Icon(symbol, size: 20, color: t.colorScheme.primary),
    );
  }
}

/// Termintext als reiner Text; nur `http(s)`-Links lassen sich antippen und
/// öffnen ausserhalb der App.
class _Text extends StatefulWidget {
  const _Text(this.text);
  final String text;

  @override
  State<_Text> createState() => _TextState();
}

class _TextState extends State<_Text> {
  final _erkenner = <TapGestureRecognizer>[];

  @override
  void dispose() {
    for (final e in _erkenner) {
      e.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    for (final e in _erkenner) {
      e.dispose();
    }
    _erkenner.clear();
    final teile = <InlineSpan>[];
    var pos = 0;
    for (final l in linksIn(widget.text)) {
      if (l.start > pos) teile.add(TextSpan(text: widget.text.substring(pos, l.start)));
      final e = TapGestureRecognizer()..onTap = () => launchUrl(Uri.parse(l.url), mode: LaunchMode.externalApplication);
      _erkenner.add(e);
      teile.add(
        TextSpan(
          text: l.url,
          recognizer: e,
          style: TextStyle(color: t.colorScheme.primary, decoration: TextDecoration.underline),
        ),
      );
      pos = l.ende;
    }
    if (pos < widget.text.length) teile.add(TextSpan(text: widget.text.substring(pos)));
    return SelectableText.rich(TextSpan(children: teile), style: t.textTheme.bodyMedium);
  }
}
