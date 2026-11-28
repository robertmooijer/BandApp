// Voorbeeld van een gepland Intervals.icu-event zoals de API het teruggeeft met resolve=true (tempo in m/s in _pace).
'use strict';
module.exports = {
  id: 101, name: 'Drempel 3×8′', type: 'Run', category: 'WORKOUT', start_date_local: '2026-11-29T00:00:00', moving_time: 3360,
  workout_doc: {
    steps: [
      { warmup: true, duration: 600, ramp: true, pace: { units: '%pace', start: 70, end: 80 }, _pace: { start: 2.8, end: 3.2 } },
      { reps: 3, steps: [
        { text: 'Drempel', duration: 480, pace: { units: '%pace', value: 100 }, _pace: { value: 4.0 } },
        { intensity: 'recovery', duration: 120, pace: { units: '%pace', value: 62.5 }, _pace: { value: 2.5 } },
      ] },
      { distance: 1000, pace: { units: '%pace', value: 83 }, _pace: { value: 3.3333 } },
      { cooldown: true, duration: 300, hr: { units: '%lthr', value: 70 }, _hr: { value: 120 } },
      { until_lap_press: true, _pace: { value: 2.5 } },
    ],
  },
};
