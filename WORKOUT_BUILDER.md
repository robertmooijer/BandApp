# Opdracht: workout builder + sjablonen voor de loopband-app

## Context

`index.html` is een self-contained webapp (vanilla HTML/CSS/JS, geen build-stap, geen dependencies) die een KingSmith X218 loopband aanstuurt via Web Bluetooth (FTMS, service `0x1826`). De app draait op een iPhone in **Bluefy** (WKWebView, iOS 16+), gehost op **GitHub Pages**.

Huidige opbouw van `index.html`:

| Onderdeel | Waar |
|---|---|
| Pure functies | `parseDuration`, `parsePace`, `flattenWorkout`, `resolveSpeed`, `clampSpeed`, `estimateWorkout`, `fmtTime`, `fmtPace`, `fmtKm` |
| BLE | `class Treadmill` (control point-wachtrij, `setSpeed`, `start`, `stop`, `pause`, `emergencyStop`) |
| Runner | `run`-object, `startOrResume`, `advance`, `tick`, `render` |
| Workouts | `PRESETS` (vast), `customWorkouts` in `localStorage['lb.workouts']`, `allWorkouts()`, `fillSelects()` |
| Instellingen | `settings` in `localStorage['lb.settings']`; zones `Rustig`, `AeT`, `CS`, `VO2max` als tempo `m:ss` |
| Tabbladen | Training, Workouts (nu: JSON-textarea-editor), Instellingen, Diagnose |

### Workout-schema (moet compatibel blijven)

```json
{
  "name": "CS 5×1 km",
  "steps": [
    { "label": "Inlopen", "duration": "12:00", "zone": "Rustig" },
    { "repeat": 5, "steps": [
      { "label": "1 km", "distance": 1000, "zone": "CS" },
      { "label": "Dribbel", "duration": "2:00", "speed": 9 }
    ]},
    { "label": "Uitlopen", "duration": "8:00", "pace": "5:30" }
  ]
}
```

- Per stap precies één van `duration` (`"mm:ss"`, `"u:mm:ss"` of seconden) en `distance` (meters).
- Per stap precies één van `speed` (km/u), `pace` (`"m:ss"`/km) en `zone`. Optioneel `delta` (km/u).
- `repeat` + `steps` mag genest worden. `flattenWorkout()` is de validator en de enige bron van waarheid.

## Doel

Het typen van JSON vervangen door:

1. **Visuele builder**: workouts bouwen en bewerken met blokken, op een telefoonscherm.
2. **Sjablonen**: veelgebruikte sessies genereren uit een paar parameters, en daarna eventueel verfijnen in de builder.

Beide produceren hetzelfde schema en slaan op in `lb.workouts`.

## 1. Visuele builder

### Workoutlijst (tabblad Workouts)
- Een lijst met alle workouts, zowel standaard als eigen. Per workout staan naam, totale tijd en afstand erbij.
- Acties per workout: **Bewerken**, **Dupliceren** en **Verwijderen**. Verwijderen vraagt om bevestiging of biedt een undo-toast.
- Standaardworkouts zijn alleen-lezen. Bewerken maakt een kopie met "(eigen)" achter de naam; dat gedrag bestaat al.
- De knop **Nieuw** biedt de keuze tussen een lege workout en een sjabloon (zie §2).

### Editorscherm
- Bovenaan staat de naam als bewerkbaar veld, met daaronder live de totale tijd, afstand en het aantal stappen (via `estimateWorkout`).
- Daaronder komt het **snelheidsprofiel**: een inline SVG zonder libraries.
  - x-as is de tijd. Stappen op afstand worden omgerekend met hun doelsnelheid.
  - y-as is de snelheid. Herhalingen worden uitgeschreven, net als bij `flattenWorkout`.
  - Kleur per zone, met een neutrale kleur voor `speed`/`pace`.
  - Tikken op een balk scrollt naar het bijbehorende blok (nice-to-have).
- Daaronder de **blokkenlijst**:
  - **Stapblok:** label; keuze tijd of afstand; waarde; keuze zone, tempo of snelheid; waarde; optioneel delta.
    - Tijd invoeren met aparte velden voor minuten en seconden (`inputmode="numeric"`), afstand in meters.
    - Zone kiezen via segmented buttons met de vier zones. Toon ernaast het resulterende tempo en de snelheid, op basis van de huidige zone-instellingen en `clampSpeed`.
  - **Herhalingsblok:** aantal (stepper 1–100) en een eigen lijst stapblokken.
    - De UI ondersteunt één niveau nesting.
    - Een geladen workout met diepere nesting opent in de JSON-weergave, met een korte melding.
  - **Acties per blok:** omhoog, omlaag, dupliceren en verwijderen. Gebruik géén HTML5 drag-and-drop; dat werkt niet met touch op iOS. Slepen via pointer events mag als extra, naast de knoppen en niet in plaats daarvan.
  - **Onderaan de lijst:** de knoppen "+ Stap" en "+ Herhaling". Een nieuwe stap neemt de instellingen van de vorige stap over.
- **Validatie:** live via `flattenWorkout`. Toon fouten bij het betreffende blok, en zet Opslaan uit zolang de workout ongeldig is.
- **JSON-weergave:** de bestaande textarea blijft bereikbaar via een toggle "JSON". Beide weergaven synchroniseren; ongeldige JSON blokkeert het terugschakelen, met een foutmelding.
- **Opslaan / Annuleren:** bij niet-opgeslagen wijzigingen waarschuwt de app voordat je weggaat (tabwissel of annuleren).
- **Exporteren:** de bestaande import van een .json-bestand blijft, en "Kopieer alles" blijft ook.

## 2. Sjablonen

Een sjabloon is een formulier met parameters dat een workout-object genereert. Dat object opent daarna in de builder; er wordt niet direct opgeslagen. Elk parameterveld heeft een zinnige standaardwaarde. Waar een tempo gevraagd wordt, kun je kiezen tussen een zone en een vrij tempo of vrije snelheid. Inlopen en uitlopen zijn bij elk sjabloon optioneel; standaard is dat 10 min inlopen en 5 min uitlopen in zone Rustig.

| Sjabloon | Parameters | Resultaat |
|---|---|---|
| Duurloop | duur, tempo | inlopen, duur, uitlopen |
| Intervallen op tijd | aantal, werkduur, werktempo, hersteltijd, hersteltempo | inlopen, `repeat`(werk, herstel), uitlopen |
| Intervallen op afstand | aantal, werkafstand, werktempo, herstel (tijd óf afstand), hersteltempo | idem, met afstand |
| Blokken | aantal blokken, blokduur, tempo, korte pauze (tijd, tempo) | idem; standaard 2×15′ AeT met 3′ Rustig |
| Progressieve duurloop | totale duur, starttempo, eindtempo, aantal treden | treden van gelijke duur, met lineair oplopende snelheid (afgerond op 0,1 km/u) |
| Piramide | lijst werkduren (bv. `1,2,3,2,1` min), werktempo, herstel als factor van werkduur (standaard 0,5), hersteltempo | uitgeschreven stappen (geen `repeat`) |
| Ramptest | startsnelheid, ophoging (km/u), traplengte (s), maximumsnelheid | inlopen, treden tot het maximum, uitlopen |

- **Naamgeving:** genereer de naam automatisch, bijvoorbeeld "Intervallen 6×3′ VO2max" of "Ramptest 10→18 km/u (+0,5/60 s)". De naam blijft daarna te bewerken.
- **Code:** zet de sjabloonfuncties als pure functies apart, bijvoorbeeld `TEMPLATES = [{ id, name, params: [...], build(params) → workout }]`. Zo kunnen ze in Node getest worden.

## Randvoorwaarden

- **Opzet:** alles blijft in één `index.html`. Geen frameworks, geen CDN's, geen build-stap.
- **Bestaande code:** laat de BLE-code (`Treadmill`) en de runner functioneel ongewijzigd. Raak alleen aan wat nodig is voor de lijsten en de selectie. De workout-select op het tabblad Training moet nieuwe of gewijzigde workouts direct tonen.
- **Opslag:** gebruik dezelfde `localStorage`-keys. Bestaande eigen workouts moeten blijven werken. Zet alle storage-toegang in try/catch, zoals nu.
- **Mobiel en iOS:**
  - Lettergrootte op invoervelden ≥16px, anders zoomt iOS in.
  - Touch targets ≥44px.
  - Respecteer `env(safe-area-inset-*)`.
  - Geen hover-afhankelijke UI.
- **Stijl:** gebruik de bestaande donkere stijl en de CSS-variabelen.
- **Taal:** Nederlandse UI-teksten; code en identifiers in het Engels.

## Testen

1. **Node (pure functies).** Haal het `<script>`-blok uit `index.html` en draai het met `vm.runInNewContext`. Dat werkt al: de init draait alleen als `document` bestaat. Test:
   - elk sjabloon met standaardparameters → `flattenWorkout` slaagt, en het aantal stappen en de totale tijd kloppen;
   - randgevallen: aantal 1, ramp met een maximum dat niet precies op een trede valt, piramide met één waarde;
   - de round-trip builder-state → JSON → builder-state is verliesvrij.
2. **Playwright (headless Chrome, viewport 390×844).**
   - Bouw een workout via de UI met minstens één stap op tijd, één herhaling met een stap op afstand, en een zone en een vrij tempo. Sla op, controleer dat hij in de select op Training staat, en vergelijk de opgeslagen JSON met wat je verwacht.
   - Maak een workout uit elk sjabloon, pas één veld aan in de builder en sla op.
   - Controleer dat er geen `pageerror`s of console errors zijn.
   - Maak screenshots van de lijst, de editor en het sjabloonformulier.
3. **Regressie.** Draai een workout af tegen de mock-loopband hieronder. Controleer de volgorde van de commando's (`00`, `07`, `02 …`, en `08 01` aan het eind) en de stapwissels.

Zet de tests in `tests/`, met een korte `tests/README.md` die uitlegt hoe je ze draait.

### Mock-loopband voor Playwright (`page.add_init_script`)

```js
(() => {
  const log = window.__cmds = [];
  let speed = 0, target = 0, dist = 0;
  const mk = uuid => { const ls = []; return { uuid, properties: {}, ls,
    addEventListener: (t, f) => ls.push(f), startNotifications: async () => {},
    emit(b) { const dv = new DataView(new Uint8Array(b).buffer); ls.forEach(f => f({ target: { value: dv } })); },
    readValue: async () => new DataView(new Uint8Array([100,0,8,7,10,0]).buffer) }; };
  const cp = mk(0x2ad9), td = mk(0x2acd), st = mk(0x2ada), sr = mk(0x2ad4);
  cp.writeValueWithResponse = async buf => { const b = Array.from(buf); log.push(b);
    setTimeout(() => {
      if (b[0] === 0x07) setTimeout(() => { if (!target) target = 1; }, 300);
      if (b[0] === 0x08) target = 0;
      if (b[0] === 0x02) target = (b[1] | b[2] << 8) / 100;
      cp.emit([0x80, b[0], 0x01]);
    }, 50); };
  setInterval(() => {
    speed = speed < target ? Math.min(target, speed + 1.5) : Math.max(target, speed - 1.5);
    dist += speed / 3.6 * 0.25;
    const v = Math.round(speed * 100), d = Math.round(dist);
    td.emit([0x04, 0x00, v & 255, v >> 8, d & 255, (d >> 8) & 255, d >> 16]);
  }, 250);
  const chars = { 0x2ad9: cp, 0x2acd: td, 0x2ada: st, 0x2ad4: sr };
  const dev = { name: 'KS-X218', id: 'mock', addEventListener() {}, removeEventListener() {},
    gatt: { connected: true, connect: async () => ({ getPrimaryService: async () => ({ getCharacteristic: async u => chars[u] }) }) } };
  navigator.bluetooth = { requestDevice: async () => dev };
})();
```

## Oplevering

- Werk op een feature-branch en open een PR naar `main` met een korte beschrijving en de screenshots.
- Lever een bijgewerkte `index.html` op, plus de map `tests/`.
- Voeg in `README.md` een sectie "Workouts maken" toe over de builder, de sjablonen en het JSON-formaat.

## Buiten scope

- Import uit Intervals.icu (volgt later).
- Wijzigingen aan de Bluetooth-protocollaag.
- Synchronisatie tussen apparaten.
