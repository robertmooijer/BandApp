// Laadt het <script>-blok uit index.html in een vm-context, zonder DOM.
// De init draait alleen als `document` bestaat, dus hier worden alleen de pure functies geladen.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const EXPORTS = [
  'parseDuration', 'parsePace', 'flattenWorkout', 'resolveSpeed', 'clampSpeed', 'estimateWorkout', 'fmtTime',
  'TEMPLATES', 'templateDefaults', 'DEFAULT_SETTINGS', 'PRESETS',
  'workoutToState', 'stateToWorkout', 'validateBlocks', 'NestingError', 'profileSegments', 'profileFromSteps',
  'newStep', 'newRepeat', 'lastStepOf', 'setMeasure', 'setTarget', 'normalizePace', 'parseMinuteList', 'icuToWorkout', 'uuid16', 'describeError', 'leadSeconds', 'prepareCurve', 'speedsFromDistance', 'curveFromDistance', 'curveFromTap', 'BUILTIN_ACCEL_CURVE',
];

function loadApp() {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('Geen <script>-blok gevonden in index.html');
  const ctx = { console, setTimeout, clearTimeout, setInterval, clearInterval };
  return vm.runInNewContext(`${m[1]}\n;({ ${EXPORTS.join(', ')} })`, ctx, { filename: 'index.html' });
}

module.exports = { loadApp };
