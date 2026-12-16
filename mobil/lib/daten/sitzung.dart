import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../konfig.dart';
import 'fehler.dart';

/// Die Cockpit-Sitzung: 30 Tage gültig, öffnet alle Postfächer der Person.
/// Darum im sicheren Speicher des Telefons (Android Keystore, iOS
/// Schlüsselbund), nie in einer gewöhnlichen Datei.
class Sitzung {
  const Sitzung({required this.token, required this.email});
  final String token;
  final String email;
}

const _speicher = FlutterSecureStorage(
  // Nur auf diesem Gerät und erst nach dem ersten Entsperren — nicht in
  // iCloud-Sicherungen und nicht auf ein neues Gerät übertragen.
  iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock_this_device),
);
const _token = 'cockpit-sitzung';
const _email = 'cockpit-email';

class SitzungNotifier extends AsyncNotifier<Sitzung?> {
  @override
  Future<Sitzung?> build() async {
    try {
      final t = await _speicher.read(key: _token);
      final e = await _speicher.read(key: _email);
      if (t == null || e == null) return null;
      return Sitzung(token: t, email: e);
    } catch (_) {
      // Unlesbarer Speicher (z. B. nach Wiederherstellung auf neuem Gerät):
      // dann eben neu anmelden.
      return null;
    }
  }

  /// Code und Prüfwert ans Cockpit (`POST /api/mobile/code`); das Cockpit
  /// löst den Code mit seinem Geheimnis ein und gibt eine Sitzung zurück.
  Future<void> mitCode({required String code, required String verifier}) async {
    final dio = Dio(BaseOptions(baseUrl: Konfig.cockpit, validateStatus: (_) => true));
    final Response<dynamic> r;
    try {
      r = await dio.post<dynamic>(
        '/api/mobile/code',
        data: {'code': code, 'redirect_uri': Konfig.nativeclient, 'code_verifier': verifier},
      );
    } on DioException {
      throw CockpitFehler('Das Cockpit ist nicht erreichbar. Bitte prüfen Sie die Verbindung.');
    }
    if (r.statusCode == 404) {
      throw CockpitFehler('Das Cockpit kennt die Anmeldung für Babsy Mail noch nicht. Bitte später noch einmal.');
    }
    final d = r.data is Map ? r.data as Map : const {};
    final token = d['session_token'];
    final email = d['email'];
    if (token is! String || email is! String) {
      throw CockpitFehler(d['error'] is String ? d['error'] as String : 'Das Cockpit lehnte die Anmeldung ab (${r.statusCode}).');
    }
    await _speicher.write(key: _token, value: token);
    await _speicher.write(key: _email, value: email);
    state = AsyncData(Sitzung(token: token, email: email));
  }

  /// Beendet die Sitzung dieses Tokens auch im Cockpit — ohne Rücksicht auf
  /// fehlende Verbindung oder ältere Cockpits; das lokale Token geht so oder so.
  Future<void> abmelden() async {
    final s = state.value;
    if (s != null) {
      try {
        await Dio(
          BaseOptions(baseUrl: Konfig.cockpit, connectTimeout: const Duration(seconds: 5), receiveTimeout: const Duration(seconds: 5)),
        ).post<dynamic>('/api/mobile/logout', options: Options(headers: {'Authorization': 'Bearer ${s.token}'}));
      } catch (_) {}
    }
    await vergessen();
  }

  /// Sitzung abgelaufen oder im Cockpit gelöscht: nur hier vergessen.
  Future<void> vergessen() async {
    await _speicher.delete(key: _token);
    await _speicher.delete(key: _email);
    state = const AsyncData(null);
  }
}

final sitzungProvider = AsyncNotifierProvider<SitzungNotifier, Sitzung?>(SitzungNotifier.new);
