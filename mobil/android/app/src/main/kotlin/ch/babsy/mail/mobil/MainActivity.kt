package ch.babsy.mail.mobil

import android.view.WindowManager
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        // Bildschirmschutz fürs Babsy-Verzeichnis (lib/oberflaeche/bildschirmschutz.dart):
        // FLAG_SECURE sperrt Bildschirmfotos und -aufnahmen und leert das Bild
        // in der App-Übersicht.
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "ch.babsy.mail.mobil/bildschirmschutz")
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "setzen" -> {
                        if (call.arguments == true) {
                            window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
                        } else {
                            window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
                        }
                        result.success(null)
                    }
                    else -> result.notImplemented()
                }
            }
    }
}
