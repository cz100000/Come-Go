# V5.87 – Kompakte Zeitansichten und direkter PDF-Zugriff – 13.12.2026

Basis: V5.86 (6a3413598675d32b16d7b41feb177d4a0c0e989f). Rückkehrpunkt: rollback-v5.86-20261213. Bei Rückkehr neue Cache-ID verwenden; lokale Daten niemals zurücksetzen.

## Änderung
- Woche, Monat und Jahr erhalten einheitliche kompakte Grafikkarten mit Periodensaldo, vier Kennzahlenkacheln und einzelnen 44px-Detailkarten. Wochenabschnitte bleiben monatsbegrenzt; auch ausschließlich auf Wochenenden entfallende Abschnitte bleiben erreichbar.
- Zeitraumüberschrift öffnet kontextbezogene Auswahl (Woche, Monat, Jahr) und optional direkten Tagessprung. Pfeile symmetrisch. PDF-Symbol separat in Kopfzeile; direktes Erzeugen und Teilen/Herunterladen des PDF aus dem zentralen Berichtmodell statt redundanter digitaler Zwischenansicht in Zeiten. Browser-Druckvorschau bleibt als Fehlerfallback. Urlaubs- und Mindestpausenbereiche erhalten ihre bisherigen Funktionen.
- Interaktive positive/negative Balken mit minutengenauem Auswahlwert und zugehöriger hervorgehobener Detailkarte; Monatsgrafik in kompakter Höhe.
- Gesamtzeitkonto separat über dezenten Textzugang Zeitkonto; historische kumulative Kurve, Jahreswerte, jährliche Differenzen, Mindestpausenvergleich. Keine doppelte Gesamtsaldoanzeige im Kopf der Periodenansichten.
- Offene Arbeitstage und Sicherungsempfehlung in aufklappbaren weiteren Kennzahlen mit sichtbarem Hinweis, damit sechs Wochenkarten Platz finden. Unveränderte fachliche Berechnung, Speicherung, JSON-Schema, verschlüsselter Dezember-Bestand, Heute-Oberfläche und Buchungstöne.

## Qualitätssicherung
- AES-GCM-authentifizierter Dezember-Bestand: 1.148 Tagesdatensätze, 1.972 Buchungen. V5.86/V5.87 bei Stichtag 13.12.2026: unveränderte Ledger-Werte, fünf Jahreswerte, 2.037 Berichtsmodelle (einschließlich Wochenabschnitten, Urlaubs- und Mindestpausenbericht), Sicherungszustand und erneut geladene Tagesdaten. Zeitkonto +409:56; Sollzeitregeln unverändert. Vergleich auch auf August-Fallback. 22 fachliche/Erfassungs-/Speicherfunktionen vor finaler reiner Diagrammänderung textgleich.
- 16 simulierte Navigationstests bestanden (Monat mit sechs Wochen, PDF-Modell je Zeitraum, Jahr/Monat/Tag-Auswahl, Monatsabschnitt, Zeitkonto/Rückkehr, Erfassungsbeginn). Syntax und Offline-Installationssimulation bestanden; fehlendes CSS, falsche JS-Version und falsches Icon abgelehnt. Keine neu eingebetteten persönlichen Daten.
- Chromium-Layout-Stichprobe auf nachgebauter Monats-HTML/CSS-Fixture mit illustrativen Zahlen und simulierten Sicherheitsrändern oben 59px/unten 34px: bei 393×852 alle sechs Karten sichtbar (letzte Unterkante 736px, Nav-Oberkante 760px), 390×844 und 430×932 ebenfalls. 375×812 und 320×667 benötigen Scrollen; in allen fünf Breiten kein horizontaler Überlauf der geprüften Karten. Mindesthöhe 44px. Erweiterte Kennzahlen können zusätzlichen Platz beanspruchen.
- Nicht getestet: vollständiger realer Browser-Start mit allen Originaldateien, physisches iPhone/Safari, echte iOS-Freigabe/Download, realer Offline-Kaltstart, erneute visuelle Prüfung sämtlicher PDFs und Excel in Microsoft Excel. Berichtsgenerator und Excel-Logik wurden nicht geändert. Nutzerabnahme erforderlich; keine Zusicherung der Fehlerfreiheit.

Geprüfter Entwicklungsstand: 98901f7742beed943602e18e621ec8cfefc0a947.
