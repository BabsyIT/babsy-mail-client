export 'fehler.dart';

import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../konfig.dart';
import 'fehler.dart';
import 'aufgaben_modelle.dart';
import 'kalender_modelle.dart';
import 'personen_modelle.dart';
import 'modelle.dart';
import 'sitzung.dart';

/// Nur diese Pfade bekommen das Token, wie im Desktopprogramm
/// (`erlaubt` in `src-tauri/src/cockpit.rs`).
bool erlaubterPfad(String pfad) {
  final u = Uri.parse(Konfig.cockpit).resolve(pfad);
  if (u.origin != Uri.parse(Konfig.cockpit).origin) return false;
  final p = u.path;
  if (p.split('/').contains('..')) return false;
  return p.startsWith('/api/mailbox-client/') || p == '/api/mobile/sitzung';
}

String _k(String teil) => Uri.encodeComponent(teil);

/// `/api/mailbox-client` im Cockpit.
class Cockpit {
  Cockpit(this._token, this._beiAbmeldung)
    : _dio = Dio(
        BaseOptions(
          baseUrl: Konfig.cockpit,
          connectTimeout: const Duration(seconds: 10),
          receiveTimeout: const Duration(seconds: 60),
          validateStatus: (_) => true,
          headers: {'User-Agent': 'BabsyMail-Mobil'},
        ),
      );

  final String _token;
  final void Function() _beiAbmeldung;
  final Dio _dio;

  Future<T> _anfrage<T>(
    String methode,
    String pfad, {
    Map<String, Object?> abfrage = const {},
    Object? rumpf,
    ResponseType antwortTyp = ResponseType.json,
  }) async {
    final voll = '/api/mailbox-client$pfad';
    if (!erlaubterPfad(voll)) throw CockpitFehler('Pfad nicht erlaubt: $pfad');
    final q = {
      for (final e in abfrage.entries)
        if (e.value != null && e.value != '') e.key: e.value,
    };
    final Response<dynamic> r;
    try {
      r = await _dio.request<dynamic>(
        voll,
        queryParameters: q,
        data: rumpf,
        options: Options(method: methode, headers: {'Authorization': 'Bearer $_token'}, responseType: antwortTyp),
      );
    } on DioException catch (e) {
      if (e.type == DioExceptionType.badResponse) rethrow;
      throw const Offline();
    }
    final status = r.statusCode ?? 0;
    if (status == 401) {
      _beiAbmeldung();
      throw const Abgemeldet();
    }
    if (status >= 400) {
      final fehler = r.data is Map ? (r.data as Map)['error'] : null;
      if (status == 404 && fehler == null) {
        throw const CockpitFehler('Das Cockpit kennt diese Funktion noch nicht — es braucht eine neuere Fassung.');
      }
      throw CockpitFehler(fehler is String ? fehler : 'Das Cockpit antwortete mit $status.');
    }
    return r.data as T;
  }

  Future<List<Postfach>> postfaecher() async {
    final l = await _anfrage<List<dynamic>>('GET', '/mailboxes');
    return l.whereType<Map<String, dynamic>>().map(Postfach.fromJson).toList();
  }

  Future<List<Ordner>> ordner(String postfach) async {
    final l = await _anfrage<List<dynamic>>('GET', '/folders', abfrage: {'mailbox': postfach});
    return l.whereType<Map<String, dynamic>>().map(Ordner.fromJson).toList();
  }

  /// [filter]: `ungelesen`, `gekennzeichnet`, `anlagen` (Cockpit PR #532).
  /// Gesucht wird wie in Outlook im ganzen Postfach, nicht nur im Ordner.
  Future<Seite> nachrichten(String postfach, String? ordnerId, {String? suche, String? filter, int skip = 0, int top = 30}) async {
    final r = await _anfrage<Map<String, dynamic>>(
      'GET',
      '/messages',
      abfrage: {
        'mailbox': postfach,
        'folderId': (suche ?? '').trim().isEmpty ? ordnerId : null,
        'search': suche?.trim(),
        'filter': filter,
        'skip': skip,
        'top': top,
      },
    );
    final l = (r['messages'] as List? ?? const []).whereType<Map<String, dynamic>>().map(Nachricht.fromJson).toList();
    return Seite(
      nachrichten: l,
      weitere: r['hasMore'] == true,
      naechste: r['nextSkip'] is num ? (r['nextSkip'] as num).toInt() : skip + l.length,
    );
  }

  Future<NachrichtDetail> nachricht(String postfach, String id, {bool bilder = false}) async {
    final r = await _anfrage<Map<String, dynamic>>(
      'GET',
      '/messages/${_k(id)}',
      abfrage: {'mailbox': postfach, 'images': bilder ? true : null},
    );
    return NachrichtDetail.fromJson(r);
  }

  Future<void> alsGelesen(String postfach, String id, bool gelesen) =>
      _anfrage<dynamic>('POST', '/messages/${_k(id)}/read', rumpf: {'mailbox': postfach, 'isRead': gelesen});

  Future<void> loeschen(String postfach, String id) =>
      _anfrage<dynamic>('POST', '/messages/${_k(id)}/delete', rumpf: {'mailbox': postfach});

  /// Gibt die neue Kennung zurück — Graph vergibt sie beim Verschieben neu.
  Future<String> verschieben(String postfach, String id, String zielOrdnerId) async {
    final r = await _anfrage<Map<String, dynamic>>(
      'POST',
      '/messages/${_k(id)}/move',
      rumpf: {'mailbox': postfach, 'zielId': zielOrdnerId},
    );
    return r['id'] as String? ?? id;
  }

  Future<void> kennzeichnen(String postfach, String id, Kennzeichnung k) =>
      _anfrage<dynamic>('POST', '/messages/${_k(id)}/flag', rumpf: {'mailbox': postfach, 'flagStatus': k.wert});

  Future<Uint8List> anlage(String postfach, String nachrichtId, String anlageId) async {
    final r = await _anfrage<List<int>>(
      'GET',
      '/messages/${_k(nachrichtId)}/attachments/${_k(anlageId)}',
      abfrage: {'mailbox': postfach},
      antwortTyp: ResponseType.bytes,
    );
    return Uint8List.fromList(r);
  }

  Future<List<Empfaenger>> empfaenger() async {
    final l = await _anfrage<List<dynamic>>('GET', '/empfaenger');
    return l.whereType<Map<String, dynamic>>().map(Empfaenger.fromJson).toList();
  }

  // ── Schreiben: immer über einen Entwurf im Postfach, wie im Desktop.
  // Antwort und Weiterleitung baut Graph selbst auf, damit der Strang beim
  // Empfänger zusammenbleibt.

  Future<String> entwurfAnlegen(String postfach, EntwurfArt art, {String? bezugId}) async {
    final r = await _anfrage<Map<String, dynamic>>(
      'POST',
      '/drafts',
      rumpf: {'mailbox': postfach, 'kind': art.wert, 'messageId': ?bezugId},
    );
    return r['id'] as String;
  }

  Future<Entwurf> entwurf(String postfach, String id) async =>
      Entwurf.fromJson(await _anfrage<Map<String, dynamic>>('GET', '/drafts/${_k(id)}', abfrage: {'mailbox': postfach}));

  Future<void> entwurfSpeichern(String postfach, String id, {required List<String> an, required List<String> cc, required String betreff, required String html}) =>
      _anfrage<dynamic>(
        'PUT',
        '/drafts/${_k(id)}',
        abfrage: {'mailbox': postfach},
        rumpf: {'mailbox': postfach, 'to': an, 'cc': cc, 'subject': betreff, 'html': html},
      );

  Future<void> entwurfSenden(String postfach, String id) =>
      _anfrage<dynamic>('POST', '/drafts/${_k(id)}/send', abfrage: {'mailbox': postfach}, rumpf: {'mailbox': postfach});

  Future<void> entwurfVerwerfen(String postfach, String id) =>
      _anfrage<dynamic>('DELETE', '/drafts/${_k(id)}', abfrage: {'mailbox': postfach});

  Future<void> anlageAnfuegen(String postfach, String entwurfId, String name, Uint8List inhalt) => _anfrage<dynamic>(
    'POST',
    '/drafts/${_k(entwurfId)}/attachments',
    abfrage: {'mailbox': postfach},
    rumpf: FormData.fromMap({'file': MultipartFile.fromBytes(inhalt, filename: name)}),
  );

  Future<void> anlageEntfernen(String postfach, String entwurfId, String anlageId) =>
      _anfrage<dynamic>('DELETE', '/drafts/${_k(entwurfId)}/attachments/${_k(anlageId)}', abfrage: {'mailbox': postfach});

  // ── Kalender (`/calendar…`, wie `CockpitKalender` im Desktop) ──────────

  Future<List<Kalender>> kalender(String postfach) async {
    final l = await _anfrage<List<dynamic>>('GET', '/calendars', abfrage: {'mailbox': postfach});
    return l.whereType<Map<String, dynamic>>().map(Kalender.fromJson).toList();
  }

  /// Termine von [von] bis [bis] (Daten, höchstens 62 Tage). Das Cockpit
  /// holt einen Tag Rand dazu; zugeschnitten wird in der Ansicht.
  Future<List<Termin>> termine(String postfach, String kalenderId, DateTime von, DateTime bis) async {
    final l = await _anfrage<List<dynamic>>(
      'GET',
      '/calendar/view',
      abfrage: {'mailbox': postfach, 'calendarId': kalenderId, 'start': datumText(von), 'end': datumText(bis)},
    );
    return [
      for (final j in l.whereType<Map<String, dynamic>>()) ?Termin.fromJson(j, kalenderId: kalenderId),
    ];
  }

  Future<Termin> termin(String postfach, String id, {String? kalenderId}) async {
    final j = await _anfrage<Map<String, dynamic>>('GET', '/calendar/events/${_k(id)}', abfrage: {'mailbox': postfach});
    return Termin.fromJson(j, kalenderId: kalenderId) ?? (throw const CockpitFehler('Der Termin hat keine gültige Zeit.'));
  }

  Future<void> terminAnlegen(String postfach, String? kalenderId, TerminEingabe e) => _anfrage<dynamic>(
    'POST',
    '/calendar/events',
    rumpf: {'mailbox': postfach, 'calendarId': ?kalenderId, 'termin': e.toJson()},
  );

  Future<void> terminAendern(String postfach, String id, TerminEingabe e) => _anfrage<dynamic>(
    'PATCH',
    '/calendar/events/${_k(id)}',
    rumpf: {'mailbox': postfach, 'termin': e.toJson()},
  );

  Future<void> terminLoeschen(String postfach, String id) =>
      _anfrage<dynamic>('DELETE', '/calendar/events/${_k(id)}', abfrage: {'mailbox': postfach});

  /// Als Organisator absagen: Die Teilnehmenden bekommen eine Absage.
  Future<void> terminAbsagen(String postfach, String id, String kommentar) => _anfrage<dynamic>(
    'POST',
    '/calendar/events/${_k(id)}/cancel',
    rumpf: {'mailbox': postfach, 'kommentar': kommentar},
  );

  Future<void> terminAntworten(String postfach, String id, Einladungsantwort a, {String kommentar = '', bool senden = true}) =>
      _anfrage<dynamic>(
        'POST',
        '/calendar/events/${_k(id)}/respond',
        rumpf: {'mailbox': postfach, 'antwort': a.wert, 'kommentar': kommentar, 'senden': senden},
      );

  // ── Kontakte und Verzeichnis (wie `CockpitPersonen` im Desktop) ────────

  Future<List<Kontaktordner>> kontaktordner(String postfach) async {
    final l = await _anfrage<List<dynamic>>('GET', '/contact-folders', abfrage: {'mailbox': postfach});
    return l.whereType<Map<String, dynamic>>().map(Kontaktordner.fromJson).toList();
  }

  /// [ordnerId] leer = Standardordner «Kontakte».
  Future<List<Kontakt>> kontakte(String postfach, String ordnerId) async {
    final l = await _anfrage<List<dynamic>>('GET', '/contacts', abfrage: {'mailbox': postfach, 'folderId': ordnerId});
    return l.whereType<Map<String, dynamic>>().map(Kontakt.fromJson).toList();
  }

  Future<Kontakt> kontaktAnlegen(String postfach, String ordnerId, Kontakt k) async => Kontakt.fromJson(
    await _anfrage<Map<String, dynamic>>(
      'POST',
      '/contacts',
      rumpf: {'mailbox': postfach, 'folderId': ordnerId, 'kontakt': k.toEingabe()},
    ),
  );

  Future<Kontakt> kontaktAendern(String postfach, String id, Kontakt k) async => Kontakt.fromJson(
    await _anfrage<Map<String, dynamic>>('PATCH', '/contacts/${_k(id)}', rumpf: {'mailbox': postfach, 'kontakt': k.toEingabe()}),
  );

  Future<void> kontaktLoeschen(String postfach, String id) =>
      _anfrage<dynamic>('DELETE', '/contacts/${_k(id)}', abfrage: {'mailbox': postfach});

  /// Babsy-Verzeichnis seitenweise; [suche] Wort für Wort über Name,
  /// Adresse, Funktion und Abteilung.
  Future<Verzeichnisseite> verzeichnis({String suche = '', Verzeichnisart? art, String? weiter, int seite = 100}) async =>
      Verzeichnisseite.fromJson(
        await _anfrage<Map<String, dynamic>>(
          'GET',
          '/directory',
          abfrage: {'limit': seite, 'cursor': weiter, 'q': suche.trim(), 'art': art?.wert},
        ),
      );

  // ── Aufgaben (To Do) und Cockpit-Aufgaben ─────────────────────────────

  Future<List<Aufgabenliste>> aufgabenlisten() async {
    final l = await _anfrage<List<dynamic>>('GET', '/todo/lists');
    return l.whereType<Map<String, dynamic>>().map(Aufgabenliste.fromJson).toList();
  }

  Future<Aufgabenliste> listeAnlegen(String name) async =>
      Aufgabenliste.fromJson(await _anfrage<Map<String, dynamic>>('POST', '/todo/lists', rumpf: {'name': name}));

  Future<void> listeUmbenennen(String id, String name) => _anfrage<dynamic>('PATCH', '/todo/lists/${_k(id)}', rumpf: {'name': name});

  Future<void> listeLoeschen(String id) => _anfrage<dynamic>('DELETE', '/todo/lists/${_k(id)}');

  Future<List<Aufgabe>> aufgaben(String listeId, {bool erledigte = false}) async {
    final l = await _anfrage<List<dynamic>>('GET', '/todo/lists/${_k(listeId)}/tasks', abfrage: {'erledigte': erledigte ? 1 : null});
    return l.whereType<Map<String, dynamic>>().map(Aufgabe.fromJson).toList();
  }

  Future<Aufgabe> aufgabeAnlegen(String listeId, Map<String, dynamic> eingabe) async => Aufgabe.fromJson(
    await _anfrage<Map<String, dynamic>>('POST', '/todo/lists/${_k(listeId)}/tasks', rumpf: {'aufgabe': eingabe}),
  );

  /// Nur die Felder in [aenderung] (siehe `aufgabeEingabe`).
  Future<Aufgabe> aufgabeAendern(String listeId, String id, Map<String, dynamic> aenderung) async => Aufgabe.fromJson(
    await _anfrage<Map<String, dynamic>>('PATCH', '/todo/lists/${_k(listeId)}/tasks/${_k(id)}', rumpf: {'aufgabe': aenderung}),
  );

  Future<void> aufgabeLoeschen(String listeId, String id) => _anfrage<dynamic>('DELETE', '/todo/lists/${_k(listeId)}/tasks/${_k(id)}');

  Future<List<CockpitAufgabe>> cockpitAufgaben() async {
    final l = await _anfrage<List<dynamic>>('GET', '/cockpit-tasks');
    return [for (final j in l.whereType<Map<String, dynamic>>()) ?CockpitAufgabe.fromJson(j)];
  }
}

/// Die Datenquelle der angemeldeten Person; ohne Sitzung `null`.
final cockpitProvider = Provider<Cockpit?>((ref) {
  final s = ref.watch(sitzungProvider).value;
  if (s == null) return null;
  return Cockpit(s.token, () => ref.read(sitzungProvider.notifier).vergessen());
});
