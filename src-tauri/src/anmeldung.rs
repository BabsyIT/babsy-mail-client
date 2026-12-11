//! Anmeldung bei Microsoft Entra und Tausch gegen eine Cockpit-Sitzung.
//!
//! Derselbe Weg wie die Cockpit-App: Autorisierungscode mit PKCE, das
//! Graph-Zugriffstoken geht an `POST /api/mobile/auth`, zurück kommt ein
//! Sitzungstoken für das Cockpit. Das Entra-Token selbst wird danach nicht
//! mehr gebraucht und nirgends gespeichert.
//!
//! Zwei Wege, auf allen Systemen:
//!
//! - **Eigenes Fenster** (Standard): Die Rückleitung auf `…/nativeclient`
//!   fangen wir ab, bevor sie geladen wird. Unter Windows spricht WebView2
//!   WebAuthn über Windows Hello, also mit Passkey und Sicherheitsschlüssel.
//!   Unter macOS und Linux nicht (WebKitGTK kennt WebAuthn nicht, WKWebView
//!   erlaubt es nur Browsern mit besonderer Berechtigung); dort geht im
//!   Fenster Passwort mit Authenticator-App.
//! - **Im Browser**: für Passkeys unter macOS und Linux. Die Rückleitung geht
//!   an einen kurzlebigen Empfänger auf `localhost`.
//!
//! Bis Dezember 2026 war unter macOS und Linux nur der Browser vorgesehen.
//! Bei der ersten echten Anmeldung lehnte Entra die Rückleitung
//! `http://localhost:<port>` aber mit AADSTS50011 ab, obwohl `http://localhost`
//! unter «Mobile- und Desktopanwendungen» registriert war. Die feste
//! `nativeclient`-Adresse hat dieses Problem nicht; darum ist das Fenster
//! jetzt überall der Standard.

use crate::sitzung::{self, Server, Sitzung, SitzungInfo};
use crate::Zustand;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Manager, State};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::sync::oneshot;

/// Mandant und App-Registrierung des Cockpits — dieselben wie in der App.
const MANDANT: &str = "81b6f446-f5a3-4811-98ea-1ab01e6adcfa";
const CLIENT_ID: &str = "ac8b87ab-6e42-48b8-b1d0-3109a6443151";
/// `User.Read` genügt: Das Cockpit prüft das Token mit `GET /me`. Die
/// Postfächer liest es mit seinem eigenen, serverseitig gespeicherten Token.
const BEREICHE: &str = "openid email profile offline_access User.Read";
const NATIVECLIENT: &str = "https://login.microsoftonline.com/common/oauth2/nativeclient";
/// Wer nach zehn Minuten nicht angemeldet ist, hat den Dialog vergessen.
const FRIST: Duration = Duration::from_secs(600);

pub type Rueckmeldung = Result<HashMap<String, String>, String>;
pub type Wartend = Arc<Mutex<Option<oneshot::Sender<Rueckmeldung>>>>;

#[derive(Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Weg {
    /// Eigenes Fenster mit Rückleitung auf `nativeclient`.
    Fenster,
    Browser,
}

pub fn zufall(bytes: usize) -> String {
    let mut b = vec![0u8; bytes];
    getrandom::getrandom(&mut b).expect("Zufallsquelle des Systems fehlt");
    URL_SAFE_NO_PAD.encode(b)
}

fn pruefwert(verifier: &str) -> String {
    URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()))
}

fn autorisierung(rueckleitung: &str, challenge: &str, state: &str) -> url::Url {
    let mut u = url::Url::parse(&format!(
        "https://login.microsoftonline.com/{MANDANT}/oauth2/v2.0/authorize"
    ))
    .expect("feste Adresse");
    u.query_pairs_mut()
        .append_pair("client_id", CLIENT_ID)
        .append_pair("response_type", "code")
        .append_pair("redirect_uri", rueckleitung)
        .append_pair("response_mode", "query")
        .append_pair("scope", BEREICHE)
        .append_pair("code_challenge", challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("state", state)
        // Wer mehrere Konten im Browser hat, soll wählen können statt still
        // im falschen zu landen.
        .append_pair("prompt", "select_account");
    u
}

fn melde(wartend: &Wartend, r: Rueckmeldung) {
    if let Some(tx) = wartend.lock().unwrap().take() {
        let _ = tx.send(r);
    }
}

#[tauri::command]
pub async fn anmelden(
    app: AppHandle,
    zustand: State<'_, Zustand>,
    server: Server,
    weg: Weg,
) -> Result<SitzungInfo, String> {
    let verifier = zufall(48);
    let state = zufall(24);
    let (tx, rx) = oneshot::channel::<Rueckmeldung>();
    // Ein früherer, nicht beendeter Versuch wird hier ersetzt; sein Empfänger
    // erfährt davon und gibt auf.
    melde(&zustand.anmeldung, Err("abgebrochen".into()));
    *zustand.anmeldung.lock().unwrap() = Some(tx);

    let rueckleitung = starte(&app, &zustand.anmeldung, weg, &pruefwert(&verifier), &state).await?;

    let antwort = match tokio::time::timeout(FRIST, rx).await {
        Err(_) => {
            schliesse_fenster(&app);
            return Err("Die Anmeldung hat zu lange gedauert. Bitte noch einmal.".into());
        }
        // Abgebrochen oder durch einen neuen Versuch ersetzt: Das Fenster
        // nicht anfassen — es kann schon das des neuen Versuchs sein.
        Ok(Err(_)) => return Err("abgebrochen".into()),
        Ok(Ok(r)) => {
            schliesse_fenster(&app);
            if let Some(f) = app.get_webview_window("main") {
                let _ = f.set_focus();
            }
            r?
        }
    };

    if let Some(fehler) = antwort.get("error") {
        let text = antwort.get("error_description").unwrap_or(fehler);
        // Entra hängt Kennungen und Zeitstempel an; die erste Zeile reicht.
        return Err(text.lines().next().unwrap_or(text).to_string());
    }
    if antwort.get("state") != Some(&state) {
        return Err("Die Antwort der Anmeldung passt nicht zu dieser Anfrage.".into());
    }
    let code = antwort.get("code").ok_or("Die Anmeldung lieferte keinen Code.")?;

    let entra = entra_token(&zustand.http, code, &rueckleitung, &verifier).await?;
    let s = cockpit_sitzung(&zustand.http, server, &entra).await?;
    sitzung::speichern(&zustand.ordner, &s)?;
    let info = SitzungInfo::from(&s);
    *zustand.sitzung.lock().unwrap() = Some(s);
    Ok(info)
}

#[tauri::command]
pub fn anmeldung_abbrechen(app: AppHandle, zustand: State<'_, Zustand>) {
    melde(&zustand.anmeldung, Err("abgebrochen".into()));
    schliesse_fenster(&app);
}

fn schliesse_fenster(app: &AppHandle) {
    if let Some(f) = app.get_webview_window("anmeldung") {
        let _ = f.destroy();
    }
}

/// Öffnet die Anmeldeseite und gibt die Rückleitungsadresse zurück, die
/// beim Codetausch noch einmal genannt werden muss.
async fn starte(
    app: &AppHandle,
    wartend: &Wartend,
    weg: Weg,
    challenge: &str,
    state: &str,
) -> Result<String, String> {
    if weg == Weg::Fenster {
        return im_fenster(app, wartend, challenge, state);
    }
    im_browser(app, wartend, challenge, state).await
}

fn im_fenster(app: &AppHandle, wartend: &Wartend, challenge: &str, state: &str) -> Result<String, String> {
    use tauri::{WebviewUrl, WebviewWindowBuilder, WindowEvent};
    schliesse_fenster(app);
    let ziel = url::Url::parse(NATIVECLIENT).expect("feste Adresse");
    let bei_rueckkehr = wartend.clone();
    let bei_schliessen = wartend.clone();

    let mut bauer = WebviewWindowBuilder::new(
        app,
        "anmeldung",
        WebviewUrl::External(autorisierung(NATIVECLIENT, challenge, state)),
    )
    .title("Anmelden – Babsy Mail")
    .inner_size(480.0, 680.0)
    .resizable(true)
    .center()
    .on_navigation(move |u| {
        // Die Rückleitung nie laden: Sie trägt den Code, und die Seite
        // dahinter ist leer. Abfangen, auswerten, Fenster zu.
        if u.host_str() == ziel.host_str() && u.path() == ziel.path() {
            let werte = u.query_pairs().into_owned().collect();
            melde(&bei_rueckkehr, Ok(werte));
            return false;
        }
        true
    });
    if let Some(haupt) = app.get_webview_window("main") {
        bauer = bauer.parent(&haupt).map_err(|e| e.to_string())?;
    }
    let fenster = bauer.build().map_err(|e| e.to_string())?;
    fenster.on_window_event(move |e| {
        if let WindowEvent::Destroyed = e {
            melde(&bei_schliessen, Err("abgebrochen".into()));
        }
    });
    Ok(NATIVECLIENT.to_string())
}

/// Browser mit Rückleitung auf `http://localhost:<port>`. Entra lässt bei
/// `localhost` jeden Port zu, darum genügt eine einzige registrierte Adresse.
async fn im_browser(app: &AppHandle, wartend: &Wartend, challenge: &str, state: &str) -> Result<String, String> {
    use tauri_plugin_opener::OpenerExt;
    let v4 = TcpListener::bind("127.0.0.1:0").await.map_err(|e| e.to_string())?;
    let port = v4.local_addr().map_err(|e| e.to_string())?.port();
    // «localhost» kann im Browser zuerst auf ::1 zeigen. Wenn derselbe Port
    // dort frei ist, hören wir auch da.
    let v6 = TcpListener::bind(("::1", port)).await.ok();
    let rueckleitung = format!("http://localhost:{port}");

    let w = wartend.clone();
    tauri::async_runtime::spawn(tokio::time::timeout(FRIST, async move {
        loop {
            let verbindung = match &v6 {
                Some(v6) => tokio::select! { a = v4.accept() => a, a = v6.accept() => a },
                None => v4.accept().await,
            };
            let Ok((mut strom, _)) = verbindung else { break };
            if w.lock().unwrap().is_none() {
                break; // abgebrochen oder ersetzt
            }
            if let Some(werte) = lies_rueckleitung(&mut strom).await {
                melde(&w, Ok(werte));
                break;
            }
        }
    }));

    app.opener()
        .open_url(autorisierung(&rueckleitung, challenge, state).as_str(), None::<&str>)
        .map_err(|e| format!("Der Browser liess sich nicht öffnen: {e}"))?;
    Ok(rueckleitung)
}

/// Liest eine HTTP-Anfrage, gibt bei `/?code=…` bzw. `/?error=…` die Werte
/// zurück und antwortet mit einer kurzen Seite. Alles andere (etwa
/// `/favicon.ico`) bekommt 404 und wird übergangen.
async fn lies_rueckleitung(strom: &mut tokio::net::TcpStream) -> Option<HashMap<String, String>> {
    let mut puffer = Vec::with_capacity(2048);
    let mut stueck = [0u8; 1024];
    while !puffer.windows(4).any(|w| w == b"\r\n\r\n") && puffer.len() < 16 * 1024 {
        let n = tokio::time::timeout(Duration::from_secs(5), strom.read(&mut stueck)).await.ok()?.ok()?;
        if n == 0 {
            break;
        }
        puffer.extend_from_slice(&stueck[..n]);
    }
    let kopf = String::from_utf8_lossy(&puffer);
    let pfad = kopf.lines().next()?.split_whitespace().nth(1)?;
    let u = url::Url::parse(&format!("http://localhost{pfad}")).ok()?;
    let werte: HashMap<String, String> = u.query_pairs().into_owned().collect();
    let treffer = u.path() == "/" && (werte.contains_key("code") || werte.contains_key("error"));

    let (status, text) = if !treffer {
        ("404 Not Found", String::new())
    } else if werte.contains_key("error") {
        ("200 OK", seite("Anmeldung nicht erfolgreich", "Zurück zu Babsy Mail — dort steht, was fehlte."))
    } else {
        ("200 OK", seite("Angemeldet", "Sie können dieses Fenster schliessen und zu Babsy Mail zurückkehren."))
    };
    let antwort = format!(
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n{text}",
        text.len()
    );
    let _ = strom.write_all(antwort.as_bytes()).await;
    let _ = strom.shutdown().await;
    treffer.then_some(werte)
}

fn seite(titel: &str, text: &str) -> String {
    format!(
        "<!doctype html><html lang=\"de-CH\"><meta charset=\"utf-8\"><title>{titel} – Babsy Mail</title>\
<body style=\"font:16px Calibri,Carlito,sans-serif;display:grid;place-items:center;height:90vh;margin:0;color:#1f2323\">\
<div style=\"text-align:center\"><div style=\"width:48px;height:48px;border-radius:12px;background:#009fad;margin:0 auto 16px\"></div>\
<h1 style=\"font-weight:600;font-size:22px;margin:0 0 8px\">{titel}</h1><p style=\"margin:0;color:#555\">{text}</p></div></body></html>"
    )
}

#[derive(Deserialize)]
struct EntraAntwort {
    access_token: Option<String>,
    error_description: Option<String>,
}

async fn entra_token(http: &reqwest::Client, code: &str, rueckleitung: &str, verifier: &str) -> Result<String, String> {
    let antwort: EntraAntwort = http
        .post(format!("https://login.microsoftonline.com/{MANDANT}/oauth2/v2.0/token"))
        .form(&[
            ("client_id", CLIENT_ID),
            ("grant_type", "authorization_code"),
            ("code", code),
            ("redirect_uri", rueckleitung),
            ("code_verifier", verifier),
            ("scope", BEREICHE),
        ])
        .send()
        .await
        .map_err(|e| format!("Microsoft ist nicht erreichbar: {e}"))?
        .json()
        .await
        .map_err(|e| e.to_string())?;
    antwort.access_token.ok_or_else(|| {
        let t = antwort.error_description.unwrap_or_else(|| "Kein Zugriffstoken erhalten.".into());
        t.lines().next().unwrap_or_default().to_string()
    })
}

#[derive(Deserialize)]
struct CockpitAntwort {
    session_token: Option<String>,
    email: Option<String>,
    error: Option<String>,
}

async fn cockpit_sitzung(http: &reqwest::Client, server: Server, entra: &str) -> Result<Sitzung, String> {
    let r = http
        .post(format!("{}/api/mobile/auth", server.basis()))
        .json(&serde_json::json!({ "azure_access_token": entra }))
        .send()
        .await
        .map_err(|e| format!("Das Cockpit ist nicht erreichbar: {e}"))?;
    let status = r.status();
    let a: CockpitAntwort = r.json().await.unwrap_or(CockpitAntwort { session_token: None, email: None, error: None });
    if status == reqwest::StatusCode::FORBIDDEN {
        // Das Cockpit braucht das Token, das es bei der ersten Anmeldung im
        // Browser bekommt — erst damit kann es Postfächer lesen.
        return Err("Bitte melden Sie sich zuerst einmal im Cockpit im Browser an, dann hier noch einmal.".into());
    }
    match (a.session_token, a.email) {
        (Some(token), Some(email)) => Ok(Sitzung { server, token, email }),
        _ => Err(a.error.unwrap_or_else(|| format!("Das Cockpit lehnte die Anmeldung ab ({status})."))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pruefwert_nach_rfc7636() {
        // Beispiel aus RFC 7636, Anhang B
        assert_eq!(
            pruefwert("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
            "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
        );
    }

    #[test]
    fn autorisierung_traegt_pkce_und_rueckleitung() {
        let u = autorisierung("http://localhost:5000", "abc", "zustand");
        let w: HashMap<_, _> = u.query_pairs().into_owned().collect();
        assert_eq!(w["redirect_uri"], "http://localhost:5000");
        assert_eq!(w["code_challenge_method"], "S256");
        assert_eq!(w["state"], "zustand");
        assert!(w["scope"].contains("offline_access"));
    }
}
