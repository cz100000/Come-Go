# V5.84 – App-Icon – 13.12.2026
Basis: V5.83, d96b817711a777f1c7436e2b46a68916dcb9de2d.
## Anlass und Änderung
Vom Nutzer ausgewählte helle, gläserne Stechuhr mit zwei gegenläufigen Pfeilen als App-Symbol. Originalmotiv aus dem Chat; quadratisch beschnitten und Randbereiche farblich fortgeführt, damit iOS selbst die Rundung übernimmt. PNG 180, 192, 512 px direkt aus dem hochauflösenden Original abgeleitet, ohne Transparenz. Neue Dateinamen icon-v584-*.png zur Cache-Trennung; alte Icons bleiben für ältere Clients im Repository. Manifest purpose any statt maskable, weil das gewählte Motiv nicht auf Android-Masken ausgelegt ist.
Apple-Touch-Icon, Favicon, Manifest und Service Worker aktualisiert. Der Service Worker prüft zusätzlich PNG-Signatur und Abmessungen vor Aktivierung. App-Code ausschließlich Versionskonstante geändert, CSS und Berichtscode unverändert. Speicher-, Schema- und Rechenversion unverändert; verschlüsselter Startbestand und Freischaltcode unverändert. Kein Schlüssel im Repository.
## Prüfungen
- Drei PNG-Abmessungen und Git-Blob-Prüfsummen mit lokal erstellten Dateien verglichen; bytegenau identisch.
- JS-Syntax und alle Ressourcenverweise bestanden.
- Vergleich V5.83/V5.84 auf eingebettetem August-Referenzbestand: Berichts-Konsistenz 2022–2026 bestanden; identische Jahresergebnisse, Tagesdaten, wieder geladene Tagesdaten und JSON-Sicherungszustand. Tonprofil bleibt erhalten.
- Simulierter Service-Worker-Install: vollständige Ressourcen akzeptiert, fehlendes oder falsch dimensioniertes Icon abgelehnt.
- Nicht durchgeführt: erneute Entschlüsselung des Dezember-Bestands, reale iPhone-Installation/Anzeige, Offline-Kaltstart und realer JSON-Rückimport. Die V5.83-Funktionen wurden vom Nutzer am 13.12.2026 auf iPhone abgenommen (Quittierungstöne und Blaupunktsprung).
## Bedienhinweis
Vor Änderungen an der Home-Bildschirm-Installation ein separates vollständiges JSON-Backup sichern und prüfen. iOS kann das alte Icon für bestehende Installationen behalten. Bestehende App keinesfalls vor geprüfter Datenübernahme löschen.
