import 'package:material_ui/material_ui.dart';

import 'aufgaben.dart';
import 'kalender.dart';
import 'kontakte.dart';
import 'posteingang.dart';

/// Die Bereiche der App mit einer Leiste unten, wie in den mobilen
/// Mail-Apps. Jeder Bereich bleibt beim Wechseln erhalten (Liste, Scrollstand).
class Hauptseite extends StatefulWidget {
  const Hauptseite({super.key});

  @override
  State<Hauptseite> createState() => _HauptseiteState();
}

class _HauptseiteState extends State<Hauptseite> {
  int _bereich = 0;

  /// Kalender, Kontakte und Aufgaben laden erst, wenn sie zum ersten Mal geöffnet werden.
  final _geoeffnet = <int>{0};

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(
        index: _bereich,
        children: [
          const PosteingangSeite(),
          if (_geoeffnet.contains(1)) const KalenderSeite() else const SizedBox(),
          if (_geoeffnet.contains(2)) const KontakteSeite() else const SizedBox(),
          if (_geoeffnet.contains(3)) const AufgabenSeite() else const SizedBox(),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _bereich,
        height: 64,
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        onDestinationSelected: (i) => setState(() {
          _bereich = i;
          _geoeffnet.add(i);
        }),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.mail_outline), selectedIcon: Icon(Icons.mail), label: 'E-Mail'),
          NavigationDestination(icon: Icon(Icons.calendar_month_outlined), selectedIcon: Icon(Icons.calendar_month), label: 'Kalender'),
          NavigationDestination(icon: Icon(Icons.people_outline), selectedIcon: Icon(Icons.people), label: 'Kontakte'),
          NavigationDestination(icon: Icon(Icons.task_alt_outlined), selectedIcon: Icon(Icons.task_alt), label: 'Aufgaben'),
        ],
      ),
    );
  }
}
