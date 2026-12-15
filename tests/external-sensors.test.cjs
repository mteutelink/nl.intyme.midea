const {test} = require('node:test');
const assert = require('node:assert/strict');
const {
  ExternalSensors,
  readSensorValue,
  supportsSensor,
  canMeasureEnergy,
  serializeMeterTransaction,
} = require('../.homeybuild/drivers/airco/telemetry/external-sensors');

const now = Date.now();

const device = () => ({
  id: 'meter-1',
  name: 'Dedicated socket',
  available: true,
  hidden: false,
  settings: {energy_exclude: false},
  capabilities: [
    'measure_power',
    'meter_power',
    'measure_temperature.room',
    'measure_humidity',
  ],
  capabilitiesObj: {
    measure_power: {value: 2, lastUpdated: new Date(now).toISOString()},
    meter_power: {
      value: 120,
      lastUpdated: new Date(now - 3600000).toISOString(),
    },
    'measure_temperature.room': {
      value: 21.5,
      lastUpdated: new Date(now).toISOString(),
    },
    measure_humidity: {value: 48, lastUpdated: new Date(now).toISOString()},
  },
});

test('direct sensor reading accepts zero and standby, rejects unavailable and stale values', () => {
  const d = device();
  assert.equal(
    readSensorValue(d, 'measure_power', now, 300000, 0, Infinity),
    2,
  );
  assert.equal(
    readSensorValue(d, 'meter_power', now, Infinity, 0, Infinity),
    120,
  );
  assert.equal(
    readSensorValue(d, 'measure_power', now + 300001, 300000, 0, Infinity),
    undefined,
  );
  d.capabilitiesObj.measure_power.value = 0;
  assert.equal(
    readSensorValue(d, 'measure_power', now, 300000, 0, Infinity),
    0,
  );
  d.available = false;
  assert.equal(
    readSensorValue(d, 'measure_power', now, 300000, 0, Infinity),
    undefined,
  );
});

test('exclude whole-home meters and Midea devices; accept independent climate sensors', () => {
  const d = device();
  assert.equal(canMeasureEnergy(d), true);
  assert.equal(
    supportsSensor(d, 'measure_temperature.room', 'measure_temperature'),
    true,
  );
  assert.equal(
    supportsSensor(d, 'measure_power', 'measure_temperature'),
    false,
  );
  d.settings.energy_cumulative_include = true;
  assert.equal(canMeasureEnergy(d), false);
  d.settings.energy_cumulative_include = false;
  d.ownerUri = 'homey:app:nl.intyme.midea';
  assert.equal(canMeasureEnergy(d), false);
  assert.equal(
    supportsSensor(d, 'measure_humidity', 'measure_humidity'),
    false,
  );
});

test('verified exclusion, visibility, and original-state recovery', async () => {
  const d = device();
  const writes = [];
  const api = new ExternalSensors({
    get: async path => (path.endsWith('/device') ? {[d.id]: d} : d),
    put: async (path, body) => {
      writes.push({path, body});
      if (body.settings) Object.assign(d.settings, body.settings);
      if (body.device) Object.assign(d, body.device);
    },
  });
  assert.equal((await api.list()).length, 1);
  await api.setExcluded(d.id, true);
  await api.setHidden(d.id, true);
  assert.equal(d.settings.energy_exclude, true);
  assert.equal(d.hidden, true);
  await api.restore({
    id: d.id,
    owner: 'airco',
    name: d.name,
    phase: 'restoring',
    priorExcluded: false,
    priorHidden: false,
    hide: true,
    previousSource: 'auto',
  });
  assert.equal(d.settings.energy_exclude, false);
  assert.equal(d.hidden, false);
  assert.equal(writes.length, 4);
});

test('failed write verification prevents publication and restoration success', async () => {
  const d = device();
  const api = new ExternalSensors({get: async () => d, put: async () => {}});
  await assert.rejects(api.setExcluded(d.id, true), /did not confirm/);
  await assert.rejects(api.setHidden(d.id, true), /did not confirm/);
});

test('meter transactions are serialized and a failed operation does not poison the queue', async () => {
  const order = [];
  const first = serializeMeterTransaction(async () => {
    order.push('first');
    await Promise.resolve();
    order.push('first end');
    throw new Error('failed');
  });
  const second = serializeMeterTransaction(async () => {
    order.push('second');
  });
  await assert.rejects(first);
  await second;
  assert.deepEqual(order, ['first', 'first end', 'second']);
});

const {
  ExternalSensorController,
} = require('../.homeybuild/drivers/airco/telemetry/external-sensor-controller');

function controllerFixture() {
  const meter = device();
  const log = [];
  const settings = {midea_energy_source: 'auto'};
  const store = new Map();
  const appSettings = new Map();
  const peers = [];
  const homey = {
    settings: {
      get: key => appSettings.get(key),
      set: (key, value) => appSettings.set(key, value),
    },
    api: {
      get: async () => meter,
      put: async (path, body) => {
        if (body.settings) {
          log.push('exclude:' + body.settings.energy_exclude);
          Object.assign(meter.settings, body.settings);
        }
        if (body.device) {
          log.push('hide:' + body.device.hidden);
          Object.assign(meter, body.device);
        }
      },
    },
  };

  const makeDevice = id => {
    const acSettings = {...settings};
    const ac = {
      homey,
      driver: {getDevices: () => peers},
      getData: () => ({id}),
      getSettings: () => acSettings,
      setSettings: async patch => {
        log.push('source:' + patch.midea_energy_source);
        Object.assign(acSettings, patch);
      },
      getStoreValue: key => store.get(id + key),
      setStoreValue: async (key, value) => store.set(id + key, value),
      hasCapability: () => false,
      error: () => {},
      log: () => {},
    };
    peers.push(ac);
    const host = {
      serial: work => work(),
      resetEnergy: async () => {
        log.push('reset');
      },
      invalidateEnergy: async () => {},
      discardCounter: async () => {},
      publishEnergy: async () => {},
      publishClimate: async () => {},
      clearFreshness: () => {},
      clearWarning: () => {},
      warnOnce: () => {},
    };
    return new ExternalSensorController(ac, host, new ExternalSensors(homey.api));
  };

  return {meter, log, makeDevice};
}

test('link and unlink preserve one energy owner and restore the meter', async () => {
  const {meter, log, makeDevice} = controllerFixture();
  const first = makeDevice('ac-1');
  const second = makeDevice('ac-2');
  await first.linkExternalEnergy(meter.id, true);
  assert.equal(first.meterLink().phase, 'active');
  assert.equal(meter.settings.energy_exclude, true);
  assert.equal(meter.hidden, true);
  await assert.rejects(second.linkExternalEnergy(meter.id, true));
  assert.deepEqual(log, [
    'reset',
    'source:external',
    'exclude:true',
    'hide:true',
  ]);
  await first.unlinkExternalEnergy();
  assert.equal(first.meterLink(), undefined);
  assert.equal(meter.settings.energy_exclude, false);
  assert.equal(meter.hidden, false);
  assert.deepEqual(log.slice(4), [
    'reset',
    'source:disabled',
    'hide:false',
    'exclude:false',
  ]);
});
