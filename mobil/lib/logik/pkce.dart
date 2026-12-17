import 'dart:convert';
import 'dart:math';

import 'package:crypto/crypto.dart';

import '../konfig.dart';

/// Zufallswert für PKCE und `state`, URL-sicher ohne Füllzeichen.
String zufall(int bytes, [Random? quelle]) {
  final r = quelle ?? Random.secure();
  return base64UrlEncode(List<int>.generate(bytes, (_) => r.nextInt(256))).replaceAll('=', '');
}

/// `code_challenge` nach RFC 7636 (S256).
String pruefwert(String verifier) =>
    base64UrlEncode(sha256.convert(ascii.encode(verifier)).bytes).replaceAll('=', '');

/// Anmeldeseite von Entra mit PKCE, Rückleitung auf `nativeclient`.
Uri autorisierung({required String challenge, required String state}) => Uri.https(
  'login.microsoftonline.com',
  '/${Konfig.mandant}/oauth2/v2.0/authorize',
  {
    'client_id': Konfig.clientId,
    'response_type': 'code',
    'redirect_uri': Konfig.nativeclient,
    'response_mode': 'query',
    'scope': Konfig.bereiche,
    'code_challenge': challenge,
    'code_challenge_method': 'S256',
    'state': state,
    // Wer mehrere Konten hat, soll wählen können statt still im falschen zu landen.
    'prompt': 'select_account',
  },
);

/// Ist das die Rückleitung mit dem Code? Dann nie laden: Sie trägt den Code,
/// und die Seite dahinter ist leer.
bool istRueckleitung(Uri u) {
  final z = Uri.parse(Konfig.nativeclient);
  return u.host == z.host && u.path == z.path;
}
