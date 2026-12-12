# V5.76 – Berichte und Datensicherung (12.12.2026)

Basis: V5.75, Commit d74d261d21eb9e1e262eab92688a6e27f0bd31a3.

## Änderungen 001–006
1. Sicherungsdialog: bestehende Dialog-Buttons, 10 px vertikaler Abstand, zentrierte Beschriftungen, separate JSON-/Excel-Aktionen unverändert.
2. Einheitliche lokale PDF-Erstellung für Tages-, Monats-, Jahres- und Urlaubsberichte. Dateifreigabe über Web Share (wenn unterstützt), Download-Fallback, zusätzlicher Browser-Druck. PDF-Layouts A4 Hochformat für Tagesbericht und A4 Querformat für übrige Berichte.
3. Einmalige Dezember-Freischaltung: Dialog, Button, Code, Offline-Cache-Eintrag und verschlüsselte Datei aus dem aktuellen Baum entfernt. Speicherkey, Schema und bisheriger historischer Importbestand bleiben unverändert, weil ältere kompakte Speicherstände auf den Importbestand angewiesen sind. Eine Neuinstallation kann ein vollständiges JSON importieren. Der historische öffentliche Importbestand ist eine bestehende Datenschutz-Altlast; Git-Historie nicht bereinigt. Keine neuen personenbezogenen Daten oder Zugangsschlüssel veröffentlicht.
4. Zentrale Ergebnisobjekte -> gemeinsames passives Präsentationsmodell (reporting.js) -> mobile Ansicht, HTML-Druckvorschau und PDF. Excel-Gesamtsumme aus zentralem Ledger; Historienvergleich als zentrale Ergebnisfunktion. Keine Änderung der fachlichen Arbeitszeit-/Urlaubsberechnung.
5. Vollständige Kommentare, Prüfhinweise und Abwesenheitskennzahlen. Mehrzeilige Tabellenzellen, Seitenfortsetzung statt Auslassungszeichen und Standard-Helvetica-Glyphenbreiten. Geplanter Urlaub nach Stichtag gesondert dargestellt. Nicht durch WinAnsi darstellbare Zeichen werden nicht still ersetzt; Browser-Druck bleibt als Alternative verfügbar.
6. Reproduzierbares lokales Regressionstest-Skript: `node tests/report-regression.cjs /private/path/backup.json 2026-12-12` (Node >= 18). Referenzdaten niemals einchecken.

## Prüfung vor Merge
- Alle verfügbaren historischen Tages-, Monats-, Jahres- und Urlaubsberichte mit privatem vollständigem Referenzexport erzeugt und geprüft.
- HTML-Felder, PDF-Zellen einschließlich Zeilen-/Spaltenzuordnung, PDF-Xref-Struktur, mehrseitiger Langtext, mobile Ausgaben: bestanden.
- Vergleich der zentralen Tages- und Jahresresultate mit V5.75: keine Abweichungen.
- JSON-Zählervalidierung, kompakte Speicherrepräsentation, Migration und simuliertes Speichern/erneutes Laden: bestanden; Tagesdaten unverändert.
- XLSX-ZIP-Signatur, Blattstruktur und zentrale Gesamtsummen: geprüft.
- Service-Worker-Simulation: Installation, Cache-Wechsel, Offline-Navigation und Laden von App- und Berichtsmodul; fehlerhaftes Modul verhindert Aktivierung und lässt bisherigen Cache intakt.
- Freigabe-Simulation: erfolgreiche Dateifreigabe, Nutzerabbruch, nicht unterstützte Freigabe und Fehler-Fallback korrekt.

## Grenzen / praktische Abnahme
Automatisierte DOM-, Speicher-, PDF- und Service-Worker-Tests; kein tatsächlicher Safari-/iOS-/AirPrint-Test, keine vollständige visuelle PDF-/Excel-Prüfung in nativen Anwendungen. Vorhandene Installationen nicht löschen; im bestehenden Speicher aktualisieren und Sicherungsdatei behalten. Druck und Offline-Betrieb nach dem Update auf dem Gerät kontrollieren.
