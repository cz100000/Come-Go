# Änderungsakte V5.90 – Prüfhinweise und Gesamtansicht
Datum: 13.12.2026. Basis: V5.89.
Anlass: Screenshot der Gesamtansicht mit übermäßigem Leerraum und nicht selbsterklärender Prüfhinweis in der Jahresansicht.

## Änderungen
- Gesamt: alte feste Höhe 482 px der Verlaufskarte entfernt; Karte und Monatsdetail passen sich dem Inhalt an. Diagramm, Navigation, Kennzahlen und Bericht bleiben erhalten. Kompaktere Beschriftung der rechnerischen Arbeitstage.
- Prüfhilfe in Tages-, Wochen-, Monats-, Jahres- und Gesamtansicht als eigener sichtbarer Bereich außerhalb der weiteren Kennzahlen. Konkrete Bezeichnung, Datum und direkte Aktion statt eines bloßen Zählers.
- Tageswechsel: Dialog mit tatsächlichen und dokumentierten Uhrzeiten inklusive Datumszuordnung, Nettoarbeitszeit, Erklärung und den Optionen Bearbeiten / Bestätigen. Bestätigung nur für vollständige plausible Buchungsfolge von höchstens 24 Stunden; unveränderte Signatur erforderlich. Kein automatisches Bestätigen.
- Speicherung ausschließlich über bestehenden atomaren Commit-Pfad. Bestätigung schreibt vorhandenes Feld overnightConfirmation86 und normale Aktivitätsmetadaten, keine Änderung an Buchungszeiten, Pausen oder Abwesenheiten. Bei späterer Änderung der Buchungsfolge gilt die alte Bestätigung nicht mehr. Fehler beim Speichern führen zum Rollback.
- Andere Prüfhinweise behalten ihre Prüfregeln und führen zur betreffenden Tages- bzw. Abwesenheitsbearbeitung.
- Keine Änderung an Berechnung, Datenbestand, JSON-Schema, Berichtsgenerator oder Freischaltmechanismus. Versionsmarker und Offline-Cache synchronisiert.

## Tests
- Historisches Referenz-JSON: ein Tageswechselhinweis im Jahr 2026 reproduziert. Vor Bestätigung identischer Gesamtzustand und identisches Gesamtergebnis zu V5.89.
- Simulation expliziter Bestätigung: Warnung verschwindet, Buchungszeiten und Nettoarbeitszeit bleiben gleich, Zeitkonto +409:56 h unverändert. Kein Nutzer-Datensatz wurde verändert oder automatisch bestätigt.
- Veraltete Signatur, doppelte Bestätigung, Speicherfehler mit Rollback, erneutes Laden, JSON-Export des Prüfvermerks und Berichtskonsistenz geprüft.
- Bestehende 39 synthetische V5.89-Regressionsprüfungen erfolgreich (mock DOM). HTML-IDs und JS-Syntax geprüft. Vollständige visuelle iPhone-Prüfung, tatsächliche Offline-Installation und neuer vollständiger PDF-/Excel-Regressionslauf stehen aus.
- GitHub-Commit und Veröffentlichung: siehe Pull Request und Pages Actions; Abnahmestatus separat.
