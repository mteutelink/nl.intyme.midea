const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  vm = require('node:vm');
const lib = require('midea-msmarthome-ac-euosk105');
const ext = require('../.homeybuild/drivers/airco/extended');

const caps = reported =>
  lib.DeviceCapabilities.fromSnapshot({version: 1, reported, raw: []});

// Load the compatibility facade and its modules with the same protocol mock.
function mocked(overrides) {
  const path = require('node:path');
  const cache = new Map();

  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const mod = {exports: {}};
    cache.set(file, mod);
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
      module: mod,
      exports: mod.exports,
      require: name =>
        name.startsWith('.')
          ? load(require.resolve(path.resolve(path.dirname(file), name)))
          : {...lib, ...overrides},
      Error,
    });
    return mod.exports;
  }

  return load(require.resolve('../.homeybuild/drivers/airco/extended'));
}

test('missing fields and unknown support do not create optional controls', () => {
  const state = {
    toStateSnapshot: () => ({
      displayOn: false,
      sleepMode: false,
      anionMode: true,
      statusCode: 0,
    }),
  };
  assert.deepEqual(ext.basicExtendedReadings(state, caps({}), {}), [
    ['midea_error_code', 0],
    ['midea_error_description', 'No fault reported'],
  ]);
  assert.deepEqual(
    ext.basicExtendedReadings(state, caps({lightControl: true}), {
      midea_sleep_control: true,
    }),
    [
      ['thermostat_sleep', false],
      ['thermostat_display', false],
      ['midea_error_code', 0],
      ['midea_error_description', 'No fault reported'],
    ],
  );
  assert.equal(ext.extendedTasks({}, caps({}), {}).length, 0);
});
test('energy scaling and telemetry require explicit configuration', () => {
  assert.equal(ext.energyFormat({}), undefined);
  assert.equal(
    ext.energyFormat({midea_energy_format: 'binary100'}),
    'binary100',
  );
  assert.equal(ext.extendedTasks({}, caps({energyStats: true}), {}).length, 0);
  assert.deepEqual(
    ext
      .extendedTasks({}, caps({energyStats: true}), {
        midea_energy_format: 'bcd',
        midea_telemetry_hours: true,
      })
      .map(t => t.key),
    ['energy', 'telemetry.0'],
  );
});
test('display setter avoids redundant toggles and verifies actual readback', async () => {
  let toggles = 0;
  const e = mocked({
    GetStateCommand: class {
      async execute() {
        return {toStateSnapshot: () => ({displayOn: false})};
      }
    },
    ToggleDisplayCommand: class {
      async execute() {
        toggles++;
        return {toStateSnapshot: () => ({displayOn: true})};
      }
    },
  });
  await e.writeExtended(
    {},
    caps({lightControl: true}),
    {},
    'thermostat_display',
    false,
  );
  assert.equal(toggles, 0);
  const reading = await e.writeExtended(
    {},
    caps({lightControl: true}),
    {},
    'thermostat_display',
    true,
  );
  assert.equal(reading[1], true);
  assert.equal(toggles, 1);
  await assert.rejects(
    e.writeExtended({}, caps({}), {}, 'thermostat_display', true),
    /support/,
  );
});
test('iECO uses confirmed generation, not a guessed value', async () => {
  let requested;
  const e = mocked({
    GetPropertiesCommand: class {
      async execute() {
        const m = new Map([
          [lib.PROPERTY_ID.IECO, {number: 3, enabled: false}],
        ]);
        m.errors = new Map();
        return m;
      }
    },
    SetPropertiesCommand: class {
      constructor(device, props) {
        requested = props.get(lib.PROPERTY_ID.IECO);
      }

      async execute() {
        return new Map([[lib.PROPERTY_ID.IECO, {number: 3, enabled: true}]]);
      }
    },
  });
  const result = await e.writeExtended(
    {},
    caps({iEcoMode: true}),
    {},
    'thermostat_ieco',
    true,
  );
  assert.equal(requested.number, 3);
  assert.equal(requested.enabled, true);
  assert.equal(result[1], true);
});
test('filter reset refuses an unconfirmed profile or capability', async () => {
  await assert.rejects(
    ext.resetFilter({}, caps({filterReminder: true}), {}),
    /explicit/,
  );
  await assert.rejects(
    ext.resetFilter({}, caps({}), {midea_filter_reset: true}),
    /confirmed/,
  );
});
test('manifest contains all custom capabilities and generated Flow cards', () => {
  const manifest = require('../app.json');
  for (const id of [...ext.EXTENDED_BOOLEAN_CONTROLS, ...ext.EXTENDED_ALARMS]) {
    assert(manifest.capabilities[id]);
    assert(manifest.flow.conditions.some(c => c.id === id + '_is_true'));
    assert(manifest.flow.triggers.some(c => c.id === id + '_true'));
  }
  for (const id of ext.EXTENDED_BOOLEAN_CONTROLS)
    assert(manifest.flow.actions.some(c => c.id === id + '_set_true'));
  for (const id of ext.EXTENDED_VALUE_CONTROLS)
    assert(manifest.flow.actions.some(c => c.id === id + '_set'));
});

test('automatic feature manager probes reads with throttling and backs off failures', () => {
  const {
    FeatureManager,
  } = require('../.homeybuild/drivers/airco/feature-manager');
  const manager = new FeatureManager();
  const first = manager.next({}, caps({}), {}, 1000);
  assert(first.key === 'sensors' || first.key.startsWith('telemetry.'));
  manager.record(first.key, null, 1000);
  assert.equal(manager.next({}, caps({}), {}, 2000), undefined);
  assert.notEqual(manager.next({}, caps({}), {}, 31000).key, first.key);
  assert.equal(manager.snapshot()[first.key].status, 'unknown');
  manager.record(first.key, [['measure_operating_hours', 12]], 32000);
  manager.record(first.key, null, 33000);
  assert.equal(manager.snapshot()[first.key].status, 'confirmed');
  assert.equal(
    new FeatureManager().next(
      {},
      caps({}),
      {midea_auto_telemetry: false, midea_energy_source: 'disabled'},
      1000,
    ),
    undefined,
  );
  // Energy discovery is independent of optional telemetry discovery.
  assert.equal(
    new FeatureManager().next(
      {},
      caps({}),
      {midea_auto_telemetry: false, midea_energy_source: 'auto'},
      1000,
    )?.key,
    'telemetry.7',
  );
});
test('only advertised properties are queried, raw read-only properties cannot be written', async () => {
  const tasks = ext.extendedTasks(
    {},
    caps({breezeless: true, jetCool: false, breezeControl: true}),
    {},
  );
  assert.deepEqual(
    tasks.map(t => t.key),
    ['thermostat_breezeless', 'midea_breeze_control_raw'],
  );
  await assert.rejects(
    ext.writeExtended(
      {},
      caps({breezeControl: true}),
      {},
      'midea_breeze_control_raw',
      1,
    ),
    /not confirmed/,
  );
  await assert.rejects(
    ext.writeExtended(
      {},
      caps({rateSelect2Level: true}),
      {},
      'thermostat_power_limit',
      '20',
    ),
    /Unsupported power limit/,
  );
  assert.deepEqual(
    ext
      .extendedOptions('thermostat_power_limit', caps({rateSelect2Level: true}))
      .values.map(v => v.id),
    ['50', '75', '100'],
  );
});

test('automatic energy mode uses only advertised BCD and preserves explicit disable', () => {
  assert.equal(
    ext.energyFormat({midea_energy_format: 'auto'}, caps({energyBcd: true})),
    'bcd',
  );
  assert.equal(
    ext.energyFormat({midea_energy_format: 'auto'}, caps({energyBcd: false})),
    undefined,
  );
  assert.equal(
    ext.energyFormat(
      {midea_energy_format: 'disabled'},
      caps({energyBcd: true}),
    ),
    undefined,
  );
});
test('positive group-5 readings confirm unknown sensors; false and zero alone do not', async () => {
  let result = {humidity: 48, defrost: false, outdoorFanSpeed: 0};
  const e = mocked({
    GetSensorStateCommand: class {
      async execute() {
        return result;
      }
    },
  });

  const read = settings =>
    e
      .extendedTasks({}, caps({}), {midea_auto_telemetry: true, ...settings})
      .find(t => t.key === 'sensors')
      .read();

  assert.equal(
    JSON.stringify(await read({})),
    JSON.stringify([['measure_humidity', 48]]),
  );
  result = {humidity: null, defrost: true, outdoorFanSpeed: 800};
  assert.equal(
    JSON.stringify(await read({})),
    JSON.stringify([
      ['alarm_defrost', true],
      ['measure_fan_speed_outdoor', 800],
    ]),
  );
  result = {humidity: null, defrost: false, outdoorFanSpeed: 0};
  assert.equal(
    JSON.stringify(
      await read({
        midea_confirmed_readings: [
          'alarm_defrost',
          'measure_fan_speed_outdoor',
        ],
      }),
    ),
    JSON.stringify([
      ['alarm_defrost', false],
      ['measure_fan_speed_outdoor', 0],
    ]),
  );
});

test('advanced conflicting state bits require explicit profile and B5 support', () => {
  const state = {
    toStateSnapshot: () => ({
      smartEye: true,
      independentAuxHeat: true,
      naturalWind: true,
      auxHeat: true,
      statusCode: 0,
    }),
  };
  const c = caps({smartEye: true, auxHeatMode: true, electricAuxHeating: true});
  assert.equal(
    ext
      .basicExtendedReadings(state, c, {})
      .some(r => r[0] === 'thermostat_smart_eye'),
    false,
  );
  const standard = ext.basicExtendedReadings(state, c, {
    midea_confirm_c0_profile: true,
  });
  assert(standard.some(r => r[0] === 'thermostat_smart_eye'));
  assert(standard.some(r => r[0] === 'thermostat_natural_wind'));
  assert(!standard.some(r => r[0] === 'thermostat_independent_aux_heat'));
  const aux = ext.basicExtendedReadings(state, c, {
    midea_confirm_c0_profile: true,
    midea_state_profile: 'msmartAuxHeat',
  });
  assert(aux.some(r => r[0] === 'thermostat_independent_aux_heat'));
  assert(!aux.some(r => r[0] === 'thermostat_smart_eye'));
});
test('unknown advanced bits need positive observation, BB probes remain opt-in', () => {
  const state = {toStateSnapshot: () => ({naturalWind: false})};
  assert.equal(
    ext.basicExtendedReadings(state, caps({}), {midea_confirm_c0_profile: true})
      .length,
    0,
  );
  assert.deepEqual(
    ext.basicExtendedReadings(state, caps({}), {
      midea_confirm_c0_profile: true,
      midea_confirmed_basic: ['thermostat_natural_wind'],
    }),
    [['thermostat_natural_wind', false]],
  );
  assert.equal(
    ext.extendedTasks({}, caps({}), {}).filter(t => t.key.startsWith('bb.'))
      .length,
    0,
  );
  assert.equal(
    ext
      .extendedTasks({}, caps({}), {midea_probe_bb: true})
      .filter(t => t.key.startsWith('bb.')).length,
    3,
  );
});

test('status text preserves reported numeric codes and never guesses faults', () => {
  assert.equal(ext.errorDescription(0, 'nl'), 'Geen storing gemeld');
  assert.equal(ext.errorDescription(29, 'nl'), 'Onbekende statuscode (29)');
  assert.equal(ext.errorDescription(29), 'Unknown status code (29)');
  for (const invalid of [undefined, null, NaN, -1, 256, 1.5, '29'])
    assert.equal(ext.errorDescription(invalid), undefined);
  const state = {toStateSnapshot: () => ({statusCode: 29})};
  assert.deepEqual(ext.basicExtendedReadings(state, caps({}), {}, 'nl'), [
    ['midea_error_code', 29],
    ['midea_error_description', 'Onbekende statuscode (29)'],
  ]);
  assert.deepEqual(
    ext.basicExtendedReadings(
      {toStateSnapshot: () => ({})},
      caps({}),
      {},
      'nl',
    ),
    [],
  );
  const manifest = require('../app.json');
  assert.equal(manifest.capabilities.midea_error_description.type, 'string');
  assert.equal(manifest.capabilities.midea_error_description.setable, false);
  assert(
    manifest.flow.triggers.some(
      c => c.id === 'midea_error_description_changed',
    ),
  );
});

test('confirmed dynamic telemetry has priority while background probes are throttled', () => {
  const {
    FeatureManager,
  } = require('../.homeybuild/drivers/airco/feature-manager');
  const manager = new FeatureManager();
  for (const group of [1, 2, 3, 7])
    manager.record(
      'telemetry.' + group,
      [['measure_compressor_frequency', 0]],
      1000,
    );

  const keys = batch => batch.map(task => task.key);

  const first = keys(manager.nextBatch({}, caps({}), {}, 16000));
  for (const group of [1, 2, 3, 7])
    assert(first.includes('telemetry.' + group));
  assert(first.length <= 5);
  for (const key of first)
    manager.record(key, [['measure_compressor_frequency', 0]], 16000);
  assert.equal(manager.nextBatch({}, caps({}), {}, 17000).length, 0);
  manager.record('telemetry.1', null, 18000);
  const next = keys(manager.nextBatch({}, caps({}), {}, 32000));
  assert(!next.includes('telemetry.1'));
  assert(next.includes('telemetry.7'));
  assert(next.includes('telemetry.2'));
  assert.equal(
    manager.nextBatch(
      {},
      caps({}),
      {midea_auto_telemetry: false, midea_energy_source: 'disabled'},
      32000,
    ).length,
    0,
  );
});

test('explicit outdoor and disabled energy modes never query native group 04', () => {
  const c = caps({energyStats: true, energyBcd: true});
  const base = {midea_energy_format: 'bcd', midea_auto_telemetry: false};
  for (const mode of ['outdoor', 'disabled']) {
    const keys = ext
      .extendedTasks({}, c, {...base, midea_energy_source: mode})
      .map(t => t.key);
    assert(!keys.includes('energy'));
    assert.equal(keys.includes('telemetry.7'), mode === 'outdoor');
  }
  assert(
    ext
      .extendedTasks({}, c, {...base, midea_energy_source: 'native'})
      .some(t => t.key === 'energy'),
  );
});

test('compressor telemetry never exposes grid current or voltage', async () => {
  const e = mocked({
    GetTelemetryCommand: class {
      async execute() {
        return {values: {compressorCurrent: 1, compressorVoltage: 230}};
      }
    },
  });
  const readings = await e
    .extendedTasks({}, caps({}), {midea_telemetry_compressor: true})
    .find(t => t.key === 'telemetry.1')
    .read();
  assert.equal(
    JSON.stringify(readings),
    JSON.stringify([
      ['measure_compressor_current', 1],
      ['measure_compressor_voltage', 230],
    ]),
  );
});

test('all-zero native energy frames are not published as measurements', async () => {
  let frame = {realTimePower: 0, totalEnergy: 0, currentEnergy: 0};
  const e = mocked({
    GetPowerUsageCommand: class {
      async execute() {
        return frame;
      }
    },
  });
  const task = e
    .extendedTasks({}, caps({energyStats: true}), {
      midea_energy_source: 'native',
      midea_energy_format: 'bcd',
    })
    .find(t => t.key === 'energy');
  assert.equal(JSON.stringify(await task.read()), '[]');
  frame = {realTimePower: 0, totalEnergy: 12, currentEnergy: 0};
  assert.equal(
    JSON.stringify(await task.read()),
    JSON.stringify([
      ['measure_power', 0],
      ['meter_power', 12],
      ['measure_cycle_energy', 0],
    ]),
  );
});

test('automatic energy gets priority at the normal polling interval', () => {
  const {
    FeatureManager,
  } = require('../.homeybuild/drivers/airco/feature-manager');
  const manager = new FeatureManager();
  const settings = {
    midea_energy_source: 'auto',
    midea_auto_telemetry: false,
    midea_telemetry_compressor: true,
  };
  manager.record('telemetry.1', [['measure_compressor_frequency', 50]], 1000);
  manager.record('telemetry.7', [['measure_outdoor_unit_power', 1000]], 1000);

  const keys = now =>
    manager.nextBatch({}, caps({}), settings, now).map(t => t.key);

  assert(!keys(6000).includes('telemetry.7'));
  assert.deepEqual(keys(16000), ['telemetry.7', 'telemetry.1']);
  manager.record('telemetry.7', null, 16000);
  assert(!keys(31000).includes('telemetry.7'));
});
