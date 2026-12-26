import Flutter
import UIKit

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  private var bildschirmschutz: Bildschirmschutz?

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
    if let registrar = engineBridge.pluginRegistry.registrar(forPlugin: "Bildschirmschutz") {
      bildschirmschutz = Bildschirmschutz(messenger: registrar.messenger())
    }
  }
}

/// Bildschirmschutz fürs Babsy-Verzeichnis (lib/oberflaeche/bildschirmschutz.dart):
/// Solange er an ist, deckt eine Fläche den Inhalt ab, sobald die App inaktiv
/// wird — so steht in der App-Übersicht keine Telefonnummer. Bildschirmfotos
/// kann iOS nicht verhindern.
final class Bildschirmschutz: NSObject {
  private let kanal: FlutterMethodChannel
  private var aktiv = false
  private var decke: UIView?

  init(messenger: FlutterBinaryMessenger) {
    kanal = FlutterMethodChannel(name: "ch.babsy.mail.mobil/bildschirmschutz", binaryMessenger: messenger)
    super.init()
    kanal.setMethodCallHandler { [weak self] call, result in
      guard call.method == "setzen" else {
        result(FlutterMethodNotImplemented)
        return
      }
      self?.aktiv = (call.arguments as? Bool) == true
      if self?.aktiv != true { self?.aufdecken() }
      result(nil)
    }
    NotificationCenter.default.addObserver(
      self, selector: #selector(abdecken(_:)), name: UIScene.willDeactivateNotification, object: nil)
    NotificationCenter.default.addObserver(
      self, selector: #selector(wiederAktiv(_:)), name: UIScene.didActivateNotification, object: nil)
  }

  @objc private func abdecken(_ nachricht: Notification) {
    guard aktiv, decke == nil, let szene = nachricht.object as? UIWindowScene,
      let fenster = szene.windows.first(where: { $0.isKeyWindow }) ?? szene.windows.first
    else { return }
    let v = UIView(frame: fenster.bounds)
    v.backgroundColor = .systemBackground
    v.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    fenster.addSubview(v)
    decke = v
  }

  @objc private func wiederAktiv(_ nachricht: Notification) {
    aufdecken()
  }

  private func aufdecken() {
    decke?.removeFromSuperview()
    decke = nil
  }
}
