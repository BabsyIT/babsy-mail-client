import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../daten/cockpit.dart';
import '../daten/modelle.dart';
import '../daten/sitzung.dart';
import '../logik/anzeige.dart';
import 'gemeinsam.dart';
import 'lesen.dart';
import 'verfassen.dart';

/// Filter wie in Outlook mobil; die Werte versteht `/messages?filter=`.
enum Filter {
  alle(null, 'Alle'),
  ungelesen('ungelesen', 'Ungelesen'),
  gekennzeichnet('gekennzeichnet', 'Gekennzeichnet'),
  anlagen('anlagen', 'Anlagen');

  const Filter(this.wert, this.text);
  final String? wert;
  final String text;
}

class PosteingangSeite extends ConsumerStatefulWidget {
  const PosteingangSeite({super.key});

  @override
  ConsumerState<PosteingangSeite> createState() => _PosteingangSeiteState();
}

class _PosteingangSeiteState extends ConsumerState<PosteingangSeite> {
  List<Postfach> _postfaecher = const [];
  Postfach? _postfach;
  List<Ordner> _ordner = const [];
  Ordner? _ordnerGewaehlt;
  Filter _filter = Filter.alle;

  final List<Nachricht> _nachrichten = [];
  bool _weitere = false;
  int _naechste = 0;
  bool _laedt = false;
  String? _fehler;

  bool _sucheOffen = false;
  final _suchfeld = TextEditingController();
  String _suche = '';

  final _liste = ScrollController();

  Cockpit get _cockpit => ref.read(cockpitProvider)!;

  @override
  void initState() {
    super.initState();
    _liste.addListener(() {
      if (_liste.position.pixels > _liste.position.maxScrollExtent - 400) _nachladen();
    });
    _start();
  }

  @override
  void dispose() {
    _liste.dispose();
    _suchfeld.dispose();
    super.dispose();
  }

  Future<void> _start() async {
    try {
      final l = await _cockpit.postfaecher();
      if (!mounted) return;
      setState(() => _postfaecher = l);
      if (l.isNotEmpty) await _postfachWaehlen(l.first);
    } catch (e) {
      if (mounted) setState(() => _fehler = fehlertext(e));
    }
  }

  Future<void> _postfachWaehlen(Postfach p) async {
    setState(() {
      _postfach = p;
      _ordner = const [];
      _ordnerGewaehlt = null;
      _nachrichten.clear();
      _fehler = null;
    });
    try {
      final o = await _cockpit.ordner(p.address);
      if (!mounted || _postfach != p) return;
      setState(() {
        _ordner = o;
        _ordnerGewaehlt = o.where((x) => x.wellKnown == 'inbox').firstOrNull ?? o.firstOrNull;
      });
      await _neuLaden();
    } catch (e) {
      if (mounted) setState(() => _fehler = fehlertext(e));
    }
  }

  Future<void> _ordnerAktualisieren() async {
    final p = _postfach;
    if (p == null) return;
    try {
      final o = await _cockpit.ordner(p.address);
      if (mounted && _postfach == p) setState(() => _ordner = o);
    } catch (_) {}
  }

  Future<void> _neuLaden() async {
    _nachrichten.clear();
    _naechste = 0;
    _weitere = false;
    await _laden();
    _ordnerAktualisieren();
  }

  Future<void> _nachladen() async {
    if (_laedt || !_weitere) return;
    await _laden();
  }

  Future<void> _laden() async {
    final p = _postfach;
    if (p == null) return;
    final suche = _suche;
    final filter = _filter;
    final ordner = _ordnerGewaehlt;
    setState(() {
      _laedt = true;
      _fehler = null;
    });
    try {
      final s = await _cockpit.nachrichten(p.address, ordner?.id, suche: suche, filter: filter.wert, skip: _naechste);
      // Inzwischen etwas anderes gewählt: Antwort verwerfen.
      if (!mounted || _postfach != p || _suche != suche || _filter != filter || _ordnerGewaehlt != ordner) return;
      setState(() {
        final da = _nachrichten.map((n) => n.id).toSet();
        _nachrichten.addAll(s.nachrichten.where((n) => !da.contains(n.id)));
        _weitere = s.weitere;
        _naechste = s.naechste;
      });
    } catch (e) {
      if (mounted) setState(() => _fehler = fehlertext(e));
    } finally {
      if (mounted) setState(() => _laedt = false);
    }
  }

  Ordner? get _archiv => _ordner.where((o) => o.wellKnown == 'archive').firstOrNull;

  // ── Aktionen ────────────────────────────────────────────────

  Future<void> _gelesenUmschalten(Nachricht n) async {
    final p = _postfach!;
    final neu = n.kopie(gelesen: !n.gelesen);
    _ersetzen(n.id, neu);
    try {
      await _cockpit.alsGelesen(p.address, n.id, neu.gelesen);
      _ordnerAktualisieren();
    } catch (e) {
      _ersetzen(n.id, n);
      if (mounted) meldung(context, fehlertext(e));
    }
  }

  /// Nach links wischen: archivieren wie in Outlook mobil; ohne Archivordner
  /// löschen. Mit «Rückgängig».
  Future<void> _wegwischen(Nachricht n) async {
    final p = _postfach!;
    final archiv = _archiv;
    final herkunft = n.ordnerId ?? _ordnerGewaehlt?.id;
    final index = _nachrichten.indexWhere((x) => x.id == n.id);
    setState(() => _nachrichten.removeWhere((x) => x.id == n.id));
    try {
      if (archiv != null && archiv.id != _ordnerGewaehlt?.id) {
        final neueId = await _cockpit.verschieben(p.address, n.id, archiv.id);
        if (!mounted) return;
        meldung(
          context,
          'Archiviert',
          aktion: 'Rückgängig',
          beiAktion: herkunft == null
              ? null
              : () async {
                  try {
                    await _cockpit.verschieben(p.address, neueId, herkunft);
                    _neuLaden();
                  } catch (e) {
                    if (mounted) meldung(context, fehlertext(e));
                  }
                },
        );
      } else {
        await _cockpit.loeschen(p.address, n.id);
        if (mounted) meldung(context, 'Gelöscht');
      }
      _ordnerAktualisieren();
    } catch (e) {
      if (!mounted) return;
      setState(() => _nachrichten.insert(index.clamp(0, _nachrichten.length), n));
      meldung(context, fehlertext(e));
    }
  }

  void _ersetzen(String id, Nachricht neu) {
    if (!mounted) return;
    setState(() {
      final i = _nachrichten.indexWhere((x) => x.id == id);
      if (i >= 0) _nachrichten[i] = neu;
    });
  }

  Future<void> _oeffnen(Nachricht n) async {
    final p = _postfach!;
    if (!n.gelesen) _ersetzen(n.id, n.kopie(gelesen: true));
    final ergebnis = await Navigator.of(context).push<LeseErgebnis>(
      MaterialPageRoute(builder: (_) => LesenSeite(postfach: p, postfaecher: _postfaecher, ordner: _ordner, kopf: n)),
    );
    if (!mounted || ergebnis == null) return;
    switch (ergebnis) {
      case LeseErgebnis.entfernt:
        setState(() => _nachrichten.removeWhere((x) => x.id == n.id));
      case LeseErgebnis.ungelesen:
        _ersetzen(n.id, n.kopie(gelesen: false));
      case LeseErgebnis.geaendert:
        _neuLaden();
    }
    _ordnerAktualisieren();
  }

  Future<void> _neueMail() async {
    final p = _postfach;
    if (p == null) return;
    final gesendet = await Navigator.of(context).push<bool>(
      MaterialPageRoute(fullscreenDialog: true, builder: (_) => VerfassenSeite(postfach: p, art: EntwurfArt.neu)),
    );
    if (gesendet == true && mounted) meldung(context, 'Gesendet');
  }

  void _sucheStarten(String text) {
    setState(() => _suche = text.trim());
    _neuLaden();
  }

  void _sucheSchliessen() {
    _suchfeld.clear();
    setState(() {
      _sucheOffen = false;
      _suche = '';
    });
    _neuLaden();
  }

  // ── Aufbau ──────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final p = _postfach;
    return Scaffold(
      drawer: _Seitenleiste(
        postfaecher: _postfaecher,
        postfach: p,
        ordner: _ordner,
        ordnerGewaehlt: _ordnerGewaehlt,
        beiPostfach: (x) {
          Navigator.of(context).pop();
          if (x != p) _postfachWaehlen(x);
        },
        beiOrdner: (o) {
          Navigator.of(context).pop();
          setState(() => _ordnerGewaehlt = o);
          _neuLaden();
        },
        beiAbmelden: () async {
          Navigator.of(context).pop();
          final ja = await showDialog<bool>(
            context: context,
            builder: (c) => AlertDialog(
              title: const Text('Abmelden?'),
              content: const Text('Babsy Mail meldet sich auf diesem Gerät ab. Die Cockpit-App bleibt angemeldet.'),
              actions: [
                TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Abbrechen')),
                FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Abmelden')),
              ],
            ),
          );
          if (ja == true) await ref.read(sitzungProvider.notifier).abmelden();
        },
      ),
      appBar: _sucheOffen
          ? AppBar(
              leading: IconButton(icon: const Icon(Icons.arrow_back), tooltip: 'Suche schliessen', onPressed: _sucheSchliessen),
              title: TextField(
                controller: _suchfeld,
                autofocus: true,
                textInputAction: TextInputAction.search,
                decoration: const InputDecoration(hintText: 'Im Postfach suchen', border: InputBorder.none),
                onSubmitted: _sucheStarten,
              ),
            )
          : AppBar(
              leading: Builder(
                builder: (c) => IconButton(
                  tooltip: 'Postfächer und Ordner',
                  icon: p == null ? const Icon(Icons.menu) : Avatar(name: p.name, schluessel: p.address, radius: 16),
                  onPressed: () => Scaffold.of(c).openDrawer(),
                ),
              ),
              title: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(_ordnerGewaehlt?.name ?? 'Posteingang', style: const TextStyle(fontWeight: FontWeight.bold)),
                  if (p != null) Text(p.address, style: t.textTheme.bodySmall),
                ],
              ),
              actions: [IconButton(icon: const Icon(Icons.search), tooltip: 'Suchen', onPressed: () => setState(() => _sucheOffen = true))],
            ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: p == null ? null : _neueMail,
        icon: const Icon(Icons.edit_outlined),
        label: const Text('Neue E-Mail'),
      ),
      body: Column(
        children: [
          if (!_sucheOffen)
            SizedBox(
              height: 48,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                children: [
                  for (final f in Filter.values)
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: Text(f.text),
                        selected: _filter == f,
                        onSelected: (_) {
                          setState(() => _filter = f);
                          _neuLaden();
                        },
                      ),
                    ),
                ],
              ),
            ),
          if (_laedt && _nachrichten.isEmpty) const LinearProgressIndicator(minHeight: 2),
          Expanded(child: _liste1(t)),
        ],
      ),
    );
  }

  Widget _liste1(ThemeData t) {
    if (_fehler != null && _nachrichten.isEmpty) {
      return _Hinweis(symbol: Icons.cloud_off_outlined, text: _fehler!, aktion: 'Erneut versuchen', beiAktion: _neuLaden);
    }
    if (!_laedt && _nachrichten.isEmpty && _postfach != null) {
      return RefreshIndicator(
        onRefresh: _neuLaden,
        child: ListView(
          children: [
            const SizedBox(height: 80),
            _Hinweis(
              symbol: Icons.inbox_outlined,
              text: _suche.isNotEmpty ? 'Nichts gefunden für «$_suche».' : 'Hier ist nichts.',
            ),
          ],
        ),
      );
    }
    final jetzt = DateTime.now();
    return RefreshIndicator(
      onRefresh: _neuLaden,
      child: ListView.separated(
        controller: _liste,
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.only(bottom: 96),
        itemCount: _nachrichten.length + (_weitere ? 1 : 0),
        separatorBuilder: (_, _) => const Divider(height: 1, indent: 72),
        itemBuilder: (c, i) {
          if (i >= _nachrichten.length) {
            return const Padding(padding: EdgeInsets.all(16), child: Center(child: CircularProgressIndicator(strokeWidth: 2)));
          }
          final n = _nachrichten[i];
          return _Zeile(
            key: ValueKey(n.id),
            n: n,
            jetzt: jetzt,
            archivieren: _archiv != null && _archiv!.id != _ordnerGewaehlt?.id,
            beiTippen: () => _oeffnen(n),
            beiGelesen: () => _gelesenUmschalten(n),
            beiWeg: () => _wegwischen(n),
          );
        },
      ),
    );
  }
}

class _Zeile extends StatelessWidget {
  const _Zeile({
    super.key,
    required this.n,
    required this.jetzt,
    required this.archivieren,
    required this.beiTippen,
    required this.beiGelesen,
    required this.beiWeg,
  });
  final Nachricht n;
  final DateTime jetzt;
  final bool archivieren;
  final VoidCallback beiTippen;
  final VoidCallback beiGelesen;
  final VoidCallback beiWeg;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final ungelesen = !n.gelesen;
    final von = n.von?.anzeige ?? '(unbekannt)';
    final fett = ungelesen ? FontWeight.bold : FontWeight.normal;
    final grau = t.colorScheme.onSurfaceVariant;
    return Dismissible(
      key: ValueKey('w${n.id}'),
      background: _Wischgrund(
        farbe: t.colorScheme.primary,
        symbol: ungelesen ? Icons.mark_email_read_outlined : Icons.mark_email_unread_outlined,
        text: ungelesen ? 'Gelesen' : 'Ungelesen',
        links: true,
      ),
      secondaryBackground: _Wischgrund(
        farbe: archivieren ? const Color(0xFF3D7A3D) : t.colorScheme.error,
        symbol: archivieren ? Icons.archive_outlined : Icons.delete_outline,
        text: archivieren ? 'Archivieren' : 'Löschen',
        links: false,
      ),
      confirmDismiss: (richtung) async {
        if (richtung == DismissDirection.startToEnd) {
          beiGelesen();
          return false;
        }
        return true;
      },
      onDismissed: (_) => beiWeg(),
      child: InkWell(
        onTap: beiTippen,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 10, 16, 10),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: 6,
                height: 40,
                child: ungelesen
                    ? Align(
                        alignment: Alignment.topLeft,
                        child: Container(width: 4, height: 40, decoration: BoxDecoration(color: t.colorScheme.primary, borderRadius: BorderRadius.circular(2))),
                      )
                    : null,
              ),
              const SizedBox(width: 6),
              Avatar(name: von, schluessel: n.von?.address ?? von),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(von, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 16, fontWeight: fett)),
                        ),
                        const SizedBox(width: 8),
                        Text(
                          zeitKurz(n.empfangen, jetzt),
                          style: TextStyle(fontSize: 13, color: ungelesen ? t.colorScheme.primary : grau, fontWeight: fett),
                        ),
                      ],
                    ),
                    Row(
                      children: [
                        if (n.wichtig) Padding(padding: const EdgeInsets.only(right: 4), child: Icon(Icons.priority_high, size: 16, color: t.colorScheme.error)),
                        Expanded(
                          child: Text(
                            betreffOderLeer(n.betreff),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(fontSize: 15, fontWeight: fett, color: ungelesen ? t.colorScheme.primary : null),
                          ),
                        ),
                        if (n.hatAnlagen) Icon(Icons.attach_file, size: 16, color: grau),
                        if (n.kennzeichnung == Kennzeichnung.gekennzeichnet) const Icon(Icons.flag, size: 16, color: Color(0xFFB03A48)),
                        if (n.kennzeichnung == Kennzeichnung.erledigt) Icon(Icons.check, size: 16, color: grau),
                      ],
                    ),
                    if (n.vorschau.trim().isNotEmpty)
                      Text(n.vorschau.trim(), maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 14, color: grau)),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Wischgrund extends StatelessWidget {
  const _Wischgrund({required this.farbe, required this.symbol, required this.text, required this.links});
  final Color farbe;
  final IconData symbol;
  final String text;
  final bool links;

  @override
  Widget build(BuildContext context) {
    final inhalt = [
      Icon(symbol, color: Colors.white),
      const SizedBox(width: 8),
      Text(text, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
    ];
    return Container(
      color: farbe,
      padding: const EdgeInsets.symmetric(horizontal: 24),
      alignment: links ? Alignment.centerLeft : Alignment.centerRight,
      child: Row(mainAxisSize: MainAxisSize.min, children: links ? inhalt : inhalt.reversed.toList()),
    );
  }
}

class _Hinweis extends StatelessWidget {
  const _Hinweis({required this.symbol, required this.text, this.aktion, this.beiAktion});
  final IconData symbol;
  final String text;
  final String? aktion;
  final VoidCallback? beiAktion;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(symbol, size: 56, color: t.colorScheme.onSurfaceVariant),
            const SizedBox(height: 12),
            Text(text, textAlign: TextAlign.center, style: t.textTheme.bodyLarge),
            if (aktion != null) ...[
              const SizedBox(height: 16),
              OutlinedButton(onPressed: beiAktion, child: Text(aktion!)),
            ],
          ],
        ),
      ),
    );
  }
}

/// Seitenleiste wie in Outlook mobil: links die Postfächer als runde
/// Bilder, rechts die Ordner des gewählten Postfachs.
class _Seitenleiste extends StatelessWidget {
  const _Seitenleiste({
    required this.postfaecher,
    required this.postfach,
    required this.ordner,
    required this.ordnerGewaehlt,
    required this.beiPostfach,
    required this.beiOrdner,
    required this.beiAbmelden,
  });
  final List<Postfach> postfaecher;
  final Postfach? postfach;
  final List<Ordner> ordner;
  final Ordner? ordnerGewaehlt;
  final ValueChanged<Postfach> beiPostfach;
  final ValueChanged<Ordner> beiOrdner;
  final VoidCallback beiAbmelden;

  static IconData _symbol(Ordner o) => switch (o.wellKnown) {
    'inbox' => Icons.inbox_outlined,
    'drafts' => Icons.edit_note,
    'sentitems' => Icons.send_outlined,
    'deleteditems' => Icons.delete_outline,
    'archive' => Icons.archive_outlined,
    'junkemail' => Icons.report_gmailerrorred_outlined,
    'outbox' => Icons.outbox_outlined,
    _ => Icons.folder_outlined,
  };

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return Drawer(
      width: 340,
      child: SafeArea(
        child: Row(
          children: [
            Container(
              width: 68,
              color: t.colorScheme.surfaceContainerHighest,
              child: ListView(
                padding: const EdgeInsets.symmetric(vertical: 12),
                children: [
                  for (final p in postfaecher)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      child: Tooltip(
                        message: p.name,
                        child: InkWell(
                          customBorder: const CircleBorder(),
                          onTap: () => beiPostfach(p),
                          child: Container(
                            padding: const EdgeInsets.all(3),
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              border: Border.all(color: p == postfach ? t.colorScheme.primary : Colors.transparent, width: 2.5),
                            ),
                            child: Avatar(name: p.name, schluessel: p.address, radius: 20),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 4),
                    child: Text(postfach?.name ?? '', style: t.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold), maxLines: 1, overflow: TextOverflow.ellipsis),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
                    child: Text(postfach?.address ?? '', style: t.textTheme.bodySmall, maxLines: 1, overflow: TextOverflow.ellipsis),
                  ),
                  const Divider(height: 1),
                  Expanded(
                    child: ListView(
                      padding: EdgeInsets.zero,
                      children: [
                        for (final o in ordner)
                          ListTile(
                            dense: true,
                            selected: o.id == ordnerGewaehlt?.id,
                            contentPadding: EdgeInsets.only(left: 16.0 + 14 * o.ebene, right: 16),
                            leading: Icon(_symbol(o)),
                            title: Text(o.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 15)),
                            trailing: o.ungelesen > 0
                                ? Text('${o.ungelesen}', style: TextStyle(color: t.colorScheme.primary, fontWeight: FontWeight.bold))
                                : null,
                            onTap: () => beiOrdner(o),
                          ),
                      ],
                    ),
                  ),
                  const Divider(height: 1),
                  ListTile(leading: const Icon(Icons.logout), title: const Text('Abmelden'), onTap: beiAbmelden),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
