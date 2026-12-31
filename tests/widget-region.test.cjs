const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const service = require('../lib/widget-service');
const {conditions} = require('../lib/widget-conditions');
const {getWeather} = require('../lib/widget-weather');

function locationAt(lat, lon, tz) {
  return {
    clock: {getTimezone: () => tz},
    geolocation: {getLatitude: () => lat, getLongitude: () => lon},
  };
}

function report(overrides = {}) {
  return {
    ok: true,
    json: async () => ({
      current: {
        time: Math.floor(Date.now() / 1000),
        temperature_2m: 21.5,
        is_day: 0,
        weather_code: 95,
        ...overrides,
      },
    }),
  };
}

test('weather opt-out avoids geolocation and requests, international results are cached and rounded', async t => {
  const urls = [];
  t.mock.method(global, 'fetch', async url => {
    urls.push(new URL(url));
    return report();
  });
  const homey = locationAt(40.7128, -74.006, 'America/New_York');
  assert.equal(getWeather(homey, false), null);
  assert.equal(await conditions(homey, false), null);
  assert.equal(urls.length, 0);
  const result = await conditions(homey);
  assert.deepEqual(result, {
    temperature: 21.5,
    code: 95,
    isDay: false,
    provider: 'open-meteo',
  });
  assert.deepEqual(await conditions(homey), result);
  assert.equal(urls.length, 1);
  assert.equal(urls[0].hostname, 'api.open-meteo.com');
  assert.equal(urls[0].searchParams.get('latitude'), '40.71');
  assert.equal(urls[0].searchParams.get('longitude'), '-74.01');
});
test('Dutch outage uses international fallback, invalid and stale results leave sensor fallback available', async t => {
  t.mock.method(global, 'fetch', async url =>
    String(url).includes('open-meteo')
      ? report({is_day: 1, weather_code: 71})
      : {ok: false},
  );
  const homey = locationAt(52.2, 6.8, 'Europe/Amsterdam');
  assert.equal((await conditions(homey)).provider, 'open-meteo');
  global.fetch.mock.mockImplementation(async () => report({time: 1}));
  assert.equal(
    await conditions(locationAt(-33, 151, 'Australia/Sydney')),
    null,
  );
  global.fetch.mock.mockImplementation(async () =>
    report({temperature_2m: null}),
  );
  assert.equal(await conditions(locationAt(48, 2, 'Europe/Paris')), null);
  assert.equal(await conditions(locationAt(120, 1, 'UTC')), null);
});
test('Homey unit preference is independent of language and only changes presentation', () => {
  const homey = {
    drivers: {getDriver: () => ({getDevices: () => []})},
    settings: {get: () => null},
    i18n: {getLanguage: () => 'de', getUnits: () => 'imperial'},
  };
  const data = service.snapshot(homey, 'technical', 'test-region');
  assert.equal(data.language, 'en');
  const ctx = vm.createContext({data});
  vm.runInContext(
    fs.readFileSync(
      require.resolve('../widget-src/shared/components.js'),
      'utf8',
    ),
    ctx,
  );
  const temp = {type: 'number', value: 21.5, unit: '°C'};
  assert.equal(ctx.fmt(temp), '70,7 °F');
  assert.equal(ctx.number(-2, '°C', 1, true), '-3,6 °F');
  assert.equal(temp.value, 21.5);
  data.locale = 'en-US';
  assert.equal(ctx.fmt(temp), '70.7 °F');
  assert.equal(ctx.number(0, '°C'), '32 °F');
  assert.equal(ctx.number(1234.5, 'W'), '1,234.5 W');
  data.imperial = false;
  assert.equal(ctx.fmt(temp), '21.5 °C');
  assert.equal(ctx.number(1.5, '°C', 1, true), '1.5 °C');
});
