const {test} = require('node:test');
const assert = require('node:assert/strict');
const {DeviceCapabilities} = require(
  process.env.MIDEA_CAPABILITIES_LIBRARY || 'midea-msmarthome-ac-euosk105',
);
const {
  supportedHomeyCapabilities,
  capabilityOptions,
  assertSupported,
  temperatureOptions,
  swingingLouverCapabilities,
  fanModeFromSpeed,
  fanPercentageFromSpeed,
  fanSpeedFromPercentage,
  fanSliderFromPercentage,
  fanPercentageFromSlider,
} = require('../.homeybuild/drivers/airco/capabilities');

function caps(values) {
  return DeviceCapabilities.fromSnapshot({
    version: 1,
    reported: values,
    raw: [],
  });
}

test('unknown optional functions remain hidden on new devices', () => {
  const unknown = new DeviceCapabilities();
  assert.equal(
    supportedHomeyCapabilities(unknown).includes('thermostat_boost'),
    false,
  );
  assert.equal(
    supportedHomeyCapabilities(unknown).includes('thermostat_fan_speed'),
    false,
  );
  assert.deepEqual(
    capabilityOptions(unknown).thermostat_mode.values.map(x => x.id),
    ['off', 'fan'],
  );
  assert(
    capabilityOptions(unknown, true).thermostat_mode.values.some(
      x => x.id === 'heat',
    ),
  );
});

test('cool-only and vertical-only capabilities produce matching controls', () => {
  const c = caps({
    coolMode: true,
    heatMode: false,
    autoMode: false,
    dryMode: true,
    updownFan: true,
    leftrightFan: false,
    turboCool: true,
    turboHeat: false,
  });
  const ids = supportedHomeyCapabilities(c);
  assert(ids.includes('thermostat_boost'));
  assert(ids.includes('thermostat_swing_mode'));
  assert(!ids.includes('thermostat_eco'));
  assert.deepEqual(
    capabilityOptions(c).thermostat_swing_mode.values.map(x => x.id),
    ['off', 'vertical'],
  );
  assert(
    !capabilityOptions(c).thermostat_mode.values.some(x => x.id === 'heat'),
  );
  assert.throws(
    () => assertSupported(c, 'thermostat_mode', 'heat'),
    /Unsupported/,
  );
  assert.throws(
    () => assertSupported(c, 'thermostat_swing_mode', 'both'),
    /unsupported/,
  );
});

test('temperature limits use reported mode-specific bounds and resolution', () => {
  const c = caps({
    coolMode: true,
    heatMode: true,
    minTempCool: 16,
    maxTempCool: 30,
    minTempHeat: 18,
    maxTempHeat: 28,
    decimals: true,
  });
  assert.deepEqual(temperatureOptions(c, 4), {min: 18, max: 28, step: 0.5});
  assert.doesNotThrow(() => assertSupported(c, 'target_temperature', 18.5, 4));
  assert.throws(() => assertSupported(c, 'target_temperature', 17, 4), /range/);
  assert.throws(
    () => assertSupported(c, 'target_temperature', 18.25, 4),
    /range/,
  );
  assert.throws(
    () => assertSupported(c, 'target_temperature', NaN, 4),
    /range/,
  );
});

test('unknown existing functions remain usable; explicitly unsupported ones are rejected', () => {
  assert.doesNotThrow(() =>
    assertSupported(new DeviceCapabilities(), 'thermostat_eco', true),
  );
  assert.throws(
    () =>
      assertSupported(
        caps({ecoMode: false, specialEco: false}),
        'thermostat_eco',
        true,
      ),
    /support/,
  );
});

test('failed capability refresh keeps cached support and does not remove controls', async () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const lib = require(
    process.env.MIDEA_CAPABILITIES_LIBRARY || 'midea-msmarthome-ac-euosk105',
  );
  let response = null;
  const stored = {
    mideaCapabilities: caps({heatMode: true, turboHeat: true}).toSnapshot(),
  };
  const ids = new Set([
    'onoff',
    'thermostat_mode',
    'target_temperature',
    'thermostat_eco',
    'thermostat_fan_speed',
  ]);
  const options = {};
  let fanOptionsReady = false;
  const messages = [];

  class HomeyDevice {
    getStoreValue(key) {
      return stored[key];
    }

    async setStoreValue(key, value) {
      stored[key] = value;
    }

    hasCapability(id) {
      return ids.has(id);
    }

    async addCapability(id) {
      ids.add(id);
    }

    async removeCapability() {
      throw new Error('must not remove existing capabilities');
    }

    getCapabilityOptions(id) {
      if (id === 'thermostat_fan_speed' && !fanOptionsReady)
        throw new Error('Invalid Capability: ' + id);
      return options[id] || {};
    }

    async setCapabilityOptions(id, value) {
      if (id === 'thermostat_fan_speed' && !fanOptionsReady)
        throw new Error('Invalid Capability: ' + id);
      options[id] = value;
    }

    async setCapabilityValue(id, value) {
      options[id] = {...options[id], lastValue: value};
    }

    log(...args) {
      messages.push(args.join(' '));
    }
  }

  const mockedLib = {
    ...lib,
    GetCapabilitiesCommand: class {
      async execute() {
        if (!response) throw new Error('temporary network failure');
        return response;
      }
    },
  };
  const mod = {exports: {}};
  vm.runInNewContext(
    fs.readFileSync(
      require.resolve('../.homeybuild/drivers/airco/device'),
      'utf8',
    ),
    {
      Error,
      module: mod,
      exports: mod.exports,
      require: name =>
        name === 'homey'
          ? {Device: HomeyDevice}
          : name === './control/climate-control' ||
              name === './connection/address-recovery' ||
              name === './telemetry/freshness' ||
              name === './telemetry/diagnostics' ||
              name === './control/state-mapping'
            ? require('../.homeybuild/drivers/airco/' + name.slice(2))
            : name === './energy-estimate'
              ? require('../.homeybuild/drivers/airco/energy-estimate')
              : name === './filter-maintenance'
                ? require('../.homeybuild/drivers/airco/filter-maintenance')
                : name === './flow-comparisons'
                  ? require('../.homeybuild/drivers/airco/flow-comparisons')
                  : name === './feature-manager'
                    ? require('../.homeybuild/drivers/airco/feature-manager')
                    : name === './extended'
                      ? require('../.homeybuild/drivers/airco/extended')
                      : name === './capabilities'
                        ? require('../.homeybuild/drivers/airco/capabilities')
                        : mockedLib,
    },
  );
  const device = new mod.exports();
  await device._loadCapabilities();
  assert(ids.has('thermostat_boost'));
  assert(ids.has('thermostat_eco'));
  assert(options.thermostat_mode.values.some(value => value.id === 'heat'));
  assert.equal(device._pendingCapabilityConfiguration, true);
  assert(messages.some(message => message.includes('Invalid Capability')));
  // A synchronous options error must not prevent reading/writing a fan state.
  device._setStateValue('thermostat_fan_speed', 'auto');
  assert.equal(options.thermostat_fan_speed.lastValue, 'auto');
  fanOptionsReady = true;
  await device._configureCapabilities();
  assert.equal(device._pendingCapabilityConfiguration, false);
  assert(
    options.thermostat_fan_speed.values.some(value => value.id === 'auto'),
  );
  response = caps({updownFan: true, leftrightFan: false});
  await device._loadCapabilities();
  assert(ids.has('thermostat_swing_mode'));
  assert.equal(stored.mideaCapabilities.reported.heatMode, true);
  assert.equal(stored.mideaCapabilities.reported.updownFan, true);
});

test('unreported temperature and frost fields never reset Homey readings to zero/false', async () => {
  const fs = require('node:fs'),
    vm = require('node:vm');
  const lib = require(
    process.env.MIDEA_CAPABILITIES_LIBRARY || 'midea-msmarthome-ac-euosk105',
  );
  const updated = {};

  class HomeyDevice {
    log() {}

    error() {}

    hasCapability() {
      return true;
    }

    getCapabilityOptions() {
      return {};
    }

    getCapabilityValue(id) {
      return updated[id];
    }

    registerCapabilityListener() {}

    async setCapabilityValue(id, value) {
      updated[id] = value;
    }
  }

  const mod = {exports: {}};
  vm.runInNewContext(
    fs.readFileSync(
      require.resolve('../.homeybuild/drivers/airco/device'),
      'utf8',
    ),
    {
      Error,
      module: mod,
      exports: mod.exports,
      require: name =>
        name === 'homey'
          ? {Device: HomeyDevice}
          : name === './control/climate-control' ||
              name === './connection/address-recovery' ||
              name === './telemetry/freshness' ||
              name === './telemetry/diagnostics' ||
              name === './control/state-mapping'
            ? require('../.homeybuild/drivers/airco/' + name.slice(2))
            : name === './energy-estimate'
              ? require('../.homeybuild/drivers/airco/energy-estimate')
              : name === './filter-maintenance'
                ? require('../.homeybuild/drivers/airco/filter-maintenance')
                : name === './flow-comparisons'
                  ? require('../.homeybuild/drivers/airco/flow-comparisons')
                  : name === './feature-manager'
                    ? require('../.homeybuild/drivers/airco/feature-manager')
                    : name === './extended'
                      ? require('../.homeybuild/drivers/airco/extended')
                      : name === './capabilities'
                        ? require('../.homeybuild/drivers/airco/capabilities')
                        : lib,
    },
  );
  const data = Buffer.alloc(17);
  data[0] = 0xc0;
  data[2] = (2 << 5) | 7;
  data[11] = data[12] = 0xff;
  const state = new lib.GetStateResponse(
    Buffer.concat([Buffer.alloc(10), data, Buffer.alloc(2)]),
  );
  const device = new mod.exports();
  device._updateState(state);
  assert.equal(updated['measure_temperature'], undefined);
  assert.equal(updated['measure_temperature.outside'], undefined);
  assert.equal(updated['thermostat_freeze_protection'], undefined);
  assert.equal(updated['target_temperature'], 23);

  // The C0 swing flags take precedence over a stale B1 fixed-angle report.
  state.swingMode = lib.SWING_MODE?.BOTH ?? 0x0f;
  device._updateState(state);
  assert.equal(updated.thermostat_vertical_angle, '0');
  assert.equal(updated.thermostat_horizontal_angle, '0');
  await device._publishExtended('thermostat_vertical_angle', '50');
  assert.equal(updated.thermostat_vertical_angle, '0');

  state.swingMode = lib.SWING_MODE?.VERTICAL ?? 0x0c;
  device._updateState(state);
  await device._publishExtended('thermostat_horizontal_angle', '75');
  assert.equal(updated.thermostat_vertical_angle, '0');
  assert.equal(updated.thermostat_horizontal_angle, '75');

  state.swingMode = lib.SWING_MODE?.OFF ?? 0;
  device._updateState(state);
  await device._publishExtended('thermostat_vertical_angle', '25');
  assert.equal(updated.thermostat_vertical_angle, '25');
});

test('implicit ECO and frost mode changes respect reported support', () => {
  assert.throws(
    () =>
      assertSupported(
        caps({ecoMode: true, coolMode: false}),
        'thermostat_eco',
        true,
      ),
    /Unsupported mode: cool/,
  );
  assert.throws(
    () =>
      assertSupported(
        caps({frostProtectionMode: true, heatMode: false}),
        'thermostat_freeze_protection',
        true,
      ),
    /Unsupported mode: heat/,
  );
  assert.doesNotThrow(() =>
    assertSupported(
      caps({ecoMode: true, coolMode: true}),
      'thermostat_eco',
      true,
    ),
  );
  assert.doesNotThrow(() =>
    assertSupported(
      caps({frostProtectionMode: true, heatMode: true}),
      'thermostat_freeze_protection',
      true,
    ),
  );
});

test('optional controls never optimistically write missing Homey capabilities', async () => {
  const fs = require('node:fs'),
    vm = require('node:vm');
  const lib = require(
    process.env.MIDEA_CAPABILITIES_LIBRARY || 'midea-msmarthome-ac-euosk105',
  );
  for (const [id, prop, feature, mode] of [
    ['thermostat_eco', 'ecoMode', 'ecoMode', 2],
    [
      'thermostat_freeze_protection',
      'freezeProtectionMode',
      'frostProtectionMode',
      4,
    ],
    ['thermostat_boost', 'turboMode', 'turboCool', 2],
  ]) {
    const state = {
      operationalMode: mode,
      turboMode: false,
      ecoMode: false,
      freezeProtectionMode: false,
    };
    let written, reported;

    class HomeyDevice {
      log() {}

      error() {}

      hasCapability(capability) {
        return capability === id;
      }

      setCapabilityValue(capability) {
        throw new Error('Unexpected optimistic update: ' + capability);
      }
    }

    const mockedLib = {
      ...lib,
      GetStateCommand: class {
        async execute() {
          return state;
        }
      },
      SetStateCommand: class {
        constructor(device, next) {
          written = next;
        }

        async execute() {
          return written;
        }
      },
    };
    const mod = {exports: {}};
    vm.runInNewContext(
      fs.readFileSync(
        require.resolve('../.homeybuild/drivers/airco/device'),
        'utf8',
      ),
      {
        Error,
        module: mod,
        exports: mod.exports,
        require: name =>
          name === 'homey'
            ? {Device: HomeyDevice}
            : name === './control/climate-control' ||
                name === './connection/address-recovery' ||
                name === './telemetry/freshness' ||
                name === './telemetry/diagnostics' ||
                name === './control/state-mapping'
              ? require('../.homeybuild/drivers/airco/' + name.slice(2))
              : name === './energy-estimate'
                ? require('../.homeybuild/drivers/airco/energy-estimate')
                : name === './filter-maintenance'
                  ? require('../.homeybuild/drivers/airco/filter-maintenance')
                  : name === './flow-comparisons'
                    ? require('../.homeybuild/drivers/airco/flow-comparisons')
                    : name === './feature-manager'
                      ? require('../.homeybuild/drivers/airco/feature-manager')
                      : name === './extended'
                        ? require('../.homeybuild/drivers/airco/extended')
                        : name === './capabilities'
                          ? require('../.homeybuild/drivers/airco/capabilities')
                          : mockedLib,
      },
    );
    const device = new mod.exports();
    device.getSettings = () => ({});
    device._capabilities = caps({
      [feature]: true,
      coolMode: mode === 2,
      heatMode: mode === 4,
    });
    device._updateState = next => {
      reported = next;
    };
    await device.onCapability(id, true, {});
    assert.equal(written[prop], true);
    assert.equal(reported, written);
  }
});

test('fan presets reflect advertised support and reject explicitly unsupported writes', () => {
  const c = caps({
    fanSpeedControl: true,
    fanSilent: false,
    fanLow: true,
    fanMedium: false,
    fanHigh: true,
    fanAuto: true,
    fanCustom: false,
  });
  assert.deepEqual(
    capabilityOptions(c).thermostat_fan_speed.values.map(v => v.id),
    ['low', 'high', 'auto'],
  );
  assert.throws(
    () => assertSupported(c, 'thermostat_fan_speed', 'silent'),
    /Unsupported fan speed/,
  );
  assert.doesNotThrow(() => assertSupported(c, 'thermostat_fan_speed', 'high'));
  assert(
    capabilityOptions(c, true).thermostat_fan_speed.values.some(
      v => v.id === 'full',
    ),
  );
});

test('only the confirmed swinging axes have automatic louver positions', () => {
  const {SWING_MODE} = require('midea-msmarthome-ac-euosk105/dist/DeviceState');
  assert.deepEqual(swingingLouverCapabilities(SWING_MODE.BOTH), [
    'thermostat_vertical_angle',
    'thermostat_horizontal_angle',
  ]);
  assert.deepEqual(swingingLouverCapabilities(SWING_MODE.VERTICAL), [
    'thermostat_vertical_angle',
  ]);
  assert.deepEqual(swingingLouverCapabilities(SWING_MODE.HORIZONTAL), [
    'thermostat_horizontal_angle',
  ]);
  assert.deepEqual(swingingLouverCapabilities(SWING_MODE.OFF), []);
  assert.deepEqual(swingingLouverCapabilities(undefined), []);
});

test('all manual fan speeds map to presets without losing the exact percentage', () => {
  for (const [speed, preset] of [
    [1, 'silent'],
    [20, 'silent'],
    [21, 'low'],
    [40, 'low'],
    [60, 'medium'],
    [80, 'high'],
    [81, 'full'],
    [100, 'full'],
  ]) {
    assert.equal(fanModeFromSpeed(speed), preset);
    assert.equal(fanPercentageFromSpeed(speed), speed);
  }
  for (const speed of [101, 102]) {
    assert.equal(fanModeFromSpeed(speed), 'auto');
    assert.equal(fanPercentageFromSpeed(speed), 0);
  }
  for (const speed of [undefined, 0, 127, 1.5, '1']) {
    assert.equal(fanModeFromSpeed(speed), undefined);
    assert.equal(fanPercentageFromSpeed(speed), undefined);
  }
});

test('exact fan control is only enabled for confirmed continuous-speed models', () => {
  const id = 'thermostat_fan_speed_percentage';
  const c = caps({fanCustom: true, fanSpeedControl: true});
  assert(supportedHomeyCapabilities(c).includes(id));
  assert(!supportedHomeyCapabilities(caps({fanCustom: false})).includes(id));
  assert(!supportedHomeyCapabilities(new DeviceCapabilities()).includes(id));
  assert.equal(fanSpeedFromPercentage(c, 1, 4), 1);
  assert.equal(fanSpeedFromPercentage(c, 100, 4), 100);
  assert.equal(fanSpeedFromPercentage(c, 0, 1), 101);
  assert.equal(fanSpeedFromPercentage(c, 0, 4), 102);
  assert.throws(() => fanSpeedFromPercentage(null, 1, 4), /not confirmed/);
  assert.throws(() => fanSpeedFromPercentage(c, 101, 4), /integer/);
  assert.throws(() => fanSpeedFromPercentage(c, 1.5, 4), /integer/);
});

test('native fan slider normalizes exact percentages without changing the preset ranges', () => {
  for (const percent of [0, 1, 20, 49, 60, 100]) {
    const slider = fanSliderFromPercentage(percent);
    assert.equal(slider, percent / 100);
    assert.equal(fanPercentageFromSlider(slider), percent);
  }
  assert.equal(fanModeFromSpeed(49), 'medium');
  assert.equal(fanPercentageFromSlider(0.49), 49);
  assert.throws(() => fanPercentageFromSlider(49), /between 0 and 1/);
  assert.throws(() => fanPercentageFromSlider(NaN), /between 0 and 1/);
  const options = capabilityOptions(caps({fanCustom: true}));
  assert.equal(options.thermostat_fan_speed_percentage.max, 1);
  assert.deepEqual(options.thermostat_fan_speed_percentage.units, {
    en: '%',
    nl: '%',
  });
  const manifest = require('../app.json');
  const definition = manifest.capabilities.thermostat_fan_speed_percentage;
  assert.deepEqual(definition.units, {en: '%', nl: '%'});
});
