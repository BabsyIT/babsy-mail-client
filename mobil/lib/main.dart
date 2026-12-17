import 'package:cupertino_ui/cupertino_ui.dart' show GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart' show GlobalWidgetsLocalizations;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import 'daten/sitzung.dart';
import 'oberflaeche/anmelden.dart';
import 'oberflaeche/hauptseite.dart';

/// Babsy-Farben (`BabsyIT/design/css/babsy.css`). Text auf Mint immer auf
/// Mint-600, sonst reicht der Kontrast nicht.
class Babsy {
  static const mint = Color(0xFF009FAD);
  static const mint600 = Color(0xFF00808B);
  static const hellmint = Color(0xFF89CDD3);
  static const purpur = Color(0xFFA71A80);
}

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  Intl.defaultLocale = 'de_CH';
  await initializeDateFormatting('de_CH');
  runApp(const ProviderScope(child: BabsyMail()));
}

ThemeData _thema(Brightness hell) {
  final farben = ColorScheme.fromSeed(
    seedColor: Babsy.mint,
    brightness: hell,
    primary: hell == Brightness.light ? Babsy.mint600 : Babsy.hellmint,
    secondary: Babsy.purpur,
  );
  return ThemeData(colorScheme: farben, fontFamily: 'Carlito', useMaterial3: true);
}

class BabsyMail extends StatelessWidget {
  const BabsyMail({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Babsy Mail',
      debugShowCheckedModeBanner: false,
      theme: _thema(Brightness.light),
      darkTheme: _thema(Brightness.dark),
      locale: const Locale('de', 'CH'),
      supportedLocales: const [Locale('de', 'CH'), Locale('de')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      home: const Start(),
    );
  }
}

/// Angemeldet → Hauptseite (E-Mail, Kalender), sonst Anmeldung.
class Start extends ConsumerWidget {
  const Start({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(sitzungProvider);
    return switch (s) {
      AsyncData(value: final sitzung?) => Hauptseite(key: ValueKey(sitzung.email)),
      AsyncData() || AsyncError() => const AnmeldeSeite(),
      _ => const Scaffold(body: Center(child: CircularProgressIndicator())),
    };
  }
}
