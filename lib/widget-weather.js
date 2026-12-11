'use strict';
// Cached weather, shared by every Control widget in the app process.
// Round Homey's location to about 1 km before sharing it with Open-Meteo.
const https = require('node:https');
let cached = null,
  expires = 0,
  pending = null;

function getWeather(homey) {
  if (Date.now() < expires) return cached;
  if (!pending) {
    expires = Date.now() + 5 * 60 * 1000;
    pending = (async () => {
      try {
        const lat = await homey.geolocation.getLatitude(),
          lon = await homey.geolocation.getLongitude();
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
        const url =
          'https://api.open-meteo.com/v1/forecast?latitude=' +
          lat.toFixed(2) +
          '&longitude=' +
          lon.toFixed(2) +
          '&current=weather_code,is_day';
        const current = await new Promise((resolve, reject) => {
          const req = https.get(url, res => {
            if (res.statusCode !== 200) {
              res.resume();
              reject(Error('Weather HTTP ' + res.statusCode));
              return;
            }
            let body = '';
            res.setEncoding('utf8');
            res.on('data', chunk => {
              body += chunk;
              if (body.length > 65536)
                req.destroy(Error('Weather response too large'));
            });
            res.on('end', () => {
              try {
                resolve(JSON.parse(body).current);
              } catch (e) {
                reject(e);
              }
            });
            res.on('error', reject);
          });
          req.setTimeout(4000, () => req.destroy(Error('Weather timeout')));
          req.on('error', reject);
        });
        if (
          Number.isFinite(current?.weather_code) &&
          (current.is_day === 0 || current.is_day === 1)
        ) {
          cached = {code: current.weather_code, isDay: current.is_day === 1};
          expires = Date.now() + 15 * 60 * 1000;
        }
      } catch (e) {
        cached = null;
      }
    })().finally(() => {
      pending = null;
    });
  }
  return cached;
}

module.exports = {getWeather};
