import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../daten/cockpit.dart';
import '../daten/kalender_modelle.dart' show datumText;
import '../daten/modelle.dart';
import '../daten/personen_modelle.dart';
import '../logik/anzeige.dart';
import '../logik/personen.dart';
import 'gemeinsam.dart';

/// Neuer Kontakt oder Änderung. Gibt beim Anlegen `true`, beim Ändern den
/// gespeicherten Kontakt zurück.
class KontaktBearbeitenSeite extends ConsumerStatefulWidget {
  const KontaktBearbeitenSeite({super.key, required this.postfach, required this.ordnerId, this.bestehend});
  final Postfach postfach;
  final String ordnerId;
  final Kontakt? bestehend;

  @override
  ConsumerState<KontaktBearbeitenSeite> createState() => _KontaktBearbeitenSeiteState();
}

class _KontaktBearbeitenSeiteState extends ConsumerState<KontaktBearbeitenSeite> {
  late final Kontakt _alt = widget.bestehend ?? const Kontakt();
  late final _f = <String, TextEditingController>{
    'vorname': TextEditingController(text: _alt.vorname),
    'nachname': TextEditingController(text: _alt.nachname),
    'firma': TextEditingController(text: _alt.firma),
    'position': TextEditingController(text: _alt.position),
    'abteilung': TextEditingController(text: _alt.abteilung),
    // Exchange speichert höchstens drei Adressen.
    for (var i = 0; i < 3; i++) 'mail$i': TextEditingController(text: i < _alt.emails.length ? _alt.emails[i].adresse : ''),
    'mobil': TextEditingController(text: _alt.telefonMobil),
    'geschaeftlich': TextEditingController(text: _alt.telefonGeschaeftlich),
    'privat': TextEditingController(text: _alt.telefonPrivat),
    'g.strasse': TextEditingController(text: _alt.adresseGeschaeftlich.strasse),
    'g.plz': TextEditingController(text: _alt.adresseGeschaeftlich.plz),
    'g.ort': TextEditingController(text: _alt.adresseGeschaeftlich.ort),
    'g.land': TextEditingController(text: _alt.adresseGeschaeftlich.land),
    'p.strasse': TextEditingController(text: _alt.adressePrivat.strasse),
    'p.plz': TextEditingController(text: _alt.adressePrivat.plz),
    'p.ort': TextEditingController(text: _alt.adressePrivat.ort),
    'p.land': TextEditingController(text: _alt.adressePrivat.land),
    'notizen': TextEditingController(text: _alt.notizen),
  };
  late String? _geburtstag = _alt.geburtstag;
  late bool _mehrMails = _alt.emails.length > 1;
  late bool _privatAdresse = !_alt.adressePrivat.leer;
  bool _speichert = false;

  String _v(String k) => _f[k]!.text.trim();

  @override
  void dispose() {
    for (final c in _f.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _geburtstagWaehlen() async {
    final d = await showDatePicker(
      context: context,
      initialDate: _geburtstag == null ? DateTime(1990) : DateTime.parse(_geburtstag!),
      firstDate: DateTime(1900),
      lastDate: DateTime.now(),
      initialDatePickerMode: DatePickerMode.year,
      locale: const Locale('de', 'CH'),
    );
    if (d != null) setState(() => _geburtstag = datumText(d));
  }

  Future<void> _speichern() async {
    if ('${_v('vorname')}${_v('nachname')}${_v('firma')}'.isEmpty) {
      meldung(context, 'Bitte einen Namen oder eine Firma eintragen.');
      return;
    }
    final mails = <({String name, String adresse})>[];
    for (var i = 0; i < 3; i++) {
      final a = _v('mail$i');
      if (a.isEmpty) continue;
      if (adressenAus(a).length != 1 || adressenAus(a).single != a) {
        meldung(context, 'Keine gültige E-Mail-Adresse: $a');
        return;
      }
      // Bisherigen Namen zur Adresse behalten.
      final alt = _alt.emails.where((m) => m.adresse.toLowerCase() == a.toLowerCase()).firstOrNull;
      mails.add((name: alt?.name ?? '', adresse: a));
    }
    final neu = Kontakt(
      id: _alt.id,
      ordnerId: _alt.ordnerId,
      anzeigename: widget.bestehend == null ? '' : anzeigenameNach(_alt),
      vorname: _v('vorname'),
      nachname: _v('nachname'),
      firma: _v('firma'),
      position: _v('position'),
      abteilung: _v('abteilung'),
      emails: mails,
      telefonMobil: _v('mobil'),
      telefonGeschaeftlich: _v('geschaeftlich'),
      telefonPrivat: _v('privat'),
      adresseGeschaeftlich: Anschrift(strasse: _v('g.strasse'), plz: _v('g.plz'), ort: _v('g.ort'), land: _v('g.land')),
      adressePrivat: Anschrift(strasse: _v('p.strasse'), plz: _v('p.plz'), ort: _v('p.ort'), land: _v('p.land')),
      notizen: _f['notizen']!.text,
      geburtstag: _geburtstag,
      kategorien: _alt.kategorien,
    );
    setState(() => _speichert = true);
    final c = ref.read(cockpitProvider)!;
    try {
      if (widget.bestehend == null) {
        await c.kontaktAnlegen(widget.postfach.address, widget.ordnerId, neu);
        if (mounted) Navigator.of(context).pop(true);
      } else {
        final gespeichert = await c.kontaktAendern(widget.postfach.address, _alt.id, neu);
        if (mounted) Navigator.of(context).pop(gespeichert);
      }
    } catch (e) {
      if (mounted) {
        setState(() => _speichert = false);
        meldung(context, fehlertext(e));
      }
    }
  }

  Widget _feld(String k, String beschriftung, {IconData? symbol, TextInputType? art, TextCapitalization gross = TextCapitalization.words}) =>
      Padding(
        padding: const EdgeInsets.only(bottom: 8),
        child: TextField(
          controller: _f[k],
          keyboardType: art,
          textCapitalization: gross,
          autocorrect: art == null,
          decoration: InputDecoration(
            labelText: beschriftung,
            prefixIcon: symbol == null ? null : Icon(symbol),
            border: const OutlineInputBorder(),
            isDense: true,
          ),
        ),
      );

  Widget _anschrift(String p) => Column(
    children: [
      _feld('$p.strasse', 'Strasse'),
      Row(
        children: [
          SizedBox(width: 110, child: _feld('$p.plz', 'PLZ', art: TextInputType.number)),
          const SizedBox(width: 8),
          Expanded(child: _feld('$p.ort', 'Ort')),
        ],
      ),
      _feld('$p.land', 'Land'),
    ],
  );

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    Widget titel(String s) => Padding(
      padding: const EdgeInsets.fromLTRB(0, 16, 0, 8),
      child: Text(s, style: t.textTheme.titleSmall?.copyWith(color: t.colorScheme.primary)),
    );
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(icon: const Icon(Icons.close), tooltip: 'Abbrechen', onPressed: () => Navigator.of(context).pop()),
        title: Text(widget.bestehend == null ? 'Neuer Kontakt' : 'Kontakt bearbeiten'),
        actions: [
          TextButton(
            onPressed: _speichert ? null : _speichern,
            child: _speichert
                ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                : const Text('Speichern'),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
        children: [
          _feld('vorname', 'Vorname', symbol: Icons.person_outline),
          _feld('nachname', 'Nachname'),
          _feld('firma', 'Firma', symbol: Icons.business_outlined),
          _feld('position', 'Position', gross: TextCapitalization.sentences),
          _feld('abteilung', 'Abteilung', gross: TextCapitalization.sentences),
          titel('E-Mail'),
          _feld('mail0', 'E-Mail', symbol: Icons.mail_outline, art: TextInputType.emailAddress, gross: TextCapitalization.none),
          if (_mehrMails) ...[
            _feld('mail1', 'E-Mail 2', art: TextInputType.emailAddress, gross: TextCapitalization.none),
            _feld('mail2', 'E-Mail 3', art: TextInputType.emailAddress, gross: TextCapitalization.none),
          ] else
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(onPressed: () => setState(() => _mehrMails = true), icon: const Icon(Icons.add), label: const Text('Weitere Adresse')),
            ),
          titel('Telefon'),
          _feld('mobil', 'Mobil', symbol: Icons.smartphone, art: TextInputType.phone),
          _feld('geschaeftlich', 'Geschäftlich', symbol: Icons.call_outlined, art: TextInputType.phone),
          _feld('privat', 'Privat', symbol: Icons.home_outlined, art: TextInputType.phone),
          titel('Adresse geschäftlich'),
          _anschrift('g'),
          if (_privatAdresse) ...[titel('Adresse privat'), _anschrift('p')] else
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: () => setState(() => _privatAdresse = true),
                icon: const Icon(Icons.add),
                label: const Text('Private Adresse'),
              ),
            ),
          titel('Weiteres'),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.cake_outlined),
            title: Text(_geburtstag == null ? 'Geburtstag' : DateFormat('d. MMMM y', 'de_CH').format(DateTime.parse(_geburtstag!))),
            onTap: _geburtstagWaehlen,
            trailing: _geburtstag == null
                ? null
                : IconButton(tooltip: 'Geburtstag entfernen', icon: const Icon(Icons.close), onPressed: () => setState(() => _geburtstag = null)),
          ),
          _feld('notizen', 'Notizen', symbol: Icons.notes, gross: TextCapitalization.sentences),
        ],
      ),
    );
  }
}
