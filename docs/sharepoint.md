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

**Unsere Werte** (alles nicht geheim):

| Was | Wert |
|---|---|
| Mandant (Tenant) | `babsyadmin` – SharePoint unter `babsyadmin.sharepoint.com` |
| Mandanten-ID | `81b6f446-f5a3-4811-98ea-1ab01e6adcfa` (fest in `.github/workflows/sharepoint.yml`) |
| Website | **Crew** – <https://babsyadmin.sharepoint.com/sites/Crew> |
| Bibliothek | *Dokumente* (Standard, keine Variable nötig) |
| Ordner | `Babsy Mail` |
| Entra-App | *Babsy Mail Verteilung* – Client-ID nach Schritt 2 hier eintragen |

**Rollen:** Schritt 1 Besitzer der Website Crew; Schritt 2 und 3
**Globaler Administrator** (oder *Administrator für privilegierte Rollen*
für die Zustimmung und *SharePoint-Administrator* für Schritt 3);
Schritt 4 Admin im GitHub-Repo.

### 1. Ordner in SharePoint

1. <https://babsyadmin.sharepoint.com/sites/Crew> öffnen → links
   **Dokumente** → *Neu* → *Ordner* → **Babsy Mail**.
   Die Mitglieder der Website Crew können ihn damit lesen; eigene
   Berechtigungen braucht der Ordner nicht.
2. Optional: In *Dokumente* eine Spalte **Version** anlegen
   (*+ Spalte hinzufügen* → *Einzelne Textzeile*, Name genau `Version`).
   Dann zeigt die Bibliothek die Version jeder Datei. Ohne die Spalte
   läuft alles trotzdem; die Versionen stehen dann nur in der Anleitung.

### 2. Entra-App

<https://entra.microsoft.com> → *Identität* → *Anwendungen* →
*App-Registrierungen* → *Neue Registrierung*:

1. Name **Babsy Mail Verteilung**, Kontotyp *Nur Konten in diesem
   Organisationsverzeichnis (nur babsyadmin – einzelner Mandant)*,
   Umleitungs-URI leer lassen → *Registrieren*.
2. Auf der *Übersicht* der App prüfen: **Verzeichnis-ID (Mandant)** muss
   `81b6f446-f5a3-4811-98ea-1ab01e6adcfa` sein. Sonst die Zeile
   `AZURE_TENANT_ID` im Workflow anpassen.
   Die **Anwendungs-ID (Client)** notieren – das ist die Client-ID.
3. *API-Berechtigungen* → *Berechtigung hinzufügen* → *Microsoft Graph* →
   **Anwendungsberechtigungen** (nicht *Delegiert*) → **Sites.Selected**
   suchen und anhaken → *Berechtigungen hinzufügen*. Danach
   **Administratorzustimmung für babsyadmin erteilen**; der Status muss
   grün *Gewährt* zeigen. Die vorgegebene delegierte Berechtigung
   *User.Read* darf bleiben oder entfernt werden.
4. *Zertifikate & Geheimnisse* → Reiter **Verbundanmeldeinformationen** →
   *Anmeldeinformationen hinzufügen* → Szenario
   **GitHub Actions stellt Azure-Ressourcen bereit**:

   | Feld | Eintrag |
   |---|---|
   | Organisation | `BabsyIT` |
   | Repository | `babsy-mail-client` |
   | Entitätstyp | **Umgebung** |
   | Name der GitHub-Umgebung | `sharepoint` |
   | Name | `github-sharepoint` (frei wählbar) |

   Das Repo verwendet **unveränderliche Subjekte** mit numerischen IDs
   (`use_immutable_subject`). Fragt Entra danach:

   | Feld | Eintrag |
   |---|---|
   | Organisations-ID | `187054951` |
   | Repository-ID | `1492486062` |

   Entra muss daraus diese Werte zeigen (sonst unter *Antragstellerbezeichner
   bearbeiten* von Hand eintragen):

   - *Aussteller* `https://token.actions.githubusercontent.com`
   - *Antragstellerbezeichner*
     `repo:BabsyIT@187054951/babsy-mail-client@1492486062:environment:sharepoint`
   - *Zielgruppe* `api://AzureADTokenExchange`

   Gross-/Kleinschreibung zählt. Prüfen lässt sich das Präfix mit
   `gh api repos/BabsyIT/babsy-mail-client/actions/oidc/customization/sub`
   (`sub_claim_prefix`). **Keinen** geheimen Clientschlüssel anlegen.

### 3. Der App die Website Crew freigeben

*Sites.Selected* allein erlaubt noch nichts; die App braucht ein
Schreibrecht auf genau diese Website.

1. <https://developer.microsoft.com/graph/graph-explorer> öffnen, oben
   rechts als Administrator von babsyadmin anmelden.
2. Reiter **Modify permissions** (Berechtigungen ändern) →
   **Sites.FullControl.All** → *Consent*. Das gilt nur für den Graph
   Explorer in deiner Sitzung, nicht für die Babsy-Mail-App.
3. Website-ID holen – Methode **GET**, Adresse:

   ```
   https://graph.microsoft.com/v1.0/sites/babsyadmin.sharepoint.com:/sites/Crew
   ```

   *Run query* → in der Antwort den Wert von `"id"` kopieren (Form
   `babsyadmin.sharepoint.com,<GUID>,<GUID>`, alles zusammen).
4. Methode **POST**, Adresse
   `https://graph.microsoft.com/v1.0/sites/<id aus 3>/permissions`,
   unter *Request body*:

   ```json
   {
     "roles": ["write"],
     "grantedToIdentities": [
       { "application": { "id": "<Client-ID>", "displayName": "Babsy Mail Verteilung" } }
     ]
   }
   ```

   *Run query* → Antwort **201 Created**.
5. Kontrolle: **GET** auf dieselbe Adresse `…/permissions` listet die App
   mit `"roles": ["write"]`.

### 4. GitHub

Das kann auch Claude erledigen, sobald die Client-ID bekannt ist.

```bash
# Umgebung, die nur von main aus läuft
gh api -X PUT repos/BabsyIT/babsy-mail-client/environments/sharepoint \
  -F 'deployment_branch_policy[protected_branches]=false' \
  -F 'deployment_branch_policy[custom_branch_policies]=true'
gh api -X POST repos/BabsyIT/babsy-mail-client/environments/sharepoint/deployment-branch-policies \
  -f name=main -f type=branch

# Keine Secrets, nur Variablen (Client-ID und Website sind nicht geheim)
gh variable set SHAREPOINT_CLIENT_ID --repo BabsyIT/babsy-mail-client --body '<Client-ID>'
gh variable set SHAREPOINT_SITE      --repo BabsyIT/babsy-mail-client --body 'babsyadmin.sharepoint.com:/sites/Crew'
gh variable set SHAREPOINT_ORDNER    --repo BabsyIT/babsy-mail-client --body 'Babsy Mail'
```

`SHAREPOINT_SITE` erst setzen, wenn Schritt 2 und 3 erledigt sind: Sobald
die Variable da ist, versucht jedes Release hochzuladen.

Danach einmal von Hand füllen: *Actions* → *SharePoint abgleichen* →
*Run workflow* (Zweig `main`).

### Fehler beim ersten Lauf

| Meldung im Lauf | Ursache | Abhilfe |
|---|---|---|
| `Entra: invalid_client … AADSTS700213` / `AADSTS70021` | Verbundanmeldeinformation passt nicht | Schritt 2.4: Antragstellerbezeichner mit den numerischen IDs, Entitätstyp *Umgebung*, Name `sharepoint` |
| `Entra: unauthorized_client … AADSTS700016` | Client-ID falsch oder andere Mandanten-ID | Variable `SHAREPOINT_CLIENT_ID`, Schritt 2.2 |
| `Graph GET /sites/…: 403` | Website nicht freigegeben oder Zustimmung fehlt | Schritt 2.3 (grün *Gewährt*?) und Schritt 3 |
| `Graph GET /sites/…: 404` | Website-Adresse falsch | `SHAREPOINT_SITE` = `babsyadmin.sharepoint.com:/sites/Crew` |
| `Hochladen …: 403` | Freigabe nur `read` | Schritt 3.4 mit `"roles": ["write"]` |
| Job wird übersprungen | `SHAREPOINT_SITE` fehlt oder Lauf nicht von `main` | Schritt 4 |

## Einstiegsseite mit Babsy-Farben

SharePoint-Seiten erlauben kein eigenes CSS. Die Farben aus
`BabsyIT/design/css/babsy.css` kommen deshalb als **Design** der Website.
Hauptfarbe ist Mint-600 `#00808b` statt Mint `#009fad`, weil SharePoint
weisse Schrift auf die Hauptfarbe setzt und Mint dafür zu hell ist (gleiche
Regel wie im Programm).

Einmal als SharePoint-Administrator in PowerShell
(Modul `Microsoft.Online.SharePoint.PowerShell`):

```powershell
Connect-SPOService -Url https://babsyadmin-admin.sharepoint.com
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

Dann auf der Website Crew: Zahnrad → *Aussehen ändern* → *Design* → **Babsy**.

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
