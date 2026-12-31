const {test} = require('node:test');
const assert = require('node:assert/strict');
const {
  ExternalSensorController,
} = require('../.homeybuild/drivers/airco/telemetry/external-sensor-controller');
const manifest = require('../app.json');
test('only geolocation and four numeric sensor actions', () => {
  assert.deepEqual(manifest.permissions, ['homey:manager:geolocation']);
  const cards = manifest.flow.actions.filter(c =>
    c.id.startsWith('midea_external_'),
  );
  assert.equal(cards.length, 4);
  for (const c of cards) assert.equal(c.args[1].type, 'number');
});

function setup(source = 'auto') {
  const data = new Map();
  const device = {
    getSettings: () => ({midea_energy_source: source}),
    homey: {i18n: {getLanguage: () => 'en'}},
  };

  const publish = async (id, v) => data.set(id, v);

  const controller = new ExternalSensorController(device, {
    serial: fn => fn(),
    publishClimate: publish,
    publishEnergy: publish,
    clear: async id => data.delete(id),
    suppressStandardEnergy: async () => data.delete('measure_power'),
    unavailable: async () => {},
  });
  return {controller, data};
}

test('room readings expire independently and allow AC updates again', async () => {
  const {controller: c, data} = setup();
  await c.receive('temperature', 0);
  await c.receive('humidity', 100);
  assert.equal(data.get('measure_temperature'), 0);
  assert.equal(c.overrides('measure_humidity'), true);
  await assert.rejects(c.receive('humidity', 101));
  await assert.rejects(c.receive('temperature', NaN));
  await assert.rejects(c.receive('power', 10));
  await c.expire(Date.now() + 300001);
  assert.equal(c.overrides('measure_temperature'), false);
  assert.equal(c.overrides('measure_humidity'), false);
  assert.equal(data.size, 0);
});
test('meter readings in either order are display-only, even on timeout', async () => {
  const {controller: c, data} = setup('external');
  data.set('measure_power', 100);
  await c.receive('energy', 123.5);
  await c.receive('power', 0);
  await assert.rejects(c.receive('energy', -1));
  assert.equal(data.get('midea_external_energy'), 123.5);
  assert.equal(data.get('midea_external_power'), 0);
  assert.equal(data.has('measure_power'), false);
  await c.expire(Date.now() + 300001);
  assert.equal(data.size, 0);
  assert.equal(c.overrides('measure_power'), true);
});
test('weather opt-out and Dutch fog scene without Homey API', async t => {
  const {conditions} = require('../lib/widget-conditions');
  const local = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Amsterdam',
    dateStyle: 'short',
    timeStyle: 'medium',
  })
    .format(new Date())
    .replace(' ', 'T');
  const day = local.split('T')[0];
  const station = {
    temperature: 4.5,
    lat: 52,
    lon: 6,
    timestamp: local,
    weatherdescription: 'mist',
  };
  const actual = {
    stationmeasurements: [station],
    sunrise: day + 'T08:00:00',
    sunset: day + 'T17:00:00',
  };
  t.mock.method(global, 'fetch', async () => ({
    ok: true,
    json: async () => ({actual}),
    text: async () => '',
  }));
  const homey = {
    geolocation: {getLatitude: () => 52, getLongitude: () => 6},
    clock: {getTimezone: () => 'Europe/Amsterdam'},
  };
  assert.equal(await conditions(homey, false), null);
  assert.equal(global.fetch.mock.callCount(), 0);
  assert.equal((await conditions(homey)).code, 45);
});
