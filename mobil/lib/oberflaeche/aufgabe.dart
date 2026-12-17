import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../daten/aufgaben_modelle.dart';
import '../daten/cockpit.dart';
import '../daten/kalender_modelle.dart' show datumText, wandzeitAus, wandzeitText;
import 'gemeinsam.dart';

/// Eine Aufgabe. Gespeichert wird beim Zurückgehen, und nur was sich
/// geändert hat. Gibt die gespeicherte [Aufgabe] zurück, `'geloescht'` oder
/// `null` (nichts geändert).
class AufgabeSeite extends ConsumerStatefulWidget {
  const AufgabeSeite({super.key, required this.aufgabe});
  final Aufgabe aufgabe;

  @override
  ConsumerState<AufgabeSeite> createState() => _AufgabeSeiteState();
}

class _AufgabeSeiteState extends ConsumerState<AufgabeSeite> {
  Aufgabe get _a => widget.aufgabe;
  late final _titel = TextEditingController(text: _a.titel);
  late final _notiz = TextEditingController(text: _a.notiz);
  late Aufgabenstatus _status = _a.status;
  late bool _wichtig = _a.wichtig;
  late String? _faellig = _a.faellig;
  late String? _erinnerung = _a.erinnerung;
  bool _speichert = false;

  Cockpit get _cockpit => ref.read(cockpitProvider)!;

  @override
  void dispose() {
    _titel.dispose();
    _notiz.dispose();
    super.dispose();
  }

  Map<String, dynamic> get _aenderung {
    final titel = _titel.text.trim();
    return aufgabeEingabe(
      titel: titel != _a.titel && titel.isNotEmpty ? titel : null,
      status: _status != _a.status ? _status : null,
      wichtig: _wichtig != _a.wichtig ? _wichtig : null,
      faellig: _faellig != _a.faellig ? _faellig : null,
      ohneFaellig: _faellig == null && _a.faellig != null,
      erinnerung: _erinnerung != _a.erinnerung ? _erinnerung : null,
      ohneErinnerung: _erinnerung == null && _a.erinnerung != null,
      notiz: _notiz.text != _a.notiz ? _notiz.text : null,
    );
  }

  Future<void> _zurueck() async {
    final a = _aenderung;
    if (a.isEmpty) {
      Navigator.of(context).pop();
      return;
    }
    setState(() => _speichert = true);
    try {
      final neu = await _cockpit.aufgabeAendern(_a.listeId, _a.id, a);
      if (mounted) Navigator.of(context).pop(neu);
    } catch (e) {
      if (!mounted) return;
      setState(() => _speichert = false);
      meldung(context, fehlertext(e), aktion: 'Verwerfen', beiAktion: () => Navigator.of(context).pop());
    }
  }

  Future<void> _loeschen() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Aufgabe löschen?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Abbrechen')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Löschen')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await _cockpit.aufgabeLoeschen(_a.listeId, _a.id);
      if (mounted) Navigator.of(context).pop('geloescht');
    } catch (e) {
      if (mounted) meldung(context, fehlertext(e));
    }
  }

  Future<void> _faelligWaehlen() async {
    final d = await showDatePicker(
      context: context,
      initialDate: _faellig == null ? DateTime.now() : DateTime.parse(_faellig!),
      firstDate: DateTime(2000),
      lastDate: DateTime(2100),
      locale: const Locale('de', 'CH'),
    );
    if (d != null) setState(() => _faellig = datumText(d));
  }

  Future<void> _erinnerungWaehlen() async {
    final start = wandzeitAus(_erinnerung) ?? DateTime.now().add(const Duration(hours: 1));
    final d = await showDatePicker(
      context: context,
      initialDate: start,
      firstDate: DateTime(2000),
      lastDate: DateTime(2100),
      locale: const Locale('de', 'CH'),
    );
    if (d == null || !mounted) return;
    final z = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(hour: start.hour, minute: 0),
      builder: (c, kind) => MediaQuery(data: MediaQuery.of(c).copyWith(alwaysUse24HourFormat: true), child: kind!),
    );
    if (z == null) return;
    setState(() => _erinnerung = wandzeitText(DateTime(d.year, d.month, d.day, z.hour, z.minute)));
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final datum = DateFormat('EEEE, d. MMMM y', 'de_CH');
    final erinnerung = wandzeitAus(_erinnerung);
    final erledigt = _status == Aufgabenstatus.erledigt;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (weg, _) {
        if (!weg && !_speichert) _zurueck();
      },
      child: Scaffold(
        appBar: AppBar(
          leading: _speichert
              ? const Padding(padding: EdgeInsets.all(16), child: CircularProgressIndicator(strokeWidth: 2))
              : BackButton(onPressed: _zurueck),
          actions: [IconButton(tooltip: 'Löschen', icon: const Icon(Icons.delete_outline), onPressed: _speichert ? null : _loeschen)],
        ),
        body: ListView(
          padding: const EdgeInsets.fromLTRB(8, 0, 8, 32),
          children: [
            Row(
              children: [
                IconButton(
                  tooltip: erledigt ? 'Als nicht erledigt markieren' : 'Als erledigt markieren',
                  icon: Icon(erledigt ? Icons.check_circle : Icons.radio_button_unchecked, color: erledigt ? t.colorScheme.primary : null),
                  onPressed: () => setState(() => _status = erledigt ? Aufgabenstatus.offen : Aufgabenstatus.erledigt),
                ),
                Expanded(
                  child: TextField(
                    controller: _titel,
                    textCapitalization: TextCapitalization.sentences,
                    maxLines: null,
                    style: t.textTheme.titleLarge?.copyWith(decoration: erledigt ? TextDecoration.lineThrough : null),
                    decoration: const InputDecoration(border: InputBorder.none, hintText: 'Titel'),
                  ),
                ),
                IconButton(
                  tooltip: _wichtig ? 'Nicht mehr wichtig' : 'Als wichtig markieren',
                  icon: Icon(_wichtig ? Icons.star : Icons.star_border, color: _wichtig ? t.colorScheme.secondary : null),
                  onPressed: () => setState(() => _wichtig = !_wichtig),
                ),
              ],
            ),
            const Divider(),
            ListTile(
              leading: const Icon(Icons.event_outlined),
              title: Text(_faellig == null ? 'Fälligkeitsdatum hinzufügen' : 'Fällig ${datum.format(DateTime.parse(_faellig!))}'),
              onTap: _faelligWaehlen,
              trailing: _faellig == null
                  ? null
                  : IconButton(tooltip: 'Fälligkeit entfernen', icon: const Icon(Icons.close), onPressed: () => setState(() => _faellig = null)),
            ),
            ListTile(
              leading: const Icon(Icons.notifications_none),
              title: Text(erinnerung == null ? 'Erinnerung' : 'Erinnerung ${datum.format(erinnerung)}, ${DateFormat.Hm('de_CH').format(erinnerung)}'),
              onTap: _erinnerungWaehlen,
              trailing: erinnerung == null
                  ? null
                  : IconButton(tooltip: 'Erinnerung entfernen', icon: const Icon(Icons.close), onPressed: () => setState(() => _erinnerung = null)),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: DropdownButtonFormField<Aufgabenstatus>(
                isExpanded: true,
                initialValue: _status,
                decoration: const InputDecoration(border: InputBorder.none, prefixIcon: Icon(Icons.timelapse)),
                items: [for (final s in Aufgabenstatus.values) DropdownMenuItem(value: s, child: Text(s.text))],
                onChanged: (s) => setState(() => _status = s ?? _status),
              ),
            ),
            if (_a.verknuepfung != null)
              ListTile(
                leading: const Icon(Icons.mail_outline),
                title: Text(_a.verknuepfung!.titel.isEmpty ? 'Verknüpfte E-Mail' : _a.verknuepfung!.titel),
                subtitle: const Text('Im Browser öffnen'),
                onTap: () => launchUrl(Uri.parse(_a.verknuepfung!.url), mode: LaunchMode.externalApplication),
              ),
            const Divider(),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: TextField(
                controller: _notiz,
                textCapitalization: TextCapitalization.sentences,
                keyboardType: TextInputType.multiline,
                minLines: 4,
                maxLines: null,
                decoration: const InputDecoration(border: InputBorder.none, hintText: 'Notiz hinzufügen'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
