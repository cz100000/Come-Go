## V5.82 – 13.12.2026
- Lokale Medien-Audioengine, Testtöne und Fehlererkennung; Wiedergabe im Silent-Modus vorgesehen, Geräteabnahme offen.
- Versionsangaben in Manifest, Titel, iOS-Installationsname und Cache konsistent; permanente Freischaltaktion entfernt, expliziter Import über #import bleibt geschützt möglich.
- Details: AENDERUNGEN_V5_82.md. Keine Änderung der fachlichen Berechnung oder privaten Datendateien.

## V5.78 – 13.12.2026
- Vier situationsabhängige Heute-Widgets; feste Navigationsleiste; direkte Bearbeitung, Rückgängig und schnelle Nachbuchung.
- Getrennte Mindestpausen-Vergleichsrechnung mit eigenständigem PDF, Sicherungserinnerung, keine Änderungen an regulärer Berechnung oder privaten Daten.
- Automatisierte Berichts-, Daten-, UX- und Cache-Regression siehe AENDERUNGEN_V5_78.md; iPhone-Abnahme offen.

# Come-Go / Arbeitszeit-PWA – Änderungsverzeichnis

Technische Referenz für Weiterentwicklung und Regressionstests. Personenbezogene Referenzdaten, individuelle Kontostände, Sicherungsdateien und Freischaltcodes gehören nicht in dieses öffentliche Dokument. Die vollständige interne Änderungs- und Datenmigrationsakte trägt den Dateinamen `PWA_Aenderungsakte_2026-12-12_V5.73-V5.75.md` und wird außerhalb des Repositorys archiviert.

## 2026-12-12 – V5.75: verschlüsselter Startdatenbestand

- Grundlage: V5.74; kein Neubau, keine Migration zu ChatGPT Sites. GitHub Pages bleibt Bereitstellungsplattform, weil die gleichwertige Offline-Funktion einer alternativen Plattform nicht praktisch bestätigt war.
- `private-seed.js`: zusätzlicher verschlüsselter Startdatenbestand (AES-256-GCM), Schlüssel außerhalb des Repositorys. `app.js`: lokale einmalige Freischaltung, Prüfung des Exportstands und der Datensatz-/Buchungsanzahl, danach Migration und persistente Speicherung; bei Speicherfehler bleibt der vorherige Zustand aktiv.
- Neuere lokale Änderungen werden anhand von Aktivitäts- und Änderungszeitstempeln vor einer älteren Initialisierung geschützt. Das ist keine allgemeine Konfliktauflösung oder Synchronisierung.
- `index.html`: Freischaltdialog und Menüeintrag für die Übernahme. `sw.js`: versionierte Ressourcen und aktualisierte Offline-Dateiliste. Historische Importbasis bleibt aus Kompatibilitätsgründen bestehen.
- Automatisiert geprüft: Initialisierung aus der vollständigen Referenz, Datenanzahl, Buchungserhalt, Pausen/Abwesenheiten, Rechen- und Berichtskonsistenz, keine offenen Arbeitstage im Referenzbestand, simulierte Persistenz/Neuladen, Schutz eines neueren lokalen Zeitstempels. AES-GCM-Testvektor und unabhängiger Verschlüsselungsvergleich bestanden.
- Auslieferung des Freischaltdialogs auf einem iPhone per Screenshot bestätigt. Vollständige Freischaltung, Offline-Kaltstart, Export nach Drive, Rückimport und visuelle Berichte am realen iPhone noch nicht abschließend bestätigt.
- [Pull Request #2](https://github.com/cz100000/Come-Go/pull/2), [Merge](https://github.com/cz100000/Come-Go/commit/ecc17420e5660d326eaf3c43b43f9e0d6ddc0118).

## 2026-12-12 – V5.74: historische Sollzeitkorrektur, Sicherung und Navigation

- Fachlicher Anlass: Korrektur der bisher fest hinterlegten Wochenarbeitszeit gemäß Nutzerangabe. Bei fünf gleich langen Arbeitstagen gilt die neue Grundregel 39:00 h/Woche bzw. 468 min/Tag statt 40:00 h/Woche bzw. 480 min/Tag rückwirkend ab dem Beginn der Zeiterfassung. Die Vertragsgrundlage wurde nicht unabhängig geprüft.
- Keine pauschale Gutschrift. Tages-, Monats- und Jahreswerte werden zentral neu berechnet. Ist-Buchungen, dokumentierte Rundung, Pausen, Abwesenheiten, Kommentare und historische Excel-Importwerte bleiben erhalten. Ganztägige reguläre Abwesenheiten und Feiertage haben weiterhin null Soll; halbe Abwesenheit 234 min statt 240; Gleittag 468 min statt 480. Wochenendregeln unverändert. Spätere gültige Sollzeitregeln bleiben berücksichtigt.
- `app.js`: BASE_TARGET_MINUTES=468; CALCULATION_VERSION 2 → 3; CURRENT_SCHEMA=14, IMPORT_DATA_VERSION=5 und lokaler Speicherschlüssel unverändert. Bereits bestätigte Prüfhinweise bleiben bei ausschließlicher Sollzeitkorrektur anerkannt. Unvollständige Buchungen an halben Abwesenheitstagen werden erkannt.
- Sicherung: JSON und XLSX getrennt teilen/herunterladen. Problem zuvor: gemeinsame Freigabe über iOS konnte zu fehlender JSON-Datei im Zielordner führen; exakte Ursache nicht nachgewiesen. Nur nach ausdrücklicher Bestätigung einer vorhandenen JSON-Datei wird das externe Sicherungsdatum aktualisiert. Exportzählwerte werden beim Import validiert; bei fehlgeschlagenem Wiederherstellen bleibt der vorherige Zustand aktiv.
- Navigation: größerer roter Hinweiszähler unmittelbar neben „Zeiten“; Aktualisierung bei Datumswechsel und Rückkehr in die App.
- Offline-Cache und versionierte Assets aktualisiert. Bestehende vollständige lokale Daten bleiben erhalten.
- Automatisiert geprüft: Sollzeit, unveränderte Buchungen/Pausen/Abwesenheiten, zentrale Jahres-/Monats-/Tagesmodelle, JSON-Validierung, Ablehnung fehlerhafter Zählwerte, simulierte lokale Speicherung/Neuladen, Erkennung einer fehlenden Gehen-Buchung. Gerätetest der iOS-Freigabe bleibt erforderlich.
- [Entwicklungszweig](https://github.com/cz100000/Come-Go/tree/v5.74-39h-backup), [Hauptzweig vor V5.75](https://github.com/cz100000/Come-Go/commit/f3f680fa2bbf5f80edacc2e4a5b4339eee9ee947).

## 2026-08-13 – V5.73: zentrale Berichtslogik

- Single Source of Truth für Tages-, Monats-, Jahres-, Urlaubsberichte, Grafiken und PDF; zentrale Ergebnisobjekte und Report-Modelle.
- Historische technische Detaildokumente: [TECHNISCHE_AENDERUNGEN_V5_73.txt](TECHNISCHE_AENDERUNGEN_V5_73.txt), [TESTERGEBNISSE_V5_73.txt](TESTERGEBNISSE_V5_73.txt), [DATENSTAND_V5_73.txt](DATENSTAND_V5_73.txt). Ältere Unterlagen werden als historische Referenzen nicht rückwirkend umgeschrieben.
- [Ausgangscommit](https://github.com/cz100000/Come-Go/commit/2382aadf8e26816f0ba858c7d8b3f5f7534abe03).

## Verbindliche Entwicklungs- und Dokumentationsregeln

1. Original-JSON unverändert und separat archivieren; neueste verifizierte vollständige Sicherung ist fachliche Datenquelle. Korrekturen einzeln mit Datum, Quelle, Grund, Alt-/Neuwert festhalten. Rechenregelkorrekturen verändern keine Ist-Buchungen.
2. App-Anzeigen, Tages-/Monats-/Jahres-/Urlaubsberichte, PDF und Excel verwenden zentrale Berechnungslogik; keine parallelen fachlichen Berechnungen einführen. Referenzsaldo nur zusammen mit Stichtag interpretieren.
3. Jede Version mit Versionsnummer, Datum, Anlass, geänderten Dateien, Tests, offenen Punkten und Commit dokumentieren; tatsächliche Geräteprüfung von automatisierten Tests unterscheiden.
4. JSON-Export und Rückimport sowie Update ohne Datenverlust und Offline-Kaltstart prüfen; Excel allein ist kein vollständiges Backup.
5. Keine persönlichen Daten oder Schlüssel neu unverschlüsselt im öffentlichen Repository ablegen. Alte öffentliche Importdaten und Git-Historie sind noch gesondert datenschutzrechtlich zu bereinigen. Der verschlüsselte Zusatzbestand macht das Repository nicht privat.
6. Vollständige private Referenzdaten, Alt-/Neu-Zahlen und Prüfsummen in der internen Änderungsakte archivieren, nicht im öffentlichen Änderungsverzeichnis. 
