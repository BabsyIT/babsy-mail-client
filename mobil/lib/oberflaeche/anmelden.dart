import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../daten/sitzung.dart';
import '../logik/pkce.dart';
import 'gemeinsam.dart';

/// Anmeldung mit dem Babsy-Konto: Seite von Microsoft in der App, Code mit
/// PKCE, Tausch gegen eine Cockpit-Sitzung — wie das Desktopprogramm.
class AnmeldeSeite extends ConsumerStatefulWidget {
  const AnmeldeSeite({super.key});

  @override
  ConsumerState<AnmeldeSeite> createState() => _AnmeldeSeiteState();
}

class _AnmeldeSeiteState extends ConsumerState<AnmeldeSeite> {
  bool _laeuft = false;
  String? _fehler;

  Future<void> _anmelden() async {
    setState(() {
      _laeuft = true;
      _fehler = null;
    });
    final verifier = zufall(48);
    final state = zufall(24);
    final antwort = await Navigator.of(context).push<Map<String, String>>(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => _MicrosoftSeite(start: autorisierung(challenge: pruefwert(verifier), state: state)),
      ),
    );
    try {
      if (antwort == null) return;
      final fehler = antwort['error'];
      if (fehler != null) {
        final text = antwort['error_description'] ?? fehler;
        // Entra hängt Kennungen und Zeitstempel an; die erste Zeile reicht.
        throw Exception(text.split('\n').first);
      }
      if (antwort['state'] != state) throw Exception('Die Antwort der Anmeldung passt nicht zu dieser Anfrage.');
      final code = antwort['code'];
      if (code == null) throw Exception('Die Anmeldung lieferte keinen Code.');
      await ref.read(sitzungProvider.notifier).mitCode(code: code, verifier: verifier);
    } catch (e) {
      if (mounted) setState(() => _fehler = fehlertext(e));
    } finally {
      if (mounted) setState(() => _laeuft = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(32),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 380),
              child: Column(
                children: [
                  const AppZeichen(groesse: 72),
                  const SizedBox(height: 20),
                  Text('Babsy Mail', style: t.textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.bold)),
                  const SizedBox(height: 12),
                  Text(
                    'Melden Sie sich mit Ihrem Babsy-Konto an, mit Passwort und Authenticator-App.',
                    textAlign: TextAlign.center,
                    style: t.textTheme.bodyLarge,
                  ),
                  const SizedBox(height: 28),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: _laeuft ? null : _anmelden,
                      style: FilledButton.styleFrom(padding: const EdgeInsets.symmetric(vertical: 14)),
                      child: _laeuft
                          ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                          : const Text('Anmelden', style: TextStyle(fontSize: 17)),
                    ),
                  ),
                  if (_fehler != null) ...[
                    const SizedBox(height: 16),
                    Text(_fehler!, textAlign: TextAlign.center, style: TextStyle(color: t.colorScheme.error)),
                  ],
                  const SizedBox(height: 24),
                  Text(
                    'Beim ersten Mal richtet das Cockpit Ihren Zugang selbst ein.',
                    textAlign: TextAlign.center,
                    style: t.textTheme.bodySmall,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Die Anmeldeseite von Microsoft. Die Rückleitung auf `nativeclient` wird
/// nie geladen, sondern abgefangen: Sie trägt den Code.
class _MicrosoftSeite extends StatefulWidget {
  const _MicrosoftSeite({required this.start});
  final Uri start;

  @override
  State<_MicrosoftSeite> createState() => _MicrosoftSeiteState();
}

class _MicrosoftSeiteState extends State<_MicrosoftSeite> {
  late final WebViewController _web;
  bool _laedt = true;

  @override
  void initState() {
    super.initState();
    _web = WebViewController()
      // Die Anmeldeseite von Microsoft braucht JavaScript. Es ist nur hier an,
      // nie im Lesebereich.
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setNavigationDelegate(
        NavigationDelegate(
          onNavigationRequest: (r) {
            final u = Uri.tryParse(r.url);
            if (u != null && istRueckleitung(u)) {
              Navigator.of(context).pop(u.queryParameters);
              return NavigationDecision.prevent;
            }
            return NavigationDecision.navigate;
          },
          onPageFinished: (_) {
            if (mounted) setState(() => _laedt = false);
          },
        ),
      )
      ..loadRequest(widget.start);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Anmelden'),
        bottom: _laedt ? const PreferredSize(preferredSize: Size.fromHeight(2), child: LinearProgressIndicator(minHeight: 2)) : null,
      ),
      body: WebViewWidget(controller: _web),
    );
  }
}
