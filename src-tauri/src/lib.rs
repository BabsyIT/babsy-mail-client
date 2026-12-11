//! Einstieg des Desktop-Programms. Die Oberfläche lebt im Webview (`src/`);
//! Rust hält die Anmeldung, das Sitzungstoken und alle Anfragen ans Cockpit.

mod anmeldung;
mod cockpit;
mod sitzung;

use sitzung::{Sitzung, SitzungInfo};
use std::path::PathBuf;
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
}

#[tauri::command]
fn sitzung(zustand: State<'_, Zustand>) -> Option<SitzungInfo> {
    zustand.sitzung.lock().unwrap().as_ref().map(SitzungInfo::from)
}

/// Meldet nur dieses Gerät ab. Die Sitzung im Cockpit bleibt bestehen — die
/// Cockpit-App auf dem Telefon teilt sie sich mit uns und flöge sonst mit raus.
#[tauri::command]
fn abmelden(zustand: State<'_, Zustand>) {
    *zustand.sitzung.lock().unwrap() = None;
    sitzung::vergessen(&zustand.ordner);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let ordner = app.path().app_config_dir().ok();
            let http = reqwest::Client::builder()
                .user_agent(concat!("BabsyMail/", env!("CARGO_PKG_VERSION")))
                .timeout(std::time::Duration::from_secs(60))
                .build()?;
            app.manage(Zustand {
                sitzung: Mutex::new(sitzung::laden(&ordner)),
                anmeldung: Default::default(),
                http,
                ordner,
            });

            // Das Hauptfenster entsteht hier statt aus der Konfiguration, weil
            // nur so ein Link-Handler daran hängt: Links in Mails öffnen im
            // Standardbrowser, nie in einem Fenster des Programms.
            let konfig = app.config().app.windows.iter().find(|w| w.label == "main").cloned().expect("Fenster «main» in tauri.conf.json");
            let oeffner = app.handle().clone();
            WebviewWindowBuilder::from_config(app.handle(), &konfig)?
                .on_new_window(move |url, _| {
                    if matches!(url.scheme(), "http" | "https" | "mailto") {
                        let _ = oeffner.opener().open_url(url.as_str(), None::<&str>);
                    }
                    NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            sitzung,
            abmelden,
            anmeldung::anmelden,
            anmeldung::anmeldung_abbrechen,
            cockpit::cockpit,
            cockpit::anlage_speichern,
            cockpit::anlage_oeffnen,
            cockpit::anlagen_anfuegen,
        ])
        .run(tauri::generate_context!())
        .expect("Babsy Mail konnte nicht starten");
}
