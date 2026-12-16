import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../daten/cockpit.dart';
import '../daten/kalender_modelle.dart';
import '../daten/modelle.dart';
import '../logik/anzeige.dart';
import '../logik/kalender.dart';
import 'adressfeld.dart';
import 'gemeinsam.dart';

/// Neuer Termin oder Änderung eines bestehenden. Gibt `true` zurück, wenn
/// gespeichert wurde.
///
/// Beim Ändern bleibt der Text des Termins unverändert: Bei Einladungen mit
/// Online-Besprechung steht dort der Einwahlteil, den das Telefon nicht
/// sauber bearbeiten kann. Serien legt die App (noch) nicht an; ein
/// Vorkommen einer Serie lässt sich einzeln ändern.
class TerminBearbeitenSeite extends ConsumerStatefulWidget {
  const TerminBearbeitenSeite({
    super.key,
    required this.postfach,
    required this.kalender,
    required this.beginn,
    this.kalenderId,
    this.bestehend,
  });
  final Postfach postfach;

  /// Kalender, in die geschrieben werden darf.
  final List<Kalender> kalender;
  final String? kalenderId;
  final DateTime beginn;
  final Termin? bestehend;

  @override
  ConsumerState<TerminBearbeitenSeite> createState() => _TerminBearbeitenSeiteState();
}

class _TerminBearbeitenSeiteState extends ConsumerState<TerminBearbeitenSeite> {
  final _betreff = TextEditingController();
  final _ort = TextEditingController();
  final _teilnehmende = TextEditingController();
  final _text = TextEditingController();

  late DateTime _beginn;
  late DateTime _ende;
  bool _ganztaegig = false;
  bool _online = false;
  bool _privat = false;
  int? _erinnerung = 15;
  AnzeigenAls _anzeigenAls = AnzeigenAls.beschaeftigt;
  String? _kalenderId;
  bool _speichert = false;

  Termin? get _alt => widget.bestehend;

  @override
  void initState() {
    super.initState();
    final a = _alt;
    if (a != null) {
      _betreff.text = a.betreff;
      _ort.text = a.ort;
      _teilnehmende.text = [for (final p in a.teilnehmende) p.address].join(', ');
      _beginn = a.beginn;
      _ende = a.ende;
      _ganztaegig = a.ganztaegig;
      _online = a.onlineBesprechung;
      _privat = a.privat;
      _erinnerung = a.erinnerung;
      _anzeigenAls = a.anzeigenAls;
    } else {
      _beginn = widget.beginn;
      _ende = widget.beginn.add(const Duration(minutes: 30));
    }
    final standard = widget.kalender.where((k) => k.standard).firstOrNull ?? widget.kalender.firstOrNull;
    _kalenderId = widget.kalender.any((k) => k.id == widget.kalenderId) ? widget.kalenderId : standard?.id;
  }

  @override
  void dispose() {
    for (final c in [_betreff, _ort, _teilnehmende, _text]) {
      c.dispose();
    }
    super.dispose();
  }

  /// Bei ganztägigen Terminen zeigt das Formular den letzten Tag, gespeichert
  /// wird Mitternacht danach (Ende ausschliesslich).
  DateTime get _letzterTag => _ganztaegig ? plusTage(tagVon(_ende), -1) : tagVon(_ende);

  void _ganztaegigSetzen(bool an) {
    setState(() {
      _ganztaegig = an;
      if (an) {
        final letzter = tagVon(_ende.isAfter(_beginn) ? _ende.subtract(const Duration(minutes: 1)) : _beginn);
        _beginn = tagVon(_beginn);
        _ende = plusTage(letzter.isBefore(_beginn) ? _beginn : letzter, 1);
        _anzeigenAls = _alt?.anzeigenAls ?? AnzeigenAls.frei;
      } else {
        final letzter = plusTage(tagVon(_ende), -1);
        _beginn = DateTime(_beginn.year, _beginn.month, _beginn.day, 9);
        _ende = DateTime(letzter.year, letzter.month, letzter.day, 9, 30);
        if (!_ende.isAfter(_beginn)) _ende = _beginn.add(const Duration(minutes: 30));
        _anzeigenAls = _alt?.anzeigenAls ?? AnzeigenAls.beschaeftigt;
      }
    });
  }

  Future<void> _datum({required bool beginn}) async {
    final aktuell = beginn ? _beginn : _letzterTag;
    final d = await showDatePicker(
      context: context,
      initialDate: aktuell,
      firstDate: DateTime(2000),
      lastDate: DateTime(2100),
      locale: const Locale('de', 'CH'),
    );
    if (d == null) return;
    setState(() {
      if (beginn) {
        // Die Dauer bleibt, wie in Outlook.
        final dauer = _ende.difference(_beginn);
        _beginn = DateTime(d.year, d.month, d.day, _beginn.hour, _beginn.minute);
        _ende = _beginn.add(dauer);
      } else if (_ganztaegig) {
        _ende = plusTage(tagVon(d), 1);
      } else {
        _ende = DateTime(d.year, d.month, d.day, _ende.hour, _ende.minute);
      }
    });
  }

  Future<void> _zeit({required bool beginn}) async {
    final aktuell = beginn ? _beginn : _ende;
    final z = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(aktuell),
      builder: (c, kind) => MediaQuery(data: MediaQuery.of(c).copyWith(alwaysUse24HourFormat: true), child: kind!),
    );
    if (z == null) return;
    setState(() {
      if (beginn) {
        final dauer = _ende.difference(_beginn);
        _beginn = DateTime(_beginn.year, _beginn.month, _beginn.day, z.hour, z.minute);
        _ende = _beginn.add(dauer);
      } else {
        _ende = DateTime(_ende.year, _ende.month, _ende.day, z.hour, z.minute);
      }
    });
  }

  Future<void> _speichern() async {
    if (!_ende.isAfter(_beginn)) {
      meldung(context, 'Das Ende muss nach dem Beginn liegen.');
      return;
    }
    final adressen = adressenAus(_teilnehmende.text);
    final alteTeilnehmende = {for (final p in _alt?.teilnehmende ?? const <Teilnehmer>[]) p.address.toLowerCase(): p};
    final eingabe = TerminEingabe(
      betreff: _betreff.text.trim(),
      beginn: _beginn,
      ende: _ende,
      ganztaegig: _ganztaegig,
      ort: _ort.text.trim(),
      // Beim Ändern den bisherigen Text unverändert zurückgeben.
      text: _alt != null ? (_alt!.text ?? '') : (_text.text.trim().isEmpty ? '' : textAlsHtml(_text.text)),
      teilnehmende: [
        for (final a in adressen)
          (
            address: a,
            name: alteTeilnehmende[a.toLowerCase()]?.name ?? '',
            art: alteTeilnehmende[a.toLowerCase()]?.art ?? 'required',
          ),
      ],
      onlineBesprechung: _online,
      anzeigenAls: _anzeigenAls,
      privat: _privat,
      kategorien: _alt?.kategorien ?? const [],
      erinnerung: _erinnerung,
      // Ein Vorkommen ändert das Cockpit ohne Serie; nur der Serientermin
      // selbst trägt sie weiter.
      serie: _alt?.art == 'seriesMaster' ? _alt!.serie : null,
    );
    setState(() => _speichert = true);
    final c = ref.read(cockpitProvider)!;
    try {
      if (_alt != null) {
        await c.terminAendern(widget.postfach.address, _alt!.id, eingabe);
      } else {
        await c.terminAnlegen(widget.postfach.address, _kalenderId, eingabe);
      }
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) {
        setState(() => _speichert = false);
        meldung(context, fehlertext(e));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final vorschlaege = ref.watch(empfaengerProvider).value ?? const [];
    final datum = DateFormat('EEE, d. MMM y', 'de_CH');
    final zeit = DateFormat.Hm('de_CH');
    final einladung = adressenAus(_teilnehmende.text).isNotEmpty;

    Widget zeile({required String beschriftung, required DateTime wert, required bool beginn}) => Row(
      children: [
        SizedBox(width: 56, child: Text(beschriftung, style: TextStyle(color: t.colorScheme.onSurfaceVariant))),
        Expanded(
          child: TextButton(
            style: TextButton.styleFrom(alignment: Alignment.centerLeft),
            onPressed: () => _datum(beginn: beginn),
            child: Text(datum.format(beginn ? _beginn : _letzterTag)),
          ),
        ),
        if (!_ganztaegig) TextButton(onPressed: () => _zeit(beginn: beginn), child: Text(zeit.format(wert))),
      ],
    );

    return Scaffold(
      appBar: AppBar(
        leading: IconButton(icon: const Icon(Icons.close), tooltip: 'Abbrechen', onPressed: () => Navigator.of(context).pop(false)),
        title: Text(_alt == null ? 'Neuer Termin' : 'Termin bearbeiten'),
        actions: [
          TextButton(
            onPressed: _speichert ? null : _speichern,
            child: _speichert
                ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                : Text(einladung && _alt == null ? 'Senden' : 'Speichern'),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
        children: [
          TextField(
            controller: _betreff,
            autofocus: _alt == null,
            textCapitalization: TextCapitalization.sentences,
            style: t.textTheme.titleLarge,
            decoration: const InputDecoration(hintText: 'Titel', border: InputBorder.none),
          ),
          const Divider(),
          if (widget.kalender.length > 1 && _alt == null)
            DropdownButtonFormField<String>(
              isExpanded: true,
            initialValue: _kalenderId,
              decoration: const InputDecoration(labelText: 'Kalender', border: InputBorder.none, prefixIcon: Icon(Icons.calendar_month_outlined)),
              items: [for (final k in widget.kalender) DropdownMenuItem(value: k.id, child: Text(k.name))],
              onChanged: (v) => setState(() => _kalenderId = v),
            ),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            secondary: const Icon(Icons.wb_sunny_outlined),
            title: const Text('Ganztägig'),
            value: _ganztaegig,
            onChanged: _ganztaegigSetzen,
          ),
          zeile(beschriftung: 'Beginn', wert: _beginn, beginn: true),
          zeile(beschriftung: 'Ende', wert: _ende, beginn: false),
          if (_alt?.istSerie == true)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text('Die Änderung gilt nur für diesen Termin der Serie.', style: t.textTheme.bodySmall),
            ),
          const Divider(height: 24),
          Row(
            children: [
              Icon(Icons.people_outline, color: t.colorScheme.onSurfaceVariant),
              const SizedBox(width: 16),
              Expanded(
                child: Adressfeld(steuerung: _teilnehmende, vorschlaege: vorschlaege, hinweis: 'Personen einladen'),
              ),
            ],
          ),
          const Divider(height: 24),
          Row(
            children: [
              Icon(Icons.place_outlined, color: t.colorScheme.onSurfaceVariant),
              const SizedBox(width: 16),
              Expanded(
                child: TextField(
                  controller: _ort,
                  decoration: const InputDecoration(hintText: 'Ort', border: InputBorder.none, isDense: true),
                ),
              ),
            ],
          ),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            secondary: const Icon(Icons.videocam_outlined),
            title: const Text('Online-Besprechung'),
            value: _online,
            // Eine bestehende Online-Besprechung lässt Graph nicht entfernen.
            onChanged: _alt?.onlineBesprechung == true ? null : (v) => setState(() => _online = v),
          ),
          const Divider(height: 24),
          DropdownButtonFormField<int?>(
            isExpanded: true,
            initialValue: erinnerungen.contains(_erinnerung) ? _erinnerung : null,
            decoration: const InputDecoration(border: InputBorder.none, prefixIcon: Icon(Icons.notifications_none)),
            items: [for (final m in erinnerungen) DropdownMenuItem(value: m, child: Text(erinnerungText(m)))],
            onChanged: (v) => setState(() => _erinnerung = v),
          ),
          DropdownButtonFormField<AnzeigenAls>(
            isExpanded: true,
            initialValue: _anzeigenAls,
            decoration: const InputDecoration(border: InputBorder.none, prefixIcon: Icon(Icons.event_available_outlined)),
            items: [
              for (final a in AnzeigenAls.values)
                if (a != AnzeigenAls.unbekannt) DropdownMenuItem(value: a, child: Text('Anzeigen als: ${a.text}')),
            ],
            onChanged: (v) => setState(() => _anzeigenAls = v ?? _anzeigenAls),
          ),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            secondary: const Icon(Icons.lock_outline),
            title: const Text('Privat'),
            value: _privat,
            onChanged: (v) => setState(() => _privat = v),
          ),
          const Divider(height: 24),
          if (_alt == null)
            TextField(
              controller: _text,
              keyboardType: TextInputType.multiline,
              textCapitalization: TextCapitalization.sentences,
              minLines: 4,
              maxLines: null,
              decoration: const InputDecoration(hintText: 'Beschreibung', border: InputBorder.none),
            )
          else if ((_alt!.text ?? '').trim().isNotEmpty)
            Text('Die Beschreibung bleibt unverändert.', style: t.textTheme.bodySmall),
        ],
      ),
    );
  }
}
