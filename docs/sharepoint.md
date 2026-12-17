# Babsy Mail in SharePoint

Nach jedem Release legt GitHub Actions die neueste Fassung in eine
SharePoint-Bibliothek: die Installer unter festem Namen und die Anleitung
`Babsy Mail installieren.docx` im Babsy-CI, mit Versionen und Links
(`.github/workflows/sharepoint.yml`, `scripts/sharepoint.mjs`,
Text in `scripts/anleitung.mjs`). Vorhandene Dateien werden ersetzt, die
Links bleiben also gleich.

Ohne die Einrichtung unten wird der Schritt übersprungen.

## Einmal einrichten

Die Anmeldung braucht **kein Secret**: GitHub weist sich mit einem
OIDC-Token aus, das Entra nur für Läufe in der Umgebung `sharepoint`
dieses Repos annimmt. Die App darf nur auf die eine Website schreiben.

### 1. Ordner in SharePoint

1. Auf der gewünschten Website (z. B. Intranet) in **Dokumente** einen
   Ordner **Babsy Mail** anlegen. Leserecht für alle Mitarbeitenden.
2. Optional: In der Bibliothek eine Spalte **Version** anlegen
   (*Spalte hinzufügen* → *Einzelne Textzeile*, Name genau `Version`).
   Dann zeigt die Bibliothek die Version jeder Datei.

### 2. Entra-App

Im Entra Admin Center → *App-Registrierungen* → *Neue Registrierung*:

1. Name **Babsy Mail Verteilung**, *Nur Konten in diesem
   Organisationsverzeichnis*, ohne Umleitungs-URI.
2. *API-Berechtigungen* → *Berechtigung hinzufügen* → *Microsoft Graph* →
   *Anwendungsberechtigungen* → **Sites.Selected** → *Administratorzustimmung
   erteilen*.
3. *Zertifikate & Geheimnisse* → *Verbundanmeldeinformationen* →
   *Anmeldeinformationen hinzufügen* → Szenario *GitHub Actions*:
   Organisation `BabsyIT`, Repository `babsy-mail-client`, Entitätstyp
   **Umgebung**, Name `sharepoint`. (Kein geheimer Clientschlüssel!)
4. Die **Anwendungs-ID (Client-ID)** notieren.

### 3. Der App die eine Website freigeben

*Sites.Selected* allein erlaubt noch nichts. Als Administrator im
[Graph Explorer](https://developer.microsoft.com/graph/graph-explorer)
angemeldet (braucht einmal die Zustimmung zu *Sites.FullControl.All*):

1. `GET https://graph.microsoft.com/v1.0/sites/babsy.sharepoint.com:/sites/<Website>`
   → das `id` aus der Antwort kopieren.
2. `POST https://graph.microsoft.com/v1.0/sites/<id>/permissions` mit

   ```json
   {
     "roles": ["write"],
     "grantedToIdentities": [
       { "application": { "id": "<Client-ID>", "displayName": "Babsy Mail Verteilung" } }
     ]
   }
   ```

### 4. GitHub

```bash
# Umgebung, die nur von main aus läuft
gh api -X PUT repos/BabsyIT/babsy-mail-client/environments/sharepoint \
  -F 'deployment_branch_policy[protected_branches]=false' \
  -F 'deployment_branch_policy[custom_branch_policies]=true'
gh api -X POST repos/BabsyIT/babsy-mail-client/environments/sharepoint/deployment-branch-policies \
  -f name=main -f type=branch

# Keine Secrets, nur Variablen (Client-ID und Website sind nicht geheim)
gh variable set SHAREPOINT_CLIENT_ID --repo BabsyIT/babsy-mail-client --body '<Client-ID>'
gh variable set SHAREPOINT_SITE      --repo BabsyIT/babsy-mail-client --body 'babsy.sharepoint.com:/sites/<Website>'
gh variable set SHAREPOINT_ORDNER    --repo BabsyIT/babsy-mail-client --body 'Babsy Mail'
# nur wenn nicht die Standardbibliothek «Dokumente»:
# gh variable set SHAREPOINT_BIBLIOTHEK --repo BabsyIT/babsy-mail-client --body '<Name der Bibliothek>'
```

Danach einmal von Hand füllen: *Actions* → *SharePoint abgleichen* →
*Run workflow* (Zweig `main`).

## Einstiegsseite mit Babsy-Farben

SharePoint-Seiten erlauben kein eigenes CSS. Die Farben aus
`BabsyIT/design/css/babsy.css` kommen deshalb als **Design** der Website.
Hauptfarbe ist Mint-600 `#00808b` statt Mint `#009fad`, weil SharePoint
weisse Schrift auf die Hauptfarbe setzt und Mint dafür zu hell ist (gleiche
Regel wie im Programm).

Einmal als SharePoint-Administrator in PowerShell
(Modul `Microsoft.Online.SharePoint.PowerShell`):

```powershell
Connect-SPOService -Url https://babsy-admin.sharepoint.com
$babsy = @{
  "themeDarker"="#004047"; "themeDark"="#006069"; "themeDarkAlt"="#00737d";
  "themePrimary"="#00808b"; "themeSecondary"="#009fad"; "themeTertiary"="#33b5c0";
  "themeLight"="#99dde1"; "themeLighter"="#cceef0"; "themeLighterAlt"="#e6f6f7";
  "accent"="#a71a80";
  "black"="#000000"; "neutralDark"="#141818"; "neutralPrimary"="#1f2323";
  "neutralPrimaryAlt"="#3d3d3d"; "neutralSecondary"="#565656"; "neutralSecondaryAlt"="#706f6f";
  "neutralTertiary"="#909090"; "neutralTertiaryAlt"="#bcbcbc"; "neutralQuaternary"="#d5d5d5";
  "neutralQuaternaryAlt"="#e1e1e1"; "neutralLight"="#e9e9e9"; "neutralLighter"="#f4f4f4";
  "neutralLighterAlt"="#f8f8f8"; "white"="#ffffff";
  "primaryText"="#1f2323"; "primaryBackground"="#ffffff"; "bodyText"="#1f2323"; "bodyBackground"="#ffffff";
  "disabledText"="#bcbcbc"; "disabledBackground"="#f4f4f4"
}
Add-SPOTheme -Identity "Babsy" -Palette $babsy -IsInverted $false
```

Dann auf der Website: Zahnrad → *Aussehen ändern* → *Design* → **Babsy**.

Seite anlegen (*Neu* → *Seite*), Titel **Babsy Mail**, Text zum Beispiel:

> **Babsy Mail – unser Mailprogramm für Computer und Android**
>
> Die Installationsdateien und die Anleitung liegen im Ordner
> *Babsy Mail* und sind immer auf dem neuesten Stand. Bitte zuerst die
> Anleitung lesen: Windows, Mac und Android warnen beim ersten Öffnen,
> weil Babsy Mail nicht aus einem App-Store kommt. Das ist erwartet.

Darunter zwei Webparts: **Schnelllinks** auf *Babsy Mail installieren.docx*
und **Dokumentbibliothek** mit dem Ordner *Babsy Mail* (zeigt Datei,
Version und Datum). Beides passt sich bei jedem Release selbst an.
