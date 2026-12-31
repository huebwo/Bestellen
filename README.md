# Bestellen – mit geteilter Rangliste auf Netlify

## Variante A: Netlify CLI (am schnellsten)

Voraussetzung: Node.js installiert.

```bash
cd bestellen-netlify
npm install
npx netlify-cli login
npx netlify-cli deploy --prod
```

Beim ersten Deploy fragt die CLI nach einer neuen Site: „Create & configure a new project“ wählen und einen Namen vergeben.
Den Ordner zum Veröffentlichen mit Enter bestätigen (`public`, kommt aus netlify.toml).

## Variante B: über GitHub

1. Den Ordner als Repository auf GitHub hochladen.
2. Auf app.netlify.com: „Add new project“ → „Import an existing project“ → Repository wählen.
3. Die Einstellungen kommen aus `netlify.toml`, einfach „Deploy“ klicken.

**Achtung:** Einfaches Drag & Drop („Netlify Drop“) reicht nicht, weil dabei die Funktion für die Rangliste nicht mit hochgeladen wird.

## Was wo liegt

- `public/index.html` – die Seite
- `netlify/functions/scores.mjs` – API `/api/scores` (GET = Rangliste, POST = eigenen Wert speichern)
- Gespeichert wird in Netlify Blobs (Store `scores`), ein Eintrag pro Spieler.

Werte über 30 Klicks/s lehnt der Server als unrealistisch ab.

## Rangliste zurücksetzen

1. Einmalig in Netlify: Project configuration → Environment variables → „Add a variable“
   Key: `RESET_KEY`, Value: ein Passwort deiner Wahl. Danach einmal neu deployen (Deploys → Trigger deploy).
2. Zum Zurücksetzen im Browser öffnen:
   `https://DEINE-ADRESSE.netlify.app/api/reset?key=DEIN-PASSWORT`

Alle Einträge werden gelöscht, und die gespeicherten Werte auf den Geräten der Spieler starten wieder bei 0.

## Job-Englisch (`public/englisch/`)

Lern-App für Englisch im Beruf. Über GitHub Pages (Branch `main`, Ordner `/ (root)`): <https://huebwo.github.io/Bestellen/public/englisch/>

- `index.html` – die App; Sätze und Dialoge stehen oben im Skript
- `podcasts.js` – Texte der Podcast-Folgen, `audio.js` – Zuordnung Text → Audiodatei und Zeiten (automatisch erzeugt)
- `audio/` – Sprachdateien, erzeugt mit dem Sprachmodell Kokoro 82M (Apache-2.0)
- `sw.js`, `manifest.webmanifest` – damit die App installierbar ist und offline läuft

## Skispringen (`public/skispringen/`)

3D-Skisprungspiel für Handy und PC. Über GitHub Pages: <https://huebwo.github.io/Bestellen/public/skispringen/>

- `index.html` – Seite und Anzeige, `spiel.js` – Ablauf, Steuerung, Kameras, Wertung und Zeitlupe
- `physik.js` – Schanzenprofile und Flugphysik (hier lässt sich die Schwierigkeit einstellen)
- `welt.js`, `licht.js`, `springer.js`, `ton.js`, `geo.js` – Schanze und Wald, Licht, Springer, Klang, Hilfsgeometrie
- `daten/` – vorab berechnete Landschaft, Bäume, Zuschauer und das Springermodell
- Die 3D-Bibliothek Three.js 0.170.0 (MIT) wird von jsDelivr geladen
