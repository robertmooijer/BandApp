# Loopband

Webapp (één `index.html`, geen build-stap) die een KingSmith X218 aanstuurt via Web Bluetooth (FTMS). De app draait op de iPhone in **Bluefy** en wordt gehost op **GitHub Pages**.

## Gebruik op de iPhone

1. Installeer [Bluefy](https://apps.apple.com/app/bluefy-web-ble-browser/id1492822055) uit de App Store.
2. Open in Bluefy de GitHub Pages-URL van deze repo (`https://<gebruiker>.github.io/<repo>/`).
3. Sluit de KS Fit-app helemaal af (omhoog vegen in de app-wisselaar). De band accepteert maar één Bluetooth-verbinding tegelijk.
4. Tik op **Verbind** en kies de band.

Tip: via het deelmenu van Bluefy kun je de pagina als favoriet opslaan.

## Training

- Bovenaan staat een **mini-profiel** van de hele workout. Afgeronde stappen zijn gedimd, de huidige stap licht op, en een witte lijn loopt mee op je positie. Rechtsboven staat de verstreken en de totale tijd.
- De resterende tijd (of afstand) van de stap staat in een **ring** in de kleur van de zone. Op het label rechtsboven staat de zone, of "Vrij tempo" of "Vaste snelheid".
- **− / +** passen de snelheid aan met de stapgrootte uit Instellingen.
- Bij **Eigen tempo** typ je een tempo in min/km, bijvoorbeeld `5:30` of `530`. De app rekent dat om naar km/u en stuurt het naar de band. Net als − / + geldt het tot de volgende stap.
- **STOP** staat altijd onderin in beeld.
- **Vooraf versnellen**: de band heeft tijd nodig om op te trekken (de KingSmith ongeveer 0,3 km/u per seconde). Is de volgende stap sneller, dan stuurt de app de nieuwe snelheid zoveel eerder als de band erover doet, zodat hij bij de wissel op tempo is. Afremmen gebeurt op de wissel zelf, zodat een werkblok niet korter wordt. Uit te zetten bij Instellingen.
  - Hoe lang de band erover doet, leest de app af van een **vaste optrekcurve**. Die leg je één keer vast met de standaardworkout **"Test: optrekken band"** (4 minuten: 1:30 op 6 km/u, dan in één keer naar 16 km/u, daarna uitlopen). Let op: de KingSmith meldt als snelheid de *gevraagde* snelheid, niet de werkelijke. Daarom legt de test van elke melding de tijd, de gemelde snelheid én de **afgelegde afstand** vast, en berekent de app de echte snelheid uit de toename van de afstand. Volgt ook de afstand de gevraagde snelheid, dan gebruikt de app jouw **tik** op de knop "Band loopt nu op 16 km/u – tik hier" (tijdens het optrekblok) en legt een rechte curve vast. Met Diagnose → **Kopieer curve** kopieer je de curve en alle meetgegevens van de test.
  - Voor een sprong (bijvoorbeeld 12,5 → 15,4 km/u) kijkt de app hoe lang de band er volgens de curve over deed, plus de reactietijd. Boven 16 km/u rekent hij door met de laatste helling van de curve. Duurt het langer dan de stap ervoor, dan begint hij aan het begin van die stap.
  - **Ingebouwd**: de app heeft de curve van de KingSmith X18 al ingebouwd (vastgelegd op 4-12-2026: 6 → 16 km/u in 30,6 s, ≈ 0,33 km/u per seconde). Elk apparaat gebruikt die automatisch; je hoeft de test niet te lopen. Voorbeelden: 12,5 → 15,4 km/u 8,9 s vooraf, 5,5 → 17,5 km/u 36,7 s vooraf.
  - Loop je de test op een apparaat, dan geldt daar die nieuwe curve. De curve verandert verder niet vanzelf; met Diagnose → Curve wissen val je terug op de ingebouwde curve.
  - Op **Diagnose** staan de curve (tijd tot 8, 10, 12, 14 en 16 km/u) en de laatste versnellingen, met per sprong hoeveel te vroeg of te laat de band op tempo was.

## Workouts maken

Op het tabblad **Workouts** staan alle workouts, zowel de standaardworkouts als je eigen. Per workout zie je de geschatte tijd, de afstand en het aantal stappen.

- **Bewerken** opent de builder. Een standaardworkout is alleen-lezen: bewerken maakt een kopie met "(eigen)" achter de naam.
- **Dupliceren** maakt direct een kopie.
- **Verwijderen** kun je via de melding onderin nog **ongedaan maken**.
- **+ Nieuw** biedt de keuze tussen een lege workout en een sjabloon.
- **Importeer .json** en **Kopieer alles** werken zoals voorheen.

### De builder

- Bovenaan staan de naam, de geschatte totale tijd, de afstand en het aantal stappen, die live worden bijgewerkt.
- Het **snelheidsprofiel** laat de snelheid over de tijd zien, met een kleur per zone: Rustig blauw, AeT groen, CS geel, VO2max rood. Grijs betekent een vrij tempo of een vrije snelheid. Tik op een balk om naar het bijbehorende blok te springen.
- **Stapblok** (tik op de kop om het open te klappen):
  - een label;
  - **Tijd** (minuten en seconden) of **Afstand** (meters);
  - **Zone**, **Tempo** (min/km) of **Snelheid** (km/u);
  - optioneel een **delta** in km/u.

  Onder het blok staat het resulterende tempo en de snelheid die naar de band gaat. Een tempo in min/km wordt automatisch omgerekend naar km/u, want de band werkt in km/u. Een tempo mag je typen als `4:30`, `4.30`, `4,30` of `430`.
- **Herhalingsblok**: een aantal (1–100) met een eigen lijst stappen. De builder ondersteunt één niveau nesting. Een workout met diepere nesting opent in de JSON-weergave.
- Met ↑ ↓ verplaats je een blok. Dupliceren en verwijderen staan in het opengeklapte blok.
- **+ Stap** neemt de instellingen van de vorige stap over.
- Fouten verschijnen bij het blok zelf. Zolang de workout ongeldig is, staat **Opslaan** uit.
- Met de knop **JSON** wissel je naar de tekstweergave. Beide weergaven blijven gelijk. Met ongeldige JSON kun je niet terug naar de blokken.
- Wil je met niet-opgeslagen wijzigingen weg (via Annuleren of een ander tabblad), dan vraagt de app eerst of je ze wilt weggooien.

### Sjablonen

Een sjabloon maakt een workout uit een paar parameters en opent die daarna in de builder; er wordt nog niets opgeslagen. Bij elk tempo kies je een zone, een vrij tempo of een vrije snelheid. Inlopen (standaard 10 min) en uitlopen (standaard 5 min) in zone Rustig zijn optioneel.

| Sjabloon | Parameters | Voorbeeldnaam |
|---|---|---|
| Duurloop | duur, tempo | Duurloop 40′ Rustig |
| Intervallen op tijd | aantal, werkduur, werktempo, hersteltijd, hersteltempo | Intervallen 6×3′ VO2max |
| Intervallen op afstand | aantal, werkafstand, werktempo, herstel (tijd of afstand), hersteltempo | Intervallen 5×1 km CS |
| Blokken | aantal, blokduur, tempo, pauze, tempo pauze | Blokken 2×15′ AeT |
| Progressieve duurloop | totale duur, starttempo, eindtempo, aantal treden | Progressief 45′ 10,9→13,3 km/u |
| Piramide | werkduren in minuten (`1,2,3,2,1`), werktempo, herstel × werkduur, hersteltempo | Piramide 1-2-3-2-1′ CS |
| Ramptest | startsnelheid, ophoging, traplengte (s), maximumsnelheid | Ramptest 10→18 km/u (+0,5/60 s) |

- **Progressieve duurloop**: de snelheid loopt lineair op en wordt afgerond op 0,1 km/u.
- **Piramide**: na de laatste werkduur volgt geen herstel.
- **Ramptest**: de snelheid gaat nooit boven het maximum. Valt het maximum niet precies op een trede, dan is de laatste trede de hoogste die eronder blijft.

### JSON-formaat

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

- Elke stap heeft precies één van `duration` (`"mm:ss"`, `"u:mm:ss"` of seconden) en `distance` (meters).
- Elke stap heeft precies één van `speed` (km/u), `pace` (`"m:ss"` per km) en `zone` (`Rustig`, `AeT`, `CS`, `VO2max`; de tempo's stel je in bij Instellingen).
- `delta` (km/u erbij of eraf) is optioneel.
- Herhalingen schrijf je als `{ "repeat": n, "steps": [...] }`; ze mogen genest worden.

Eigen workouts worden in de browser bewaard (`localStorage`, key `lb.workouts`).

### Uit Intervals.icu

Geplande workouts uit je Intervals.icu-kalender kun je direct overnemen.

1. Maak op intervals.icu een API-sleutel aan: **Settings → Developer Settings**.
2. Vul die in de app in bij **Instellingen → Intervals.icu API-sleutel**. Het athlete-ID mag leeg blijven; dan wordt het account van de sleutel gebruikt. De sleutel wordt alleen op dit apparaat bewaard en alleen naar intervals.icu gestuurd.
3. Tik op **Workouts → Uit Intervals.icu**. Je ziet de geplande workouts van een week terug tot twee weken vooruit; kies **Open in builder**, controleer de stappen en druk op **Opslaan**.

Zo wordt een workout omgezet:
- Het doel van elke stap bepaalt de app in deze volgorde:
  1. de snelheid die Intervals.icu zelf heeft omgerekend;
  2. een tempo als **percentage van je drempeltempo**, omgerekend met het drempeltempo uit Intervals.icu, of met je **CS-tempo uit de app** als Intervals.icu dat niet meegeeft (critical speed is in feite je drempeltempo);
  3. een absoluut tempo (s/km, s/mijl);
  4. een tempozone, hartslag of vermogen: dan kiest de app een passende zone (Rustig, AeT, CS of VO2max). Dat is een schatting.
- Wanneer stap 2 (met het CS-tempo) of stap 4 is gebruikt, meldt de app dat boven de builder, zodat je het kunt controleren.
- Herhalingen blijven herhalingen. Stappen op afstand blijven op afstand.
- Een oplopend tempo (ramp) wordt opgedeeld in treden van ongeveer een minuut.
- Een stap zonder enig doel krijgt zone Rustig, en een stap "tot lap-knop" wordt 5:00.
- Met **Kopieer ruwe data** kopieer je de stappen zoals Intervals.icu ze aanlevert, handig als iets niet klopt.
- Een workout zonder stappen (alleen een beschrijving) kan niet worden overgenomen.

## Pauze

Bij **Pauze** blijft de band standaard op wandelsnelheid draaien (3,0 km/u) in plaats van helemaal te stoppen. Bij **Hervat** gaat hij terug naar de doelsnelheid. Je stelt dit in bij Instellingen → "Snelheid bij pauze". Met 0 stopt de band bij pauze, zoals voorheen. De rode **STOP**-knop staat op het tabblad Training altijd onderin in beeld en zet de band altijd stil. Na STOP controleert de app of de band echt afremt; zo niet, dan stuurt hij opnieuw (andere) stopcommando's en waarschuwt hij als de band blijft draaien. Sommige banden, waaronder de KingSmith X18, weigeren het FTMS-commando Stop ("Control not permitted") maar accepteren Pauze; de app schakelt dan direct over op Pauze en onthoudt dat voor de rest van de sessie. Dat geldt ook voor het stoppen aan het einde van een workout.

## Buitencorrectie

Op een loopband voelt hetzelfde tempo vaak lichter dan buiten. Met de schakelaar **Buitencorrectie** op het tabblad Training gaat er bij elke stap van elke workout (ook geïmporteerde) standaard **+0,5 km/u** bij. Je kunt hem ook tijdens een training aan- of uitzetten; de band past zich direct aan. De grootte stel je in bij Instellingen → "Buitencorrectie" (van −3 tot +3 km/u). De schatting van tijd en afstand in de lijst houdt hier geen rekening mee.

## Tests

Zie [tests/README.md](tests/README.md).
