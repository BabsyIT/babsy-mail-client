//! Die Offline-Ablage: zuletzt Gelesenes aus dem Cockpit, damit Mails,
//! Kalender, Kontakte und Aufgaben auch ohne Verbindung da sind, und der
//! Postausgang für Mails, die ohne Verbindung gesendet wurden.
//!
//! Auf der Platte liegt nur Verschlüsseltes (XChaCha20-Poly1305). Der
//! Schlüssel liegt im Schlüsselbund des Systems wie das Sitzungstoken — wer
//! nur die Dateien kopiert, liest keine Mails. Jede Datei ist an Konto und
//! Namen gebunden (zusätzliche Daten der Verschlüsselung), damit sich zwei
//! Antworten nicht unbemerkt vertauschen lassen — auch nicht zwischen den
//! Ordnern zweier Konten, die denselben Schlüssel teilen. Dateien aus 0.6.0
//! waren nur an den Namen gebunden; sie bleiben lesbar und werden beim
//! Lesen neu geschrieben.
//!
//! Je Konto ein eigener Ordner; Abmelden löscht Ordner und Schlüssel.

use base64::Engine;
use chacha20poly1305::aead::{Aead, KeyInit, Payload};
use chacha20poly1305::{XChaCha20Poly1305, XNonce};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

const DIENST: &str = "ch.babsy.mail";
const KONTO: &str = "ablage-schluessel";
/// Mehr braucht ein Mailprogramm für «zuletzt gesehen» nicht; was älter ist,
/// fällt zuerst heraus.
const GRENZE: u64 = 200 * 1024 * 1024;

pub struct Ablage {
    ordner: Option<PathBuf>,
    /// Konfigurationsordner, Ersatzort für den Schlüssel ohne Schlüsselbund.
    konfig: Option<PathBuf>,
    schluessel: Mutex<Option<[u8; 32]>>,
    schreibvorgaenge: Mutex<u32>,
}

#[derive(Serialize, Deserialize)]
struct Eintrag {
    /// Wann das Cockpit so geantwortet hat (RFC 3339, UTC).
    zeit: String,
    daten: Value,
}

impl Ablage {
    pub fn neu(ordner: Option<PathBuf>, konfig: Option<PathBuf>) -> Self {
        Ablage { ordner: ordner.map(|o| o.join("ablage")), konfig, schluessel: Mutex::new(None), schreibvorgaenge: Mutex::new(0) }
    }

    fn schluessel(&self) -> Option<[u8; 32]> {
        let mut s = self.schluessel.lock().unwrap();
        if s.is_none() {
            *s = schluessel_laden(&self.konfig);
        }
        *s
    }

    fn kontoordner(&self, konto: &str) -> Option<PathBuf> {
        Some(self.ordner.as_ref()?.join(&hex(&Sha256::digest(konto.to_lowercase().as_bytes()))[..16]))
    }

    fn verschluesseln(&self, konto: &str, name: &str, klar: &[u8]) -> Option<Vec<u8>> {
        let k = XChaCha20Poly1305::new(&self.schluessel()?.into());
        let mut nonce = [0u8; 24];
        getrandom::getrandom(&mut nonce).ok()?;
        let mut aus = nonce.to_vec();
        let aad = zusatz(konto, name);
        aus.extend(k.encrypt(XNonce::from_slice(&nonce), Payload { msg: klar, aad: &aad }).ok()?);
        Some(aus)
    }

    /// Klartext und ob die Datei noch im alten Format (nur der Name als
    /// Zusatz) war.
    fn entschluesseln(&self, konto: &str, name: &str, roh: &[u8]) -> Option<(Vec<u8>, bool)> {
        if roh.len() < 24 {
            return None;
        }
        let k = XChaCha20Poly1305::new(&self.schluessel()?.into());
        let nonce = XNonce::from_slice(&roh[..24]);
        let aad = zusatz(konto, name);
        if let Ok(klar) = k.decrypt(nonce, Payload { msg: &roh[24..], aad: &aad }) {
            return Some((klar, false));
        }
        k.decrypt(nonce, Payload { msg: &roh[24..], aad: name.as_bytes() }).ok().map(|klar| (klar, true))
    }

    fn schreiben(&self, konto: &str, name: &str, wert: &impl Serialize) {
        let (Some(o), Ok(klar)) = (self.kontoordner(konto), serde_json::to_vec(wert)) else { return };
        let Some(inhalt) = self.verschluesseln(konto, name, &klar) else { return };
        if std::fs::create_dir_all(&o).is_err() {
            return;
        }
        // Erst in eine Nebendatei, dann umbenennen: Ein Absturz mitten im
        // Schreiben hinterlässt keine halbe Datei.
        let datei = o.join(name);
        let neu = o.join(format!("{name}.neu"));
        if crate::sitzung::schreibe_privat(&neu, &inhalt).is_ok() {
            let _ = std::fs::rename(&neu, &datei);
        }
    }

    fn lesen<T: Serialize + for<'a> Deserialize<'a>>(&self, konto: &str, name: &str) -> Option<T> {
        let roh = std::fs::read(self.kontoordner(konto)?.join(name)).ok()?;
        let (klar, alt) = self.entschluesseln(konto, name, &roh)?;
        let wert: T = serde_json::from_slice(&klar).ok()?;
        if alt {
            // Gleich ins neue Format, damit der alte Weg bald niemand mehr braucht.
            self.schreiben(konto, name, &wert);
        }
        Some(wert)
    }

    // ── Antworten des Cockpits ──────────────────────────────────

    /// Merkt sich eine erfolgreiche GET-Antwort.
    pub fn merken(&self, konto: &str, pfad: &str, daten: &Value) {
        let e = Eintrag { zeit: jetzt(), daten: daten.clone() };
        self.schreiben(konto, &antwortname(pfad), &e);
        let mut n = self.schreibvorgaenge.lock().unwrap();
        *n += 1;
        if *n % 50 == 1 {
            if let Some(o) = self.kontoordner(konto) {
                aufraeumen(&o, GRENZE);
            }
        }
    }

    /// Die zuletzt gemerkte Antwort und ihre Zeit.
    pub fn abrufen(&self, konto: &str, pfad: &str) -> Option<(Value, String)> {
        let e: Eintrag = self.lesen(konto, &antwortname(pfad))?;
        Some((e.daten, e.zeit))
    }

    // ── Postausgang ─────────────────────────────────────────────

    pub fn postausgang(&self, konto: &str) -> Vec<Value> {
        self.lesen(konto, "postausgang").unwrap_or_default()
    }

    pub fn postausgang_setzen(&self, konto: &str, liste: &[Value]) {
        self.schreiben(konto, "postausgang", &liste);
    }

    /// Abmelden: alles dieses Kontos weg, und der Schlüssel dazu. Ein neuer
    /// entsteht bei der nächsten Anmeldung.
    pub fn vergessen(&self) {
        if let Some(o) = &self.ordner {
            let _ = std::fs::remove_dir_all(o);
        }
        if let Ok(e) = keyring::Entry::new(DIENST, KONTO) {
            let _ = e.delete_credential();
        }
        if let Some(k) = &self.konfig {
            let _ = std::fs::remove_file(k.join("ablage.key"));
        }
        *self.schluessel.lock().unwrap() = None;
    }
}

/// Zusätzliche Daten der Verschlüsselung: Format, Konto (klein geschrieben,
/// wie beim Ordner) und Dateiname. Eine Datei aus dem Ordner eines anderen
/// Kontos lässt sich so nicht unterschieben.
fn zusatz(konto: &str, name: &str) -> Vec<u8> {
    format!("v2\n{}\n{name}", konto.to_lowercase()).into_bytes()
}

fn antwortname(pfad: &str) -> String {
    format!("a-{}", hex(&Sha256::digest(pfad.as_bytes())))
}

fn hex(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}

fn jetzt() -> String {
    let s = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    rfc3339(s)
}

/// Sekunden seit 1970 als `2026-12-11T18:44:26Z`, ohne eine Datumsbibliothek
/// nur dafür (Algorithmus von Howard Hinnant).
fn rfc3339(s: u64) -> String {
    let tage = (s / 86_400) as i64;
    let rest = s % 86_400;
    let z = tage + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}Z", rest / 3600, rest / 60 % 60, rest % 60)
}

/// Die ältesten Antworten löschen, bis der Ordner unter der Grenze liegt.
/// Der Postausgang bleibt — er ist keine Kopie, sondern das Original.
fn aufraeumen(ordner: &Path, grenze: u64) {
    let Ok(liste) = std::fs::read_dir(ordner) else { return };
    let mut dateien: Vec<(std::time::SystemTime, u64, PathBuf)> = liste
        .flatten()
        .filter(|e| e.file_name().to_string_lossy().starts_with("a-"))
        .filter_map(|e| {
            let m = e.metadata().ok()?;
            Some((m.modified().ok()?, m.len(), e.path()))
        })
        .collect();
    let mut summe: u64 = dateien.iter().map(|d| d.1).sum();
    dateien.sort_by_key(|d| d.0);
    for (_, groesse, pfad) in dateien {
        if summe <= grenze {
            break;
        }
        if std::fs::remove_file(pfad).is_ok() {
            summe -= groesse;
        }
    }
}

fn schluessel_laden(konfig: &Option<PathBuf>) -> Option<[u8; 32]> {
    let b64 = base64::engine::general_purpose::STANDARD;
    let eintrag = keyring::Entry::new(DIENST, KONTO).ok();
    let datei = konfig.as_ref().map(|k| k.join("ablage.key"));
    let gelesen = eintrag
        .as_ref()
        .and_then(|e| e.get_password().ok())
        .or_else(|| datei.as_ref().and_then(|d| std::fs::read_to_string(d).ok()));
    if let Some(k) = gelesen.and_then(|t| b64.decode(t.trim()).ok()).and_then(|v| <[u8; 32]>::try_from(v).ok()) {
        return Some(k);
    }
    // Noch keiner da: neu würfeln. Ältere Dateien sind damit unlesbar und
    // fallen beim Aufräumen heraus.
    let mut k = [0u8; 32];
    getrandom::getrandom(&mut k).ok()?;
    let text = b64.encode(k);
    if eintrag.map(|e| e.set_password(&text).is_ok()).unwrap_or(false) {
        return Some(k);
    }
    let d = datei?;
    std::fs::create_dir_all(d.parent()?).ok()?;
    crate::sitzung::schreibe_privat(&d, text.as_bytes()).ok()?;
    Some(k)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ablage(name: &str) -> Ablage {
        let o = std::env::temp_dir().join(format!("babsy-ablage-test-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&o);
        let a = Ablage::neu(Some(o.clone()), Some(o));
        // Fester Schlüssel statt Schlüsselbund: Die Tests laufen auch ohne.
        *a.schluessel.lock().unwrap() = Some([7u8; 32]);
        a
    }

    #[test]
    fn merkt_und_liest_verschluesselt() {
        let a = ablage("merken");
        let wert = serde_json::json!({"betreff": "Geheimes Protokoll"});
        a.merken("max@babsy.ch", "/api/mailbox-client/messages/1", &wert);
        let (zurueck, zeit) = a.abrufen("MAX@babsy.ch", "/api/mailbox-client/messages/1").unwrap();
        assert_eq!(zurueck, wert);
        assert!(zeit.ends_with('Z'));
        // Auf der Platte steht der Betreff nicht im Klartext.
        let o = a.kontoordner("max@babsy.ch").unwrap();
        for d in std::fs::read_dir(o).unwrap().flatten() {
            let roh = std::fs::read(d.path()).unwrap();
            assert!(!String::from_utf8_lossy(&roh).contains("Geheimes"));
        }
        assert!(a.abrufen("andere@babsy.ch", "/api/mailbox-client/messages/1").is_none());
    }

    #[test]
    fn vertauschte_datei_faellt_auf() {
        let a = ablage("tausch");
        a.merken("max@babsy.ch", "/eins", &serde_json::json!(1));
        a.merken("max@babsy.ch", "/zwei", &serde_json::json!(2));
        let o = a.kontoordner("max@babsy.ch").unwrap();
        std::fs::copy(o.join(antwortname("/eins")), o.join(antwortname("/zwei"))).unwrap();
        assert!(a.abrufen("max@babsy.ch", "/zwei").is_none());
    }

    #[test]
    fn datei_eines_anderen_kontos_faellt_auf() {
        let a = ablage("konten");
        a.merken("max@babsy.ch", "/eins", &serde_json::json!("max"));
        a.merken("eva@babsy.ch", "/eins", &serde_json::json!("eva"));
        let (max, eva) = (a.kontoordner("max@babsy.ch").unwrap(), a.kontoordner("eva@babsy.ch").unwrap());
        std::fs::copy(eva.join(antwortname("/eins")), max.join(antwortname("/eins"))).unwrap();
        assert!(a.abrufen("max@babsy.ch", "/eins").is_none());
        assert_eq!(a.abrufen("eva@babsy.ch", "/eins").unwrap().0, serde_json::json!("eva"));
    }

    #[test]
    fn altes_format_bleibt_lesbar_und_wird_umgeschrieben() {
        let a = ablage("altformat");
        let o = a.kontoordner("max@babsy.ch").unwrap();
        std::fs::create_dir_all(&o).unwrap();
        // So schrieb 0.6.0: nur der Dateiname als Zusatz.
        let name = "postausgang";
        let k = XChaCha20Poly1305::new(&[7u8; 32].into());
        let nonce = [1u8; 24];
        let klar = serde_json::to_vec(&vec![serde_json::json!({"id": "x"})]).unwrap();
        let mut roh = nonce.to_vec();
        roh.extend(k.encrypt(XNonce::from_slice(&nonce), Payload { msg: &klar, aad: name.as_bytes() }).unwrap());
        std::fs::write(o.join(name), &roh).unwrap();

        assert_eq!(a.postausgang("max@babsy.ch").len(), 1);
        let neu = std::fs::read(o.join(name)).unwrap();
        assert_ne!(neu, roh);
        assert!(a.entschluesseln("max@babsy.ch", name, &neu).is_some_and(|(_, alt)| !alt));
        assert_eq!(a.postausgang("max@babsy.ch").len(), 1);
    }

    #[test]
    fn postausgang_und_vergessen() {
        let a = ablage("postausgang");
        assert!(a.postausgang("max@babsy.ch").is_empty());
        a.postausgang_setzen("max@babsy.ch", &[serde_json::json!({"id": "x"})]);
        assert_eq!(a.postausgang("max@babsy.ch").len(), 1);
        a.ordner.as_ref().map(|o| std::fs::remove_dir_all(o).unwrap());
        assert!(a.postausgang("max@babsy.ch").is_empty());
    }

    #[test]
    fn raeumt_aelteste_zuerst_auf() {
        let o = std::env::temp_dir().join(format!("babsy-aufraeumen-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&o);
        std::fs::create_dir_all(&o).unwrap();
        for (i, n) in ["a-alt", "a-mitte", "a-neu"].iter().enumerate() {
            std::fs::write(o.join(n), vec![0u8; 100]).unwrap();
            let t = std::time::SystemTime::UNIX_EPOCH + std::time::Duration::from_secs(1_000_000 + i as u64 * 100);
            std::fs::File::options().write(true).open(o.join(n)).unwrap().set_modified(t).unwrap();
        }
        std::fs::write(o.join("postausgang"), vec![0u8; 500]).unwrap();
        aufraeumen(&o, 150);
        assert!(!o.join("a-alt").exists());
        assert!(!o.join("a-mitte").exists());
        assert!(o.join("a-neu").exists());
        assert!(o.join("postausgang").exists());
    }

    #[test]
    fn zeit_als_text() {
        assert_eq!(rfc3339(0), "1970-01-01T00:00:00Z");
        assert_eq!(rfc3339(1_796_928_266), "2026-12-10T18:44:26Z");
    }
}
