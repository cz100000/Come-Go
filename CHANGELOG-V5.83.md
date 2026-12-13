# V5.83 – 13.12.2026
Basis: V5.82, 1d96e4c2de5a0430ee5ea6eda0eae7d6f60ca1d6.

## Änderungen
- Buchungsquittierton: bestehende Einstellungs-Dialogkarte (settingsModal) statt Testschaltflächen direkt auf der Einstellungsseite. Aktivieren, Standard / Wood Click / Warm Digital auswählen, Kommen und Gehen getrennt probehören, Übernehmen oder Abbrechen. Ungesicherte Änderungen folgen der bestehenden Verwerfen-Bestätigung. Standard bleibt für bestehende Nutzer erhalten; alter Ein/Aus-Status bleibt bestehen.
- Lokale PCM/WAV-Töne ohne Internetzugriff. Bestehende Wiedergabe mittels HTML Audio aus dem Benutzergestus und Audio-Session-Handling beibehalten. Wood Click trocken/organisch, Warm Digital melodisch; genaue Klangabnahme am Gerät offen.
- Widget-Punkt folgt sichtbarer Position während Scrollen. Umschaltung bei mindestens 55 % des nächsten Widgets in beiden Richtungen, mit 45–55-%-Hysterese. Native Wisch-/Snap-Navigation bleibt bestehen.
- Neue App- und Cache-Version; keine Änderung von Schema, Sollzeit, Buchungen, Urlaubs- oder Berichtberechnung. Verschlüsselter Startbestand unverändert; vorhandener Freischaltcode bleibt gültig. Kein Schlüssel im Repository.

## Prüfungen
- JavaScript-Syntax app.js und sw.js bestanden; Manifest/Cache-Version und Ressourcenreferenzen kontrolliert.
- 21 isolierte Prüfungen (Widget-Grenzen, WAV-Struktur/Spitzenwerte, unterschiedliche Richtungstöne und Standard-Fallback); 27 weitere Prüfungen direkt aus dem gespeicherten Quellcode (Schwellen in allen drei Übergängen und Richtungen, PCM-Format, Profilmigration).
- V5.82/V5.83 mit identischem eingebettetem August-Referenzbestand: interne Berichts-Konsistenztests 2022–2026 bestanden; identische Jahresergebnisse und Tagesdaten.
- Simulierter localStorage: Tonprofil nach erneutem Laden erhalten, im JSON-Export enthalten. Beim erstmaligen Wiederladen wurden bei beiden Versionen identisch acht zusätzliche bzw. normalisierte Kalenderdatensätze festgestellt; kein versionsbedingter Unterschied.
- private-seed.js: identischer Blob 91472b219a1352c235c63e089fb168158a354440.
- Nicht durchgeführt: erneute Entschlüsselung des Dezember-Bestands, vollständiger echter Browser-/iPhone-Test einschließlich Audio/Stummmodus, Widget-Geste, Offline-Kaltstart, Dateifreigabe und Rückimport auf dem Gerät sowie visuelle PDF-/Excel-Abnahme. Veröffentlichung ist keine Geräteabnahme.
