# Tests

Twee soorten tests, allebei met de ingebouwde test-runner van Node (`node --test`, Node 18+).

| Bestand | Wat |
|---|---|
| `unit.test.js` | Pure functies uit `index.html`: sjablonen (standaardwaarden en randgevallen), de round-trip builder-state ↔ JSON, validatie per blok, het snelheidsprofiel en de omzetting van Intervals.icu-workouts (voorbeeld in `icu-sample.js`). Het `<script>`-blok wordt met `vm.runInNewContext` geladen (zie `load-app.js`); er is geen browser nodig. |
| `e2e.test.js` | Playwright (viewport 390×844), met de mock-loopband uit `WORKOUT_BUILDER.md`. Die heeft twee toevoegingen: `window.__ignoreStop = n` laat de band de eerste n stopcommando's negeren, en `window.__stopRejected = true` bootst de KingSmith na (Stop `08 01` → "Control not permitted", Pauze `08 02` werkt). `npm test` draait de e2e-tests in Chromium én, via `e2e-webkit.cjs`, in WebKit (de engine van Bluefy/Safari). Getest wordt o.a. STOP terwijl er een melding in beeld is, STOP direct na Start, STOP vanuit pauze en een band die de eerste stop negeert. Test de builder via de UI, alle sjablonen, de lijstacties, de waarschuwing bij niet-opgeslagen wijzigingen, een volledige workout tegen de mock (commandovolgorde en stapwissels) en de pauze op wandelsnelheid en de Intervals.icu-import (met een nagebootste API). Ook controleert hij dat er geen `pageerror`s of console errors zijn. Screenshots komen in `tests/screenshots/`. |

## Draaien

Alleen de unittests (geen installatie nodig):

```sh
node --test tests/unit.test.js
```

Alles, inclusief Playwright (eenmalig installeren, de browser komt in `tests/node_modules`):

```sh
cd tests
npm install
PLAYWRIGHT_BROWSERS_PATH=0 npx playwright install chromium webkit
PLAYWRIGHT_BROWSERS_PATH=0 npm test
```

In PowerShell gebruik je `$env:PLAYWRIGHT_BROWSERS_PATH = '0'` in plaats van het voorvoegsel `PLAYWRIGHT_BROWSERS_PATH=0`.

De regressietest draait een korte workout van ongeveer 15 seconden in echte tijd af. De hele suite (beide engines) duurt een paar minuten. Met `node webkit-check.js <url>` controleer je snel een (live) versie in WebKit.
