//! Die Cockpit-Sitzung: welcher Server, welches Token, wer.
//!
//! Das Token ist 30 Tage gültig und öffnet alle Postfächer der Person — es
//! gehört darum in den Schlüsselbund des Systems (Windows-Anmeldeinformationen,
//! macOS-Schlüsselbund, Secret Service unter Linux). Nur wenn der fehlt, etwa
//! auf einem Linux ohne laufenden Schlüsselbunddienst, liegt es in einer Datei
//! im Konfigurationsordner, die nur die Person selbst lesen darf.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;

const DIENST: &str = "ch.babsy.mail";
const KONTO: &str = "cockpit-sitzung";

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Server {
    Prod,
}

impl Server {
    /// Nur das produktive Cockpit. Das Testsystem wechselt mit jedem Push auf
    /// `dev` — ein Mailprogramm für den Alltag soll nicht darauf laufen. Eine
    /// frei eingegebene Adresse bekäme das Token mitgeschickt, darum ist das
    /// Ziel fest. Eine früher gespeicherte Sitzung fürs Testsystem lässt sich
    /// nicht mehr lesen; dann erscheint einfach die Anmeldung.
    pub fn basis(self) -> &'static str {
        match self {
            Server::Prod => "https://cockpit.babsy.ch",
        }
    }
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Sitzung {
    pub server: Server,
    pub token: String,
    pub email: String,
}

/// Was die Oberfläche erfährt — ohne Token.
#[derive(Clone, Serialize)]
pub struct SitzungInfo {
    pub server: Server,
    pub email: String,
}

impl From<&Sitzung> for SitzungInfo {
    fn from(s: &Sitzung) -> Self {
        SitzungInfo { server: s.server, email: s.email.clone() }
    }
}

fn eintrag() -> Option<keyring::Entry> {
    keyring::Entry::new(DIENST, KONTO).ok()
}

pub fn laden(ordner: &Option<PathBuf>) -> Option<Sitzung> {
    if let Some(roh) = eintrag().and_then(|e| e.get_password().ok()) {
        if let Ok(s) = serde_json::from_str(&roh) {
            return Some(s);
        }
    }
    let datei = ordner.as_ref()?.join("sitzung.json");
    serde_json::from_slice(&std::fs::read(datei).ok()?).ok()
}

pub fn speichern(ordner: &Option<PathBuf>, s: &Sitzung) -> Result<(), String> {
    let roh = serde_json::to_string(s).map_err(|e| e.to_string())?;
    if eintrag().map(|e| e.set_password(&roh).is_ok()).unwrap_or(false) {
        // Eine ältere Ersatzdatei darf nicht neben dem Schlüsselbund liegen bleiben.
        if let Some(o) = ordner {
            let _ = std::fs::remove_file(o.join("sitzung.json"));
        }
        return Ok(());
    }
    let o = ordner.as_ref().ok_or("Kein Konfigurationsordner gefunden")?;
    std::fs::create_dir_all(o).map_err(|e| e.to_string())?;
    let datei = o.join("sitzung.json");
    schreibe_privat(&datei, roh.as_bytes()).map_err(|e| e.to_string())
}

pub fn vergessen(ordner: &Option<PathBuf>) {
    if let Some(e) = eintrag() {
        let _ = e.delete_credential();
    }
    if let Some(o) = ordner {
        let _ = std::fs::remove_file(o.join("sitzung.json"));
    }
}

#[cfg(unix)]
pub fn schreibe_privat(datei: &std::path::Path, inhalt: &[u8]) -> std::io::Result<()> {
    use std::io::Write;
    use std::os::unix::fs::OpenOptionsExt;
    let mut f = std::fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(0o600)
        .open(datei)?;
    f.write_all(inhalt)
}

#[cfg(not(unix))]
pub fn schreibe_privat(datei: &std::path::Path, inhalt: &[u8]) -> std::io::Result<()> {
    // Unter Windows liegt der Konfigurationsordner unter %APPDATA% im
    // Benutzerprofil. Dessen Grundrechte (geerbte ACL) lassen nur die Person
    // selbst, SYSTEM und Administratoren hinein — andere normale Konten
    // nicht. Eine eigene, engere ACL bräuchte die Windows-API (eigene
    // Abhängigkeit) und schützt nicht vor Administratoren, die ohnehin alles
    // lesen. Praktisch kommt dieser Weg kaum vor: Die Windows-
    // Anmeldeinformationen sind immer da. Wer das Profil umgebogen hat
    // (Ordnerumleitung auf ein Netzlaufwerk), sollte dort die Rechte prüfen.
    std::fs::write(datei, inhalt)
}
