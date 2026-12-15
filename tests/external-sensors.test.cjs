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

function controllerFixture({meterExcluded = false, acExcluded = false, rejectOwn = false, ignoreOwn = false} = {}) {
  const meter = device();
  meter.settings.energy_exclude = meterExcluded;
  const log = [];
  const settings = {midea_energy_source: 'auto', energy_exclude: acExcluded};
  const store = new Map();
  const appSettings = new Map();
  const peers = [];
  const apiDevices = {[meter.id]: meter};
  const homey = {
    settings: {
      get: key => appSettings.get(key),
      set: (key, value) => appSettings.set(key, value),
    },
    api: {
      get: async path =>
        path.endsWith('/device') ? apiDevices : apiDevices[path.split('/').at(-1)],
      put: async () => {
        throw new Error('External write attempted');
      },
    },
  };
  const makeDevice = id => {
    const acSettings = {...settings};
    const sdkSettings = () => ({midea_energy_source: acSettings.midea_energy_source});
    apiDevices['homey-' + id] = {
      id: 'homey-' + id,
      name: id,
      driverId: 'homey:app:nl.intyme.midea:airco',
      data: {id},
      settings: acSettings,
    };
    const capabilities = new Set(['measure_power']);
    const ac = {
      homey,
      driver: {getDevices: () => peers},
      getData: () => ({id}),
      getSettings: sdkSettings,
      setSettings: async patch => {
        if ('energy_exclude' in patch) {
          log.push('own-exclude:' + patch.energy_exclude);
          if (rejectOwn) throw new Error('AC exclusion refused');
          if (ignoreOwn) return;
        }
        if ('midea_energy_source' in patch)
          log.push('source:' + patch.midea_energy_source);
        Object.assign(acSettings, patch);
      },
      getStoreValue: key => store.get(id + key),
      setStoreValue: async (key, value) => store.set(id + key, value),
      hasCapability: capability => capabilities.has(capability),
      addCapability: async capability => capabilities.add(capability),
      error: () => {},
      log: () => {},
    };
    peers.push(ac);
    const host = {
      serial: work => work(),
      resetEnergy: async () => {
        log.push('reset');
      },
      invalidateEnergy: async () => {
        log.push('invalidate');
      },
      discardCounter: async () => {},
      publishEnergy: async watts => {
        log.push('publish:' + watts);
      },
      publishClimate: async () => {},
      clearFreshness: () => {},
      clearWarning: () => {},
      warnOnce: () => {},
    };
    const controller = new ExternalSensorController(ac, host, new ExternalSensors(homey.api));
    return {controller, acSettings};
  };

  return {meter, log, makeDevice, appSettings};
}

test('linking an included physical meter excludes only the AC, keeps its readings, and restores settings on unlink', async () => {
  const {meter, log, makeDevice} = controllerFixture();
  const {controller: first, acSettings} = makeDevice('ac-1');
  const {controller: second} = makeDevice('ac-2');
  await first.linkExternalEnergy(meter.id);
  assert.equal(first.meterLink().phase, 'active');
  assert.equal(first.meterLink().readOnly, true);
  assert.equal(meter.settings.energy_exclude, false);
  assert.equal(meter.hidden, false);
  assert.equal(acSettings.energy_exclude, true);
  assert.equal(first.sourceStatus().energy.countedBy, 'meter');
  await assert.rejects(second.linkExternalEnergy(meter.id));
  await first.poll();
  assert(log.includes('publish:2'));
  assert.deepEqual(log, [
    'reset',
    'source:external',
    'invalidate',
    'own-exclude:true',
    'publish:2',
  ]);
  await first.unlinkExternalEnergy();
  assert.equal(first.meterLink(), undefined);
  assert.equal(meter.settings.energy_exclude, false);
  assert.equal(meter.hidden, false);
  assert.equal(acSettings.energy_exclude, false);
  assert.equal(acSettings.midea_energy_source, 'disabled');
  assert.deepEqual(log.slice(5), [
    'reset',
    'source:disabled',
    'own-exclude:false',
  ]);
});

test('already excluded physical meter stays excluded while the AC owns Energy accounting', async () => {
  const {meter, log, makeDevice} = controllerFixture({meterExcluded: true});
  const {controller, acSettings} = makeDevice('ac-1');
  await controller.linkExternalEnergy(meter.id);
  assert.equal(controller.sourceStatus().energy.countedBy, 'airco');
  assert.equal(acSettings.energy_exclude, false);
  await controller.poll();
  assert(log.includes('publish:2'));
  await controller.unlinkExternalEnergy();
  assert.equal(meter.settings.energy_exclude, true);
  assert.equal(acSettings.midea_energy_source, 'auto');
  assert.equal(acSettings.energy_exclude, false);
  assert(!log.some(item => item.startsWith('own-exclude')));
});

test('changing physical meter exclusion switches the accounting owner before publishing', async () => {
  const {meter, log, makeDevice} = controllerFixture();
  const {controller, acSettings} = makeDevice('ac-1');
  await controller.linkExternalEnergy(meter.id);
  meter.settings.energy_exclude = true;
  await controller.poll();
  assert.equal(acSettings.energy_exclude, false);
  assert.equal(controller.sourceStatus().energy.countedBy, 'airco');
  assert.deepEqual(log.slice(-3), ['invalidate', 'own-exclude:false', 'publish:2']);
  meter.settings.energy_exclude = false;
  await controller.poll();
  assert.equal(acSettings.energy_exclude, true);
  assert.equal(controller.sourceStatus().energy.countedBy, 'meter');
  assert.deepEqual(log.slice(-3), ['invalidate', 'own-exclude:true', 'publish:2']);
});

test('an AC exclusion write failure rolls back safely without changing the meter or publishing', async () => {
  const {meter, log, makeDevice} = controllerFixture({rejectOwn: true});
  const {controller, acSettings} = makeDevice('ac-1');
  await assert.rejects(controller.linkExternalEnergy(meter.id), /AC exclusion refused/);
  assert.equal(controller.meterLink(), undefined);
  assert.equal(acSettings.midea_energy_source, 'auto');
  assert.equal(acSettings.energy_exclude, false);
  assert.equal(meter.settings.energy_exclude, false);
  assert(!log.some(item => item.startsWith('publish:')));
});

test('an existing link to an already excluded visible meter migrates without rewriting the physical meter', async () => {
  const {meter, log, makeDevice, appSettings} = controllerFixture({meterExcluded: true});
  const {controller, acSettings} = makeDevice('ac-1');
  acSettings.midea_energy_source = 'external';
  appSettings.set('mideaExternalMeterJournalV1', {
    [meter.id]: {
      id: meter.id,
      owner: 'ac-1',
      name: meter.name,
      phase: 'active',
      priorExcluded: true,
      priorHidden: false,
      hide: false,
      previousSource: 'auto',
    },
  });
  await controller.poll();
  assert.equal(controller.meterLink().readOnly, true);
  assert.equal(controller.meterLink().priorAcExcluded, false);
  assert.equal(controller.sourceStatus().energy.countedBy, 'airco');
  assert.deepEqual(log, ['publish:2']);
});

test('unconfirmed own exclusion blocks linking instead of publishing both copies', async () => {
  const {meter, log, makeDevice} = controllerFixture({ignoreOwn: true});
  const {controller, acSettings} = makeDevice('ac-1');
  await assert.rejects(controller.linkExternalEnergy(meter.id), /did not confirm AC Energy exclusion/);
  assert.equal(controller.meterLink(), undefined);
  assert.equal(acSettings.midea_energy_source, 'auto');
  assert.equal(acSettings.energy_exclude, false);
  assert(!log.some(item => item.startsWith('publish:')));
});

test('if accounting changes and Homey refuses the adjustment, the active link stops publishing', async () => {
  const {meter, log, makeDevice} = controllerFixture({meterExcluded: true, rejectOwn: true});
  const {controller, acSettings} = makeDevice('ac-1');
  await controller.linkExternalEnergy(meter.id);
  await controller.poll();
  const publishedCount = log.filter(item => item.startsWith('publish:')).length;
  meter.settings.energy_exclude = false;
  await controller.poll();
  assert.equal(controller.sourceStatus().energy.countedBy, undefined);
  assert.equal(acSettings.energy_exclude, false);
  assert.equal(log.filter(item => item.startsWith('publish:')).length, publishedCount);
  assert.equal(log.at(-1), 'invalidate');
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

test('own exclusion comes from the matched Homey device only, never from another Midea or external device', async () => {
  const ac = {
    id: 'own-uuid',
    driverId: 'homey:app:nl.intyme.midea:airco',
    data: {id: 42},
    settings: {energy_exclude: false},
  };
  const foreign = {
    ...ac,
    id: 'foreign-uuid',
    driverId: 'homey:app:other:airco',
    settings: {energy_exclude: true},
  };
  const devices = {ac, foreign};
  const createApi = () =>
    new ExternalSensors({
      get: async path =>
        path.endsWith('/device')
          ? devices
          : Object.values(devices).find(d => d.id === path.split('/').at(-1)),
      put: async () => {},
    });
  const api = createApi();
  assert.equal(await api.ownEnergyExcluded('42'), false);
  ac.settings.energy_exclude = true;
  assert.equal(await api.ownEnergyExcluded('42'), true);
  await assert.rejects(createApi().ownEnergyExcluded('43'), /Cannot identify/);
  devices.duplicate = {...ac, id: 'second-uuid'};
  await assert.rejects(createApi().ownEnergyExcluded('42'), /Cannot identify/);
  delete devices.duplicate;
  delete ac.settings.energy_exclude;
  await assert.rejects(api.ownEnergyExcluded('42'), /does not expose/);
});
