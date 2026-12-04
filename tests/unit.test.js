// Unittests voor de pure functies (sjablonen en builder-state). Draaien: node --test tests/unit.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./load-app');

const app = loadApp();
const ZONES = app.DEFAULT_SETTINGS.zones;
const RANGE = { min: 1, max: 18, inc: 0.1 };
// Objecten uit de vm-context hebben een ander prototype; vergelijk via JSON.
const j = x => JSON.parse(JSON.stringify(x));
const tplById = id => app.TEMPLATES.find(t => t.id === id);
const build = (id, over = {}) => {
  const t = tplById(id);
  return t.build(Object.assign(app.templateDefaults(t), over), ZONES);
};
const summary = w => {
  const steps = app.flattenWorkout(w);
  return { n: steps.length, s: Math.round(app.estimateWorkout(steps, ZONES, RANGE).seconds), steps };
};

test('sjablonen met standaardparameters: geldig, juiste aantallen en tijden', () => {
  const expected = {
    easy: { n: 3, s: 600 + 2400 + 300, name: 'Duurloop 40′ Rustig' },
    'int-time': { n: 2 + 6 * 2, s: 600 + 6 * (180 + 120) + 300, name: 'Intervallen 6×3′ VO2max' },
    'int-dist': { n: 2 + 5 * 2, s: 600 + 5 * (240 + 120) + 300, name: 'Intervallen 5×1 km CS' },
    blocks: { n: 2 + 2 * 2, s: 600 + 2 * (900 + 180) + 300, name: 'Blokken 2×15′ AeT' },
    progressive: { n: 2 + 5, s: 600 + 2700 + 300, name: 'Progressief 45′ 10,9→13,3 km/u' },
    pyramid: { n: 2 + 5 + 4, s: 600 + 9 * 60 + 4 * 60 + 300, name: 'Piramide 1-2-3-2-1′ CS' },
    ramp: { n: 2 + 17, s: 600 + 17 * 60 + 300, name: 'Ramptest 10→18 km/u (+0,5/60 s)' },
  };
  assert.equal(app.TEMPLATES.length, Object.keys(expected).length);
  for (const t of app.TEMPLATES) {
    const w = build(t.id);
    const { n, s } = summary(w);
    assert.equal(w.name, expected[t.id].name, t.id);
    assert.equal(n, expected[t.id].n, `${t.id}: aantal stappen`);
    assert.equal(s, expected[t.id].s, `${t.id}: totale tijd`);
  }
});

test('sjablonen: standaard inlopen 10 min en uitlopen 5 min Rustig; uit te zetten', () => {
  const w = build('easy');
  assert.deepEqual(j(w.steps[0]), { label: 'Inlopen', duration: '10:00', zone: 'Rustig' });
  assert.deepEqual(j(w.steps[2]), { label: 'Uitlopen', duration: '5:00', zone: 'Rustig' });
  const t = tplById('easy'), p = app.templateDefaults(t);
  p.wu.on = false; p.cd.on = false;
  assert.equal(app.flattenWorkout(t.build(p, ZONES)).length, 1);
});

test('blokken: standaard 2×15′ AeT met 3′ Rustig', () => {
  const w = build('blocks');
  assert.deepEqual(j(w.steps[1]), { repeat: 2, steps: [
    { label: 'Blok', duration: '15:00', zone: 'AeT' },
    { label: 'Pauze', duration: '3:00', zone: 'Rustig' },
  ] });
});

test('randgeval: aantal 1', () => {
  for (const id of ['int-time', 'int-dist', 'blocks']) {
    const w = build(id, { n: 1 });
    assert.equal(summary(w).n, 2 + 2, id);
  }
  const prog = build('progressive', { n: 1 });
  const { steps } = summary(prog);
  assert.equal(steps.length, 3);
  assert.equal(steps[1].durationS, 2700);
});

test('randgeval: ramp met maximum dat niet op een trede valt', () => {
  const w = build('ramp', { start: 10, inc: 0.75, max: 12, wu: { on: false }, cd: { on: false } });
  const speeds = app.flattenWorkout(w).map(s => s.spec.speed);
  assert.deepEqual(j(speeds), [10, 10.75, 11.5]); // 12,25 zou boven het maximum komen
  assert.equal(w.name, 'Ramptest 10→11,5 km/u (+0,75/60 s)');
  assert.ok(speeds.every(v => v <= 12));
});

test('randgeval: piramide met één waarde', () => {
  const w = build('pyramid', { list: '4' });
  const { steps } = summary(w);
  assert.equal(steps.length, 3); // inlopen, werk, uitlopen; geen herstel na de laatste
  assert.equal(steps[1].durationS, 240);
  assert.equal(w.name, 'Piramide 4′ CS');
  assert.ok(!w.steps.some(s => s.repeat), 'piramide gebruikt geen repeat');
});

test('progressief: lineair oplopend, afgerond op 0,1 km/u', () => {
  const w = build('progressive', { wu: { on: false }, cd: { on: false } });
  const speeds = j(app.flattenWorkout(w).map(s => s.spec.speed));
  assert.deepEqual(speeds, [10.9, 11.5, 12.1, 12.7, 13.3]);
});

test('sjablonen: vrij tempo en vrije snelheid', () => {
  const w = build('int-time', { workInt: { mode: 'pace', zone: 'CS', pace: '3.45', speed: null }, restInt: { mode: 'speed', zone: 'Rustig', pace: '', speed: 9 } });
  assert.equal(w.name, 'Intervallen 6×3′ 3:45/km');
  assert.deepEqual(j(w.steps[1].steps), [
    { label: 'Werk', duration: '3:00', pace: '3:45' },
    { label: 'Herstel', duration: '2:00', speed: 9 },
  ]);
  const d = build('int-dist', { rest: { measure: 'distance', seconds: 120, meters: 400 } });
  assert.deepEqual(j(d.steps[1].steps[1]), { label: 'Herstel', distance: 400, zone: 'Rustig' });
});

test('sjablonen: ongeldige parameters geven een nette fout', () => {
  assert.throws(() => build('int-time', { n: 0 }), /Aantal/);
  assert.throws(() => build('ramp', { max: 8 }), /Maximumsnelheid/);
  assert.throws(() => build('pyramid', { list: '1,x,2' }), /Werkduren/);
  assert.throws(() => build('easy', { int: { mode: 'pace', pace: '9:99' } }), /Tempo/);
});

test('round-trip builder-state → JSON → builder-state is verliesvrij', () => {
  const states = [];
  for (const p of app.PRESETS) states.push(app.workoutToState(p));
  for (const t of app.TEMPLATES) states.push(app.workoutToState(build(t.id)));
  // Een met de hand opgebouwde state met alle varianten (ook delta, label leeg, afstand, snelheid)
  const s = { name: 'Handmatig', blocks: [app.newStep(null), app.newRepeat()] };
  s.blocks[0].label = 'Inlopen'; s.blocks[0].delta = -0.3;
  app.setMeasure(s.blocks[1].steps[0], 'distance', ZONES);
  app.setTarget(s.blocks[1].steps[1], 'speed', ZONES);
  const extra = app.newStep(s.blocks[0]);
  extra.label = ''; app.setTarget(extra, 'pace', ZONES); extra.delta = 0.5;
  s.blocks.push(extra);
  states.push(s);
  for (const st of states) {
    const json = JSON.parse(JSON.stringify(app.stateToWorkout(st)));
    app.flattenWorkout(json);
    assert.deepEqual(j(app.workoutToState(json)), j(st), st.name);
  }
});

test('JSON → state → JSON behoudt de betekenis van bestaande workouts', () => {
  for (const p of app.PRESETS) {
    const back = app.stateToWorkout(app.workoutToState(p));
    assert.deepEqual(j(app.flattenWorkout(back)), j(app.flattenWorkout(p)), p.name);
  }
  const w = { name: 'Seconden', steps: [{ duration: 90, speed: 8 }, { label: 'L', duration: '1:00:00', pace: '6:00' }] };
  assert.deepEqual(j(app.stateToWorkout(app.workoutToState(w))),
    { name: 'Seconden', steps: [{ duration: '1:30', speed: 8 }, { label: 'L', duration: '1:00:00', pace: '6:00' }] });
});

test('diepere nesting geeft NestingError', () => {
  const w = { name: 'Diep', steps: [{ repeat: 2, steps: [{ repeat: 2, steps: [{ duration: '1:00', speed: 8 }] }] }] };
  app.flattenWorkout(w); // geldig voor de app
  assert.throws(() => app.workoutToState(w), e => e instanceof app.NestingError);
});

test('validateBlocks: fouten per blok, paden 0-gebaseerd', () => {
  const s = { name: 'X', blocks: [app.newStep(null), app.newRepeat()] };
  s.blocks[0].seconds = 0;
  s.blocks[1].steps[1].target = 'pace'; s.blocks[1].steps[1].zone = null; s.blocks[1].steps[1].pace = '7:7';
  s.blocks[1].repeat = 0;
  const v = app.validateBlocks(s);
  assert.deepEqual(Object.keys(v.errs).sort(), ['0', '1', '1.1']);
  assert.match(v.errs['1.1'], /pace/);
  assert.ok(v.global);
});

test('profiel: herhalingen uitgeschreven, afstand omgerekend met doelsnelheid', () => {
  const st = app.workoutToState(app.PRESETS[3]); // CS 5×1 km
  const prof = app.profileSegments(st, ZONES, RANGE);
  assert.equal(prof.segs.length, 1 + 5 * 2 + 1);
  assert.equal(Math.round(prof.segs[1].t1 - prof.segs[1].t0), 240); // 1 km op 15 km/u
  assert.equal(prof.segs[1].zone, 'CS');
  assert.equal(prof.segs[2].zone, null); // speed → neutraal
  assert.equal(prof.segs[1].path, '1.0');
  const est = app.estimateWorkout(app.flattenWorkout(app.PRESETS[3]), ZONES, RANGE).seconds;
  assert.ok(Math.abs(prof.total - est) < 1e-6);
});

test('nieuwe stap neemt instellingen van de vorige over', () => {
  const r = app.newRepeat();
  const prev = app.lastStepOf([app.newStep(null), r]);
  assert.equal(prev, r.steps[1]);
  const n = app.newStep(prev);
  assert.deepEqual(j(n), j(prev));
  assert.notEqual(n, prev);
});

test('normalizePace', () => {
  assert.equal(app.normalizePace('4.30'), '4:30');
  assert.equal(app.normalizePace('4,30'), '4:30');
  assert.equal(app.normalizePace('430'), '4:30');
  assert.equal(app.normalizePace(' 5:05 '), '5:05');
});

test('Intervals.icu: event met resolve=true → workout', () => {
  const sample = require('./icu-sample');
  const { workout, warnings } = app.icuToWorkout(sample);
  const w = j(workout);
  assert.equal(w.name, 'Drempel 3×8′');
  // Oplopend inlopen: 10 treden van 1 min, tempo lineair van 2,8 naar 3,2 m/s (midden van elke trede)
  const ramp = w.steps.slice(0, 10);
  assert.deepEqual(ramp.map(s => s.duration), Array(10).fill('1:00'));
  assert.equal(ramp[0].label, 'Inlopen 1/10');
  assert.equal(ramp[0].pace, '5:55'); // 1000 / 2.82 m/s = 354,6 s
  assert.equal(ramp[9].pace, '5:14'); // 1000 / 3.18 m/s = 314,5 s
  assert.deepEqual(w.steps[10], { repeat: 3, steps: [
    { label: 'Drempel', duration: '8:00', pace: '4:10' },
    { label: 'Herstel', duration: '2:00', pace: '6:40' },
  ] });
  assert.deepEqual(w.steps[11], { distance: 1000, pace: '5:00' });
  assert.deepEqual(w.steps[12], { label: 'Uitlopen', duration: '5:00', zone: 'Rustig' }); // alleen HR-doel
  assert.deepEqual(w.steps[13], { duration: '5:00', pace: '6:40' }); // tot lap-knop
  assert.equal(warnings.length, 3);
  assert.match(warnings[0], /1 van de 6 stappen: alleen een hartslagdoel/); // uitlopen met %lthr 70 → Rustig
  app.flattenWorkout(w);
  // Opent in de builder (één niveau nesting)
  app.workoutToState(w);
});

test('Intervals.icu: workout zonder stappen geeft nette fout', () => {
  assert.throws(() => app.icuToWorkout({ name: 'Leeg', workout_doc: { steps: [] } }), /geen stappen/);
  assert.throws(() => app.icuToWorkout({ name: 'Geen doc' }), /geen stappen/);
});

test('Bluetooth-hulpfuncties: uuid16 en describeError', () => {
  assert.equal(app.uuid16(0x1826), '00001826-0000-1000-8000-00805f9b34fb');
  assert.equal(app.uuid16('0000FFF0-0000-1000-8000-00805F9B34FB'), '0000fff0-0000-1000-8000-00805f9b34fb');
  assert.equal(app.describeError(new Error('kapot')), 'Error: kapot');
  assert.equal(app.describeError({ name: 'SecurityError', message: 'Niet toegestaan', code: 18 }), 'SecurityError: Niet toegestaan: code 18');
  assert.equal(app.describeError('Bluetooth uit'), 'string: Bluetooth uit');
  assert.equal(app.describeError(undefined), 'onbekende fout (leeg)');
  assert.equal(app.describeError({ reason: 'x' }), '{"reason":"x"}');
});

test('omrekening min/km ↔ km/u (wat naar de band gaat)', () => {
  const band = { min: 1, max: 25, inc: 0.1 }; // de band werkt in stappen van 0,1 km/u
  const exact = { min: 0.1, max: 40, inc: 0.001 };
  const cases = [['6:00', 10.0], ['5:30', 10.9], ['5:00', 12.0], ['4:30', 13.3], ['4:00', 15.0], ['3:32', 17.0], ['3:00', 20.0]];
  for (const [pace, kmh] of cases) {
    assert.equal(app.resolveSpeed({ pace }, ZONES, band), kmh, pace);
    // exact: km/u = 3600 / seconden per km
    const [m, s] = pace.split(':').map(Number);
    assert.ok(Math.abs(app.resolveSpeed({ pace }, ZONES, exact) - 3600 / (m * 60 + s)) < 0.006, pace + ' exact'); // clampSpeed rondt af op 0,01 km/u
  }
});

test('Intervals.icu: tempo als % van drempeltempo, zones, hartslag en vermogen', () => {
  const ev = steps => ({ name: 'T', workout_doc: { steps } });
  // % pace met threshold_pace van Intervals.icu (4:00/km = 4,1667 m/s); 90% → 3,75 m/s → 4:27/km
  let r = app.icuToWorkout({ name: 'T', workout_doc: { threshold_pace: 1000 / 240, steps: [{ duration: 600, pace: { units: '%pace', value: 90 } }] } }, ZONES);
  assert.deepEqual(j(r.workout.steps[0]), { duration: '10:00', pace: '4:27' });
  assert.equal(r.warnings.length, 0);
  // % pace zonder threshold_pace → CS-tempo uit de app (standaard 4:00) als drempel; bereik → midden
  r = app.icuToWorkout(ev([{ duration: 300, pace: { units: '%pace', start: 98, end: 102 } }]), ZONES);
  assert.deepEqual(j(r.workout.steps[0]), { duration: '5:00', pace: '4:00' });
  assert.match(r.warnings[0], /CS-tempo uit de app \(4:00 min\/km\)/);
  // ander CS-tempo in de instellingen
  r = app.icuToWorkout(ev([{ duration: 300, pace: { units: '%pace', value: 100 } }]), Object.assign({}, ZONES, { CS: '4:20' }));
  assert.equal(r.workout.steps[0].pace, '4:20');
  // tempozone, hartslag en vermogen → app-zone
  r = app.icuToWorkout(ev([
    { duration: 60, pace: { units: 'pace_zone', value: 2 } },
    { duration: 60, hr: { units: '%lthr', value: 95 } },
    { duration: 60, hr: { units: 'hr_zone', value: 3 } },
    { duration: 60, power: { units: '%ftp', value: 110 } },
  ]), ZONES);
  assert.deepEqual(j(r.workout.steps.map(s => s.zone)), ['Rustig', 'CS', 'AeT', 'VO2max']);
  assert.equal(r.warnings.length, 3);
  // absoluut tempo in s/km
  r = app.icuToWorkout(ev([{ duration: 60, pace: { units: 'secs/km', value: 285 } }]), ZONES);
  assert.equal(r.workout.steps[0].pace, '4:45');
  // _pace gaat altijd voor
  r = app.icuToWorkout(ev([{ duration: 60, pace: { units: '%pace', value: 50 }, _pace: { value: 4 } }]), ZONES);
  assert.equal(r.workout.steps[0].pace, '4:10');
});

test('Intervals.icu: echte workout (Critical speed piramide, secs/km-bereiken en wandelpauzes)', () => {
  const real = require('./icu-real.json');
  const { workout, warnings } = app.icuToWorkout(real, ZONES);
  const w = j(workout);
  assert.equal(w.name, 'Critical speed piramide');
  assert.equal(w.steps.length, 18);
  // Midden van het bereik: 295–305 s/km → 5:00, 285–295 → 4:50, 275–285 → 4:40, 238–248 → 4:03
  assert.deepEqual(w.steps.slice(0, 5).map(s => [s.duration, s.pace]), [['5:00', '5:00'], ['5:00', '4:50'], ['5:00', '4:40'], ['3:00', '4:03'], ['1:00', '5:00']]);
  assert.deepEqual(w.steps[9], { label: 'Walk', duration: '2:00', speed: 5 });
  assert.deepEqual(w.steps[16], { label: 'Walk', duration: '2:00', speed: 5 });
  assert.deepEqual(w.steps[17], { label: 'Tempo', duration: '6:00', pace: '5:00' });
  assert.ok(w.steps.every(s => s.pace || s.speed), 'geen enkele stap op de terugval-zone');
  assert.deepEqual(j(warnings), ['2 wandel-/ruststappen zonder doel op wandeltempo (5 km/u) gezet.']);
  // Wat naar de band gaat (stappen van 0,1 km/u) en de totale duur
  const steps = app.flattenWorkout(w);
  const kmh = steps.map(s => app.resolveSpeed(s.spec, ZONES, RANGE));
  assert.deepEqual(j(kmh.slice(0, 4)), [12, 12.4, 12.9, 14.8]);
  assert.equal(kmh[9], 5);
  assert.equal(new Set(kmh).size, 5, 'vijf verschillende snelheden in het profiel');
  assert.equal(Math.round(app.estimateWorkout(steps, ZONES, RANGE).seconds), 3300);
});

test('vooraf versnellen: aantal seconden vooraf', () => {
  // Gemeten op de KingSmith: 5,5 → 17,5 km/u duurde 37 s (≈ 0,32 km/u per s)
  assert.equal(Math.round(app.leadSeconds(5.5, 17.5, 0.32) * 10) / 10, 37.5);
  assert.equal(app.leadSeconds(8, 14, 6), 1);
  assert.equal(app.leadSeconds(14, 8, 1), 0, 'afremmen: niet vooraf');
  assert.equal(app.leadSeconds(1, 18, 0.1), 90, 'maximaal 90 s');
  assert.equal(app.leadSeconds(6, 10, undefined), 8, 'zonder meting: 0,5 km/u per s');
});

test('vaste optrekcurve: tijd tussen twee snelheden, reactietijd en doortrekken buiten de curve', () => {
  // Zoals de test hem vastlegt: vanaf 6 km/u; band reageert na 1 s; 1 km/u per s tot 10, daarna 0,25
  const pts = [[0, 6], [1, 6]];
  let v = 6;
  for (let t = 2; v < 16; t++) { v = Math.min(16, v < 10 ? v + 1 : v + 0.25); pts.push([t, v]); }
  const curve = { at: 0, from: 6, to: 16, pts };
  const c = app.prepareCurve(curve);
  assert.ok(Math.abs(c.latency - 1) < 0.01, 'reactietijd 1 s: ' + c.latency);
  const r = x => Math.round(x * 10) / 10;
  // Jouw sprong 12,5 → 15,4: 1 s reactie + 2,9 / 0,25 = 11,6 s → 12,6 s
  assert.equal(r(app.leadSeconds(12.5, 15.4, curve)), 12.6);
  // 8 → 12: 1 + 2 / 1 + 2 / 0,25 = 11 s
  assert.equal(r(app.leadSeconds(8, 12, curve)), 11);
  // boven de curve (16 → 17,5) doorgetrokken met de laatste helling (0,25): 1 + 6 = 7 s
  assert.equal(r(app.leadSeconds(16, 17.5, curve)), 7);
  // onder de curve (4 → 6) met de eerste helling (1): 1 + 2 = 3 s
  assert.equal(r(app.leadSeconds(4, 6, curve)), 3);
  assert.equal(app.leadSeconds(15, 12, curve), 0, 'afremmen: niet vooraf');
  // Metingen die even terugvallen of stilstaan, worden gladgemaakt
  const noisy = { from: 6, to: 10, pts: [[0, 6], [1, 6], [2, 7], [3, 6.9], [4, 8], [5, 8], [6, 9], [7, 10]] };
  assert.ok(app.leadSeconds(6, 10, noisy) > 5 && app.leadSeconds(6, 10, noisy) < 8);
  // Onbruikbaar (geen stijging) → terugval op 0,5 km/u per s
  assert.equal(app.prepareCurve({ pts: [[0, 6], [1, 6], [2, 6]] }), null);
  assert.equal(app.leadSeconds(6, 10, { pts: [[0, 6], [1, 6], [2, 6]] }), 8);
});

/** Testmeldingen zoals de KingSmith ze geeft: gemelde snelheid = gevraagde; afstand volgt de echte band (of niet). */
function kingsmithSamples({ from = 6, to = 16, rate = 0.3, latency = 1, seconds = 50, distFollowsTarget = false } = {}) {
  const samples = [];
  let v = from, d = 1000;
  for (let t = 0; t <= seconds; t++) {
    if (t > latency) v = Math.min(to, v + rate);
    d += (distFollowsTarget ? to : v) / 3.6;
    samples.push([t, to, Math.round(d)]);
  }
  return samples;
}

test('kalibratie: werkelijke snelheid uit de afstandsteller', () => {
  // Constante 12 km/u = 3,33 m/s
  const pts = [];
  for (let t = 0; t <= 10; t++) pts.push([t, Math.round(500 + t * 12 / 3.6)]);
  const sp = app.speedsFromDistance(pts);
  assert.ok(sp.every(([, v]) => Math.abs(v - 12) < 0.8), JSON.stringify(sp));
});

test('kalibratie: curve uit de afstand als de band de gevraagde snelheid meldt', () => {
  // Echte band: 1 s reactie, dan 0,3 km/u per s van 6 naar 16 → ±34 s
  const res = app.curveFromDistance(kingsmithSamples(), 6, 16);
  assert.ok(res.curve, res.reason);
  assert.equal(res.curve.source, 'afstand');
  const total = app.leadSeconds(6, 16, res.curve);
  assert.ok(total > 30 && total < 38, 'hele sprong ±34 s: ' + total);
  const jump = app.leadSeconds(12.5, 15.4, res.curve);
  assert.ok(jump > 8 && jump < 12.5, 'jouw sprong 12,5 → 15,4 ±10 s: ' + jump);
});

test('kalibratie: afstand die de gevraagde snelheid volgt, wordt herkend', () => {
  const res = app.curveFromDistance(kingsmithSamples({ distFollowsTarget: true }), 6, 16);
  assert.equal(res.curve, undefined);
  assert.match(res.reason, /springt net zo snel mee/);
  assert.match(app.curveFromDistance([[0, 16, null], [1, 16, null]], 6, 16).reason, /geen afstand/);
});

test('kalibratie: rechte curve uit een tik', () => {
  const c = app.curveFromTap(6, 16, 34);
  assert.equal(c.source, 'tik');
  assert.equal(Math.round(app.leadSeconds(6, 16, c)), 34);
  assert.equal(Math.round(app.leadSeconds(12.5, 15.4, c) * 10) / 10, 9.9); // 2,9 / (10/34)
});

test('ingebouwde optrekcurve (KingSmith, 4-12-2026): 6 → 16 km/u in 30,6 s', () => {
  const c = app.BUILTIN_ACCEL_CURVE;
  assert.equal(c.from, 6); assert.equal(c.to, 16); assert.equal(c.source, 'tik');
  const r = (a, b) => Math.round(app.leadSeconds(a, b, c) * 10) / 10;
  assert.equal(r(12.5, 15.4), 8.9);  // de sprong uit de praktijk
  assert.equal(r(12, 14.8), 8.6);    // Critical speed piramide
  assert.equal(r(5.5, 17.5), 36.7);  // eerdere waarneming: ±37 s
  assert.equal(r(15, 12), 0);        // afremmen: niet vooraf
});
