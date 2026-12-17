import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../daten/cockpit.dart';
import '../daten/kalender_modelle.dart';
import '../daten/modelle.dart';
import '../logik/kalender.dart';
import 'gemeinsam.dart';
import 'termin.dart';
import 'termin_bearbeiten.dart';

enum Ansicht { agenda, tag }

/// Kalender wie in den mobilen Mail-Apps: oben die Woche, darunter die
/// Termine als Liste (Agenda) oder als Tagesraster.
class KalenderSeite extends ConsumerStatefulWidget {
  const KalenderSeite({super.key});

  @override
  ConsumerState<KalenderSeite> createState() => _KalenderSeiteState();
}

class _KalenderSeiteState extends ConsumerState<KalenderSeite> {
  List<Postfach> _postfaecher = const [];
  Postfach? _postfach;
  List<Kalender> _kalender = const [];
  Set<String> _sichtbar = {};

  DateTime _fokus = tagVon(DateTime.now());
  Ansicht _ansicht = Ansicht.agenda;

  /// Geladener Bereich [_von, _bis) und die Termine darin.
  DateTime? _von;
  DateTime? _bis;
  final Map<String, Termin> _termine = {};
  int _ladeNr = 0;
  bool _laedt = false;
  String? _fehler;

  final _agenda = ScrollController();

  Cockpit get _cockpit => ref.read(cockpitProvider)!;

  @override
  void initState() {
    super.initState();
    _agenda.addListener(() {
      if (_agenda.position.extentAfter < 600 && !_laedt && _bis != null) {
        _sicherstellen(_fokus, plusTage(_bis!, 28));
      }
    });
    _start();
  }

  @override
  void dispose() {
    _agenda.dispose();
    super.dispose();
  }

  Future<void> _start() async {
    try {
      final p = [...await _cockpit.postfaecher()];
      if (!mounted) return;
      // Das eigene Postfach zuerst, wie im Mail-Bereich.
      p.sort((a, b) => (b.eigenes ? 1 : 0) - (a.eigenes ? 1 : 0));
      setState(() => _postfaecher = p);
      if (p.isNotEmpty) await _postfachWaehlen(p.first);
    } catch (e) {
      if (mounted) setState(() => _fehler = fehlertext(e));
    }
  }

  Future<void> _postfachWaehlen(Postfach p) async {
    setState(() {
      _postfach = p;
      _kalender = const [];
      _fehler = null;
    });
    try {
      final k = await _cockpit.kalender(p.address);
      if (!mounted || _postfach != p) return;
      final standard = k.where((x) => x.standard).toList();
      setState(() {
        _kalender = k;
        _sichtbar = {for (final x in standard.isNotEmpty ? standard : k.take(1)) x.id};
      });
      _neuLaden();
    } catch (e) {
      if (mounted) setState(() => _fehler = fehlertext(e));
    }
  }

  /// Alles verwerfen und um den Fokus herum neu laden.
  void _neuLaden() {
    _ladeNr++;
    _termine.clear();
    _von = null;
    _bis = null;
    _sicherstellen(wochenBeginn(_fokus), plusTage(wochenBeginn(_fokus), 42));
  }

  /// Sorgt dafür, dass [von, bis) geladen ist. Liegt der Bereich weit weg vom
  /// geladenen (Sprung im Datum), beginnt das Laden von vorn.
  Future<void> _sicherstellen(DateTime von, DateTime bis) async {
    final p = _postfach;
    if (p == null || _sichtbar.isEmpty) return;
    if (_von != null && (von.isAfter(_bis!) || bis.isBefore(_von!))) {
      _ladeNr++;
      _termine.clear();
      _von = null;
      _bis = null;
    }
    final stuecke = <(DateTime, DateTime)>[];
    if (_von == null) {
      stuecke.add((von, bis));
    } else {
      if (von.isBefore(_von!)) stuecke.add((von, _von!));
      if (bis.isAfter(_bis!)) stuecke.add((_bis!, bis));
    }
    if (stuecke.isEmpty) return;
    final nr = _ladeNr;
    setState(() {
      _laedt = true;
      _fehler = null;
      _von = _von == null || von.isBefore(_von!) ? von : _von;
      _bis = _bis == null || bis.isAfter(_bis!) ? bis : _bis;
    });
    try {
      for (final (a, b) in stuecke) {
        // Das Cockpit nimmt höchstens 62 Tage auf einmal.
        for (var s = a; s.isBefore(b); s = plusTage(s, 56)) {
          final e = plusTage(s, 56).isBefore(b) ? plusTage(s, 56) : b;
          final listen = await Future.wait([for (final k in _sichtbar) _cockpit.termine(p.address, k, s, e)]);
          if (!mounted || nr != _ladeNr) return;
          setState(() {
            for (final t in listen.expand((l) => l)) {
              _termine['${t.kalenderId}|${t.id}|${t.beginn}'] = t;
            }
          });
        }
      }
    } catch (e) {
      if (mounted && nr == _ladeNr) {
        setState(() {
          _fehler = fehlertext(e);
          // Nicht als geladen merken, sonst fehlt der Bereich für immer.
          _von = null;
          _bis = null;
          _termine.clear();
        });
      }
    } finally {
      if (mounted && nr == _ladeNr) setState(() => _laedt = false);
    }
  }

  void _fokusSetzen(DateTime tag) {
    setState(() => _fokus = tagVon(tag));
    if (_agenda.hasClients) _agenda.jumpTo(0);
    _sicherstellen(wochenBeginn(_fokus), plusTage(wochenBeginn(_fokus), 42));
  }

  Map<String, int> get _farben => {
    for (final (i, k) in _kalender.indexed) k.id: kalenderFarbe(k.farbe, i),
  };

  Future<void> _oeffnen(Termin t) async {
    final p = _postfach;
    if (p == null) return;
    final kalender = _kalender.where((k) => k.id == t.kalenderId).firstOrNull;
    final geaendert = await Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => TerminSeite(postfach: p, kopf: t, kalender: kalender)),
    );
    if (geaendert == true && mounted) _neuLaden();
  }

  Future<void> _neu() async {
    final p = _postfach;
    if (p == null) return;
    final jetzt = DateTime.now();
    // Nächste volle Stunde am gewählten Tag.
    var beginn = DateTime.utc(_fokus.year, _fokus.month, _fokus.day, gleicherTag(_fokus, jetzt) ? jetzt.hour + 1 : 9);
    if (beginn.day != _fokus.day) beginn = DateTime.utc(_fokus.year, _fokus.month, _fokus.day, 23);
    final angelegt = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => TerminBearbeitenSeite(
          postfach: p,
          kalender: _kalender.where((k) => k.bearbeitbar).toList(),
          kalenderId: _sichtbar.length == 1 ? _sichtbar.first : null,
          beginn: beginn,
        ),
      ),
    );
    if (angelegt == true && mounted) _neuLaden();
  }

  Future<void> _datumWaehlen() async {
    final d = await showDatePicker(
      context: context,
      initialDate: _fokus,
      firstDate: DateTime(2000),
      lastDate: DateTime(2100),
      locale: const Locale('de', 'CH'),
    );
    if (d != null) _fokusSetzen(d);
  }

  Future<void> _auswahl() async {
    final ergebnis = await showModalBottomSheet<(Postfach, Set<String>)>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _Auswahl(
        postfaecher: _postfaecher,
        postfach: _postfach,
        kalender: _kalender,
        sichtbar: _sichtbar,
        farben: _farben,
        cockpit: _cockpit,
      ),
    );
    if (ergebnis == null || !mounted) return;
    final (p, sichtbar) = ergebnis;
    if (p.address != _postfach?.address) {
      await _postfachWaehlen(p);
      return;
    }
    if (sichtbar.isEmpty) return;
    setState(() => _sichtbar = sichtbar);
    _neuLaden();
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final heute = tagVon(DateTime.now());
    final woche = wochenBeginn(_fokus);
    final tage = _bis == null ? <DateTime, List<Termin>>{} : nachTagen(_termine.values, woche, _bis!);
    final farben = _farben;

    return Scaffold(
      appBar: AppBar(
        title: InkWell(
          onTap: _datumWaehlen,
          borderRadius: BorderRadius.circular(8),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 4),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Flexible(child: Text(DateFormat('MMMM y', 'de_CH').format(_fokus), overflow: TextOverflow.ellipsis)),
                const Icon(Icons.arrow_drop_down),
              ],
            ),
          ),
        ),
        actions: [
          IconButton(
            tooltip: 'Heute',
            icon: const Icon(Icons.today_outlined),
            onPressed: gleicherTag(_fokus, heute) ? null : () => _fokusSetzen(heute),
          ),
          IconButton(
            tooltip: _ansicht == Ansicht.agenda ? 'Tagesansicht' : 'Agenda',
            icon: Icon(_ansicht == Ansicht.agenda ? Icons.view_day_outlined : Icons.view_agenda_outlined),
            onPressed: () => setState(() => _ansicht = _ansicht == Ansicht.agenda ? Ansicht.tag : Ansicht.agenda),
          ),
          IconButton(tooltip: 'Kalender wählen', icon: const Icon(Icons.layers_outlined), onPressed: _auswahl),
        ],
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(76),
          child: _Wochenleiste(
            woche: woche,
            fokus: _fokus,
            heute: heute,
            mitTerminen: tage.keys.toSet(),
            beiTag: _fokusSetzen,
            beiWoche: (n) => _fokusSetzen(plusTage(_fokus, 7 * n)),
          ),
        ),
      ),
      floatingActionButton: FloatingActionButton(
        tooltip: 'Neuer Termin',
        onPressed: _postfach == null || !_kalender.any((k) => k.bearbeitbar) ? null : _neu,
        child: const Icon(Icons.add),
      ),
      body: Column(
        children: [
          if (_laedt) const LinearProgressIndicator(minHeight: 2) else const SizedBox(height: 2),
          if (_fehler != null)
            MaterialBanner(
              content: Text(_fehler!),
              actions: [TextButton(onPressed: _postfach == null ? _start : _neuLaden, child: const Text('Erneut versuchen'))],
            ),
          if (_postfaecher.length > 1 && _postfach != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 6, 16, 0),
              child: Align(
                alignment: Alignment.centerLeft,
                child: Text(_postfach!.name, style: t.textTheme.labelMedium?.copyWith(color: t.colorScheme.onSurfaceVariant)),
              ),
            ),
          Expanded(
            child: _ansicht == Ansicht.agenda
                ? _Agenda(
                    steuerung: _agenda,
                    von: _fokus,
                    bis: _bis ?? _fokus,
                    tage: tage,
                    heute: heute,
                    farben: farben,
                    beiTermin: _oeffnen,
                    beiAktualisieren: () async => _neuLaden(),
                  )
                : _Tagesraster(
                    key: ValueKey(_fokus),
                    tag: _fokus,
                    termine: tage[_fokus] ?? const [],
                    farben: farben,
                    beiTermin: _oeffnen,
                    beiWischen: (n) => _fokusSetzen(plusTage(_fokus, n)),
                  ),
          ),
        ],
      ),
    );
  }
}

class _Wochenleiste extends StatelessWidget {
  const _Wochenleiste({
    required this.woche,
    required this.fokus,
    required this.heute,
    required this.mitTerminen,
    required this.beiTag,
    required this.beiWoche,
  });
  final DateTime woche;
  final DateTime fokus;
  final DateTime heute;
  final Set<DateTime> mitTerminen;
  final ValueChanged<DateTime> beiTag;
  final ValueChanged<int> beiWoche;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final kurz = DateFormat.E('de_CH');
    return GestureDetector(
      // Wischen wechselt die Woche.
      onHorizontalDragEnd: (d) {
        final v = d.primaryVelocity ?? 0;
        if (v.abs() > 200) beiWoche(v < 0 ? 1 : -1);
      },
      child: Padding(
        padding: const EdgeInsets.fromLTRB(4, 0, 4, 8),
        child: Row(
          children: [
            for (var i = 0; i < 7; i++)
              Expanded(
                child: Builder(
                  builder: (context) {
                    final tag = plusTage(woche, i);
                    final gewaehlt = gleicherTag(tag, fokus);
                    final istHeute = gleicherTag(tag, heute);
                    final farbe = gewaehlt ? t.colorScheme.onPrimary : (istHeute ? t.colorScheme.primary : t.colorScheme.onSurface);
                    return InkWell(
                      onTap: () => beiTag(tag),
                      borderRadius: BorderRadius.circular(24),
                      child: Semantics(
                        selected: gewaehlt,
                        label: DateFormat('EEEE, d. MMMM', 'de_CH').format(tag),
                        child: ExcludeSemantics(
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(kurz.format(tag).replaceAll('.', ''), style: t.textTheme.labelSmall),
                              const SizedBox(height: 4),
                              Container(
                                width: 36,
                                height: 36,
                                alignment: Alignment.center,
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: gewaehlt ? t.colorScheme.primary : null,
                                  border: istHeute && !gewaehlt ? Border.all(color: t.colorScheme.primary, width: 1.5) : null,
                                ),
                                child: Text(
                                  '${tag.day}',
                                  style: t.textTheme.titleSmall?.copyWith(color: farbe, fontWeight: istHeute || gewaehlt ? FontWeight.bold : null),
                                ),
                              ),
                              const SizedBox(height: 3),
                              Container(
                                width: 5,
                                height: 5,
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: mitTerminen.contains(tag) ? t.colorScheme.secondary : Colors.transparent,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    );
                  },
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _Agenda extends StatelessWidget {
  const _Agenda({
    required this.steuerung,
    required this.von,
    required this.bis,
    required this.tage,
    required this.heute,
    required this.farben,
    required this.beiTermin,
    required this.beiAktualisieren,
  });
  final ScrollController steuerung;
  final DateTime von;
  final DateTime bis;
  final Map<DateTime, List<Termin>> tage;
  final DateTime heute;
  final Map<String, int> farben;
  final ValueChanged<Termin> beiTermin;
  final Future<void> Function() beiAktualisieren;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final liste = <DateTime>[for (var d = von; d.isBefore(bis); d = plusTage(d, 1)) d];
    return RefreshIndicator(
      onRefresh: beiAktualisieren,
      child: ListView.builder(
        controller: steuerung,
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.only(bottom: 96),
        itemCount: liste.length,
        itemBuilder: (context, i) {
          final tag = liste[i];
          final termine = tage[tag] ?? const [];
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                color: t.colorScheme.surfaceContainerLow,
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                child: Text(
                  tagesKopf(tag, heute),
                  style: t.textTheme.labelLarge?.copyWith(
                    color: gleicherTag(tag, heute) ? t.colorScheme.primary : t.colorScheme.onSurfaceVariant,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
              if (termine.isEmpty)
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
                  child: Text('Keine Termine', style: t.textTheme.bodyMedium?.copyWith(color: t.colorScheme.onSurfaceVariant)),
                ),
              for (final x in termine) _Agendazeile(termin: x, tag: tag, farbe: Color(farben[x.kalenderId] ?? 0xFF009FAD), beiTipp: () => beiTermin(x)),
            ],
          );
        },
      ),
    );
  }
}

class _Agendazeile extends StatelessWidget {
  const _Agendazeile({required this.termin, required this.tag, required this.farbe, required this.beiTipp});
  final Termin termin;
  final DateTime tag;
  final Color farbe;
  final VoidCallback beiTipp;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final x = termin;
    final offen = x.antwortMoeglich && (x.meineAntwort == Antwortstatus.offen || x.meineAntwort == Antwortstatus.keine);
    final gedaempft = x.abgesagt || x.meineAntwort == Antwortstatus.abgelehnt;
    return InkWell(
      onTap: beiTipp,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 10, 16, 10),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              width: 92,
              child: Text(zeitspanne(x, tag), style: t.textTheme.bodySmall?.copyWith(color: t.colorScheme.onSurfaceVariant)),
            ),
            Container(
              width: 4,
              height: 40,
              margin: const EdgeInsets.only(right: 10),
              decoration: BoxDecoration(
                // Mit Vorbehalt / offen: nur Rahmen, wie in Outlook schraffiert.
                color: offen || x.anzeigenAls == AnzeigenAls.mitVorbehalt ? null : farbe,
                border: Border.all(color: farbe, width: 1.5),
                borderRadius: BorderRadius.circular(2),
              ),
            ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    x.abgesagt ? 'Abgesagt: ${x.betreff}' : x.betreff,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: t.textTheme.bodyLarge?.copyWith(
                      fontWeight: FontWeight.w600,
                      decoration: gedaempft ? TextDecoration.lineThrough : null,
                      color: gedaempft ? t.colorScheme.onSurfaceVariant : null,
                    ),
                  ),
                  if (x.ort.isNotEmpty)
                    Text(x.ort, maxLines: 1, overflow: TextOverflow.ellipsis, style: t.textTheme.bodySmall?.copyWith(color: t.colorScheme.onSurfaceVariant)),
                  if (offen)
                    Text('Antwort ausstehend', style: t.textTheme.bodySmall?.copyWith(fontStyle: FontStyle.italic, color: t.colorScheme.secondary)),
                ],
              ),
            ),
            if (x.onlineBesprechung) Padding(padding: const EdgeInsets.only(left: 6), child: Icon(Icons.videocam_outlined, size: 18, color: t.colorScheme.onSurfaceVariant)),
            if (x.istSerie) Padding(padding: const EdgeInsets.only(left: 6), child: Icon(Icons.repeat, size: 18, color: t.colorScheme.onSurfaceVariant)),
            if (x.privat) Padding(padding: const EdgeInsets.only(left: 6), child: Icon(Icons.lock_outline, size: 18, color: t.colorScheme.onSurfaceVariant)),
          ],
        ),
      ),
    );
  }
}

/// Ein Tag als Raster von 0 bis 24 Uhr, überlappende Termine nebeneinander.
class _Tagesraster extends StatefulWidget {
  const _Tagesraster({super.key, required this.tag, required this.termine, required this.farben, required this.beiTermin, required this.beiWischen});
  final DateTime tag;
  final List<Termin> termine;
  final Map<String, int> farben;
  final ValueChanged<Termin> beiTermin;
  final ValueChanged<int> beiWischen;

  @override
  State<_Tagesraster> createState() => _TagesrasterState();
}

class _TagesrasterState extends State<_Tagesraster> {
  static const _stunde = 56.0;
  static const _rand = 52.0;
  late final ScrollController _scroll;
  Timer? _uhr;

  @override
  void initState() {
    super.initState();
    final jetzt = DateTime.now();
    // Beim heutigen Tag eine Stunde vor jetzt, sonst ab 7 Uhr.
    final ab = gleicherTag(widget.tag, jetzt) ? (jetzt.hour - 1).clamp(0, 16) : 7;
    _scroll = ScrollController(initialScrollOffset: ab * _stunde);
    _uhr = Timer.periodic(const Duration(minutes: 1), (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _uhr?.cancel();
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final ganz = widget.termine.where((x) => ganzerTag(x, widget.tag)).toList();
    final beginnTag = widget.tag;
    final endeTag = plusTage(beginnTag, 1);
    // Mehrtägige Termine auf diesen Tag zuschneiden.
    final zeit = [
      for (final x in widget.termine)
        if (!ganzerTag(x, widget.tag)) x,
    ];
    final platz = plaetze(zeit);
    // Wandzeit wie die Termine, sonst vergleicht `y` Zeitpunkte statt Uhrzeiten.
    final jetzt = wandzeit(DateTime.now());

    double y(DateTime z) {
      if (!z.isAfter(beginnTag)) return 0;
      if (!z.isBefore(endeTag)) return 24 * _stunde;
      return (z.hour + z.minute / 60) * _stunde;
    }

    return GestureDetector(
      onHorizontalDragEnd: (d) {
        final v = d.primaryVelocity ?? 0;
        if (v.abs() > 200) widget.beiWischen(v < 0 ? 1 : -1);
      },
      child: Column(
        children: [
          if (ganz.isNotEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(_rand, 6, 8, 6),
              child: Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  for (final x in ganz)
                    ActionChip(
                      avatar: CircleAvatar(backgroundColor: Color(widget.farben[x.kalenderId] ?? 0xFF009FAD), radius: 5),
                      label: Text(x.betreff, overflow: TextOverflow.ellipsis),
                      onPressed: () => widget.beiTermin(x),
                    ),
                ],
              ),
            ),
          if (ganz.isNotEmpty) const Divider(height: 1),
          Expanded(
            child: SingleChildScrollView(
              controller: _scroll,
              child: SizedBox(
                height: 24 * _stunde + 16,
                child: LayoutBuilder(
                  builder: (context, c) {
                    final breite = c.maxWidth - _rand - 8;
                    return Stack(
                      children: [
                        for (var h = 0; h < 24; h++) ...[
                          Positioned(
                            top: h * _stunde + 8,
                            left: _rand,
                            right: 0,
                            child: Divider(height: 1, color: t.colorScheme.outlineVariant),
                          ),
                          Positioned(
                            top: h * _stunde + 1,
                            left: 0,
                            width: _rand - 8,
                            child: Text(
                              '${h.toString().padLeft(2, '0')}:00',
                              textAlign: TextAlign.right,
                              style: t.textTheme.labelSmall?.copyWith(color: t.colorScheme.onSurfaceVariant),
                            ),
                          ),
                        ],
                        for (final x in zeit)
                          Builder(
                            builder: (context) {
                              final p = platz[x]!;
                              final oben = y(x.beginn);
                              final hoehe = (y(x.ende) - oben).clamp(22.0, 24 * _stunde);
                              final farbe = Color(widget.farben[x.kalenderId] ?? 0xFF009FAD);
                              final spaltenBreite = breite / p.spalten;
                              return Positioned(
                                top: oben + 8,
                                left: _rand + p.spalte * spaltenBreite,
                                width: spaltenBreite - 2,
                                height: hoehe - 2,
                                child: Material(
                                  color: farbe.withValues(alpha: x.abgesagt ? 0.08 : 0.18),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(6),
                                    side: BorderSide(color: farbe, width: 1),
                                  ),
                                  clipBehavior: Clip.antiAlias,
                                  child: InkWell(
                                    onTap: () => widget.beiTermin(x),
                                    child: Container(
                                      decoration: BoxDecoration(border: Border(left: BorderSide(color: farbe, width: 4))),
                                      padding: const EdgeInsets.fromLTRB(6, 2, 4, 2),
                                      child: Text.rich(
                                        TextSpan(
                                          children: [
                                            TextSpan(text: x.betreff, style: const TextStyle(fontWeight: FontWeight.w600)),
                                            if (x.ort.isNotEmpty && hoehe > 40) TextSpan(text: '\n${x.ort}'),
                                          ],
                                        ),
                                        overflow: TextOverflow.fade,
                                        style: t.textTheme.bodySmall?.copyWith(
                                          decoration: x.abgesagt ? TextDecoration.lineThrough : null,
                                        ),
                                      ),
                                    ),
                                  ),
                                ),
                              );
                            },
                          ),
                        if (gleicherTag(widget.tag, jetzt))
                          Positioned(
                            top: y(jetzt) + 7,
                            left: _rand - 4,
                            right: 0,
                            child: Row(
                              children: [
                                Container(
                                  width: 8,
                                  height: 8,
                                  decoration: BoxDecoration(color: t.colorScheme.secondary, shape: BoxShape.circle),
                                ),
                                Expanded(child: Container(height: 2, color: t.colorScheme.secondary)),
                              ],
                            ),
                          ),
                      ],
                    );
                  },
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Postfach und sichtbare Kalender wählen.
class _Auswahl extends StatefulWidget {
  const _Auswahl({
    required this.postfaecher,
    required this.postfach,
    required this.kalender,
    required this.sichtbar,
    required this.farben,
    required this.cockpit,
  });
  final List<Postfach> postfaecher;
  final Postfach? postfach;
  final List<Kalender> kalender;
  final Set<String> sichtbar;
  final Map<String, int> farben;
  final Cockpit cockpit;

  @override
  State<_Auswahl> createState() => _AuswahlState();
}

class _AuswahlState extends State<_Auswahl> {
  late Postfach? _postfach = widget.postfach;
  late final Set<String> _sichtbar = {...widget.sichtbar};

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final gleichesPostfach = _postfach?.address == widget.postfach?.address;
    return SafeArea(
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.8),
        child: ListView(
          shrinkWrap: true,
          children: [
            if (widget.postfaecher.length > 1) ...[
              Padding(padding: const EdgeInsets.fromLTRB(16, 16, 16, 4), child: Text('Postfach', style: t.textTheme.titleSmall)),
              RadioGroup<String>(
                groupValue: _postfach?.address,
                onChanged: (a) => setState(() => _postfach = widget.postfaecher.firstWhere((p) => p.address == a)),
                child: Column(
                  children: [
                    for (final p in widget.postfaecher)
                      RadioListTile<String>(
                        value: p.address,
                        title: Text(p.name),
                        subtitle: p.name == p.address ? null : Text(p.address),
                        secondary: Avatar(name: p.name, schluessel: p.address, radius: 16),
                      ),
                  ],
                ),
              ),
              const Divider(),
            ],
            if (gleichesPostfach) ...[
              Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 4), child: Text('Kalender', style: t.textTheme.titleSmall)),
              for (final k in widget.kalender)
                CheckboxListTile(
                  value: _sichtbar.contains(k.id),
                  onChanged: (an) => setState(() => an == true ? _sichtbar.add(k.id) : _sichtbar.remove(k.id)),
                  title: Text(k.name),
                  secondary: CircleAvatar(radius: 8, backgroundColor: Color(widget.farben[k.id] ?? 0xFF009FAD)),
                ),
            ] else
              Padding(
                padding: const EdgeInsets.all(16),
                child: Text('Die Kalender dieses Postfachs erscheinen nach dem Wechsel.', style: t.textTheme.bodySmall),
              ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: FilledButton(
                onPressed: _postfach == null || (gleichesPostfach && _sichtbar.isEmpty)
                    ? null
                    : () => Navigator.pop(context, (_postfach!, _sichtbar)),
                child: const Text('Übernehmen'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
