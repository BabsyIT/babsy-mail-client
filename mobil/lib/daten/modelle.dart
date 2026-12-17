/// Datentypen deckungsgleich mit `/api/mailbox-client` im Cockpit
/// (`api/src/lib/services/mailbox.service.ts`) und mit `src/data/types.ts`
/// des Desktopprogramms. Was ältere Cockpits nicht liefern, ist optional.
library;

String _s(Object? v) => v is String ? v : '';
bool _b(Object? v) => v == true;
int _i(Object? v) => v is num ? v.toInt() : 0;
List<String> _l(Object? v) => v is List ? v.whereType<String>().toList() : const [];

class Postfach {
  const Postfach({required this.address, required this.name, required this.canSendAs, required this.eigenes});
  final String address;
  final String name;
  final bool canSendAs;
  final bool eigenes;

  factory Postfach.fromJson(Map<String, dynamic> j) => Postfach(
    address: _s(j['address']),
    name: _s(j['name']).isEmpty ? _s(j['address']) : _s(j['name']),
    canSendAs: _b(j['canSendAs']),
    eigenes: _b(j['eigenes']),
  );
}

class Ordner {
  const Ordner({
    required this.id,
    required this.name,
    required this.ungelesen,
    required this.anzahl,
    required this.istPosteingang,
    required this.parentId,
    required this.ebene,
    required this.wellKnown,
  });
  final String id;
  final String name;
  final int ungelesen;
  final int anzahl;
  final bool istPosteingang;
  final String? parentId;
  final int ebene;

  /// `inbox`, `drafts`, `sentitems`, `deleteditems`, `archive`, `junkemail`,
  /// `outbox` oder `null` bei eigenen Ordnern.
  final String? wellKnown;

  factory Ordner.fromJson(Map<String, dynamic> j) {
    final eingang = _b(j['isInbox']);
    return Ordner(
      id: _s(j['id']),
      name: _s(j['displayName']),
      ungelesen: _i(j['unreadItemCount']),
      anzahl: _i(j['totalItemCount']),
      istPosteingang: eingang,
      parentId: j['parentId'] is String ? j['parentId'] as String : null,
      ebene: _i(j['ebene']),
      // Ältere Cockpits liefern `wellKnown` noch nicht.
      wellKnown: j['wellKnown'] is String ? j['wellKnown'] as String : (eingang ? 'inbox' : null),
    );
  }
}

class Adresse {
  const Adresse({required this.name, required this.address});
  final String name;
  final String address;

  /// Name, sonst Adresse.
  String get anzeige => name.trim().isNotEmpty ? name.trim() : address;

  static Adresse? fromJson(Object? j) {
    if (j is! Map) return null;
    return Adresse(name: _s(j['name']), address: _s(j['address']));
  }
}

/// Graph `flag.flagStatus`
enum Kennzeichnung {
  keine('notFlagged'),
  gekennzeichnet('flagged'),
  erledigt('complete');

  const Kennzeichnung(this.wert);
  final String wert;

  static Kennzeichnung aus(Object? v) =>
      Kennzeichnung.values.firstWhere((k) => k.wert == v, orElse: () => Kennzeichnung.keine);
}

class Nachricht {
  const Nachricht({
    required this.id,
    required this.betreff,
    required this.von,
    required this.an,
    required this.empfangen,
    required this.gelesen,
    required this.hatAnlagen,
    required this.vorschau,
    required this.wichtig,
    required this.kennzeichnung,
    required this.ordnerId,
  });
  final String id;
  final String betreff;
  final Adresse? von;
  final List<String> an;
  final DateTime? empfangen;
  final bool gelesen;
  final bool hatAnlagen;
  final String vorschau;
  final bool wichtig;
  final Kennzeichnung kennzeichnung;
  final String? ordnerId;

  factory Nachricht.fromJson(Map<String, dynamic> j) => Nachricht(
    id: _s(j['id']),
    betreff: _s(j['subject']),
    von: Adresse.fromJson(j['from']),
    an: _l(j['toRecipients']),
    empfangen: DateTime.tryParse(_s(j['receivedAt']))?.toLocal(),
    gelesen: _b(j['isRead']),
    hatAnlagen: _b(j['hasAttachments']),
    vorschau: _s(j['preview']),
    wichtig: j['importance'] == 'high',
    kennzeichnung: Kennzeichnung.aus(j['flag']),
    ordnerId: j['folderId'] is String ? j['folderId'] as String : null,
  );

  Nachricht kopie({bool? gelesen, Kennzeichnung? kennzeichnung}) => Nachricht(
    id: id,
    betreff: betreff,
    von: von,
    an: an,
    empfangen: empfangen,
    gelesen: gelesen ?? this.gelesen,
    hatAnlagen: hatAnlagen,
    vorschau: vorschau,
    wichtig: wichtig,
    kennzeichnung: kennzeichnung ?? this.kennzeichnung,
    ordnerId: ordnerId,
  );
}

class Anlage {
  const Anlage({required this.id, required this.name, required this.groesse, required this.typ});
  final String id;
  final String name;
  final int groesse;
  final String typ;

  factory Anlage.fromJson(Map<String, dynamic> j) =>
      Anlage(id: _s(j['id']), name: _s(j['name']), groesse: _i(j['size']), typ: _s(j['contentType']));
}

class NachrichtDetail {
  const NachrichtDetail({
    required this.kopf,
    required this.cc,
    required this.html,
    required this.css,
    required this.gesperrteBilder,
    required this.anlagen,
  });
  final Nachricht kopf;
  final List<String> cc;
  final String html;
  final String css;
  final int gesperrteBilder;
  final List<Anlage> anlagen;

  factory NachrichtDetail.fromJson(Map<String, dynamic> j) => NachrichtDetail(
    kopf: Nachricht.fromJson(j),
    cc: _l(j['ccRecipients']),
    html: _s(j['html']),
    css: _s(j['css']),
    gesperrteBilder: _i(j['blockedImages']),
    anlagen: (j['attachments'] is List ? j['attachments'] as List : const [])
        .whereType<Map<String, dynamic>>()
        .map(Anlage.fromJson)
        .toList(),
  );
}

class Seite {
  const Seite({required this.nachrichten, required this.weitere, required this.naechste});
  final List<Nachricht> nachrichten;
  final bool weitere;
  final int naechste;
}

/// Vorschlag fürs Adressfeld (`/empfaenger`).
class Empfaenger {
  const Empfaenger({required this.name, required this.email});
  final String name;
  final String email;

  factory Empfaenger.fromJson(Map<String, dynamic> j) => Empfaenger(name: _s(j['name']), email: _s(j['email']));
}

enum EntwurfArt {
  neu('new'),
  antworten('reply'),
  allen('replyAll'),
  weiterleiten('forward');

  const EntwurfArt(this.wert);
  final String wert;
}

class Entwurf {
  const Entwurf({
    required this.id,
    required this.an,
    required this.cc,
    required this.betreff,
    required this.html,
    required this.anlagen,
  });
  final String id;
  final List<String> an;
  final List<String> cc;
  final String betreff;
  final String html;
  final List<Anlage> anlagen;

  factory Entwurf.fromJson(Map<String, dynamic> j) => Entwurf(
    id: _s(j['id']),
    an: _l(j['to']),
    cc: _l(j['cc']),
    betreff: _s(j['subject']),
    html: _s(j['html']),
    anlagen: (j['attachments'] is List ? j['attachments'] as List : const [])
        .whereType<Map<String, dynamic>>()
        .map((a) => Anlage.fromJson({...a, 'contentType': ''}))
        .toList(),
  );
}
