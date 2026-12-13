Arbeitszeit PWA V5.82 – aktuelle Version

Installation: https://cz100000.github.io/Come-Go/
Aktuelle Änderungsakte: AENDERUNGEN_V5_82.md. V5.82: lokale Quittiertöne, Testfunktion, richtige Installationsbezeichnung, Freischaltung nur bei Erstinstallation oder explizitem Importlink. Bestehende Installation nicht löschen; externes JSON-Backup vor dem Update.

Historischer Stand (V5.75):
Arbeitszeit PWA V5.75 – 39 Wochenstunden, sichere Datensicherung und verschlüsselter Startdatenbestand

Aktueller technischer Änderungsverlauf: CHANGELOG.md (V5.73–V5.75, Prüfungen und verbindliche Entwicklungsregeln).
V5.75 ergänzt einen verschlüsselten Startdatenbestand; einmalige lokale Freischaltung, neuere lokale Änderungen werden anhand von Zeitstempeln geschützt. Der vollständige persönliche Datenvergleich befindet sich in der separaten privaten Änderungsakte. Freischaltcode nicht im Repository speichern.

Historische Dokumentation zur V5.74:
Arbeitszeit PWA V5.74 – 39 Wochenstunden und sichere Datensicherung

V5.74 setzt die Grundsollzeit ab 01.11.2022 auf 7:48 Stunden (39 Stunden pro Woche bei fünf Arbeitstagen). Die Ist-Buchungen, Pausen, Abwesenheiten, Rundung und historischen Importwerte bleiben unverändert. Berechnungsversion 3; Datenschema und lokaler Speicherschlüssel bleiben kompatibel.
- Bestehende Geräte behalten ihren vollständigen lokalen Datenstand. Unverschlüsselte neuere private Backups sind nicht Bestandteil des GitHub-Repositories und können separat importiert werden.
- Unter Auswertungen > Datensicherung und Excel stehen JSON und Excel separat zum Teilen und Herunterladen bereit. Nur die ausdrücklich bestätigte JSON-Sicherung aktualisiert das Sicherungsdatum.
- Ein offener Arbeitstag wird mit einem größeren roten Zähler neben „Zeiten“ angezeigt. Bereits sachlich geprüfte Altfälle werden bei der reinen Sollzeitkorrektur nicht erneut geöffnet.
- Die Excel-Tagesübersicht hat konsistente Spalten; die Anzahl berücksichtigter Tage wird einheitlich ermittelt. PDF-Tabellen werden innerhalb der Seitenbreite und mit Platz für Unterschriften erzeugt.
- Speicherfehler bleiben sichtbar; eine fehlgeschlagene Wiederherstellung behält den bisherigen Zustand. Ein neuer Offline-Cache wird erst nach vollständiger Installation aktiviert.
- Geprüft: Rechenregeln, Migration aus vollständigem JSON und kompaktem lokalen Speicher, Buchungs- und Abwesenheitserhalt, Tages-/Monats-/Jahres-/Urlaubsmodelle, XLSX-ZIP und Spaltenwerte, PDF-Struktur, Einzeldatei-Export mit simuliertem Teilen/Abbruch, Speicherfehler.
- Noch am realen iPhone zu prüfen: Google-Drive-Übertragung, sichtbares Layout, Druckdarstellung, Update und Kaltstart im Flugmodus. Vor der Geräteabnahme kein vorhandenes Backup löschen.

Hinweis: Die App wird über GitHub Pages bereitgestellt. Arbeitszeitdaten werden auf dem Gerät gespeichert; keine neueren persönlichen Daten in das öffentliche Repository einbetten. Die historische Importbasis und Git-Historie sind weiterhin vorhanden und bedürfen einer separaten Datenschutzbereinigung.
