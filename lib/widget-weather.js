'use strict';

const {conditions} = require('./widget-conditions');
let cached = null,
  expires = 0,
  pending = null;

// Keep snapshots non-blocking while the weather is refreshed.
function getWeather(homey, background = true) {
  if (!background) return null;
  const now = Date.now();
  if (!pending && now >= expires) {
    const interval = 60_000;
    expires = now - (now % interval) + interval;
    pending = conditions(homey, background)
      .catch(() => null)
      .then(weather => {
        cached = weather;
        if (!weather) expires = Date.now() + 60_000;
      })
      .finally(() => {
        pending = null;
      });
  }
  return cached;
}

module.exports = {getWeather};
