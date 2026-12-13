//! Anfragen an das Cockpit laufen über Rust, nicht über `fetch` im Webview:
//! So bleibt das Sitzungstoken ausserhalb von JavaScript, und es gibt keine
//! CORS-Regeln, die das Cockpit für ein Desktopprogramm erst lockern müsste.

use crate::Zustand;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;
use tokio::sync::oneshot;

/// Grenze von Microsoft je Nachricht; das Cockpit prüft sie auch, aber erst
/// nachdem die Datei hochgeladen ist.
const MAX_ANHANG: u64 = 25 * 1024 * 1024;

#[derive(Deserialize)]
pub struct Anfrage {
    methode: String,
    pfad: String,
    rumpf: Option<Value>,
}

#[derive(Serialize)]
pub struct Antwort {
    status: u16,
    daten: Value,
    /// Ohne Verbindung: aus der Offline-Ablage, mit der Zeit, zu der das
    /// Cockpit so geantwortet hat.
    #[serde(skip_serializing_if = "Option::is_none")]
    offline: Option<String>,
}

/// Fehlertext, an dem die Oberfläche «keine Verbindung» erkennt.
pub const OFFLINE: &str = "offline";

/// Nur diese Bereiche des Cockpits sind erreichbar. Was sonst noch hinter
/// derselben Sitzung liegt (Buchhaltung, Personal), geht das Mailprogramm
/// nichts an.
fn erlaubt(pfad: &str) -> bool {
    pfad.starts_with("/api/mailbox-client/") || pfad == "/api/mobile/sitzung"
}

fn ziel(zustand: &Zustand, pfad: &str) -> Result<(reqwest::Url, String), String> {
    ziel_mit_konto(zustand, pfad).map(|(u, t, _)| (u, t))
}

/// Wie `ziel`, dazu das Konto — die Offline-Ablage ist je Konto getrennt.
fn ziel_mit_konto(zustand: &Zustand, pfad: &str) -> Result<(reqwest::Url, String, String), String> {
    let s = zustand.sitzung.lock().unwrap().clone().ok_or("abgemeldet")?;
    let basis = reqwest::Url::parse(s.server.basis()).expect("feste Adresse");
    let u = basis.join(pfad).map_err(|e| e.to_string())?;
    // Erst nach dem Zusammensetzen prüfen: `..` und `%2e%2e` sind dann
    // aufgelöst, und ein Pfad mit eigenem Host ist hier schon aufgefallen.
    if u.origin() != basis.origin() || !erlaubt(u.path()) {
        return Err(format!("Pfad nicht erlaubt: {pfad}"));
    }
    Ok((u, s.token, s.email))
}

/// Ein 401 heisst: Sitzung abgelaufen oder im Cockpit gelöscht. Dann auch
/// hier vergessen, damit der nächste Start gleich zur Anmeldung führt.
fn bei_401(zustand: &Zustand, status: reqwest::StatusCode) {
    if status == reqwest::StatusCode::UNAUTHORIZED {
        *zustand.sitzung.lock().unwrap() = None;
        crate::sitzung::vergessen(&zustand.ordner);
    }
}

#[tauri::command]
pub async fn cockpit(zustand: State<'_, Zustand>, anfrage: Anfrage) -> Result<Antwort, String> {
    let (u, token, konto) = ziel_mit_konto(&zustand, &anfrage.pfad)?;
    let methode = reqwest::Method::from_bytes(anfrage.methode.as_bytes()).map_err(|e| e.to_string())?;
    let lesen = methode == reqwest::Method::GET;
    // Keine Verbindung (oder «Offline arbeiten»): Gelesenes kommt aus der
    // Ablage, Schreiben geht nicht — die Oberfläche legt Mails dann in den
    // Postausgang.
    let aus_ablage = || {
        if lesen {
            if let Some((daten, zeit)) = zustand.ablage.abrufen(&konto, &anfrage.pfad) {
                return Ok(Antwort { status: 200, daten, offline: Some(zeit) });
            }
        }
        Err(OFFLINE.to_string())
    };
    if offline_gewollt(&zustand) {
        return aus_ablage();
    }
    let mut r = zustand.http.request(methode, u).bearer_auth(token);
    if let Some(rumpf) = &anfrage.rumpf {
        r = r.json(rumpf);
    }
    let antwort = match r.send().await {
        Ok(a) => a,
        Err(_) => return aus_ablage(),
    };
    let status = antwort.status();
    bei_401(&zustand, status);
    let text = antwort.text().await.map_err(|_| OFFLINE.to_string())?;
    let daten = if text.is_empty() {
        Value::Null
    } else {
        serde_json::from_str(&text).unwrap_or(Value::String(text))
    };
    if lesen && status.is_success() {
        zustand.ablage.merken(&konto, &anfrage.pfad, &daten);
    }
    Ok(Antwort { status: status.as_u16(), daten, offline: None })
}

/// Der Postausgang: Mails, die ohne Verbindung gesendet wurden. Das
/// Hauptfenster schickt sie los, sobald das Cockpit wieder antwortet.
#[tauri::command]
pub fn postausgang(zustand: State<'_, Zustand>) -> Result<Vec<Value>, String> {
    let konto = konto(&zustand)?;
    Ok(zustand.ablage.postausgang(&konto))
}

#[tauri::command]
pub fn postausgang_ablegen(zustand: State<'_, Zustand>, eintrag: Value) -> Result<(), String> {
    let konto = konto(&zustand)?;
    let _sperre = zustand.postausgang_sperre.lock().unwrap();
    let mut liste = zustand.ablage.postausgang(&konto);
    let id = eintrag["id"].clone();
    liste.retain(|e| e["id"] != id);
    liste.push(eintrag);
    zustand.ablage.postausgang_setzen(&konto, &liste);
    Ok(())
}

#[tauri::command]
pub fn postausgang_entfernen(zustand: State<'_, Zustand>, id: String) -> Result<(), String> {
    let konto = konto(&zustand)?;
    let _sperre = zustand.postausgang_sperre.lock().unwrap();
    let mut liste = zustand.ablage.postausgang(&konto);
    liste.retain(|e| e["id"].as_str() != Some(id.as_str()));
    zustand.ablage.postausgang_setzen(&konto, &liste);
    Ok(())
}

fn offline_gewollt(zustand: &Zustand) -> bool {
    zustand.offline_arbeiten.load(std::sync::atomic::Ordering::Relaxed)
}

fn konto(zustand: &Zustand) -> Result<String, String> {
    Ok(zustand.sitzung.lock().unwrap().as_ref().ok_or("abgemeldet")?.email.clone())
}

async fn lade_anlage(zustand: &Zustand, mailbox: &str, nachricht: &str, anlage: &str) -> Result<Vec<u8>, String> {
    let pfad = format!("/api/mailbox-client/messages/{}/attachments/{}", kodiere(nachricht), kodiere(anlage));
    if offline_gewollt(zustand) {
        return Err(OFFLINE.into());
    }
    let (mut u, token) = ziel(zustand, &pfad)?;
    u.query_pairs_mut().append_pair("mailbox", mailbox);
    let r = zustand.http.get(u).bearer_auth(token).send().await.map_err(|e| e.to_string())?;
    let status = r.status();
    bei_401(zustand, status);
    if !status.is_success() {
        return Err(format!("Die Anlage liess sich nicht laden ({status})."));
    }
    Ok(r.bytes().await.map_err(|e| e.to_string())?.to_vec())
}

fn kodiere(teil: &str) -> String {
    url::form_urlencoded::byte_serialize(teil.as_bytes()).collect::<String>().replace('+', "%20")
}

/// «Speichern unter» wie in Outlook. `false` heisst: abgebrochen.
#[tauri::command]
pub async fn anlage_speichern(
    app: AppHandle,
    zustand: State<'_, Zustand>,
    mailbox: String,
    nachricht_id: String,
    anlage_id: String,
    name: String,
) -> Result<bool, String> {
    let (tx, rx) = oneshot::channel();
    app.dialog().file().set_file_name(dateiname(&name)).save_file(move |p| {
        let _ = tx.send(p);
    });
    let Some(ziel) = rx.await.ok().flatten() else { return Ok(false) };
    let ziel = ziel.into_path().map_err(|e| e.to_string())?;
    let inhalt = lade_anlage(&zustand, &mailbox, &nachricht_id, &anlage_id).await?;
    std::fs::write(&ziel, inhalt).map_err(|e| e.to_string())?;
    aus_dem_internet(&ziel);
    Ok(true)
}

/// Öffnen mit dem zuständigen Programm. Ausführbares bleibt zu: Ein
/// Doppelklick auf eine Anlage darf kein Programm starten — Outlook sperrt
/// diese Endungen ebenfalls.
#[tauri::command]
pub async fn anlage_oeffnen(
    app: AppHandle,
    zustand: State<'_, Zustand>,
    mailbox: String,
    nachricht_id: String,
    anlage_id: String,
    name: String,
) -> Result<(), String> {
    let name = dateiname(&name);
    if ausfuehrbar(&name) {
        return Err(format!("«{name}» könnte ein Programm starten. Speichern Sie die Anlage und prüfen Sie sie zuerst."));
    }
    let inhalt = lade_anlage(&zustand, &mailbox, &nachricht_id, &anlage_id).await?;
    // Ein eigener Unterordner je Anlage, damit gleichnamige Dateien aus
    // verschiedenen Mails einander nicht überschreiben.
    let ordner = app
        .path()
        .temp_dir()
        .map_err(|e| e.to_string())?
        .join(ANLAGEN_ORDNER)
        .join(crate::anmeldung::zufall(9));
    std::fs::create_dir_all(&ordner).map_err(|e| e.to_string())?;
    let datei = ordner.join(&name);
    std::fs::write(&datei, inhalt).map_err(|e| e.to_string())?;
    aus_dem_internet(&datei);
    app.opener()
        .open_path(datei.to_string_lossy(), None::<&str>)
        .map_err(|e| format!("Kein Programm für «{name}» gefunden: {e}"))
}

/// Unterordner im Temp-Ordner für geöffnete Anlagen.
const ANLAGEN_ORDNER: &str = "babsy-mail";

/// Beim Abmelden: geöffnete Anlagen sollen nicht für die nächste Person im
/// Temp-Ordner liegen bleiben. Was ein Programm noch offen hält (Windows),
/// bleibt halt liegen.
pub fn anlagen_aufraeumen(app: &AppHandle) {
    if let Ok(t) = app.path().temp_dir() {
        let _ = std::fs::remove_dir_all(t.join(ANLAGEN_ORDNER));
    }
}

/// Markiert eine Anlage als «aus dem Internet» (Mark of the Web), wie es
/// Browser und Outlook tun. Dann warnt das System vor dem Ausführen, Office
/// öffnet in der geschützten Ansicht und Makros bleiben aus — auch für
/// Endungen, die nicht auf der Sperrliste stehen. Gelingt es nicht (etwa
/// FAT32 ohne Datenströme), wird die Datei trotzdem geöffnet.
fn aus_dem_internet(datei: &Path) {
    #[cfg(windows)]
    {
        // Alternativer Datenstrom «Zone.Identifier»; Zone 3 = Internet.
        let mut strom = datei.as_os_str().to_owned();
        strom.push(":Zone.Identifier");
        let _ = std::fs::write(strom, "[ZoneTransfer]\r\nZoneId=3\r\n");
    }
    #[cfg(target_os = "macos")]
    {
        // Gatekeeper liest com.apple.quarantine: Flag 0081 = heruntergeladen,
        // dann Zeit (hex) und Programm. `xattr` ist auf jedem Mac vorhanden.
        let zeit = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let _ = std::process::Command::new("/usr/bin/xattr")
            .arg("-w")
            .arg("com.apple.quarantine")
            .arg(format!("0081;{zeit:08x};Babsy Mail;"))
            .arg(datei)
            .status();
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    let _ = datei;
}

/// «Datei anfügen»: Dateiauswahl des Systems, dann Hochladen an den Entwurf.
/// Gibt die Namen der angefügten Dateien zurück; leer heisst abgebrochen.
#[tauri::command]
pub async fn anlagen_anfuegen(
    app: AppHandle,
    zustand: State<'_, Zustand>,
    mailbox: String,
    entwurf_id: String,
) -> Result<Vec<String>, String> {
    if offline_gewollt(&zustand) {
        return Err(OFFLINE.into());
    }
    let (tx, rx) = oneshot::channel();
    app.dialog().file().pick_files(move |p| {
        let _ = tx.send(p);
    });
    let Some(dateien) = rx.await.ok().flatten() else { return Ok(vec![]) };

    let pfad = format!("/api/mailbox-client/drafts/{}/attachments", kodiere(&entwurf_id));
    let mut angefuegt = vec![];
    for d in dateien {
        let p = d.into_path().map_err(|e| e.to_string())?;
        let name = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "Anlage".into());
        let groesse = std::fs::metadata(&p).map_err(|e| e.to_string())?.len();
        if groesse > MAX_ANHANG {
            return Err(format!(
                "«{name}» ist {} MB gross. Microsoft nimmt höchstens 25 MB je Nachricht an — bitte über einen Link teilen.",
                groesse / 1024 / 1024
            ));
        }
        let inhalt = std::fs::read(&p).map_err(|e| e.to_string())?;
        let teil = reqwest::multipart::Part::bytes(inhalt)
            .file_name(name.clone())
            .mime_str(inhaltstyp(&p))
            .map_err(|e| e.to_string())?;
        let (mut u, token) = ziel(&zustand, &pfad)?;
        u.query_pairs_mut().append_pair("mailbox", &mailbox);
        let r = zustand
            .http
            .post(u)
            .bearer_auth(token)
            .multipart(reqwest::multipart::Form::new().part("file", teil))
            .send()
            .await
            .map_err(|e| e.to_string())?;
        let status = r.status();
        bei_401(&zustand, status);
        if !status.is_success() {
            let fehler = r.json::<Value>().await.ok().and_then(|v| v["error"].as_str().map(String::from));
            return Err(fehler.unwrap_or_else(|| format!("«{name}» liess sich nicht anfügen ({status}).")));
        }
        angefuegt.push(name);
    }
    Ok(angefuegt)
}

/// Der Name kommt vom Absender. Ohne Pfadteile und Steuerzeichen, damit er
/// nicht aus dem Zielordner hinausführt.
fn dateiname(roh: &str) -> String {
    let n: String = roh
        .chars()
        .map(|c| if c.is_control() || "/\\:*?\"<>|".contains(c) { '_' } else { c })
        .collect();
    // Punkte und Leerzeichen am Ende verwirft Windows ohnehin; weg damit,
    // damit «Rechnung.pdf.exe.» nicht anders aussieht, als es geöffnet wird.
    let n = n.trim().trim_start_matches('.').trim_end_matches(['.', ' ']).to_string();
    if n.is_empty() { "Anlage".into() } else { n }
}

fn ausfuehrbar(name: &str) -> bool {
    // Was Windows, macOS oder Linux beim Öffnen ausführen, einbinden oder
    // als Verknüpfung weiterreichen. Angelehnt an die Sperrliste von Outlook,
    // ergänzt um macOS (`terminal`, `webloc`, `workflow`) und Skriptsprachen.
    const ENDUNGEN: &[&str] = &[
        // Windows: Programme, Installer, Skripte
        "exe", "com", "bat", "cmd", "msi", "msix", "msixbundle", "appx", "appxbundle", "msp", "mst", "ps1",
        "ps1xml", "psm1", "psd1", "psc1", "vb", "vbs", "vbe", "js", "jse", "ws", "wsf", "wsh", "hta", "scr",
        "sct", "pif", "cpl", "msc", "gadget", "diagcab", "xbap", "application", "appref-ms", "xll", "jar",
        // Windows: Verknüpfungen, Einstellungen, Hilfe, Laufwerke
        "lnk", "url", "website", "scf", "settingcontent-ms", "library-ms", "reg", "inf", "chm", "vhd", "vhdx",
        "img", "iso",
        // macOS
        "app", "command", "terminal", "webloc", "inetloc", "fileloc", "workflow", "pkg", "dmg",
        // Linux
        "sh", "desktop", "appimage", "deb", "rpm",
        // Skriptsprachen
        "py", "pyw", "pl", "rb",
        // Webseiten öffnen im Browser, ausserhalb der Sandbox des Lesebereichs
        "html", "htm", "xhtml", "mht", "mhtml", "svg",
    ];
    // Windows wirft Punkte und Leerzeichen am Ende weg: «a.exe. » ist «a.exe».
    Path::new(name.trim_end_matches(['.', ' ']))
        .extension()
        .map(|e| ENDUNGEN.contains(&e.to_string_lossy().to_lowercase().as_str()))
        .unwrap_or(false)
}

fn inhaltstyp(p: &PathBuf) -> &'static str {
    let e = p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    match e.as_str() {
        "pdf" => "application/pdf",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "txt" => "text/plain",
        "csv" => "text/csv",
        "ics" => "text/calendar",
        "zip" => "application/zip",
        "doc" => "application/msword",
        "xls" => "application/vnd.ms-excel",
        "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "pptx" => "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        _ => "application/octet-stream",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nur_postfachbereich_erlaubt() {
        assert!(erlaubt("/api/mailbox-client/folders"));
        assert!(erlaubt("/api/mobile/sitzung"));
        assert!(!erlaubt("/api/accounting/journal"));
        assert!(!erlaubt("/api/mailbox-client"));
    }

    #[test]
    fn dateiname_ohne_pfad() {
        assert_eq!(dateiname("../../.bashrc"), "_.._.bashrc");
        assert_eq!(dateiname("Rechnung 2026.pdf"), "Rechnung 2026.pdf");
        assert_eq!(dateiname(""), "Anlage");
        assert_eq!(dateiname("Rechnung.pdf.exe. ."), "Rechnung.pdf.exe");
    }

    #[test]
    fn ausfuehrbares_bleibt_zu() {
        assert!(ausfuehrbar("Rechnung.PDF.exe"));
        assert!(!ausfuehrbar("Rechnung.pdf"));
        assert!(ausfuehrbar("Rechnung.pdf.exe. "));
        assert!(ausfuehrbar("Einstellungen.SettingContent-ms"));
        assert!(ausfuehrbar("Abschnitt.library-ms"));
        assert!(ausfuehrbar("Start.terminal"));
        assert!(ausfuehrbar("Link.webloc"));
        assert!(ausfuehrbar("Laufwerk.vhdx"));
        assert!(ausfuehrbar("Seite.mhtml"));
        assert!(ausfuehrbar("skript.py"));
        assert!(!ausfuehrbar("Tabelle.xlsx"));
        assert!(!ausfuehrbar("Foto.jpg"));
    }

    #[test]
    fn kodiert_kennungen() {
        assert_eq!(kodiere("AA/b+c="), "AA%2Fb%2Bc%3D");
    }
}
