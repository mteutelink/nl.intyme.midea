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

function controllerFixture({meterExcluded = false, acExcluded = undefined, failClear = false} = {}) {
  const meter = device();
  meter.settings.energy_exclude = meterExcluded;
  const log = [];
  const settings = {midea_energy_source: 'auto', energy_exclude: acExcluded};
  const store = new Map();
  const appSettings = new Map();
  const peers = [];
  const homey = {
    settings: {
      get: key => appSettings.get(key),
      set: (key, value) => appSettings.set(key, value),
    },
    api: {
      get: async path => path.endsWith('/device') ? {[meter.id]: meter} : meter,
      put: async () => {
        throw new Error('External write attempted');
      },
    },
  };
  const makeDevice = id => {
    const acSettings = {...settings};
    const values = {measure_power: 800, meter_power: 17};
    const ac = {
      homey,
      driver: {getDevices: () => peers},
      getData: () => ({id}),
      getSettings: () => acSettings,
      setSettings: async patch => {
        assert(!('energy_exclude' in patch), 'Must not change Energy exclusion');
        log.push('source:' + patch.midea_energy_source);
        Object.assign(acSettings, patch);
      },
      getStoreValue: key => store.get(id + key),
      setStoreValue: async (key, value) => store.set(id + key, value),
      error: () => {},
      log: () => {},
    };
    peers.push(ac);
    const clear = () => {
      values.measure_power = null;
      values.midea_external_power = null;
      values.midea_external_energy = null;
    };
    const host = {
      serial: work => work(),
      resetEnergy: async () => {
        log.push('reset');
        clear();
      },
      invalidateEnergy: async () => {
        log.push('invalidate');
        clear();
      },
      suppressStandardEnergy: async () => {
        if (failClear) throw new Error('AC power could not be cleared');
        values.measure_power = null;
      },
      publishEnergy: async (watts, at, kwh) => {
        assert.equal(values.measure_power, null);
        values.midea_external_power = watts;
        values.midea_external_energy = kwh ?? null;
        log.push('publish:' + watts);
      },
      publishClimate: async () => {},
      clearFreshness: () => {},
      clearWarning: () => {},
      warnOnce: () => {},
    };
    const controller = new ExternalSensorController(ac, host, new ExternalSensors(homey.api));
    return {controller, acSettings, values};
  };

  return {meter, log, makeDevice, appSettings};
}

test('linking reads the meter directly and never modifies either Homey Energy setting', async () => {
  const {meter, log, makeDevice} = controllerFixture();
  const {controller: first, acSettings, values} = makeDevice('ac-1');
  const {controller: second} = makeDevice('ac-2');
  await first.linkExternalEnergy(meter.id);
  assert.equal(first.meterLink().phase, 'active');
  assert.equal(first.meterLink().readOnly, true);
  assert.equal(meter.settings.energy_exclude, false);
  assert.equal(meter.hidden, false);
  assert.equal(acSettings.energy_exclude, undefined);
  assert.equal(first.sourceStatus().energy.countedBy, 'meter');
  assert.equal(first.overrides('measure_power'), true);
  assert.equal(first.overrides('meter_power'), true);
  await assert.rejects(second.linkExternalEnergy(meter.id));
  await first.poll();
  assert.equal(values.midea_external_power, 2);
  assert.equal(values.midea_external_energy, 120);
  assert.equal(values.measure_power, null);
  assert.equal(values.meter_power, 17);
  meter.capabilitiesObj.meter_power.value = 120.025;
  await first.poll();
  assert.equal(values.midea_external_energy, 120.025);
  meter.capabilitiesObj.meter_power.value = 0;
  await first.poll();
  assert.equal(values.midea_external_energy, 0, 'Mirror real meter reset, do not integrate');
  assert.equal(values.meter_power, 17);
  await first.unlinkExternalEnergy();
  assert.equal(first.meterLink(), undefined);
  assert.equal(values.midea_external_power, null);
  assert.equal(values.midea_external_energy, null);
  assert.equal(meter.settings.energy_exclude, false);
  assert.equal(acSettings.midea_energy_source, 'disabled');
  assert.equal(first.overrides('measure_power'), false);
  assert.deepEqual(log, ['reset', 'source:external', 'publish:2', 'publish:2',
    'publish:2', 'reset', 'source:disabled']);
});

test('excluded meter can still be displayed, with clear indication it is not counted in Energy', async () => {
  const {meter, makeDevice} = controllerFixture({meterExcluded: true});
  const {controller, acSettings, values} = makeDevice('ac-1');
  await controller.linkExternalEnergy(meter.id);
  assert.equal(controller.sourceStatus().energy.countedBy, 'none');
  await controller.poll();
  assert.equal(values.midea_external_energy, 120);
  assert.equal(values.meter_power, 17);
  await controller.unlinkExternalEnergy();
  assert.equal(meter.settings.energy_exclude, true);
  assert.equal(acSettings.midea_energy_source, 'auto');
});

test('meter accounting changes are displayed, never written or used to change publication', async () => {
  const {meter, makeDevice} = controllerFixture();
  const {controller, values, acSettings} = makeDevice('ac-1');
  await controller.linkExternalEnergy(meter.id);
  meter.settings.energy_exclude = true;
  await controller.poll();
  assert.equal(controller.sourceStatus().energy.countedBy, 'none');
  assert.equal(values.midea_external_power, 2);
  meter.settings.energy_exclude = false;
  await controller.poll();
  assert.equal(controller.sourceStatus().energy.countedBy, 'meter');
  delete meter.settings.energy_exclude;
  await controller.poll();
  assert.equal(controller.sourceStatus().energy.countedBy, undefined);
  assert.equal(values.midea_external_power, 2);
  assert.equal(values.meter_power, 17);
  assert.equal(acSettings.energy_exclude, undefined);
});

test('meter without an Energy exclusion setting can still link; power-only meters never invent kWh', async () => {
  const {meter, makeDevice} = controllerFixture();
  delete meter.settings.energy_exclude;
  meter.capabilities = ['measure_power'];
  // A stale value must not be used once the meter removes its kWh capability.
  const {controller, values} = makeDevice('ac-1');
  await controller.linkExternalEnergy(meter.id);
  await controller.poll();
  assert.equal(values.midea_external_power, 2);
  assert.equal(values.midea_external_energy, null);
  assert.equal(values.meter_power, 17);
  meter.capabilitiesObj.measure_power.value = 0;
  await controller.poll();
  assert.equal(values.midea_external_power, 0);
});

test('unavailable external meter clears displays without activating internal energy', async () => {
  const {meter, makeDevice} = controllerFixture();
  const {controller, acSettings, values} = makeDevice('ac-1');
  await controller.linkExternalEnergy(meter.id);
  await controller.poll();
  meter.available = false;
  await controller.poll();
  assert.equal(values.midea_external_power, null);
  assert.equal(values.midea_external_energy, null);
  assert.equal(values.meter_power, 17);
  assert.equal(acSettings.midea_energy_source, 'external');
});

test('if AC power cannot be cleared the meter is not linked', async () => {
  const {meter, makeDevice} = controllerFixture({failClear: true});
  const {controller, acSettings} = makeDevice('ac-1');
  await assert.rejects(controller.linkExternalEnergy(meter.id), /could not be cleared/);
  assert.equal(controller.meterLink(), undefined);
  assert.equal(acSettings.midea_energy_source, 'auto');
});

test('unlink recovers an old manually excluded meter that the user has since re-included', async () => {
  const {meter, log, makeDevice, appSettings} = controllerFixture();
  const {controller, acSettings} = makeDevice('ac-1');
  acSettings.midea_energy_source = 'disabled';
  appSettings.set('mideaExternalMeterJournalV1', {
    [meter.id]: {
      id: meter.id,
      owner: 'ac-1',
      name: meter.name,
      phase: 'restoring',
      priorExcluded: true,
      priorHidden: false,
      hide: false,
      previousSource: 'auto',
    },
  });
  await controller.unlinkExternalEnergy();
  assert.equal(controller.meterLink(), undefined);
  assert.equal(meter.settings.energy_exclude, false);
  assert.equal(acSettings.midea_energy_source, 'disabled');
  assert.deepEqual(log, ['reset', 'source:disabled']);
});

test('legacy restoration verifies only changed settings, never restores a manual exclusion', async () => {
  const meter = device();
  meter.hidden = true;
  const api = new ExternalSensors({
    get: async () => meter,
    put: async (path, body) => {
      assert(!body.settings);
      Object.assign(meter, body.device);
    },
  });
  await api.restore({
    id: meter.id,
    owner: 'ac',
    name: meter.name,
    phase: 'restoring',
    priorExcluded: true,
    priorHidden: false,
    hide: true,
    previousSource: 'auto',
  });
  assert.equal(meter.hidden, false);
  assert.equal(meter.settings.energy_exclude, false);
});

