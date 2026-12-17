const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const service = require('../lib/widget-service');
const manifest = require('../app.json');

function fixture() {
  const state = {
    onoff: true,
    target_temperature: 22,
    thermostat_mode: 'heat',
    measure_power: 400,
    thermostat_eco: false,
  };
  const commands = [],
    saved = new Map();

  const make = id => ({
    getData: () => ({id, secret: 'never'}),
    getName: () => '<Airco ' + id + '>',
    getAvailable: () => true,
    getCapabilities: () => Object.keys(state),
    hasCapability: id => Object.hasOwn(state, id),
    getCapabilityValue: id => state[id],
    getCapabilityOptions: id =>
      id === 'target_temperature'
        ? {min: 18, max: 28, step: 0.5}
        : id === 'thermostat_mode'
          ? {values: [{id: 'heat', title: {en: 'Heat', nl: 'Verwarmen'}}]}
          : {},
    getStoreValue: () => undefined,
    onCapability: async (...a) => {
      commands.push(a);
    },
    refreshMideaFeatures: async () => commands.push(['rescan']),
    getLocalFilterMaintenance: () => ({initialized: false, interval: 240}),
    confirmLocalFilterCleaning: async () => commands.push(['cleaned', id]),
    setLocalFilterInterval: async hours =>
      commands.push(['interval', id, hours]),
  });

  const devices = [make('a'), make('b')];
  const homey = {
    drivers: {getDriver: () => ({getDevices: () => devices})},
    settings: {get: k => saved.get(k), set: (k, v) => saved.set(k, v)},
    i18n: {getLanguage: () => 'nl'},
    clock: {getTimezone: () => 'Europe/Amsterdam'},
  };
  return {homey, commands, devices};
}

test('all three widget manifests and scoped API handlers are present', () => {
  assert.equal(manifest.compatibility, '>=12.3.0');
  assert.deepEqual(Object.keys(manifest.widgets).sort(), [
    'airco-control',
    'airco-maintenance',
    'airco-technical',
  ]);
  for (const [id, widget] of Object.entries(manifest.widgets)) {
    const dir = path.join(__dirname, '..', 'widgets', id);
    const compose = require(path.join(dir, 'widget.compose.json'));
    assert.deepEqual(widget, {...compose, id});
    const api = require(path.join(dir, 'api.js'));
    assert.deepEqual(Object.keys(api).sort(), Object.keys(widget.api).sort());
    assert(fs.existsSync(path.join(dir, 'public', 'index.html')));
    for (const theme of ['light', 'dark']) {
      const png = fs.readFileSync(path.join(dir, 'preview-' + theme + '.png'));
      assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
      assert.equal(png.readUInt32BE(16), 1024);
      assert.equal(png.readUInt32BE(20), 1024);
      assert.equal(png[25], 6, 'Preview must be an RGBA PNG');
    }
  }
});
test('single widget needs explicit selection when multiple aircos exist', () => {
  const {homey} = fixture();
  assert.deepEqual(
    service.snapshot(homey, 'control', 'instance-1').devices,
    [],
  );
  service.setSelection(homey, 'control', 'instance-1', ['a']);
  const s = service.snapshot(homey, 'control', 'instance-1');
  assert.equal(s.devices[0].id, 'a');
  assert.equal(s.devices[0].capabilities.measure_power.writable, false);
  assert.equal(s.devices[0].capabilities.target_temperature.min, 18);
  assert(!JSON.stringify(s).includes('secret'));
  assert.equal(
    service.snapshot(homey, 'control', 'instance-2').devices.length,
    0,
  );
  assert.throws(
    () => service.setSelection(homey, 'control', 'instance-1', ['a', 'b']),
    /selection/,
  );
});
test('widget commands validate selected device, capability, allowed enum and range', async () => {
  const {homey, commands} = fixture();
  service.setSelection(homey, 'control', 'i', ['a']);

  const call = (kind, id, capability, value) =>
    service.setValue(homey, kind, {instance: 'i', id, capability, value});

  await assert.rejects(call('control', 'b', 'onoff', false), /not selected/);
  await assert.rejects(call('control', 'a', 'measure_power', 0), /not allowed/);
  await assert.rejects(
    call('control', 'a', 'thermostat_mode', 'cool'),
    /Invalid/,
  );
  await assert.rejects(
    call('control', 'a', 'target_temperature', 29),
    /Invalid/,
  );
  await assert.rejects(
    call('control', 'a', 'target_temperature', 22.1),
    /Invalid/,
  );
  await assert.rejects(call('maintenance', 'a', 'onoff', true), /not allowed/);
  await call('control', 'a', 'target_temperature', 22.5);
  assert.deepEqual(commands, [['target_temperature', 22.5, null]]);
});
test('multi device selection, offline rejection, maintenance rescan isolation', async () => {
  const {homey, devices, commands} = fixture();
  assert.equal(service.snapshot(homey, 'overview', 'i').devices.length, 2);
  service.setSelection(homey, 'overview', 'i', ['b']);
  assert.equal(service.snapshot(homey, 'overview', 'i').devices[0].id, 'b');
  devices[1].getAvailable = () => false;
  await assert.rejects(
    service.setValue(homey, 'overview', {
      instance: 'i',
      id: 'b',
      capability: 'onoff',
      value: false,
    }),
    /unavailable/,
  );
  service.setSelection(homey, 'maintenance', 'i', ['a']);
  await service.rescan(homey, 'maintenance', {instance: 'i', id: 'a'});
  assert.deepEqual(commands, [['rescan']]);
  await assert.rejects(
    service.rescan(homey, 'technical', {instance: 'i', id: 'a'}),
    /not available/,
  );
});
test('widget snapshot tolerates capability options not yet available', () => {
  const {homey, devices} = fixture();
  service.setSelection(homey, 'control', 'i', ['a']);
  devices[0].getCapabilityOptions = id => {
    if (id === 'thermostat_mode') throw new Error('Invalid Capability: ' + id);
    return {};
  };
  const s = service.snapshot(homey, 'control', 'i');
  assert.equal(s.devices[0].capabilities.thermostat_mode.value, 'heat');
  assert.equal(s.devices[0].capabilities.thermostat_mode.writable, false);
  assert.equal(s.devices[0].capabilities.onoff.value, true);
});

test('fan widgets use 0–100 while Homey stores the slider value as 0–1', async () => {
  const {homey, devices, commands} = fixture();
  const id = 'thermostat_fan_speed_percentage';
  const dev = devices[0];
  const has = dev.hasCapability;
  const get = dev.getCapabilityValue;
  dev.hasCapability = key => key === id || has(key);
  dev.getCapabilityValue = key => (key === id ? 0.49 : get(key));
  const meta = service.capMeta(dev, id, 'nl');
  assert.equal(meta.value, 49);
  assert.equal(meta.max, 100);
  assert.equal(meta.unit, '%');
  assert.equal(meta.label, 'Ventilatorsnelheid (0 = auto)');
  service.setSelection(homey, 'control', 'fan', ['a']);
  await service.setValue(homey, 'control', {
    instance: 'fan',
    id: 'a',
    capability: id,
    value: 49,
  });
  assert.deepEqual(commands, [[id, 0.49, null]]);
});

test('local filter widget actions require explicit confirmation and selected devices', async () => {
  const {homey, commands} = fixture();
  assert.equal(
    service.snapshot(homey, 'maintenance', 'filter').devices.length,
    2,
  );
  service.setSelection(homey, 'maintenance', 'filter', ['a']);
  const body = {instance: 'filter', id: 'a', confirmed: true};
  await assert.rejects(
    service.localFilterAction(
      homey,
      'maintenance',
      {...body, confirmed: false},
      'cleaned',
    ),
    /confirmation/,
  );
  await assert.rejects(
    service.localFilterAction(
      homey,
      'maintenance',
      {...body, id: 'b'},
      'cleaned',
    ),
    /not selected/,
  );
  await assert.rejects(
    service.localFilterAction(homey, 'technical', body, 'cleaned'),
    /not available/,
  );
  await service.localFilterAction(homey, 'maintenance', body, 'cleaned');
  await service.localFilterAction(
    homey,
    'maintenance',
    {...body, hours: 300},
    'interval',
  );
  assert.deepEqual(commands, [
    ['cleaned', 'a'],
    ['interval', 'a', 300],
  ]);
});

test('widget capability metadata uses the composed manifest and preserves fan percentage scale', () => {
  const defs = require('../lib/widget-capabilities');
  for (const [id, capability] of Object.entries(manifest.capabilities)) {
    if (id === 'midea_energy_quality') {
      assert.equal(defs[id], undefined);
      continue;
    }
    const expected =
      id === 'thermostat_fan_speed_percentage'
        ? {...capability, max: 100, step: 1}
        : capability;
    assert.deepEqual(defs[id], expected, id);
  }
  for (const id of [
    'onoff',
    'target_temperature',
    'measure_temperature',
    'measure_temperature.outside',
    'measure_power',
    'meter_power',
    'measure_humidity',
  ])
    assert(defs[id], id);
});

test('control widget only animates from fresh indoor fan telemetry', () => {
  const {homey, devices} = fixture();
  const id = 'measure_fan_speed_indoor',
    dev = devices[0],
    has = dev.hasCapability,
    get = dev.getCapabilityValue,
    list = dev.getCapabilities;
  dev.hasCapability = key => key === id || has(key);
  dev.getCapabilityValue = key => (key === id ? 750 : get(key));
  dev.getCapabilities = () => [...list(), id];
  dev.isMideaTelemetryFresh = key => key !== id;
  service.setSelection(homey, 'control', 'fan-status', ['a']);

  const read = () =>
    service.snapshot(homey, 'control', 'fan-status').devices[0].capabilities;

  assert.equal(read()[id].value, null);
  assert.equal(read()[id].stale, true);
  assert.equal(read().onoff.value, true);
  dev.isMideaTelemetryFresh = () => true;
  assert.equal(read()[id].value, 750);
});
