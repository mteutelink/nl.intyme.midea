'use strict';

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

const stations = cachedFor(10, async () => {
  const result = await fetch('https://data.buienradar.nl/2.0/feed/json', {
    signal: AbortSignal.timeout(5000),
  });
  if (!result.ok) return null;
  const {actual} = await result.json();
  return Array.isArray(actual?.stationmeasurements) ? actual : null;
});

// Station timestamps and sunrise/sunset are local Dutch times without an offset.
function dutchTime(now) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const fields = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return Date.UTC(+fields.year, +fields.month - 1, +fields.day, +fields.hour, +fields.minute);
}

function nearest(actual, lat, lon, now) {
  let best = null, distance = 50;
  const scale = Math.cos(lat * Math.PI / 180);
  for (const station of actual.stationmeasurements) {
    if (!Number.isFinite(station?.temperature) || !Number.isFinite(station.lat) ||
        !Number.isFinite(station.lon)) continue;
    const age = (now - Date.parse(station.timestamp + 'Z')) / minute;
    if (!Number.isFinite(age) || age < -5 || age > 30) continue;
    const km = 111.2 * Math.hypot(station.lat - lat, (station.lon - lon) * scale);
    if (km < distance) {
      best = station;
      distance = km;
    }
  }
  return best;
}

function weatherCode(station, wet) {
  const description = (station.weatherdescription || '').toLowerCase();
  const snow = /sneeuw|winterse/.test(description);
  const showers = /regen|bui|onweer|hagel|ijzel/.test(description);
  // A forecast alone is not evidence that precipitation has reached the ground.
  // Require a recent station measurement and let a local dry interval veto it.
  if (wet !== false && Number.isFinite(station.precipitation) && station.precipitation > 0)
    return snow ? 71 : 61;
  if (/mist|nevel/.test(description)) return 45;
  if (snow || showers || /zwaar|geheel|bedekt|donker/.test(description)) return 3;
  if (/onbewolkt|helder|zonnig|wolkenloos/.test(description)) return 0;
  if (/licht bewolkt|vrijwel onbewolkt/.test(description)) return 1;
  if (/half|afwisselend|wisselend|opklaringen/.test(description)) return 2;
  return 3;
}

// Ignore future periods and expired intervals, including across midnight.
function radarWet(text, now) {
  const local = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(now);
  const [hour, min] = local.split(':').map(Number);
  for (const line of text.trim().split(/\r?\n/)) {
    const row = /^(\d{3})\|([01]\d|2[0-3]):([0-5]\d)$/.exec(line);
    if (!row || Number(row[1]) > 255) continue;
    const age = ((hour - Number(row[2])) * 60 + min - Number(row[3]) + 1440) % 1440;
    if (age < 5) return Number(row[1]) > 0;
  }
  return null;
}

const radar = cachedFor(5, async (lat, lon) => {
  const url = new URL('https://gpsgadget.buienradar.nl/data/raintext');
  url.search = new URLSearchParams({lat, lon});
  const result = await fetch(url, {signal: AbortSignal.timeout(3500)});
  if (!result.ok) return null;
  return radarWet(await result.text(), new Date());
});

async function backgroundScene(homey) {
  const latitude = await homey.geolocation.getLatitude();
  const longitude = await homey.geolocation.getLongitude();
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  if (latitude < 50.7 || latitude > 53.6 || longitude < 3.3 || longitude > 7.3 ||
      homey.clock.getTimezone() !== 'Europe/Amsterdam') return null;
  const [actual, wet] = await Promise.all([
    stations(),
    radar(latitude.toFixed(2), longitude.toFixed(2)),
  ]);
  if (!actual) return null;
  const now = dutchTime(new Date());
  const station = nearest(actual, latitude, longitude, now);
  if (!station) return null;
  const recent = now - Date.parse(station.timestamp + 'Z') <= 15 * minute;
  const sunrise = Date.parse(actual.sunrise + 'Z');
  const sunset = Date.parse(actual.sunset + 'Z');
  if (!Number.isFinite(sunrise) || !Number.isFinite(sunset) || sunrise >= sunset) return null;
  return {
    code: weatherCode(station, recent ? wet : false),
    isDay: now >= sunrise && now < sunset,
  };
}

// Homey's current Forecast reading is independent of the Buienradar scene.
async function forecast(homey) {
  let timer;
  async function read() {
    const data = await homey.api.get('/manager/weather/weather').catch(() => null);
    const now = data?.current ?? data;
    const value = now?.temperature ?? now?.temp;
    if (Number.isFinite(value)) return value;

    // Homey also exposes this reading as a system Flow tag.
    const id = encodeURIComponent('homey:manager:weather:temperature');
    const tag = await homey.api.get('/manager/flowtoken/flowtoken/' + id + '/value');
    const temperature = tag?.value ?? tag;
    return Number.isFinite(temperature) ? temperature : null;
  }
  try {
    return await Promise.race([
      read(),
      new Promise(resolve => { timer = setTimeout(() => resolve(null), 3000); }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function conditions(homey, background = true) {
  const [temperature, scene] = await Promise.all([
    forecast(homey),
    background ? backgroundScene(homey).catch(() => null) : null,
  ]);
  return scene || temperature !== null ? {...scene, temperature} : null;
}

module.exports = {conditions};
