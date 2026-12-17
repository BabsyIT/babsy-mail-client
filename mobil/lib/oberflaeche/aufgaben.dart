import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../daten/aufgaben_modelle.dart';
import '../daten/cockpit.dart';
import '../logik/aufgaben.dart';
import 'aufgabe.dart';
import 'gemeinsam.dart';

/// Aufgaben aus Microsoft To Do (über das Cockpit), dazu oben das Offene im
/// Cockpit selbst.
class AufgabenSeite extends ConsumerStatefulWidget {
  const AufgabenSeite({super.key});

  @override
  ConsumerState<AufgabenSeite> createState() => _AufgabenSeiteState();
}

class _AufgabenSeiteState extends ConsumerState<AufgabenSeite> {
  List<Aufgabenliste> _listen = const [];
  Aufgabenliste? _liste;
  List<Aufgabe>? _aufgaben;
  List<CockpitAufgabe> _cockpitAufgaben = const [];
  bool _erledigteZeigen = false;
  String? _fehler;
  int _ladeNr = 0;

  final _neu = TextEditingController();
  final _neuFokus = FocusNode();
  bool _legtAn = false;

  Cockpit get _cockpit => ref.read(cockpitProvider)!;

  @override
  void initState() {
    super.initState();
    _start();
  }

  @override
  void dispose() {
    _neu.dispose();
    _neuFokus.dispose();
    super.dispose();
  }

  Future<void> _start() async {
    setState(() => _fehler = null);
    _cockpitLaden();
    try {
      final l = await _cockpit.aufgabenlisten();
      if (!mounted) return;
      setState(() {
        _listen = l;
        // Die bisher gewählte Liste behalten, sonst «Aufgaben».
        _liste = l.where((x) => x.id == _liste?.id).firstOrNull ?? l.where((x) => x.art == 'defaultList').firstOrNull ?? l.firstOrNull;
      });
      await _laden();
    } catch (e) {
      if (mounted) setState(() => _fehler = fehlertext(e));
    }
  }

  Future<void> _cockpitLaden() async {
    try {
      final c = await _cockpit.cockpitAufgaben();
      if (mounted) setState(() => _cockpitAufgaben = c);
    } catch (_) {
      // Ohne Cockpit-Aufgaben bleiben die To-Do-Listen trotzdem nutzbar.
    }
  }

  Future<void> _laden() async {
    final l = _liste;
    if (l == null) return;
    final nr = ++_ladeNr;
    setState(() => _fehler = null);
    try {
      final a = await _cockpit.aufgaben(l.id, erledigte: _erledigteZeigen);
      if (mounted && nr == _ladeNr) setState(() => _aufgaben = a);
    } catch (e) {
      if (mounted && nr == _ladeNr) setState(() => _fehler = fehlertext(e));
    }
  }

  /// Sofort anzeigen, dann speichern; bei einem Fehler zurück.
  Future<void> _aendern(Aufgabe a, Map<String, dynamic> aenderung, Aufgabe vorschau) async {
    final vorher = _aufgaben;
    setState(() => _aufgaben = [for (final x in vorher ?? const <Aufgabe>[]) x.id == a.id ? vorschau : x]);
    try {
      final neu = await _cockpit.aufgabeAendern(a.listeId, a.id, aenderung);
      if (!mounted) return;
      setState(() {
        _aufgaben = [
          for (final x in _aufgaben ?? const <Aufgabe>[])
            if (x.id == a.id) ...[if (_erledigteZeigen || !neu.erledigt) neu] else x,
        ];
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _aufgaben = vorher);
      meldung(context, fehlertext(e));
    }
  }

  void _abhaken(Aufgabe a) {
    final status = a.erledigt ? Aufgabenstatus.offen : Aufgabenstatus.erledigt;
    _aendern(a, aufgabeEingabe(status: status), _mit(a, status: status));
  }

  void _wichtig(Aufgabe a) => _aendern(a, aufgabeEingabe(wichtig: !a.wichtig), _mit(a, wichtig: !a.wichtig));

  Aufgabe _mit(Aufgabe a, {Aufgabenstatus? status, bool? wichtig}) => Aufgabe(
    id: a.id,
    listeId: a.listeId,
    titel: a.titel,
    status: status ?? a.status,
    wichtig: wichtig ?? a.wichtig,
    faellig: a.faellig,
    erinnerung: a.erinnerung,
    erledigtAm: a.erledigtAm,
    notiz: a.notiz,
    kategorien: a.kategorien,
    verknuepfung: a.verknuepfung,
  );

  Future<void> _anlegen() async {
    final l = _liste;
    final titel = _neu.text.trim();
    if (l == null || titel.isEmpty) return;
    setState(() => _legtAn = true);
    try {
      final a = await _cockpit.aufgabeAnlegen(l.id, aufgabeEingabe(titel: titel));
      if (!mounted) return;
      _neu.clear();
      setState(() => _aufgaben = [a, ...?_aufgaben]);
      // Gleich die nächste tippen können.
      _neuFokus.requestFocus();
    } catch (e) {
      if (mounted) meldung(context, fehlertext(e));
    } finally {
      if (mounted) setState(() => _legtAn = false);
    }
  }

  Future<void> _loeschen(Aufgabe a) async {
    final vorher = _aufgaben;
    setState(() => _aufgaben = [for (final x in vorher ?? const <Aufgabe>[]) if (x.id != a.id) x]);
    try {
      await _cockpit.aufgabeLoeschen(a.listeId, a.id);
      if (mounted) meldung(context, '«${a.titel}» gelöscht');
    } catch (e) {
      if (!mounted) return;
      setState(() => _aufgaben = vorher);
      meldung(context, fehlertext(e));
    }
  }

  Future<void> _oeffnen(Aufgabe a) async {
    final ergebnis = await Navigator.of(context).push<Object>(MaterialPageRoute(builder: (_) => AufgabeSeite(aufgabe: a)));
    if (!mounted || ergebnis == null) return;
    setState(() {
      _aufgaben = [
        for (final x in _aufgaben ?? const <Aufgabe>[])
          if (x.id != a.id)
            x
          else if (ergebnis is Aufgabe && (_erledigteZeigen || !ergebnis.erledigt))
            ergebnis,
      ];
    });
  }

  Future<String?> _namenFragen(String titel, {String start = ''}) async {
    final f = TextEditingController(text: start);
    final name = await showDialog<String>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(titel),
        content: TextField(
          controller: f,
          autofocus: true,
          textCapitalization: TextCapitalization.sentences,
          decoration: const InputDecoration(hintText: 'Name der Liste'),
          onSubmitted: (v) => Navigator.pop(c, v),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c), child: const Text('Abbrechen')),
          FilledButton(onPressed: () => Navigator.pop(c, f.text), child: const Text('OK')),
        ],
      ),
    );
    f.dispose();
    final n = name?.trim();
    return n == null || n.isEmpty ? null : n;
  }

  Future<void> _listeWaehlen() async {
    final wahl = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      builder: (c) => SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(c).height * 0.8),
          child: ListView(
            shrinkWrap: true,
            children: [
              for (final l in _listen)
                ListTile(
                  leading: Icon(switch (l.art) {
                    'defaultList' => Icons.home_outlined,
                    'flaggedEmails' => Icons.flag_outlined,
                    _ => l.geteilt ? Icons.group_outlined : Icons.list,
                  }),
                  title: Text(l.name),
                  selected: l.id == _liste?.id,
                  onTap: () => Navigator.pop(c, 'liste:${l.id}'),
                ),
              const Divider(),
              ListTile(leading: const Icon(Icons.add), title: const Text('Neue Liste'), onTap: () => Navigator.pop(c, 'neu')),
            ],
          ),
        ),
      ),
    );
    if (wahl == null || !mounted) return;
    if (wahl == 'neu') {
      final name = await _namenFragen('Neue Liste');
      if (name == null) return;
      try {
        final l = await _cockpit.listeAnlegen(name);
        if (!mounted) return;
        setState(() {
          _listen = [..._listen, l];
          _liste = l;
          _aufgaben = const [];
        });
      } catch (e) {
        if (mounted) meldung(context, fehlertext(e));
      }
      return;
    }
    final id = wahl.substring('liste:'.length);
    setState(() {
      _liste = _listen.firstWhere((l) => l.id == id);
      _aufgaben = null;
    });
    await _laden();
  }

  Future<void> _listeMenue(String wahl) async {
    final l = _liste;
    if (l == null) return;
    switch (wahl) {
      case 'erledigte':
        setState(() {
          _erledigteZeigen = !_erledigteZeigen;
          _aufgaben = null;
        });
        await _laden();
      case 'umbenennen':
        final name = await _namenFragen('Liste umbenennen', start: l.name);
        if (name == null) return;
        try {
          await _cockpit.listeUmbenennen(l.id, name);
          await _start();
        } catch (e) {
          if (mounted) meldung(context, fehlertext(e));
        }
      case 'loeschen':
        final ok = await showDialog<bool>(
          context: context,
          builder: (c) => AlertDialog(
            title: Text('Liste «${l.name}» löschen?'),
            content: const Text('Alle Aufgaben darin werden mitgelöscht.'),
            actions: [
              TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Abbrechen')),
              FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Löschen')),
            ],
          ),
        );
        if (ok != true) return;
        try {
          await _cockpit.listeLoeschen(l.id);
          _liste = null;
          await _start();
        } catch (e) {
          if (mounted) meldung(context, fehlertext(e));
        }
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final l = _liste;
    final aufgaben = _aufgaben == null ? null : geordnet(_aufgaben!);
    final jetzt = DateTime.now();
    final darfAnlegen = l != null && l.art != 'flaggedEmails';

    return Scaffold(
      appBar: AppBar(
        title: InkWell(
          onTap: _listen.isEmpty ? null : _listeWaehlen,
          borderRadius: BorderRadius.circular(8),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Flexible(child: Text(l?.name ?? 'Aufgaben', overflow: TextOverflow.ellipsis)),
              const Icon(Icons.arrow_drop_down),
            ],
          ),
        ),
        actions: [
          PopupMenuButton<String>(
            tooltip: 'Mehr',
            onSelected: _listeMenue,
            itemBuilder: (c) => [
              CheckedPopupMenuItem(value: 'erledigte', checked: _erledigteZeigen, child: const Text('Erledigte anzeigen')),
              if (l?.aenderbar == true) ...[
                const PopupMenuItem(value: 'umbenennen', child: Text('Liste umbenennen')),
                const PopupMenuItem(value: 'loeschen', child: Text('Liste löschen')),
              ],
            ],
          ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: RefreshIndicator(
              onRefresh: _start,
              child: _fehler != null && aufgaben == null
                  ? ListView(
                      children: [
                        Padding(
                          padding: const EdgeInsets.all(24),
                          child: Column(
                            children: [
                              Text(_fehler!, textAlign: TextAlign.center),
                              const SizedBox(height: 12),
                              OutlinedButton(onPressed: _start, child: const Text('Erneut versuchen')),
                            ],
                          ),
                        ),
                      ],
                    )
                  : aufgaben == null
                  ? const Center(child: CircularProgressIndicator())
                  : ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: const EdgeInsets.only(bottom: 16),
                      children: [
                        if (_cockpitAufgaben.isNotEmpty) _CockpitKarte(aufgaben: _cockpitAufgaben),
                        if (aufgaben.isEmpty)
                          Padding(
                            padding: const EdgeInsets.all(32),
                            child: Text(
                              l?.art == 'flaggedEmails' ? 'Keine gekennzeichneten E-Mails.' : 'Keine offenen Aufgaben.',
                              textAlign: TextAlign.center,
                              style: t.textTheme.bodyMedium?.copyWith(color: t.colorScheme.onSurfaceVariant),
                            ),
                          ),
                        for (final a in aufgaben)
                          Dismissible(
                            key: ValueKey(a.id),
                            direction: DismissDirection.endToStart,
                            background: Container(
                              alignment: Alignment.centerRight,
                              padding: const EdgeInsets.only(right: 24),
                              color: t.colorScheme.errorContainer,
                              child: Icon(Icons.delete_outline, color: t.colorScheme.onErrorContainer),
                            ),
                            onDismissed: (_) => _loeschen(a),
                            child: _Zeile(
                              aufgabe: a,
                              jetzt: jetzt,
                              beiAbhaken: () => _abhaken(a),
                              beiWichtig: () => _wichtig(a),
                              beiTipp: () => _oeffnen(a),
                            ),
                          ),
                      ],
                    ),
            ),
          ),
          if (darfAnlegen)
            Material(
              elevation: 3,
              color: t.colorScheme.surfaceContainer,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(12, 6, 6, 6),
                child: Row(
                  children: [
                    Icon(Icons.add, color: t.colorScheme.primary),
                    const SizedBox(width: 12),
                    Expanded(
                      child: TextField(
                        controller: _neu,
                        focusNode: _neuFokus,
                        textCapitalization: TextCapitalization.sentences,
                        textInputAction: TextInputAction.done,
                        decoration: const InputDecoration(hintText: 'Aufgabe hinzufügen', border: InputBorder.none),
                        onSubmitted: (_) => _anlegen(),
                      ),
                    ),
                    IconButton(
                      tooltip: 'Hinzufügen',
                      icon: _legtAn ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.arrow_upward),
                      onPressed: _legtAn ? null : _anlegen,
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _Zeile extends StatelessWidget {
  const _Zeile({required this.aufgabe, required this.jetzt, required this.beiAbhaken, required this.beiWichtig, required this.beiTipp});
  final Aufgabe aufgabe;
  final DateTime jetzt;
  final VoidCallback beiAbhaken;
  final VoidCallback beiWichtig;
  final VoidCallback beiTipp;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final a = aufgabe;
    final faellig = faelligText(a.faellig, jetzt);
    final zuSpaet = ueberfaellig(a, jetzt);
    final details = [
      if (faellig.isNotEmpty) faellig,
      if (a.erinnerung != null) 'Erinnerung',
      if (a.notiz.trim().isNotEmpty) 'Notiz',
      if (a.verknuepfung != null) 'E-Mail',
    ];
    return InkWell(
      onTap: beiTipp,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(4, 2, 4, 2),
        child: Row(
          children: [
            IconButton(
              tooltip: a.erledigt ? 'Als nicht erledigt markieren' : 'Als erledigt markieren',
              icon: Icon(a.erledigt ? Icons.check_circle : Icons.radio_button_unchecked, color: a.erledigt ? t.colorScheme.primary : null),
              onPressed: beiAbhaken,
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      a.titel,
                      style: t.textTheme.bodyLarge?.copyWith(
                        decoration: a.erledigt ? TextDecoration.lineThrough : null,
                        color: a.erledigt ? t.colorScheme.onSurfaceVariant : null,
                      ),
                    ),
                    if (details.isNotEmpty)
                      Text(
                        details.join(' · '),
                        style: t.textTheme.bodySmall?.copyWith(color: zuSpaet ? t.colorScheme.error : t.colorScheme.onSurfaceVariant),
                      ),
                  ],
                ),
              ),
            ),
            IconButton(
              tooltip: a.wichtig ? 'Nicht mehr wichtig' : 'Als wichtig markieren',
              icon: Icon(a.wichtig ? Icons.star : Icons.star_border, color: a.wichtig ? t.colorScheme.secondary : null),
              onPressed: beiWichtig,
            ),
          ],
        ),
      ),
    );
  }
}

class _CockpitKarte extends StatelessWidget {
  const _CockpitKarte({required this.aufgaben});
  final List<CockpitAufgabe> aufgaben;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return Card(
      margin: const EdgeInsets.fromLTRB(12, 8, 12, 8),
      color: t.colorScheme.secondaryContainer,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
            child: Text('Offen im Cockpit', style: t.textTheme.titleSmall?.copyWith(color: t.colorScheme.onSecondaryContainer)),
          ),
          for (final a in aufgaben)
            ListTile(
              dense: true,
              title: Text(a.titel, style: TextStyle(color: t.colorScheme.onSecondaryContainer)),
              trailing: Badge(label: Text('${a.anzahl}'), backgroundColor: t.colorScheme.secondary),
              onTap: () => launchUrl(Uri.parse(a.url), mode: LaunchMode.externalApplication),
            ),
        ],
      ),
    );
  }
}
