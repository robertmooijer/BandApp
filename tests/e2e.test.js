// End-to-end tests met Playwright (headless Chromium, 390×844).
// Draaien: zie tests/README.md
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const playwright = require('playwright');
// E2E_BROWSER=webkit draait dezelfde tests in WebKit (de engine van Bluefy/iOS).
const ENGINE = process.env.E2E_BROWSER || 'chromium';

const APP_URL = pathToFileURL(process.env.APP_FILE || path.join(__dirname, '..', 'index.html')).href;
const SHOTS = path.join(__dirname, 'screenshots', process.env.E2E_BROWSER === 'webkit' ? 'webkit' : '');
fs.mkdirSync(SHOTS, { recursive: true });

// Mock-loopband uit WORKOUT_BUILDER.md. De eerste regel haalt de ingebouwde (alleen-lezen) navigator.bluetooth weg,
// zodat de toewijzing in de mock werkt.
const MOCK = `
Object.defineProperty(navigator, 'bluetooth', { value: undefined, writable: true, configurable: true });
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
      // __stopRejected: KingSmith-gedrag (Stop 08 01 → "Control not permitted", Pauze 08 02 werkt)
      if (window.__stopRejected && b[0] === 0x08 && b[1] === 0x01) { cp.emit([0x80, 0x08, 0x05, 0x01]); return; }
      if (b[0] === 0x08 && !(window.__ignoreStop > 0 && window.__ignoreStop--)) target = 0; // __ignoreStop: test voor een band die stop negeert
      if (b[0] === 0x02) target = (b[1] | b[2] << 8) / 100;
      cp.emit([0x80, b[0], 0x01]);
    }, 50); };
  let last = performance.now();
  setInterval(() => {
    // Rekenen met de werkelijk verstreken tijd (timers lopen in de testbrowser niet precies op 250 ms).
    const now = performance.now(), f = Math.min(4, (now - last) / 250); last = now;
    const step = (window.__accelFn ? window.__accelFn(speed) : (window.__accelTick || 1.5)) * f; // km/u per 250 ms (test voor een trage band)
    const tgt = window.__maxBelt ? Math.min(target, window.__maxBelt) : target; // __maxBelt: band blijft onder het doel steken
    speed = speed < tgt ? Math.min(tgt, speed + step) : Math.max(tgt, speed - step);
    dist += (window.__distFromTarget ? target : speed) / 3.6 * 0.25 * f; // __distFromTarget: afstand volgt de gevraagde snelheid
    const v = Math.round((window.__reportTarget ? target : speed) * 100), d = Math.round(dist); // __reportTarget: meldt de gevraagde snelheid
    td.emit([0x04, 0x00, v & 255, v >> 8, d & 255, (d >> 8) & 255, d >> 16]);
  }, 250);
  const chars = { 0x2ad9: cp, 0x2acd: td, 0x2ada: st, 0x2ad4: sr };
  const dev = { name: 'KS-X218', id: 'mock', addEventListener() {}, removeEventListener() {},
    gatt: { connected: true, connect: async () => ({ getPrimaryService: async () => ({ getCharacteristic: async u => chars[u] }) }) } };
  navigator.bluetooth = { requestDevice: async () => dev };
})();`;

let browser;
test.before(async () => { browser = await playwright[ENGINE].launch(); });
test.after(async () => { if (browser) await browser.close(); });

/** Nieuwe pagina met schone opslag; verzamelt pageerrors en console errors. */
async function openApp(seed) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(MOCK);
  if (seed) await page.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); } }, seed);
  await page.goto(APP_URL);
  return { page, context, errors };
}

const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('lb.workouts') || '[]'));
const trainOptions = page => page.$$eval('#selWorkout option', os => os.map(o => o.textContent));

test('workout bouwen via de UI, opslaan en terugvinden op Training', async () => {
  const { page, context, errors } = await openApp();
  await page.click('nav.tabs button[data-tab=lib]');
  await page.screenshot({ path: path.join(SHOTS, '1-lijst.png'), fullPage: true });

  await page.click('#btnNew');
  await page.click('#newBlank');
  assert.equal(await page.isDisabled('#edSave'), true, 'lege workout kan niet worden opgeslagen');
  await page.fill('#edName', 'UI-test');

  // Stap op tijd met zone
  await page.click('#edAddStep');
  await page.fill('#blk-0 [data-f=label]', 'Inlopen');
  await page.fill('#blk-0 [data-f=min]', '1');
  await page.fill('#blk-0 [data-f=sec]', '30');
  await page.click('#blk-0 [data-act=zone][data-v=AeT]');

  // Herhaling met een stap op afstand en een stap op vrij tempo
  await page.click('#edAddRepeat');
  await page.click('#blk-1 > .bbody > .fieldrow [data-act=rep][data-v="1"]'); // 4 → 5
  await page.click('#blk-1-0 [data-act=toggle]');
  await page.click('#blk-1-0 [data-act=measure][data-v=distance]');
  await page.fill('#blk-1-0 [data-f=meters]', '400');
  await page.click('#blk-1-1 [data-act=toggle]');
  await page.click('#blk-1-1 [data-act=target][data-v=pace]');
  await page.fill('#blk-1-1 [data-f=pace]', '5.15');

  // Ongeldige invoer zet Opslaan uit en toont de fout bij het blok
  await page.fill('#blk-1-0 [data-f=meters]', '');
  assert.equal(await page.isDisabled('#edSave'), true);
  assert.equal(await page.isVisible('#err-1-0'), true);
  await page.fill('#blk-1-0 [data-f=meters]', '400');
  assert.equal(await page.isDisabled('#edSave'), false);
  assert.match(await page.textContent('#edStats'), /11 stappen/);

  // JSON-weergave en terug
  await page.click('#edModeJson');
  const json = JSON.parse(await page.inputValue('#editor'));
  assert.equal(json.steps[1].repeat, 5);
  await page.fill('#editor', '{ kapot');
  await page.click('#edModeBlocks');
  assert.equal(await page.isVisible('#edJsonWrap'), true, 'ongeldige JSON blokkeert terugschakelen');
  assert.match(await page.textContent('#edNotice'), /Ongeldige JSON/);
  await page.fill('#editor', JSON.stringify(json, null, 2));
  await page.click('#edModeBlocks');
  assert.equal(await page.isVisible('#edBlocksWrap'), true);

  await page.click('#blk-0 [data-act=toggle]');
  await page.screenshot({ path: path.join(SHOTS, '2-editor.png'), fullPage: true });

  await page.click('#edSave');
  assert.equal(await page.isVisible('#lib-list'), true);
  assert.deepEqual(await stored(page), [{
    name: 'UI-test',
    steps: [
      { label: 'Inlopen', duration: '1:30', zone: 'AeT' },
      { repeat: 5, steps: [
        { label: 'Werk', distance: 400, zone: 'CS' },
        { label: 'Herstel', duration: '2:00', pace: '5:15' },
      ] },
    ],
  }]);
  assert.ok((await trainOptions(page)).includes('UI-test'));
  await page.screenshot({ path: path.join(SHOTS, '3-lijst-na-opslaan.png'), fullPage: true });

  // Opnieuw laden: blijft bewaard
  await page.reload();
  assert.ok((await trainOptions(page)).includes('UI-test'));
  assert.deepEqual(errors, []);
  await context.close();
});

test('elk sjabloon: maken, één veld aanpassen in de builder, opslaan', async () => {
  const { page, context, errors } = await openApp();
  await page.click('nav.tabs button[data-tab=lib]');
  const ids = await page.evaluate(() => TEMPLATES.map(t => t.id));
  assert.equal(ids.length, 7);
  for (const [i, id] of ids.entries()) {
    await page.click('#btnNew');
    await page.click(`[data-tpl="${id}"]`);
    if (id === 'int-time') await page.evaluate(() => document.getElementById('toast').classList.add('hidden'));
    if (id === 'int-time') await page.screenshot({ path: path.join(SHOTS, '4-sjabloon.png'), fullPage: true });
    assert.equal(await page.isDisabled('#tplOpen'), false, id);
    const genName = await page.textContent('#tplOut .wname');
    await page.click('#tplOpen');
    assert.equal(await page.inputValue('#edName'), genName);
    await page.click('#blk-0 [data-act=toggle]');
    await page.fill('#blk-0 [data-f=label]', 'Aangepast');
    await page.click('#edSave');
    const list = await stored(page);
    assert.equal(list.length, i + 1, id);
    assert.equal(list[i].name, genName);
    assert.equal(list[i].steps[0].label, 'Aangepast');
    assert.ok((await trainOptions(page)).includes(genName));
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test('sjabloonformulier: parameter wijzigen werkt de naam bij; ongeldig zet knop uit', async () => {
  const { page, context, errors } = await openApp();
  await page.click('nav.tabs button[data-tab=lib]');
  await page.click('#btnNew');
  await page.click('[data-tpl="ramp"]');
  await page.fill('[data-k=max] [data-sub=val]', '12');
  assert.equal(await page.textContent('#tplOut .wname'), 'Ramptest 10→12 km/u (+0,5/60 s)');
  await page.fill('[data-k=max] [data-sub=val]', '5');
  assert.equal(await page.isDisabled('#tplOpen'), true);
  await page.click('#tplBack');
  await page.click('[data-tpl="int-time"]');
  await page.click('[data-k=workInt] [data-act=imode][data-v=pace]');
  await page.fill('[data-k=workInt] [data-sub=pace]', '3.50');
  assert.equal(await page.textContent('#tplOut .wname'), 'Intervallen 6×3′ 3:50/km');
  await page.click('[data-k=wu] [data-sub=on]');
  assert.match(await page.textContent('#tplOut .wmeta'), /13 stappen/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('lijst: standaard bewerken maakt kopie, dupliceren, verwijderen met undo, waarschuwing bij weggaan', async () => {
  const { page, context, errors } = await openApp();
  await page.click('nav.tabs button[data-tab=lib]');
  // Standaardworkout bewerken → kopie "(eigen)"
  await page.click('#wList [data-act=edit][data-i="2"]');
  assert.equal(await page.inputValue('#edName'), 'AeT 2×15′ (eigen)');
  await page.click('#edSave');
  assert.equal((await stored(page))[0].name, 'AeT 2×15′ (eigen)');
  // Dupliceren
  await page.click('#wList [data-act=dup][data-i="6"]');
  assert.deepEqual((await stored(page)).map(w => w.name), ['AeT 2×15′ (eigen)', 'AeT 2×15′ (eigen) (kopie)']);
  // Verwijderen + ongedaan maken
  await page.click('#wList [data-act=del][data-i="7"]');
  assert.equal((await stored(page)).length, 1);
  await page.click('#toast .toastbtn');
  assert.equal((await stored(page)).length, 2);
  // Niet-opgeslagen wijzigingen: waarschuwing bij tabwissel
  await page.click('#wList [data-act=edit][data-i="6"]');
  await page.fill('#edName', 'Gewijzigd');
  await page.click('nav.tabs button[data-tab=train]');
  assert.equal(await page.isVisible('#modal'), true);
  await page.click('#modalCancel');
  assert.equal(await page.isVisible('#lib-edit'), true);
  await page.click('#edCancel');
  assert.equal(await page.isVisible('#modal'), true);
  await page.click('#modalOk');
  assert.equal(await page.isVisible('#lib-list'), true);
  assert.equal((await stored(page))[0].name, 'AeT 2×15′ (eigen)');
  // Diepere nesting opent in JSON
  await page.evaluate(() => {
    const w = { name: 'Diep', steps: [{ repeat: 2, steps: [{ repeat: 2, steps: [{ duration: '1:00', speed: 8 }] }] }] };
    localStorage.setItem('lb.workouts', JSON.stringify([w]));
  });
  await page.reload();
  await page.click('nav.tabs button[data-tab=lib]');
  await page.click('#wList [data-act=edit][data-i="6"]');
  assert.equal(await page.isVisible('#edJsonWrap'), true);
  assert.match(await page.textContent('#edNotice'), /herhalingen binnen herhalingen/);
  assert.equal(await page.isDisabled('#edSave'), false);
  assert.deepEqual(errors, []);
  await context.close();
});

const SHORT = {
  name: 'Regressie',
  steps: [
    { label: 'A', duration: '0:03', speed: 8 },
    { repeat: 2, steps: [{ label: 'B', distance: 10, speed: 10 }, { label: 'C', duration: 2, speed: 6 }] },
  ],
};
const spd = kmh => { const v = Math.round(kmh * 100); return [0x02, v & 255, v >> 8]; };

// Langere workout (zelfde naam) voor tests die niet afhankelijk mogen zijn van de snelheid van de testmachine.
const LONG = { name: 'Regressie', steps: [{ label: 'A', duration: '3:00', speed: 8 }, { label: 'B', duration: '3:00', speed: 10 }] };

async function connectAndSelect(page) {
  await page.click('#btnConnect');
  await page.waitForSelector('#conn.on');
  const idx = await page.$$eval('#selWorkout option', os => os.findIndex(o => o.textContent === 'Regressie'));
  await page.selectOption('#selWorkout', String(idx));
}

test('regressie: workout afdraaien tegen de mock-loopband', { timeout: 90000 }, async () => {
  const { page, context, errors } = await openApp({ 'lb.workouts': [SHORT], 'lb.settings': { beep: false } });
  await page.evaluate(() => {
    window.__labels = [];
    new MutationObserver(() => { const t = document.getElementById('stepLabel').textContent; if (window.__labels.at(-1) !== t) window.__labels.push(t); })
      .observe(document.getElementById('stepLabel'), { childList: true, characterData: true, subtree: true });
  });
  await connectAndSelect(page);
  await page.click('#btnStart');
  await page.waitForFunction(() => document.getElementById('stepLabel').textContent.startsWith('Klaar 🎉'), null, { timeout: 60000 });
  await page.waitForFunction(() => window.__cmds.some(c => c[0] === 0x08));
  const cmds = await page.evaluate(() => window.__cmds);
  assert.deepEqual(cmds, [[0x00], [0x07], spd(8), spd(10), spd(6), spd(10), spd(6), [0x08, 0x01]]);
  const labels = (await page.evaluate(() => window.__labels)).filter(l => l !== 'Band start…' && l !== 'Klaar om te starten');
  assert.deepEqual(labels, ['A', 'B 1/2', 'C 1/2', 'B 2/2', 'C 2/2', 'Klaar 🎉']);
  assert.deepEqual(errors, []);
  await context.close();
});

test('pauze: band loopt door op wandelsnelheid in plaats van te stoppen', { timeout: 60000 }, async () => {
  const { page, context, errors } = await openApp({ 'lb.workouts': [LONG], 'lb.settings': { beep: false, pauseSpeed: 3 } });
  await connectAndSelect(page);
  await page.click('#btnStart');
  await page.waitForFunction(() => document.getElementById('stepLabel').textContent === 'A');
  await page.click('#btnStart'); // Pauze
  await page.waitForFunction(() => window.__cmds.length >= 4);
  let cmds = await page.evaluate(() => window.__cmds);
  assert.deepEqual(cmds.slice(3), [spd(3)]);
  assert.ok(!cmds.some(c => c[0] === 0x08), 'geen stop/pauze-commando');
  assert.match(await page.textContent('#stepLabel'), /Gepauzeerd – band loopt door op 3,0 km\/u/);
  await page.click('#btnStart'); // Hervat
  await page.waitForFunction(() => window.__cmds.length >= 6);
  cmds = await page.evaluate(() => window.__cmds);
  assert.deepEqual(cmds.slice(4, 6), [[0x07], spd(8)]);
  await page.click('#btnStop');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Intervals.icu: geplande workouts ophalen, in de builder openen en opslaan', async () => {
  const sample = require('./icu-sample');
  const { workout: expected } = require('./load-app').loadApp().icuToWorkout(sample);
  const { page, context, errors } = await openApp({ 'lb.icu': { key: 'testsleutel', athlete: '' } });
  const seen = [];
  await page.route('https://intervals.icu/**', route => {
    const req = route.request();
    seen.push({ url: req.url(), auth: req.headers().authorization });
    route.fulfill({ status: 200, contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, accept' },
      body: JSON.stringify([sample, { id: 102, name: 'Zonder stappen', type: 'Run', start_date_local: '2026-11-30T00:00:00' }]) });
  });
  await page.click('nav.tabs button[data-tab=lib]');
  await page.click('#btnIcu');
  await page.waitForSelector('#icuList [data-icu="0"]');
  assert.equal(seen.length, 1);
  assert.match(seen[0].url, /\/api\/v1\/athlete\/0\/events\?category=WORKOUT&resolve=true&oldest=\d{4}-\d\d-\d\d&newest=\d{4}-\d\d-\d\d$/);
  assert.equal(seen[0].auth, 'Basic ' + Buffer.from('API_KEY:testsleutel').toString('base64'));
  assert.equal(await page.isDisabled('#icuList [data-icu="1"]'), true, 'workout zonder stappen is niet te openen');
  await page.screenshot({ path: path.join(SHOTS, '5-intervals.png'), fullPage: true });
  assert.equal(await page.$$eval('#icuList [data-icuraw]', b => b.length), 2, 'knop "Kopieer ruwe data" bij elke workout');
  await page.click('#icuList [data-icu="0"]');
  assert.equal(await page.inputValue('#edName'), 'Drempel 3×8′');
  assert.match(await page.textContent('#edNotice'), /Geïmporteerd uit Intervals\.icu.*hartslagdoel/);
  assert.match(await page.textContent('#log'), /Intervals\.icu "Drempel 3×8′": eerste stap \{/);
  await page.click('#edSave');
  assert.deepEqual((await stored(page))[0], JSON.parse(JSON.stringify(expected)));
  assert.ok((await trainOptions(page)).includes('Drempel 3×8′'));
  assert.deepEqual(errors, []);
  await context.close();
});

test('Intervals.icu: zonder sleutel verwijzing naar Instellingen; foute sleutel geeft melding', async () => {
  const { page, context, errors } = await openApp();
  await page.route('https://intervals.icu/**', route => route.fulfill({ status: 401, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
  await page.click('nav.tabs button[data-tab=lib]');
  await page.click('#btnIcu');
  assert.equal(await page.isVisible('#icuNoKey'), true);
  await page.click('#icuToSettings');
  await page.fill('#sIcuKey', 'fout');
  await page.dispatchEvent('#sIcuKey', 'change');
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('lb.icu'))), { key: 'fout', athlete: '' });
  await page.click('nav.tabs button[data-tab=lib]');
  await page.waitForFunction(() => /weigert toegang/.test(document.getElementById('icuMsg').textContent));
  // 401 geeft in Chromium een "Failed to load resource"-console-error; die is hier verwacht.
  assert.deepEqual(errors.filter(e => !/401/.test(e)), []);
  await context.close();
});

test('buitencorrectie: schakelaar telt +0,5 km/u op, ook direct tijdens de training', { timeout: 60000 }, async () => {
  const { page, context, errors } = await openApp({ 'lb.workouts': [LONG], 'lb.settings': { beep: false, outdoor: true, outdoorDelta: 0.5 } });
  assert.equal(await page.isChecked('#tOutdoor'), true);
  assert.equal(await page.textContent('#tOutdoorLbl'), 'Buitencorrectie +0,5 km/u');
  await connectAndSelect(page);
  assert.equal(await page.textContent('#tSpeed'), '8,5 km/u'); // voorbeeld eerste stap
  await page.click('#btnStart');
  await page.waitForFunction(() => window.__cmds.length >= 3);
  assert.deepEqual((await page.evaluate(() => window.__cmds))[2], spd(8.5));
  await page.click('label.toggle'); // uit tijdens de training
  await page.waitForFunction(() => window.__cmds.length >= 4);
  assert.deepEqual((await page.evaluate(() => window.__cmds))[3], spd(8));
  assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('lb.settings')))).outdoor, false);
  await page.click('#btnStop');
  assert.deepEqual(errors, []);
  await context.close();
});

/* ---------- STOP ---------- */

const lastIdx = (cmds, f) => cmds.reduce((r, c, i) => (f(c) ? i : r), -1);
const isStop = c => c[0] === 0x08 && c[1] === 0x01;
const beltSpeed = page => page.evaluate(() => live.speed);

async function startRunning(page) {
  await connectAndSelect(page);
  await page.click('#btnStart');
  await page.waitForFunction(() => run.state === 'running' && window.__cmds.some(c => c[0] === 0x02));
  await page.waitForFunction(() => live.speed > 5);
}

test('STOP: werkt ook als er een melding in beeld staat', { timeout: 60000 }, async () => {
  const { page, context, errors } = await openApp({ 'lb.workouts': [LONG], 'lb.settings': { beep: false, pauseSpeed: 3 } });
  await startRunning(page);
  await page.click('#btnStart'); // Pauze → melding
  await page.waitForSelector('#toast:not(.hidden)');
  // Het punt midden op STOP moet STOP zelf zijn (de melding mag geen tikken opvangen)
  const hit = await page.evaluate(() => {
    const r = document.getElementById('btnStop').getBoundingClientRect();
    const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return el && el.id;
  });
  assert.equal(hit, 'btnStop');
  await page.click('#btnStop', { timeout: 2000 });
  await page.waitForFunction(() => window.__cmds.some(c => c[0] === 0x08 && c[1] === 0x01));
  await page.waitForFunction(() => live.speed === 0, null, { timeout: 15000 });
  assert.equal(await page.textContent('#stepLabel'), 'Gestopt');
  assert.deepEqual(errors, []);
  await context.close();
});

test('STOP: direct na Start stuurt geen start/snelheid meer na de stop', { timeout: 60000 }, async () => {
  const { page, context, errors } = await openApp({ 'lb.workouts': [LONG], 'lb.settings': { beep: false } });
  await connectAndSelect(page);
  await page.click('#btnStart');
  await page.click('#btnStop');
  await page.waitForTimeout(4000);
  const cmds = await page.evaluate(() => window.__cmds);
  const stop = lastIdx(cmds, isStop);
  assert.ok(stop >= 0, 'stop verstuurd');
  assert.equal(lastIdx(cmds, c => c[0] === 0x07 || c[0] === 0x02) < stop, true, 'geen start/snelheid na stop: ' + JSON.stringify(cmds));
  assert.equal(await beltSpeed(page), 0);
  assert.notEqual(await page.evaluate(() => run.state), 'running');
  assert.deepEqual(errors, []);
  await context.close();
});

test('STOP: band die de eerste stop negeert, krijgt automatisch opnieuw stop', { timeout: 60000 }, async () => {
  const { page, context, errors } = await openApp({ 'lb.workouts': [LONG], 'lb.settings': { beep: false } });
  await startRunning(page);
  await page.evaluate(() => { window.__ignoreStop = 1; });
  await page.click('#btnStop');
  await page.waitForFunction(() => live.speed === 0, null, { timeout: 20000 });
  const cmds = await page.evaluate(() => window.__cmds);
  assert.ok(cmds.filter(isStop).length >= 2, 'stop is herhaald: ' + JSON.stringify(cmds));
  assert.match(await page.textContent('#log'), /Band draait nog op .* na STOP; opnieuw stoppen/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('STOP: vanuit pauze op wandelsnelheid zet de band stil', { timeout: 60000 }, async () => {
  const { page, context, errors } = await openApp({ 'lb.workouts': [LONG], 'lb.settings': { beep: false, pauseSpeed: 3 } });
  await startRunning(page);
  await page.click('#btnStart'); // Pauze
  await page.waitForFunction(() => live.speed > 0 && live.speed <= 3.01, null, { timeout: 15000 });
  await page.click('#btnStop');
  await page.waitForFunction(() => live.speed === 0, null, { timeout: 15000 });
  assert.deepEqual(errors, []);
  await context.close();
});

test('Training: STOP altijd in beeld, labels met eenheden, zonelabel', { timeout: 60000 }, async () => {
  const { page, context, errors } = await openApp({ 'lb.workouts': [SHORT], 'lb.settings': { beep: false, adjust: 0.2 } });
  const inView = () => page.evaluate(() => { const r = document.getElementById('btnStop').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
  assert.equal(await inView(), true, 'STOP zichtbaar bovenaan de pagina');
  await page.evaluate(() => window.scrollTo(0, 0));
  assert.equal(await inView(), true);
  assert.equal(await page.textContent('#adjMinus'), '0,2 km/u');
  // Standaardworkout met zone: zonelabel en eenheden
  await page.selectOption('#selWorkout', '2'); // AeT 2×15′
  assert.equal(await page.textContent('#stepZone'), 'Zone Rustig');
  assert.equal(await page.isVisible('#tPace + small.u'), true);
  assert.equal(await page.textContent('#tPace + small.u'), 'min/km');
  assert.match(await page.textContent('#tSpeed'), /^\d+,\d km\/u$/);
  assert.equal(await page.isVisible('#aPace + small.u'), false, 'geen eenheid bij "–"');
  await connectAndSelect(page);
  await page.click('#btnStart');
  await page.waitForFunction(() => run.state === 'running');
  assert.match(await page.textContent('#nextStep'), /^Hierna: B 1\/2 · 10 m · \d+:\d\d min\/km \(10,0 km\/u\)$/);
  assert.equal(await page.textContent('#stepZone'), 'Vaste snelheid');
  assert.equal(await page.textContent('#totDist + small.u'), 'km');
  await page.screenshot({ path: path.join(SHOTS, '6-training.png') });
  await page.click('#btnStop');
  assert.deepEqual(errors, []);
  await context.close();
});

/* ---------- Band die Stop weigert maar Pauze accepteert (KingSmith, log 29-11-2026) ---------- */

const isPause = c => c[0] === 0x08 && c[1] === 0x02;

test('KingSmith: STOP valt direct terug op Pauze en de band staat snel stil', { timeout: 60000 }, async () => {
  const { page, context, errors } = await openApp({ 'lb.workouts': [LONG], 'lb.settings': { beep: false } });
  await page.addInitScript(() => { window.__stopRejected = true; });
  await page.evaluate(() => { window.__stopRejected = true; });
  await startRunning(page);
  const t0 = Date.now();
  await page.click('#btnStop');
  await page.waitForFunction(() => live.speed === 0, null, { timeout: 8000 });
  const secs = (Date.now() - t0) / 1000;
  const cmds = await page.evaluate(() => window.__cmds);
  const si = lastIdx(cmds, isStop), pi = lastIdx(cmds, isPause);
  assert.ok(si >= 0 && pi > si, 'eerst stop, daarna pauze: ' + JSON.stringify(cmds.slice(-4)));
  assert.match(await page.textContent('#log'), /Band weigert Stop .*Pauze sturen/);
  assert.doesNotMatch(await page.textContent('#log'), /Band draait nog/, 'geen tweede ronde nodig');
  assert.ok(secs < 6, `stil binnen 6 s (was ${secs.toFixed(1)} s)`);
  // Tweede STOP in dezelfde sessie: meteen pauze, zonder eerst stop
  await page.evaluate(() => { run.state = 'idle'; });
  const before = (await page.evaluate(() => window.__cmds)).length;
  await page.click('#btnStop');
  await page.waitForFunction(n => window.__cmds.length > n, before);
  assert.deepEqual((await page.evaluate(() => window.__cmds)).slice(before)[0], [0x08, 0x02]);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KingSmith: einde workout stopt de band via Pauze', { timeout: 90000 }, async () => {
  const { page, context, errors } = await openApp({ 'lb.workouts': [SHORT], 'lb.settings': { beep: false, stopAtEnd: true } });
  await page.evaluate(() => { window.__stopRejected = true; });
  await connectAndSelect(page);
  await page.click('#btnStart');
  await page.waitForFunction(() => document.getElementById('stepLabel').textContent.startsWith('Klaar 🎉'), null, { timeout: 60000 });
  await page.waitForFunction(() => live.speed === 0, null, { timeout: 10000 });
  const cmds = await page.evaluate(() => window.__cmds);
  assert.deepEqual(cmds.slice(-2), [[0x08, 0x01], [0x08, 0x02]]);
  assert.match(await page.textContent('#log'), /Band weigert Stop .*Pauze gebruiken/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('KingSmith: Diagnose-knop Stop gebruikt ook Pauze als Stop geweigerd wordt', { timeout: 60000 }, async () => {
  const { page, context, errors } = await openApp();
  await page.evaluate(() => { window.__stopRejected = true; });
  await page.click('#btnConnect');
  await page.waitForSelector('#conn.on');
  await page.click('nav.tabs button[data-tab=diag]');
  await page.click('#dStart');
  await page.click('#dSpeed');
  await page.waitForFunction(() => live.speed >= 4.9);
  await page.click('#dStop');
  await page.waitForFunction(() => live.speed === 0, null, { timeout: 8000 });
  assert.deepEqual(errors, []);
  await context.close();
});

/* ---------- Snelheidsprofiel en eigen tempo ---------- */

test('profiel in de editor: balken met verschillende hoogtes per snelheid; tikken opent het blok', async () => {
  const { page, context, errors } = await openApp();
  await page.click('nav.tabs button[data-tab=lib]');
  await page.click('#wList [data-act=edit][data-i="3"]'); // CS 5×1 km: Rustig, CS, 9 km/u
  const bars = await page.$$eval('#edProfile .pbar', bs => bs.map(b => ({ h: b.getBoundingClientRect().height, path: b.dataset.path })));
  assert.equal(bars.length, 1 + 5 * 2 + 1);
  const heights = [...new Set(bars.map(b => Math.round(b.h)))];
  assert.ok(heights.length >= 3, 'minstens drie verschillende hoogtes: ' + JSON.stringify(heights));
  assert.ok(Math.round(bars[1].h) > Math.round(bars[0].h), 'CS-balk hoger dan Rustig');
  assert.ok(Math.round(bars[0].h) > Math.round(bars[2].h), 'Rustig (10,9) hoger dan 9 km/u');
  assert.ok(await page.$$eval('#edProfile .pgrid', g => g.length) >= 3, 'hulplijnen met km/u');
  await page.locator('#edProfile').screenshot({ path: path.join(SHOTS, '7-profiel.png') });
  // Tikken op de 2e CS-balk opent herhaling + stap 1.0
  const bar = (await page.$$('#edProfile .pbar'))[3];
  await bar.click();
  assert.equal(await page.isVisible('#blk-1-0 .bbody'), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test('eigen tempo: min/km invoeren zet de band op de omgerekende km/u', { timeout: 60000 }, async () => {
  const { page, context, errors } = await openApp({ 'lb.workouts': [LONG], 'lb.settings': { beep: false } });
  assert.equal(await page.isDisabled('#manPace'), true, 'alleen tijdens een training');
  await startRunning(page);
  assert.equal(await page.isDisabled('#manPace'), false);
  const cmdCount = () => page.evaluate(() => window.__cmds.length);
  const lastCmd = () => page.evaluate(() => window.__cmds[window.__cmds.length - 1]);
  const n = await cmdCount();
  await page.fill('#manPace', '7.00');
  await page.press('#manPace', 'Enter');
  await page.waitForFunction(k => window.__cmds.length > k, n);
  assert.deepEqual(await lastCmd(), spd(8.6)); // 7:00 min/km = 8,57 → 8,6 km/u
  await page.waitForFunction(() => /^8,6 km\/u \(\+0,6\)$/.test(document.getElementById('tSpeed').textContent), null, { timeout: 3000 });
  await page.waitForFunction(() => /Band op 8,6 km\/u/.test(document.getElementById('toast').textContent), null, { timeout: 3000 });
  // Ongeldige invoer: geen commando
  const m = await cmdCount();
  await page.fill('#manPace', 'abc');
  await page.click('#btnSetPace');
  assert.match(await page.textContent('#toast'), /m:ss/);
  assert.equal(await cmdCount(), m);
  await page.click('#btnStop');
  assert.deepEqual(errors, []);
  await context.close();
});

/* ---------- Mini-profiel en voortgangsring op Training ---------- */

test('Training: mini-profiel met huidige stap en positielijn, ring in zonekleur', { timeout: 60000 }, async () => {
  const ZONED = { name: 'Zones', steps: [
    { label: 'Inlopen', duration: '0:06', zone: 'Rustig' },
    { repeat: 3, steps: [{ label: 'Werk', duration: '1:00', zone: 'VO2max' }, { label: 'Herstel', duration: '0:40', zone: 'Rustig' }] },
    { label: 'Uitlopen', duration: '2:00', zone: 'Rustig' },
  ] };
  const { page, context, errors } = await openApp({ 'lb.workouts': [ZONED], 'lb.settings': { beep: false } });
  // Vooraf: profiel van de gekozen workout, zonder positielijn
  await page.click('#btnConnect');
  await page.waitForSelector('#conn.on');
  const idx = await page.$$eval('#selWorkout option', os => os.findIndex(o => o.textContent === 'Zones'));
  await page.selectOption('#selWorkout', String(idx));
  assert.equal(await page.isVisible('#miniCard'), true);
  assert.equal(await page.$$eval('#miniChart .mbar', b => b.length), 1 + 3 * 2 + 1);
  assert.equal(await page.isVisible('#miniMark'), false);
  assert.equal(await page.textContent('#miniName'), 'Zones');
  // Tijdens de training: stap 1 is huidig, daarna stap 2 (Werk, VO2max)
  await page.click('#btnStart');
  await page.waitForFunction(() => run.state === 'running');
  await page.waitForFunction(() => document.querySelector('#miniChart .mbar.cur') && document.querySelector('#miniChart .mbar.cur').dataset.i === '1', null, { timeout: 20000 });
  assert.equal(await page.$$eval('#miniChart .mbar.done', b => b.length), 1);
  assert.equal(await page.isVisible('#miniMark'), true);
  const left = await page.$eval('#miniMark', el => parseFloat(el.style.left));
  assert.ok(left > 1 && left < 20, 'positielijn na de eerste stap: ' + left);
  assert.match(await page.textContent('#miniTime'), /^\d+:\d\d \/ 7:06$/); // 6 s + 3 × (60 + 40) s + 120 s
  assert.equal(await page.textContent('#stepZone'), 'Zone VO2max');
  assert.equal(await page.textContent('#ringSub'), 'resterend');
  await page.waitForTimeout(700); // kleurovergang van de ring (0,4 s)
  const ring =await page.$eval('#stepRing', el => ({ off: parseFloat(el.style.strokeDashoffset), stroke: getComputedStyle(el).stroke }));
  assert.ok(ring.off > 400 && ring.off <= 540.4, 'ring net begonnen: ' + ring.off);
  assert.match(ring.stroke, /251, 113, 133|#fb7185/i, 'ring in VO2max-kleur');
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(SHOTS, '8-training-aurora.png'), fullPage: true });
  await page.click('#btnStop');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Intervals.icu: echte workout geeft een profiel met verschillende snelheden (geen blauw blok)', async () => {
  const real = require('./icu-real.json');
  const { page, context, errors } = await openApp({ 'lb.icu': { key: 'testsleutel', athlete: '' } });
  await page.route('https://intervals.icu/**', route => route.fulfill({ status: 200, contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, accept' },
    body: JSON.stringify([Object.assign({ id: 7, start_date_local: '2026-11-30T00:00:00', category: 'WORKOUT' }, real)]) }));
  await page.click('nav.tabs button[data-tab=lib]');
  await page.click('#btnIcu');
  await page.waitForSelector('#icuList [data-icu="0"]');
  await page.click('#icuList [data-icu="0"]');
  assert.equal(await page.inputValue('#edName'), 'Critical speed piramide');
  assert.match(await page.textContent('#edStats'), /±55:00 .* 18 stappen/);
  const heights = await page.$$eval('#edProfile .pbar', bs => bs.map(b => Math.round(b.getBoundingClientRect().height)));
  assert.equal(heights.length, 18);
  assert.ok(new Set(heights).size >= 5, 'vijf verschillende hoogtes: ' + JSON.stringify(heights));
  assert.ok(heights[3] > heights[0] && heights[0] > heights[9], 'CS-blok hoger dan 5:00, wandelen het laagst');
  assert.match(await page.textContent('#edNotice'), /wandeltempo/);
  await page.locator('#edProfile').screenshot({ path: path.join(SHOTS, '9-intervals-profiel.png') });
  await page.click('#edSave');
  assert.ok((await trainOptions(page)).includes('Critical speed piramide'));
  assert.deepEqual(errors, []);
  await context.close();
});

/* ---------- Vooraf versnellen met een vaste optrekcurve ---------- */

// Mock-band trekt standaard op met 6 km/u per seconde (1,5 km/u per 250 ms).
const STEPUP = { name: 'Regressie', steps: [
  { label: 'Rustig', duration: '0:08', speed: 8 },
  { label: 'Snel', duration: '0:30', speed: 14 },
  { label: 'Herstel', duration: '0:30', speed: 8 },
] };

async function speedAtStepChange(page, label) {
  await page.waitForFunction(l => document.getElementById('stepLabel').textContent === l, label, { timeout: 60000, polling: 50 });
  return page.evaluate(() => live.speed);
}

async function selectByName(page, name) {
  const idx = await page.$$eval('#selWorkout option', (os, n) => os.findIndex(o => o.textContent === n), name);
  await page.selectOption('#selWorkout', String(idx));
}

/** Vaste curve met constant optrekken (km/u per s) en een reactietijd, zoals de test die zou vastleggen. */
function constCurve(from, to, rate, latency = 0) {
  const pts = [[0, from]];
  if (latency) pts.push([latency, from]);
  for (let t = 1; ; t++) { const v = Math.min(to, from + rate * t); pts.push([latency + t, Math.round(v * 100) / 100]); if (v >= to) break; }
  return { at: Date.now(), from, to, pts };
}

test('vooraf versnellen zonder curve: voorzichtig met 0,5 km/u per s; overzicht op Diagnose', { timeout: 90000 }, async () => {
  const { page, context, errors } = await openApp({ 'lb.workouts': [STEPUP], 'lb.settings': { beep: false } });
  assert.equal(await page.isChecked('#sLead'), true, 'standaard aan');
  assert.match(await page.textContent('#sAccelInfo'), /Nog geen optrekcurve vastgelegd: loop één keer de workout "Test: optrekken band"/);
  await connectAndSelect(page);
  await page.click('#btnStart');
  const v = await speedAtStepChange(page, 'Snel');
  assert.ok(v >= 12.5, `band al op 14 km/u bij de wissel (was ${v})`);
  const log1 = await page.textContent('#log');
  assert.match(log1, /Vooraf versnellen naar 14,0 km\/u \([\d,]+ s voor de stapwissel\)/);
  assert.match(log1, /Optrekken van de band: [\d,]+ km\/u in [\d,]+ s; [\d,]+ s te (vroeg|laat) op tempo\./);
  assert.equal(await page.evaluate(() => settings.accelCurve), null, 'er wordt niets automatisch vastgelegd of geleerd');
  // Afremmen niet vooraf: vlak voor de wissel naar Herstel loopt de band nog 14 km/u
  await page.waitForFunction(() => run.idx === 1 && run.elapsedMs - run.stepStartMs > 29000, null, { timeout: 40000, polling: 50 });
  assert.ok(await page.evaluate(() => live.speed) >= 13.9, 'nog op 14 km/u tot de wissel');
  await speedAtStepChange(page, 'Herstel');
  const speeds = (await page.evaluate(() => window.__cmds)).filter(c => c[0] === 0x02);
  assert.deepEqual(speeds, [spd(8), spd(14), spd(8)], 'elke snelheid één keer');
  await page.click('#btnStop');
  await page.click('nav.tabs button[data-tab=diag]');
  assert.match(await page.textContent('#accelHist'), /→ 14 km\/u in [\d,]+ s \(vooraf, [\d,]+ s vooraf → [\d,]+ s te (vroeg|laat)\)/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('vooraf versnellen uit: nieuwe snelheid pas op de stapwissel', { timeout: 60000 }, async () => {
  const { page, context, errors } = await openApp({ 'lb.workouts': [STEPUP], 'lb.settings': { beep: false, leadAccel: false } });
  assert.equal(await page.isChecked('#sLead'), false);
  await connectAndSelect(page);
  await page.click('#btnStart');
  const v = await speedAtStepChange(page, 'Snel');
  assert.ok(v <= 9.6, `band nog rond 8 km/u bij de wissel (was ${v})`);
  assert.doesNotMatch(await page.textContent('#log'), /Vooraf versnellen/);
  await page.click('#btnStop');
  assert.deepEqual(errors, []);
  await context.close();
});

test('kalibratie: de test legt de curve vast; daarna is een sprong op tijd (trage band boven 10 km/u)', { timeout: 200000 }, async () => {
  // Band trekt snel op onder 10 km/u (1 km/u per s) en traag erboven (0,2 km/u per s).
  const CAL = { name: 'Kalibratie', calibrate: true, steps: [
    { label: 'Rustig', duration: '0:10', speed: 6 }, { label: 'Optrekken', duration: '0:25', speed: 13 }, { label: 'Uit', duration: '0:03', speed: 6 } ] };
  const JUMP = { name: 'Sprong', steps: [{ label: 'Laag', duration: '0:30', speed: 8 }, { label: 'Hoog', duration: '0:15', speed: 12 }] };
  const { page, context, errors } = await openApp({ 'lb.workouts': [CAL, JUMP], 'lb.settings': { beep: false } });
  await page.evaluate(() => { window.__accelFn = v => (v < 10 ? 0.25 : 0.05); });
  await page.click('#btnConnect');
  await page.waitForSelector('#conn.on');
  await selectByName(page, 'Kalibratie');
  await page.click('#btnStart');
  await page.waitForFunction(() => settings.accelCurve && settings.accelCurve.pts.length > 10, null, { timeout: 60000 });
  const log1 = await page.textContent('#log');
  assert.match(log1, /Optrekcurve vastgelegd uit de afstandsteller: 6 → 13 km\/u in [\d,]+ s, reactietijd [\d,]+ s/);
  assert.doesNotMatch(log1, /Vooraf versnellen/, 'tijdens de test niet vooraf versnellen');
  const curve = await page.evaluate(() => settings.accelCurve);
  assert.equal(curve.source, 'afstand');
  // Volgens de curve: 8 → 12 = 2 s (onder 10) + 10 s (10–12) ≈ 12 s
  const lead = await page.evaluate(c => leadSeconds(8, 12, c), curve);
  assert.ok(lead > 10 && lead < 14.5, 'tijd 8 → 12 op de curve: ' + lead);
  await page.waitForFunction(() => run.state === 'finished', null, { timeout: 30000 });
  // Tweede workout met de vaste curve
  await selectByName(page, 'Sprong');
  await page.click('#btnStart');
  const vHigh = await speedAtStepChange(page, 'Hoog');
  assert.ok(vHigh >= 11.5, `sprong 8 → 12 op tijd dankzij de curve: ${vHigh}`);
  assert.deepEqual(await page.evaluate(() => settings.accelCurve), curve, 'curve verandert niet vanzelf');
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem('lb.accelLog') || '[]')).some(h => h.kind === 'vooraf'), null, { timeout: 20000 });
  await page.click('#btnStop');
  assert.match(await page.textContent('#sAccelInfo'), /Optrekcurve vastgelegd op dit apparaat op .*: 6 → 13 km\/u in [\d,]+ s/);
  await page.click('nav.tabs button[data-tab=diag]');
  assert.match(await page.textContent('#accelModelInfo'), /Vaste curve \(dit apparaat\): 6 → 13 km\/u .*Tijd tot 8 km\/u: [\d,]+ s · 10 km\/u: [\d,]+ s · 12 km\/u: [\d,]+ s/);
  assert.match(await page.textContent('#accelHist'), /\(vooraf, /);
  await page.click('#dAccelReset');
  await page.click('#modalOk');
  assert.equal(await page.evaluate(() => settings.accelCurve), null);
  assert.match(await page.textContent('#accelHist'), /Nog geen versnellingen/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('vooraf versnellen met een vaste curve van een trage band (0,4 km/u per s): ook meer dan 15 s vooraf', { timeout: 90000 }, async () => {
  const SLOW = { name: 'Regressie', steps: [{ label: 'Langzaam', duration: '0:45', speed: 6 }, { label: 'Sprint', duration: '0:20', speed: 13 }] };
  const { page, context, errors } = await openApp({ 'lb.workouts': [SLOW], 'lb.settings': { beep: false, accelCurve: constCurve(3, 16, 0.4) } });
  await page.evaluate(() => { window.__accelTick = 0.1; }); // 0,4 km/u per s
  await connectAndSelect(page);
  await page.click('#btnStart');
  await page.waitForFunction(() => /Vooraf versnellen naar 13,0 km\/u \(\d+,\d s voor de stapwissel\)/.test(document.getElementById('log').textContent), null, { timeout: 60000 });
  const lead = parseFloat((await page.textContent('#log')).match(/Vooraf versnellen naar 13,0 km\/u \((\d+,\d) s/)[1].replace(',', '.'));
  assert.ok(lead > 15 && lead < 21, 'ongeveer 17,5 s vooraf: ' + lead);
  const v = await speedAtStepChange(page, 'Sprint');
  assert.ok(v >= 12.3, `band bij de wissel op ±13 km/u (was ${v})`);
  await page.click('#btnStop');
  assert.deepEqual(errors, []);
  await context.close();
});

test('vooraf versnellen, onhaalbaar kort blok: direct aan het begin van de stap versnellen', { timeout: 60000 }, async () => {
  const SHORTUP = { name: 'Regressie', steps: [{ label: 'Langzaam', duration: '0:20', speed: 5.5 }, { label: 'Sprint', duration: '0:20', speed: 13 }] };
  const { page, context, errors } = await openApp({ 'lb.workouts': [SHORTUP], 'lb.settings': { beep: false, accelCurve: constCurve(3, 16, 0.4) } });
  await page.evaluate(() => { window.__accelTick = 0.1; });
  await connectAndSelect(page);
  await page.click('#btnStart');
  await page.waitForFunction(() => run.state === 'running');
  await page.waitForFunction(() => window.__cmds.some(c => c[0] === 0x02 && c[1] === 0x14 && c[2] === 0x05), null, { timeout: 3000 }); // 13,0 km/u
  assert.ok(await page.evaluate(() => run.idx === 0 && run.elapsedMs < 2500), 'binnen de eerste seconden van de eerste stap');
  await page.click('#btnStop');
  assert.deepEqual(errors, []);
  await context.close();
});

test('oude automatisch geleerde waarden worden opgeruimd', async () => {
  const { page, context, errors } = await openApp({ 'lb.settings': { accel: 1.2, accelMeasured: true, accelV: 2, accelModel: { rates: [1, 0.3, null] } } });
  assert.deepEqual(await page.evaluate(() => ['accel', 'accelMeasured', 'accelV', 'accelModel'].filter(k => k in settings)), []);
  assert.match(await page.textContent('#sAccelInfo'), /Nog geen optrekcurve vastgelegd/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('standaardworkout "Test: optrekken band" is de kalibratie (6 → 16 → 6 km/u)', async () => {
  const { page, context, errors } = await openApp();
  assert.ok((await trainOptions(page)).includes('Test: optrekken band (standaard)'));
  const p = await page.evaluate(() => { const w = PRESETS.find(x => x.name === 'Test: optrekken band'); return { cal: w.calibrate, speeds: flattenWorkout(w).map(s => s.spec.speed) }; });
  assert.deepEqual(p, { cal: true, speeds: [6, 16, 6] });
  assert.deepEqual(errors, []);
  await context.close();
});

test('kalibratie KingSmith: gemelde snelheid springt direct, curve uit de afstandsteller; band blijft onder het doel; Kopieer curve', { timeout: 120000 }, async () => {
  const CAL = { name: 'Kalibratie', calibrate: true, steps: [
    { label: 'Rustig', duration: '0:20', speed: 6 }, { label: 'Optrekken', duration: '0:30', speed: 13 }, { label: 'Uit', duration: '0:02', speed: 6 } ] };
  const { page, context, errors } = await openApp({ 'lb.workouts': [CAL], 'lb.settings': { beep: false } });
  await page.evaluate(() => {
    window.__reportTarget = true; // band meldt de gevraagde snelheid (zoals de KingSmith)
    window.__accelTick = 0.1;     // echte band: 0,4 km/u per s
    window.__maxBelt = 12.6;      // vraagt 13, band haalt 12,6
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.__copied = t; } } });
  });
  await page.click('nav.tabs button[data-tab=diag]');
  await page.click('#dCurveCopy');
  assert.match(await page.textContent('#toast'), /Nog geen curve of testgegevens/);
  await page.click('nav.tabs button[data-tab=train]');
  await page.click('#btnConnect');
  await page.waitForSelector('#conn.on');
  await selectByName(page, 'Kalibratie');
  await page.click('#btnStart');
  await page.waitForFunction(() => run.idx === 1, null, { timeout: 30000 });
  assert.equal(await page.isVisible('#btnCalTap'), true, 'tik-knop tijdens het optrekblok');
  await page.waitForFunction(() => settings.accelCurve, null, { timeout: 90000 });
  // Band haalt 12,6 van 13: binnen 0,6 km/u telt als gehaald
  assert.match(await page.textContent('#log'), /Optrekcurve vastgelegd uit de afstandsteller: 6 → 13 km\/u in [\d,]+ s/);
  assert.equal(await page.isVisible('#btnCalTap'), false);
  await page.click('#btnStop');
  await page.click('nav.tabs button[data-tab=diag]');
  await page.click('#dCurveCopy');
  await page.waitForFunction(() => window.__copied);
  const copied = JSON.parse(await page.evaluate(() => window.__copied));
  assert.equal(copied.curve.from, 6);
  assert.equal(copied.curve.to, 13);
  assert.equal(copied.curve.source, 'afstand');
  assert.ok(copied.test.samples.length >= 20 && copied.test.samples.every(s => s.length === 3), 'ruwe meldingen [s, km/u, m]');
  assert.ok(copied.test.samples.some(s => s[1] === 13), 'gemelde snelheid sprong direct naar 13');
  assert.match(copied.curve.at, /^\d{4}-\d\d-\d\dT/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('kalibratie: afstand volgt ook de gevraagde snelheid → curve uit de tik', { timeout: 90000 }, async () => {
  const CAL = { name: 'Kalibratie', calibrate: true, steps: [
    { label: 'Rustig', duration: '0:06', speed: 6 }, { label: 'Optrekken', duration: '0:12', speed: 13 }, { label: 'Uit', duration: '0:02', speed: 6 } ] };
  const { page, context, errors } = await openApp({ 'lb.workouts': [CAL], 'lb.settings': { beep: false } });
  await page.evaluate(() => { window.__reportTarget = true; window.__distFromTarget = true; window.__accelTick = 0.1; });
  await page.click('#btnConnect');
  await page.waitForSelector('#conn.on');
  await selectByName(page, 'Kalibratie');
  await page.click('#btnStart');
  await page.waitForFunction(() => run.idx === 1, null, { timeout: 30000 });
  await page.waitForTimeout(5000);
  await page.click('#btnCalTap');
  assert.match(await page.textContent('#toast'), /Genoteerd: 13 km\/u na [\d,]+ s/);
  assert.equal(await page.isVisible('#btnCalTap'), false, 'maar één keer tikken');
  await page.waitForFunction(() => settings.accelCurve, null, { timeout: 30000 });
  const log1 = await page.textContent('#log');
  assert.match(log1, /Afstandsteller niet bruikbaar: de afstandsteller springt net zo snel mee/);
  assert.match(log1, /Optrekcurve vastgelegd uit jouw tik: 6 → 13 km\/u in [4-6](,\d)? s/);
  assert.equal(await page.evaluate(() => settings.accelCurve.source), 'tik');
  await page.click('#btnStop');
  assert.deepEqual(errors, []);
  await context.close();
});
