# V5.85 – Navigation, Zeiten, Urlaub und Berichte – 13.12.2026

Basis und Rückkehrpunkt: V5.84, c44a76facf111756c8ee56649a33c7c78d4515ad; gesicherter Zweig rollback-v5.84-20261213.

## Änderungen
- Hauptnavigation Heute, Zeiten, Urlaub, Einstellungen. Zeitkonto, bisherige interaktive Überstundengrafiken und Mindestpausenvergleich unter Zeiten. Eigenständiges Urlaubskonto mit unveränderten Diagrammen und Verwaltung. JSON-/Excel-Sicherung und Rückimport unter Einstellungen; Sicherungshinweis bleibt unter Zeiten.
- Woche/Monat/Jahr/Verlauf und direkter Datumssprung. Der ausgewählte Zeitraum bleibt beim Wechsel der Hauptnavigation erhalten. Diagrammauswahl führt zu Zeitraumdetails. Monatsdetail verwendet zentrale dayResult-Objekte statt Rohdatensätze; mobile Karten und bestehender Tageseditor einschließlich historischer Bearbeitung.
- Kontextbezogene Tages-, Wochen-, Monats-, Jahres- und Urlaubsberichte mit Kennzahlen, aufklappbaren Details und direktem PDF-Export. Neuer Wochenbericht nutzt ausschließlich zentrale Tagesmetriken; Tagesbericht im Tagesmenü nur für gespeicherten Stand.
- PDF: zweispaltige Kennzahlen, größere Tabellenschrift, dezente Zeilenführung, wiederholte Tabellenüberschriften, A4 und Seitenzahlen; getrennte Browser-Druckvorschau als Alternative. Mindestpausen-PDF nutzt ebenfalls die neue Formatierung.
- Heute-Seite, Ton-/Widgetfunktionen, Rechenregeln, lokaler Speicherschlüssel, Datenschema und Sicherungsmechanik unverändert. Kein Austausch oder Rücksetzen der Nutzerdaten. Verschlüsselter Dezember-Bestand und Icon-Dateien unverändert; Freischaltcode nicht im Repository.
- Version und Offline-Cache aktualisiert. Rollback erfordert erneute Veröffentlichung von V5.84 mit neuer Cache-ID, ohne Datenrollback.

## Prüfprotokoll
- Statische JS-Syntaxprüfungen, 232 bisherige HTML-IDs erhalten.
- Authentifizierte AES-256-GCM-Entschlüsselung des eingebetteten Bestands im Arbeitsspeicher (keine Veröffentlichung von Klartext oder Schlüssel). 1.148 Tagesdatensätze, 1.972 Buchungen.
- Vergleich V5.84/V5.85 zum 13.12.2026: 5 Jahresergebnisse und alle internen Berichtskonsistenztests identisch; gespeicherte Tage, wieder geladene Tage und JSON-Sicherungszustand identisch; Wochen-Deltas addieren sich zum zentralen Zeitkonto.
- Erzeugung und programmgesteuerte Inhalts-/PDF-Seitengrenzenprüfung: 1.504 Tages-, 215 Wochen-, 50 Monats-, 5 Jahres-, 5 Urlaubs- und 1 Mindestpausenbericht = 1.780 Berichte, 2.103 PDF-Seiten, keine festgestellten Fehler. 110.128 Textpositionen innerhalb der Seiten. Mobiler Renderer enthält Kennzahlen/Detailwerte und keine Tabellen. Dies ist keine visuelle Prüfung der gerenderten PDFs.
- 17 simulierte Navigationstests bestanden (Zeiten, Zeitraumwechsel, Monatskarten, Verlinkung zum Editor, alle fünf Hauptberichtstypen, Diagramme, Urlaub und Rückkehr zum vorherigen Kontext).
- Simulierter Service-Worker-Install: vollständige Version akzeptiert, fehlendes CSS und falsche Icon-Abmessungen abgelehnt.
- Nicht ausgeführt: echte iPhone-/Safari-Bedienung, optische Kontrolle gerenderter PDFs, nativer PDF-/Excel-Share, realer Offline-Kaltstart sowie vollständiger visueller Excel- und manueller JSON-Rückimporttest. Diese Abnahmepunkte bleiben offen; keine Garantie für Fehlerfreiheit.
