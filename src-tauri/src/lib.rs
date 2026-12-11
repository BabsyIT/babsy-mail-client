/// Einstieg des Desktop-Programms. Die ganze Oberfläche lebt im Webview
/// (`src/`); Rust stellt nur das Fenster und — ab Etappe 1 — die Anmeldung
/// über den Systembrowser bereit.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("Babsy Mail konnte nicht starten");
}
