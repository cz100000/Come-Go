# V5.88 – Zeiten-Redesign
Datum: 13.12.2026
Basis: V5.87, Commit 11af388d877afe0b5f8a543ce6dc0886100299a9.
Status: Releasekandidat; Geräteabnahme offen.

## Anlass und Änderungen
- Woche, Monat, Jahr und Gesamt sind gleichwertige Reiter; bisherige Zeitkonto-Ansicht und ihre Monats-/Jahres-/Verlaufsgrafiken werden integriert.
- SVG-Diagrammfläche 258 statt 80 bzw. 102 Einheiten; begrenzende CSS-Höhen aufgehoben. Vollständige Kalenderperioden, graue Balken ohne Ist-Wert; keine fiktiven Werte in Statistik oder Bericht. Die Wochenendoption befindet sich an der Tagesliste.
- Gemeinsamer Kennzahlenbereich, Saldo oberhalb der Grafik, zusammenhängende Detailzeilen. Manuelle Pause bleibt unter weiteren Kennzahlen. Bestehende Prüf- und Sicherungshinweise bleiben erhalten.
- Sichtbarer Berichtsbutton in Tag, Woche, Monat, Jahr und Gesamt; vorhandene mobile Berichtsvorschau öffnet vor PDF-Teilen/Speichern. Urlaubsbericht bleibt an seinem Ort. Gesamtbericht mit Jahresübersicht nutzt vorhandenes zentrales Ergebnisobjekt und denselben Präsentations-/PDF-Renderer. Vergleichsrechnung Mindestpausen bleibt zugänglich.
- Gesamtkennzahlen und rechnerische Arbeitstage nach aktuell gültiger Sollzeit; keine Aussage über rechtlichen Freizeitausgleich.
- Heute, Urlaub und Einstellungen werden in dieser Version nicht grundsätzlich umgestaltet.
- Versionen in HTML, Manifest und Service Worker synchronisiert. Keine Änderung der Speicher-, Sollzeit-, Rechen- oder Importregeln; kein neues eingebettetes Backup.

## Prüfungen
- JavaScript-Syntax; eindeutige HTML-IDs; passende Versionsmarker und Cache-Dateien.
- Tests/period-v588.cjs: synthetische Periodendarstellung, 5/7 Tage, alle Kalenderwochen/Monate, Platzhalter, Berichtsvorschauen und Gesamtmodell erfolgreich in JavaScript-Testumgebung mit DOM-Mocks.
- Privater Referenzexport vom 12.12.2026 mit korrigierter Sollzeit: zentrale Konsistenzprüfung, Jahresstände, Summen, Gesamtbericht und JSON-Rundlauf erfolgreich; Originaldaten nicht geändert. Keine Echtdaten in Testdateien aufgenommen.
- 2.035 vorhandene Tages-, Wochen-, Wochenabschnitts-, Monats-, Jahres- und Urlaubsberichte gegen V5.87 verglichen: Präsentationsmodelle, mobile HTML-Ausgabe und PDF-Seitenbefehle identisch, bis auf Versionsnummer im PDF-Fuß. Gesamtbericht zusätzlich generiert.
- Migration und simuliertes Speichern/Laden nach Normalisierung mit identischem Alt-/Neu-Ergebnis; Excel-Dateistruktur und Arbeitsmappeninhalte geprüft.
- Simulierter Service Worker mit tatsächlichen App-Dateien: Installation, Cache-Wechsel, Offline-Navigation und JS-Abruf erfolgreich; eingebettete Daten und Icons unverändert (Blob-SHA).
- Alt-Test tests/ux-regression.cjs: alter Sound-Mock liefert kein Promise; nach Anpassung des Mocks scheitert die veraltete Countdown-Erwartung auch auf V5.87. Kein bestandener vollständiger Alt-UX-Test. Neue gezielte Tests bestanden.
- Offen: tatsächliches iPhone-Rendering, Bedienung/Teilen/Drucken in Safari/PWA, Offline-Kaltstart und Update auf dem Gerät, visuelle Druckprüfung und externer JSON-/Excel-Export auf iPhone. Keine Behauptung vollständiger Geräteabnahme.

## Datensicherheit
Produktionsdaten werden auf dem Gerät weiterverwendet. Kein Reset, keine Änderung der historischen Buchungen, kein neuer persönlicher Startbestand und keine Veröffentlichung von Zugangsschlüsseln. Bereits vorhandene öffentliche Altbestände sind nicht Bestandteil dieser Änderung.

## Veröffentlichung – 13.12.2026
- Der Pages-Lauf Nr. 86 für Commit 9cd7e5d blieb bei der erneuten Prüfung in der Warteschlange, ohne gestartete Jobs. Ein Neustart wurde von GitHub mit HTTP 403 (Workflow already running) abgelehnt; ein Abbruch war laut GitHub-Oberfläche ebenfalls nicht möglich.
- Dieser reine Dokumentationscommit dient als neuer Veröffentlichungsimpuls. App-Code, Versionsmarker, Offline-Cache und Datenbestände bleiben unverändert. Kein neuer fachlicher Test erforderlich; erfolgreicher Pages-Lauf und Geräteabnahme bleiben zu bestätigen.
