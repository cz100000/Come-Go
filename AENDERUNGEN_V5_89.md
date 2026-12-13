# Änderungsakte V5.89 – einheitliche Darstellung und Bedienung
Datum: 13.12.2026. Ausgangsbasis: V5.88, Hauptzweig zum Entwicklungsbeginn.
Status: Entwicklungs- und automatisierte Regressionstests abgeschlossen; Veröffentlichung und reale iPhone-Abnahme separat zu verifizieren.

## Anlass und Änderungen (Alt → Neu)
- Überdimensionierte Zeitgrafiken (258 SVG-Einheiten, responsive Höhe) → Woche/Monat/Jahr feste 200 CSS-Pixel, Gesamtverlauf 235 CSS-Pixel. Einheitliche Kopf-/Saldo-/Auswahlbereiche, schmale Balken, exakte Kurzserienwerte, Stundenwerte rechts.
- Krumme, symmetrisch erzwungene Achsen → zentrale chartScale89 in Minuten bzw. Urlaubstagen, dynamische runde Intervalle einschließlich Null, eindeutige Teilstundenwerte; negative Fläche nur bei negativen Werten.
- Graue Platzhalter → keine Balken für Zukunft oder vor Erfassungsbeginn; X-Achse bleibt vollständig; echte Nullwerte als kleine Punkte. Monatsabschnitte bleiben eindeutig, Kalenderwoche und Jahreswechsel korrekt.
- Gesamt mit redundanten Monats-/Jahresgrafiken → nur kumulierter Monatsverlauf seit 01.11.2022; Jahreswerte als Tabelle mit Drilldown, Monatsdetails und Mindestpausenvergleich bleiben erhalten.
- V5.87-Sonderregeln für Monatsansicht entfernt; gemeinsame Kopfzeile und Abstände, gleichbleibende Diagrammhöhe, Scrollposition bei Zeitraumwechsel innerhalb derselben Ansicht erhalten.
- Berichtsbuttons mit identischem Symbol, Gestaltung und Text in Tages-, Wochen-, Monats-, Jahres-, Gesamt- und Urlaubsansicht; Voransicht weiterhin im Arbeitsbereich. PDF teilen/speichern und Browser-Drucken funktional unterschieden, A4-Vorschau erhalten. PDF-Erzeugung und Berichtsinhalte unverändert.
- Gemeinsame Designvariablen für Bedienelemente, Karten, Feldbreiten, 48-px-Standardaktionen, mindestens 44-px-Hauptbedienelemente, Schalter und Fokuszustände. Widget-Punkte breiter (44 x 24 px; Wischen weiterhin möglich, um die feste Heute-Widget-Höhe zu schützen). Kommen/Gehen bleibt bewusst größer. Keine pauschale Neugestaltung der Heute-Buchungsfunktion oder Datenverwaltung.
- Urlaubsgrafik verwendet gemeinsame Skalierung, Resturlaub visuell getrennt und gemeinsame Basislinie. Geplanter Urlaub unverändert.
- Versionen in HTML, Manifest und Service Worker synchronisiert. Die historischen verschlüsselten und unverschlüsselten Startdateien sowie App-Icons unverändert. Kein neuer privater Datenbestand veröffentlicht; keine Schema- oder Rechenregeländerung.

## Tests
- Synthetische Regression tests/period-v589.cjs: 39 Prüfaussagen bestanden (mock DOM; Kalenderplätze, Null-/Zukunftsmarkierung, Skalierung, Berichtsvoransicht, Gesamtmodell/PDF).
- Referenz-JSON vom 12.12.2026: 1.148 Tagesdatensätze, 1.972 Buchungen. 39-Stunden-Regel im Testzustand gesetzt. Netto 7.601:32 h, Soll 7.191:36 h, Saldo +409:56 h, Jahreswerte unverändert. JSON-Roundtrip und Vergleich des Backup-Payloads erfolgreich (Versionsangabe für Vergleich normalisiert).
- 2.036 Berichtsmodelle, mobile HTML-Ausgaben und PDF-Seitenbefehle exakt identisch zu V5.88 bei normalisierter Versionsangabe: 1.503 Tage, 215 Wochen, 257 Wochenabschnitte, 50 Monate, 5 Jahre, 5 Urlaubsberichte, 1 Gesamtbericht. Interner Konsistenztest erfolgreich.
- 533 Diagramm-Renderings in mock DOM auf Referenzdaten: 215 Wochen, 257 Wochenabschnitte, 50 Monate (10 mit sechs Wochen), 5 Jahre, 5 Urlaubsjahre, 1 Gesamtverlauf mit 50 Monatsdatenpunkten. Keine ungültigen Geometrien, doppelten Achsenwerte oder Zukunftsbalken; KW53 geprüft.
- Simulierter SW-Install, Aktivierung, Offline-HTML/JS, selektive Cachebereinigung, PNG-Header und Versionsmarker erfolgreich. Keine doppelten HTML-IDs.
- Offen: echte iPhone-/Safari-Darstellung, Safe Areas, Touch und Scrollposition in realer Umgebung, systemseitiges Drucken, Teilen/Dateispeichern, Offline-Kaltstart und Update im realen PWA-Modus; vollständige visuelle PDF-Abnahme. Älterer UX-Test aus V5.88 hatte bereits einen bekannten Harness-/Countdownfehler; kein vollständiger Browser-Regressionslauf. Historische CSS-Altlasten außerhalb des gezielten Layoutbereichs und frühere Datenschutzaufgabe (historischer Startbestand) bleiben offen.
- Veröffentlichungsstatus und endgültiger Merge-Commit im GitHub-Pull-Request / Actions nachprüfbar. Kein Freischaltcode in dieser Akte.
