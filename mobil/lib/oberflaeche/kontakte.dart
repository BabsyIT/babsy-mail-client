import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../daten/cockpit.dart';
import '../daten/modelle.dart';
import '../daten/personen_modelle.dart';
import '../logik/personen.dart';
import 'bildschirmschutz.dart';
import 'gemeinsam.dart';
import 'kontakt.dart';
import 'kontakt_bearbeiten.dart';

/// Adressbuch: die eigenen Kontakte aus dem Postfach und das
/// Babsy-Verzeichnis aus dem Cockpit.
class KontakteSeite extends ConsumerStatefulWidget {
  const KontakteSeite({super.key});

  @override
  ConsumerState<KontakteSeite> createState() => _KontakteSeiteState();
}

class _KontakteSeiteState extends ConsumerState<KontakteSeite> with SingleTickerProviderStateMixin {
  late final TabController _reiter = TabController(length: 2, vsync: this)..addListener(() => setState(() {}));

  List<Postfach> _postfaecher = const [];
  Postfach? _postfach;
  List<Kontaktordner> _ordner = const [];
  String _ordnerId = '';
  List<Kontakt>? _kontakte;
  String? _fehler;

  bool _sucheOffen = false;
  final _suchfeld = TextEditingController();
  String _suche = '';

  // Verzeichnis
  final List<Verzeichnisperson> _personen = [];
  Verzeichnisart? _art;
  String? _weiter;
  Verzeichnisplan _plan = verzeichnisplan('', null);

  /// Mehr Treffer, als angezeigt werden: Suche verfeinern.
  bool _mehr = false;
  bool? _erlaubt;
  bool _laedtVerzeichnis = false;
  String? _fehlerVerzeichnis;
  int _verzeichnisNr = 0;
  Timer? _verzoegerung;
  final _verzeichnisListe = ScrollController();

  Cockpit get _cockpit => ref.read(cockpitProvider)!;

  /// Mails aus dem Adressbuch gehen aus dem eigenen Postfach.
  Postfach? get _eigenes => _postfaecher.where((p) => p.eigenes).firstOrNull ?? _postfaecher.firstOrNull;

  @override
  void initState() {
    super.initState();
    _verzeichnisListe.addListener(() {
      if (_verzeichnisListe.position.extentAfter < 400 && _plan.blaettern && _weiter != null && !_laedtVerzeichnis) {
        _verzeichnisLaden();
      }
    });
    _start();
  }

  @override
  void dispose() {
    _reiter.dispose();
    _suchfeld.dispose();
    _verzoegerung?.cancel();
    _verzeichnisListe.dispose();
    super.dispose();
  }

  Future<void> _start() async {
    setState(() => _fehler = null);
    try {
      final p = [...await _cockpit.postfaecher()];
      p.sort((a, b) => (b.eigenes ? 1 : 0) - (a.eigenes ? 1 : 0));
      if (!mounted) return;
      setState(() => _postfaecher = p);
      if (p.isNotEmpty) await _postfachWaehlen(p.first);
    } catch (e) {
      if (mounted) setState(() => _fehler = fehlertext(e));
    }
    _verzeichnisNeu();
  }

  Future<void> _postfachWaehlen(Postfach p) async {
    setState(() {
      _postfach = p;
      _ordner = const [];
      _ordnerId = '';
      _kontakte = null;
      _fehler = null;
    });
    try {
      final o = await _cockpit.kontaktordner(p.address);
      if (!mounted || _postfach != p) return;
      setState(() {
        _ordner = o;
        _ordnerId = (o.where((x) => x.standard).firstOrNull ?? o.firstOrNull)?.id ?? '';
      });
    } catch (_) {
      // Ohne Ordnerliste bleibt der Standardordner («»).
    }
    await _kontakteLaden();
  }

  Future<void> _kontakteLaden() async {
    final p = _postfach;
    if (p == null) return;
    setState(() => _fehler = null);
    try {
      final k = await _cockpit.kontakte(p.address, _ordnerId);
      if (mounted && _postfach == p) setState(() => _kontakte = k);
    } catch (e) {
      if (mounted) setState(() => _fehler = fehlertext(e));
    }
  }

  void _verzeichnisNeu() {
    _verzeichnisNr++;
    _personen.clear();
    _weiter = null;
    _mehr = false;
    _plan = verzeichnisplan(_suche, _art);
    if (_plan.fragen) {
      _verzeichnisLaden(neu: true);
    } else {
      // Eltern und Babysitter erst ab drei Zeichen: nichts laden.
      setState(() {
        _laedtVerzeichnis = false;
        _fehlerVerzeichnis = null;
      });
    }
  }

  Future<void> _verzeichnisLaden({bool neu = false}) async {
    final nr = _verzeichnisNr;
    final plan = _plan;
    setState(() {
      _laedtVerzeichnis = true;
      _fehlerVerzeichnis = null;
    });
    try {
      final s = await _cockpit.verzeichnis(suche: _suche, art: plan.art, weiter: neu ? null : _weiter, seite: plan.seite);
      if (!mounted || nr != _verzeichnisNr) return;
      setState(() {
        _erlaubt = s.erlaubt;
        _personen.addAll(verzeichnisAnzeige(s.personen, plan));
        _weiter = plan.blaettern ? s.weiter : null;
        _mehr = !plan.blaettern && (s.weiter != null || s.personen.length > verzeichnisHoechstens);
      });
    } catch (e) {
      if (mounted && nr == _verzeichnisNr) setState(() => _fehlerVerzeichnis = fehlertext(e));
    } finally {
      if (mounted && nr == _verzeichnisNr) setState(() => _laedtVerzeichnis = false);
    }
  }

  void _sucheGeaendert(String s) {
    setState(() => _suche = s);
    // Das Verzeichnis sucht im Cockpit: nicht bei jedem Buchstaben fragen.
    _verzoegerung?.cancel();
    _verzoegerung = Timer(const Duration(milliseconds: 350), _verzeichnisNeu);
  }

  Future<void> _oeffnen(Kontakt k, {required bool eigen, bool uebernehmen = true}) async {
    final p = _postfach;
    if (p == null) return;
    final geaendert = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => KontaktSeite(
          kontakt: k,
          postfach: p,
          absender: _eigenes ?? p,
          ordnerId: _ordnerId,
          eigen: eigen,
          uebernehmen: uebernehmen,
        ),
      ),
    );
    if (geaendert == true && mounted) _kontakteLaden();
  }

  Future<void> _neu() async {
    final p = _postfach;
    if (p == null) return;
    final angelegt = await Navigator.of(context).push<bool>(
      MaterialPageRoute(fullscreenDialog: true, builder: (_) => KontaktBearbeitenSeite(postfach: p, ordnerId: _ordnerId)),
    );
    if (angelegt == true && mounted) _kontakteLaden();
  }

  Future<void> _auswahl() async {
    final wahl = await showModalBottomSheet<(Postfach, String)>(
      context: context,
      isScrollControlled: true,
      builder: (c) => _Ordnerwahl(postfaecher: _postfaecher, postfach: _postfach, ordner: _ordner, ordnerId: _ordnerId),
    );
    if (wahl == null || !mounted) return;
    final (p, o) = wahl;
    if (p.address != _postfach?.address) {
      await _postfachWaehlen(p);
    } else if (o != _ordnerId) {
      setState(() {
        _ordnerId = o;
        _kontakte = null;
      });
      await _kontakteLaden();
    }
  }

  // Im Verzeichnis stehen Telefonnummern von Familien: keine Bildschirmfotos
  // (Android) und kein Inhalt in der App-Übersicht.
  @override
  Widget build(BuildContext context) => Bildschirmschutz(aktiv: _reiter.index == 1, child: _seite(context));

  Widget _seite(BuildContext context) {
    final eigene = _reiter.index == 0;
    final ordnerName = _ordner.where((o) => o.id == _ordnerId).firstOrNull?.name;
    return Scaffold(
      appBar: AppBar(
        title: _sucheOffen
            ? TextField(
                controller: _suchfeld,
                autofocus: true,
                decoration: const InputDecoration(hintText: 'Suchen', border: InputBorder.none),
                onChanged: _sucheGeaendert,
              )
            : const Text('Kontakte'),
        actions: [
          IconButton(
            tooltip: _sucheOffen ? 'Suche schliessen' : 'Suchen',
            icon: Icon(_sucheOffen ? Icons.close : Icons.search),
            onPressed: () {
              setState(() => _sucheOffen = !_sucheOffen);
              if (!_sucheOffen) {
                _suchfeld.clear();
                _sucheGeaendert('');
              }
            },
          ),
          if (eigene && (_postfaecher.length > 1 || _ordner.length > 1))
            IconButton(tooltip: 'Adressbuch wählen', icon: const Icon(Icons.folder_shared_outlined), onPressed: _auswahl),
        ],
        bottom: TabBar(
          controller: _reiter,
          tabs: const [
            Tab(text: 'Meine Kontakte'),
            Tab(text: 'Babsy-Verzeichnis'),
          ],
        ),
      ),
      floatingActionButton: eigene && _postfach != null
          ? FloatingActionButton(tooltip: 'Neuer Kontakt', onPressed: _neu, child: const Icon(Icons.person_add_alt))
          : null,
      body: TabBarView(
        controller: _reiter,
        children: [
          _eigeneListe(ordnerName),
          _verzeichnis(),
        ],
      ),
    );
  }

  Widget _eigeneListe(String? ordnerName) {
    final t = Theme.of(context);
    if (_fehler != null) return _Hinweis(text: _fehler!, beiErneut: _postfach == null ? _start : _kontakteLaden);
    final k = _kontakte;
    if (k == null) return const Center(child: CircularProgressIndicator());
    final gruppen = nachBuchstaben(k.where((x) => kontaktPasst(x, _suche)));
    final mehrere = _postfaecher.length > 1 || _ordner.length > 1;
    return RefreshIndicator(
      onRefresh: _kontakteLaden,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          if (mehrere && _postfach != null)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 2),
                child: Text(
                  [_postfach!.name, ?ordnerName].join(' · '),
                  style: t.textTheme.labelMedium?.copyWith(color: t.colorScheme.onSurfaceVariant),
                ),
              ),
            ),
          if (gruppen.isEmpty)
            SliverFillRemaining(
              hasScrollBody: false,
              child: _Hinweis(text: _suche.isEmpty ? 'Noch keine Kontakte.' : 'Keine Treffer.'),
            ),
          for (final (buchstabe, liste) in gruppen) ...[
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
                child: Text(buchstabe, style: t.textTheme.titleSmall?.copyWith(color: t.colorScheme.primary, fontWeight: FontWeight.bold)),
              ),
            ),
            SliverList.builder(
              itemCount: liste.length,
              itemBuilder: (c, i) {
                final x = liste[i];
                final unter = [if (x.firma.isNotEmpty) x.firma, if (x.ersteAdresse.isNotEmpty) x.ersteAdresse].join(' · ');
                return ListTile(
                  leading: Avatar(name: x.name, schluessel: x.ersteAdresse.isEmpty ? x.name : x.ersteAdresse),
                  title: Text(x.name),
                  subtitle: unter.isEmpty ? null : Text(unter, maxLines: 1, overflow: TextOverflow.ellipsis),
                  onTap: () => _oeffnen(x, eigen: true),
                );
              },
            ),
          ],
          const SliverToBoxAdapter(child: SizedBox(height: 96)),
        ],
      ),
    );
  }

  Widget _verzeichnis() {
    final t = Theme.of(context);
    if (_erlaubt == false) {
      return const _Hinweis(text: 'Sie haben im Cockpit keinen Zugriff auf das Babsy-Verzeichnis.');
    }
    final hinweis = _art == null && !sucheReicht(_suche)
        ? 'Ohne Suche nur Mitarbeitende. Eltern und Babysitter erscheinen ab $verzeichnisMindestsuche Zeichen als Suchtreffer.'
        : null;
    return Column(
      children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 4),
          child: Row(
            children: [
              for (final a in <Verzeichnisart?>[null, ...Verzeichnisart.values])
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(a?.text ?? 'Alle'),
                    selected: _art == a,
                    onSelected: (_) {
                      setState(() => _art = a);
                      _verzeichnisNeu();
                    },
                  ),
                ),
            ],
          ),
        ),
        if (_laedtVerzeichnis) const LinearProgressIndicator(minHeight: 2) else const SizedBox(height: 2),
        if (hinweis != null)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 6, 16, 6),
            child: Text(hinweis, style: t.textTheme.bodySmall?.copyWith(color: t.colorScheme.onSurfaceVariant)),
          ),
        Expanded(
          child: !_plan.fragen
              ? _Hinweis(
                  text: '${_art?.text ?? 'Eltern und Babysitter'} erscheinen nur als Suchtreffer: '
                      'Bitte mindestens $verzeichnisMindestsuche Zeichen eingeben.',
                )
              : _fehlerVerzeichnis != null && _personen.isEmpty
              ? _Hinweis(text: _fehlerVerzeichnis!, beiErneut: _verzeichnisNeu)
              : _personen.isEmpty && !_laedtVerzeichnis
              ? _Hinweis(text: _suche.isEmpty ? 'Das Verzeichnis ist leer.' : 'Keine Treffer.')
              : ListView.builder(
                  controller: _verzeichnisListe,
                  itemCount: _personen.length + (_mehr ? 1 : 0),
                  itemBuilder: (c, i) {
                    if (i == _personen.length) {
                      return Padding(
                        padding: const EdgeInsets.all(16),
                        child: Text(
                          'Mehr als $verzeichnisHoechstens Treffer – Suche verfeinern.',
                          textAlign: TextAlign.center,
                          style: t.textTheme.bodySmall?.copyWith(color: t.colorScheme.onSurfaceVariant),
                        ),
                      );
                    }
                    final p = _personen[i];
                    final unter = [if (p.funktion.isNotEmpty) p.funktion, if (p.abteilung.isNotEmpty) p.abteilung, if (p.email.isNotEmpty) p.email].join(' · ');
                    return ListTile(
                      leading: Avatar(name: p.name, schluessel: p.email.isEmpty ? p.name : p.email),
                      title: Text(p.name),
                      subtitle: unter.isEmpty ? null : Text(unter, maxLines: 1, overflow: TextOverflow.ellipsis, style: t.textTheme.bodySmall),
                      onTap: () => _oeffnen(kontaktAus(p), eigen: false, uebernehmen: uebernehmenErlaubt(p)),
                    );
                  },
                ),
        ),
      ],
    );
  }
}

class _Hinweis extends StatelessWidget {
  const _Hinweis({required this.text, this.beiErneut});
  final String text;
  final VoidCallback? beiErneut;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(text, textAlign: TextAlign.center),
          if (beiErneut != null) ...[
            const SizedBox(height: 12),
            OutlinedButton(onPressed: beiErneut, child: const Text('Erneut versuchen')),
          ],
        ],
      ),
    ),
  );
}

class _Ordnerwahl extends StatefulWidget {
  const _Ordnerwahl({required this.postfaecher, required this.postfach, required this.ordner, required this.ordnerId});
  final List<Postfach> postfaecher;
  final Postfach? postfach;
  final List<Kontaktordner> ordner;
  final String ordnerId;

  @override
  State<_Ordnerwahl> createState() => _OrdnerwahlState();
}

class _OrdnerwahlState extends State<_Ordnerwahl> {
  late String? _postfach = widget.postfach?.address;
  late String _ordner = widget.ordnerId;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final gleich = _postfach == widget.postfach?.address;
    return SafeArea(
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.8),
        child: ListView(
          shrinkWrap: true,
          children: [
            if (widget.postfaecher.length > 1) ...[
              Padding(padding: const EdgeInsets.fromLTRB(16, 16, 16, 4), child: Text('Postfach', style: t.textTheme.titleSmall)),
              RadioGroup<String>(
                groupValue: _postfach,
                onChanged: (a) => setState(() => _postfach = a),
                child: Column(
                  children: [
                    for (final p in widget.postfaecher)
                      RadioListTile<String>(value: p.address, title: Text(p.name), secondary: Avatar(name: p.name, schluessel: p.address, radius: 16)),
                  ],
                ),
              ),
            ],
            if (gleich && widget.ordner.length > 1) ...[
              const Divider(),
              Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 4), child: Text('Ordner', style: t.textTheme.titleSmall)),
              RadioGroup<String>(
                groupValue: _ordner,
                onChanged: (o) => setState(() => _ordner = o ?? ''),
                child: Column(
                  children: [for (final o in widget.ordner) RadioListTile<String>(value: o.id, title: Text(o.name))],
                ),
              ),
            ],
            Padding(
              padding: const EdgeInsets.all(16),
              child: FilledButton(
                onPressed: _postfach == null
                    ? null
                    : () => Navigator.pop(context, (widget.postfaecher.firstWhere((p) => p.address == _postfach), gleich ? _ordner : '')),
                child: const Text('Übernehmen'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
