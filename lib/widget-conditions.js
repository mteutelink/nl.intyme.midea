'use strict';

// Enable only after permission for mobile use from Buienradar.
const RADAR_ENABLED = false;
const minute = 60_000;

function cachedFor(minutes, read) {
  let key, expires = 0, pending;
  return (lat, lon) => {
    const now = Date.now();
    const location = lat + ',' + lon;
    if (location !== key || now >= expires) {
      key = location;
      const interval = minutes * minute;
      expires = now - (now % interval) + interval;
      const request = read(lat, lon).catch(() => null);
      pending = request;
      request.then(value => {
        if (value === null && pending === request)
          expires = Math.min(expires, Date.now() + minute);
      });
    }
    return pending;
  };
}

const model = cachedFor(15, async (latitude, longitude) => {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude, longitude, current: 'temperature_2m,weather_code,is_day,precipitation',
  });
  const result = await fetch(url, {signal: AbortSignal.timeout(5000)});
  if (!result.ok) return null;
  const {current} = await result.json();
  if (!Number.isInteger(current?.weather_code) || ![0, 1].includes(current.is_day)) return null;
  return {
    code: current.weather_code,
    isDay: current.is_day === 1,
    temperature: current.temperature_2m,
    precipitation: current.precipitation,
  };
});

// Use only the first five-minute period, never a later predicted shower.
function radarWet(text, now) {
  const first = /^(\d{3})\|([01]\d|2[0-3]):([0-5]\d)$/.exec(text.trim().split(/\r?\n/, 1)[0]);
  if (!first || Number(first[1]) > 255) return null;
  const local = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(now);
  const [hour, min] = local.split(':').map(Number);
  const difference = Math.abs((Number(first[2]) - hour) * 60 + Number(first[3]) - min);
  if (Math.min(difference, 1440 - difference) > 5) return null;
  return Number(first[1]) > 0;
}

const radar = cachedFor(5, async (lat, lon) => {
  const url = new URL('https://gpsgadget.buienradar.nl/data/raintext');
  url.search = new URLSearchParams({lat, lon});
  const result = await fetch(url, {signal: AbortSignal.timeout(3500)});
  if (!result.ok) return null;
  return radarWet(await result.text(), new Date());
});

async function conditions(homey) {
  const latitude = await homey.geolocation.getLatitude();
  const longitude = await homey.geolocation.getLongitude();
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  const lat = latitude.toFixed(2), lon = longitude.toFixed(2);
  const useRadar = RADAR_ENABLED && latitude >= 50.7 && latitude <= 53.6 &&
    longitude >= 3.3 && longitude <= 7.3 && homey.clock.getTimezone() === 'Europe/Amsterdam';
  const [weather, wet] = await Promise.all([model(lat, lon), useRadar ? radar(lat, lon) : null]);
  if (!weather) return null;
  const c = weather.code;
  const snow = (c >= 71 && c <= 77) || c === 85 || c === 86;
  const rain = (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;
  const precipitating = Number.isFinite(weather.precipitation) && weather.precipitation > 0;
  let code = c;
  if (wet === false && (snow || rain)) code = 3;
  if (wet === true && !snow && !rain) code = 61;
  if (wet === null && rain && !precipitating) code = 3;
  return {...weather, code, radar: wet !== null};
}

module.exports = {conditions, radarWet, RADAR_ENABLED};
