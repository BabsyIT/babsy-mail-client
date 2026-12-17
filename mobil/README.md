# Babsy Mail für Android und iOS

Die Telefon-App zum Babsy Mail Client. Bedienung nach dem Vorbild der
mobilen Mail-Apps (Liste mit Wischgesten, Ordner in der Seitenleiste,
Verfassen als eigene Seite), Farben und Schrift wie im Desktopprogramm.
Die Daten kommen aus demselben Cockpit (`cockpit.babsy.ch`,
`/api/mailbox-client`), das Cockpit braucht keine Änderung.

App-ID: `ch.babsy.mail.mobil` (Android und iOS). Android ab 8.0 (minSdk 26).

## Etappe 1 (dieser Stand)

- Anmelden mit dem Babsy-Konto (Entra, PKCE, gleiche App-Registrierung
  wie das Desktopprogramm), Abmelden beendet die Sitzung im Cockpit und
  löscht Token, Cookies und Cache der Anmeldeseite und geöffnete Anlagen.
- Posteingang und alle Ordner aller Postfächer, Filter (ungelesen,
  gekennzeichnet, mit Anlagen), Suche, Nachladen beim Scrollen.
- Wischen: rechts gelesen/ungelesen, links archivieren (oder löschen,
  wenn das Postfach keinen Archivordner hat), mit «Rückgängig».
- Lesen mit Bildersperre, Anlagen öffnen (Ausführbares nie), kennzeichnen,
  verschieben, löschen.
- Neue E-Mail, Antworten, Allen antworten, Weiterleiten, mit Anlagen und
  Vorschlägen aus dem Adressbuch. Geschlossen wird mit «Entwurf speichern»
  oder «Verwerfen».

## Kalender

- Unten wechselt eine Leiste zwischen E-Mail und Kalender.
- Oben die Woche (wischen wechselt die Woche), darunter die Termine als
  Agenda oder als Tagesraster mit überlappenden Terminen nebeneinander.
- Postfach und sichtbare Kalender wählbar (auch geteilte Postfächer).
- Termin öffnen: Zeit, Ort, Online-Besprechung beitreten, Teilnehmende mit
  Antwort, Text (als reiner Text, Links antippbar). Einladungen zusagen,
  mit Vorbehalt oder ablehnen, mit oder ohne Antwort.
- Neuer Termin, bearbeiten (Vorkommen einer Serie einzeln), löschen bzw.
  als Organisator absagen (einzeln oder die ganze Serie).
- Zeiten sind Schweizer Wandzeit wie im Cockpit, nie UTC.

## Kontakte

- «Meine Kontakte» aus dem Postfach (auch geteilte Postfächer und weitere
  Kontaktordner), nach Buchstaben gruppiert, Suche ohne Akzente.
- «Babsy-Verzeichnis» aus dem Cockpit, nach Art gefiltert, Suche im
  Cockpit, lädt beim Scrollen nach. Ohne Leserecht ein Hinweis.
- Kontakt öffnen: E-Mail schreiben, anrufen, lange drücken kopiert.
  Personen aus dem Verzeichnis lassen sich zu den eigenen Kontakten
  übernehmen. Eigene Kontakte anlegen, bearbeiten, löschen.

## Aufgaben

- Listen aus Microsoft To Do über das Cockpit; «Aufgaben» zuerst, dazu
  «Gekennzeichnete E-Mail» und eigene Listen (anlegen, umbenennen,
  löschen).
- Abhaken, als wichtig markieren, wischen zum Löschen, unten schnell neue
  Aufgaben tippen. Erledigte auf Wunsch einblenden.
- Aufgabe öffnen: Titel, Fälligkeit, Erinnerung, Status, Notiz; gespeichert
  wird beim Zurückgehen, nur was sich geändert hat.
- Oben «Offen im Cockpit» (Bewilligungen u. a.), öffnet das Cockpit im
  Browser.

Noch nicht: Serien anlegen, Terminplanung (freie Zeiten), Push-Benachrichtigungen, Offline-Ablage. Kein Store: Android-Installation
über den festen Download (siehe «Verteilen»), iPhone erst mit TestFlight.

## Sicherheit

- Das Sitzungstoken liegt nur im sicheren Speicher des Telefons
  (Android Keystore, iOS Keychain «nur dieses Gerät»).
- Die App spricht nur mit `cockpit.babsy.ch`: zum An- und Abmelden mit
  `/api/mobile/code` und `/api/mobile/logout`, sonst nur mit
  `/api/mailbox-client/…` (`erlaubterPfad` in `lib/daten/cockpit.dart`).
- Keine Android-Sicherung und keine Übertragung auf ein neues Gerät
  (`allowBackup="false"`, Regeln in `res/xml/`).
- Mailtexte laufen in einer WebView **ohne JavaScript**, mit derselben CSP
  wie im Desktop (`mailCsp`); Bilder aus dem Netz erst nach «Laden». Links
  öffnen im Browser, `mailto:` im eigenen Verfassen, alles andere wird
  nicht geladen.

## Entwickeln

```bash
flutter pub get
flutter analyze
flutter test
flutter run                 # Telefon oder Emulator
flutter build apk --debug   # APK zum Ausprobieren
```

Die CI (`.github/workflows/mobil.yml`) prüft, baut eine Debug-APK (als
Artefakt am Lauf) und baut iOS ohne Signatur.

## Verteilen (Android)

Jeder Push auf `main`, der `mobil/` ändert, baut mit
`.github/workflows/mobil-release.yml` eine signierte APK und legt sie ins
Release `mobil-android` (nie «Latest», das gehört dem Desktop-Updater).
Fester Link für die Mitarbeiterseite:

https://github.com/BabsyIT/babsy-mail-client/releases/download/mobil-android/Babsy-Mail-Android.apk

Die Versionsnummer (`versionCode`) ist die Laufnummer des Workflows, damit
jede neue APK sich über die alte installieren lässt. Die App aktualisiert
sich noch nicht selbst: Neue Fassung = Link erneut öffnen und installieren.

Signiert wird mit dem Release-Schlüssel aus den Secrets
`ANDROID_KEYSTORE` (PKCS12, base64, Alias `babsy-mail`) und
`ANDROID_KEYSTORE_PASSWORT`. Es gibt keine Kopie ausserhalb der Secrets
— geht er verloren, müssen alle die App einmal deinstallieren und neu
installieren. Die Test-APKs (`mobil-test-N`) sind mit einem Debug-Schlüssel
signiert; wer eine davon hat, muss sie vor der ersten echten APK
deinstallieren.

Material kommt aus dem Paket `material_ui`, Cupertino aus `cupertino_ui`
(die alten `flutter/material.dart`-Importe sind seit Flutter 3.47 veraltet).
