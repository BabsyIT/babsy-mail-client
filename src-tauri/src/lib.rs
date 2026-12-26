//! Einstieg des Desktop-Programms. Die Oberfläche lebt im Webview (`src/`);
//! Rust hält die Anmeldung, das Sitzungstoken und alle Anfragen ans Cockpit.

mod ablage;
mod anmeldung;
mod cockpit;
mod sitzung;

use sitzung::{Sitzung, SitzungInfo};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::webview::NewWindowResponse;
use tauri::{Manager, State, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

pub struct Zustand {
    sitzung: Mutex<Option<Sitzung>>,
    anmeldung: anmeldung::Wartend,
    http: reqwest::Client,
    /// Ersatzort für das Token, wenn kein Schlüsselbund da ist.
    ordner: Option<PathBuf>,
    /// Verschlüsselte Offline-Ablage und Postausgang.
    ablage: ablage::Ablage,
    /// Zwei Fenster legen gleichzeitig in den Postausgang: nacheinander.
    postausgang_sperre: Mutex<()>,
    /// «Offline arbeiten»: keine Verbindung zum Cockpit aufnehmen, auch wenn
    /// eine da wäre. Gilt für alle Fenster.
    offline_arbeiten: AtomicBool,
}

#[tauri::command]
fn sitzung(zustand: State<'_, Zustand>) -> Option<SitzungInfo> {
    zustand.sitzung.lock().unwrap().as_ref().map(SitzungInfo::from)
}

/// Meldet dieses Gerät ab: lokal und im Cockpit. Das Cockpit beendet dabei
/// nur die Sitzung dieses Tokens (das Token wird dort ungültig, auch wenn hier
/// eine Kopie überlebt hätte); die Cockpit-App auf dem Telefon hat ihre eigene
/// und bleibt angemeldet. Ältere Cockpits kennen die Route nicht (404) — und
/// offline geht es auch: Abmelden klappt lokal immer.
///
/// Die Offline-Ablage und die geöffneten Anlagen im Temp-Ordner gehen mit:
/// Nach dem Abmelden liegt keine Mail mehr hier. Damit geht auch der
/// Postausgang verloren. Liegt dort noch etwas, meldet der Befehl
/// `postausgang:<Anzahl>` und tut nichts, bis die Oberfläche nachgefragt hat
/// und mit `trotzdem` wiederkommt. Die Prüfung liegt hier und nicht nur in der
/// Oberfläche, damit keine Mail verloren geht, die ein Verfassen-Fenster gerade
/// erst abgelegt hat.
#[tauri::command]
async fn abmelden(
    app: tauri::AppHandle,
    zustand: State<'_, Zustand>,
    trotzdem: Option<bool>,
) -> Result<(), String> {
    // Die Sperren (std::sync::Mutex) dürfen nicht über ein `.await` gehalten
    // werden — deshalb alles Lokale in diesem Block, das Cockpit danach.
    let s = {
        let _sperre = zustand.postausgang_sperre.lock().unwrap();
        if !trotzdem.unwrap_or(false) {
            let konto = zustand.sitzung.lock().unwrap().as_ref().map(|s| s.email.clone());
            if let Some(konto) = konto {
                let offen = zustand.ablage.postausgang(&konto).len();
                if offen > 0 {
                    return Err(format!("postausgang:{offen}"));
                }
            }
        }
        let s = zustand.sitzung.lock().unwrap().take();
        sitzung::vergessen(&zustand.ordner);
        zustand.ablage.vergessen();
        s
    };
    cockpit::anlagen_aufraeumen(&app);
    if let Some(s) = s {
        let _ = zustand
            .http
            .post(format!("{}/api/mobile/logout", s.server.basis()))
            .bearer_auth(&s.token)
            .timeout(std::time::Duration::from_secs(5))
            .send()
            .await;
    }
    Ok(())
}

/// Öffnet ein eigenes Fenster für Lesen oder Verfassen. Es lädt dieselbe
/// Seite wie das Hauptfenster; die Adresse sagt ihm, was es ist.
#[tauri::command]
async fn fenster_oeffnen(
    app: tauri::AppHandle,
    art: String,
    parameter: std::collections::HashMap<String, String>,
) -> Result<(), String> {
    let (breite, hoehe, min_b, min_h) = match art.as_str() {
        "lesen" => (900.0, 720.0, 520.0, 400.0),
        "verfassen" => (980.0, 760.0, 640.0, 480.0),
        "drucken" => (820.0, 900.0, 600.0, 400.0),
        _ => return Err(format!("Unbekannte Fensterart: {art}")),
    };
    let mut abfrage = url::form_urlencoded::Serializer::new(String::new());
    abfrage.append_pair("fenster", &art);
    for (k, v) in &parameter {
        abfrage.append_pair(k, v);
    }
    // Fortlaufende Nummer: Die Fenster heissen «lesen-3», «verfassen-7»; auf
    // diese Muster sind die Rechte in capabilities/default.json gemünzt.
    static ZAEHLER: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(1);
    let nr = ZAEHLER.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let bauer = WebviewWindowBuilder::new(
        &app,
        format!("{art}-{nr}"),
        tauri::WebviewUrl::App(format!("index.html?{}", abfrage.finish()).into()),
    )
    .title("Babsy Mail")
    .inner_size(breite, hoehe)
    .min_inner_size(min_b, min_h);
    #[cfg(target_os = "macos")]
    let bauer = bauer.title_bar_style(tauri::TitleBarStyle::Overlay).hidden_title(true);
    #[cfg(not(target_os = "macos"))]
    let bauer = bauer.decorations(false);
    links_nach_aussen(&app, bauer).build().map_err(|e| e.to_string())?;
    Ok(())
}

/// Links in Mails öffnen im Standardbrowser, nie in einem Fenster des Programms.
fn links_nach_aussen<'a, R: tauri::Runtime, M: Manager<R>>(
    app: &tauri::AppHandle<R>,
    bauer: WebviewWindowBuilder<'a, R, M>,
) -> WebviewWindowBuilder<'a, R, M> {
    let oeffner = app.clone();
    bauer.on_new_window(move |url, _| {
        if matches!(url.scheme(), "http" | "https" | "mailto") {
            let _ = oeffner.opener().open_url(url.as_str(), None::<&str>);
        }
        NewWindowResponse::Deny
    })
}

/// Druckdialog des Systems für das aufrufende Fenster. `window.print()` geht
/// im WKWebView von macOS nicht; dieser Weg geht auf allen drei Systemen.
#[tauri::command]
fn drucken(fenster: tauri::WebviewWindow) -> Result<(), String> {
    fenster.print().map_err(|e| e.to_string())
}

/// Ob das Programm selbst nach Updates sucht (Windows, Linux) oder der App
/// Store das übernimmt (macOS).
#[tauri::command]
fn selbst_update() -> bool {
    cfg!(not(target_os = "macos"))
}

/// «Offline arbeiten» ein- oder ausschalten, wie im Menüband «Senden/Empfangen».
#[tauri::command]
fn offline_arbeiten(zustand: State<'_, Zustand>, an: bool) {
    zustand.offline_arbeiten.store(an, Ordering::Relaxed);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let bauer = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_process::init());
    // Auf dem Mac aktualisiert der App Store, siehe Cargo.toml.
    #[cfg(not(target_os = "macos"))]
    let bauer = bauer.plugin(tauri_plugin_updater::Builder::new().build());
    bauer
        .setup(|app| {
            let ordner = app.path().app_config_dir().ok();
            let http = reqwest::Client::builder()
                .user_agent(concat!("BabsyMail/", env!("CARGO_PKG_VERSION")))
                // Ohne Netz soll die Ablage rasch einspringen, nicht erst
                // nach einer Minute.
                .connect_timeout(std::time::Duration::from_secs(8))
                .timeout(std::time::Duration::from_secs(60))
                .build()?;
            app.manage(Zustand {
                sitzung: Mutex::new(sitzung::laden(&ordner)),
                anmeldung: Default::default(),
                http,
                ablage: ablage::Ablage::neu(app.path().app_cache_dir().ok(), ordner.clone()),
                postausgang_sperre: Mutex::new(()),
                offline_arbeiten: AtomicBool::new(false),
                ordner,
            });

            // Das Hauptfenster entsteht hier statt aus der Konfiguration, weil
            // nur so der Link-Handler daran hängt.
            let konfig = app.config().app.windows.iter().find(|w| w.label == "main").cloned().expect("Fenster «main» in tauri.conf.json");
            let haupt = links_nach_aussen(app.handle(), WebviewWindowBuilder::from_config(app.handle(), &konfig)?).build()?;
            // Wie Outlook: Mit dem Hauptfenster geht das Programm zu, auch wenn
            // noch Lese- oder Verfassen-Fenster offen sind. Entwürfe sichern
            // sich alle zwei Minuten selbst ins Postfach.
            let griff = app.handle().clone();
            haupt.on_window_event(move |e| {
                if let tauri::WindowEvent::Destroyed = e {
                    griff.exit(0);
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            sitzung,
            abmelden,
            fenster_oeffnen,
            drucken,
            offline_arbeiten,
            selbst_update,
            anmeldung::anmelden,
            anmeldung::anmeldung_abbrechen,
            cockpit::cockpit,
            cockpit::postausgang,
            cockpit::postausgang_ablegen,
            cockpit::postausgang_entfernen,
            cockpit::anlage_speichern,
            cockpit::anlage_oeffnen,
            cockpit::anlagen_anfuegen,
        ])
        .run(tauri::generate_context!())
        .expect("Babsy Mail konnte nicht starten");
}
