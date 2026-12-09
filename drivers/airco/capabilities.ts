import {
  DeviceCapabilities,
  BooleanCapability,
} from 'midea-msmarthome-ac-euosk105';

import {
  FAN_SPEED,
  OPERATIONAL_MODE,
  SWING_MODE,
} from 'midea-msmarthome-ac-euosk105/dist/DeviceState';

/** Match exact presets; confirmed continuous models expose custom speeds. */
export function fanModeFromSpeed(
  speed: unknown,
  customSupported = false,
): string | undefined {
  if (speed === FAN_SPEED.AUTO || speed === FAN_SPEED.FIXED) return 'auto';
  if (
    typeof speed !== 'number' ||
    !Number.isInteger(speed) ||
    speed < 1 ||
    speed > 100
  )
    return undefined;
  if (
    customSupported &&
    ![
      FAN_SPEED.SILENT,
      FAN_SPEED.LOW,
      FAN_SPEED.MEDIUM,
      FAN_SPEED.HIGH,
      FAN_SPEED.FULL,
    ].includes(speed)
  )
    return 'custom';
  if (speed <= FAN_SPEED.SILENT) return 'silent';
  if (speed <= FAN_SPEED.LOW) return 'low';
  if (speed <= FAN_SPEED.MEDIUM) return 'medium';
  if (speed <= FAN_SPEED.HIGH) return 'high';
  return 'full';
}

/** Restore the last custom setting, or use 50% on first selection. */
export function customFanPercentage(
  reported: unknown,
  previous: unknown,
): number {
  if (
    typeof reported === 'number' &&
    fanModeFromSpeed(reported, true) === 'custom'
  )
    return reported;
  if (
    typeof previous === 'number' &&
    fanModeFromSpeed(previous, true) === 'custom'
  )
    return previous;
  return 50;
}

/** The percentage control uses 0 as an explicit Auto sentinel, not 0 rpm. */
export function fanPercentageFromSpeed(speed: unknown): number | undefined {
  if (speed === FAN_SPEED.AUTO || speed === FAN_SPEED.FIXED) return 0;
  if (
    typeof speed === 'number' &&
    Number.isInteger(speed) &&
    speed >= 1 &&
    speed <= 100
  )
    return speed;
  return undefined;
}

export function fanSpeedFromPercentage(
  caps: DeviceCapabilities | null,
  value: unknown,
  mode: number,
): FAN_SPEED {
  if (caps?.getSupport('fanCustom') !== 'supported')
    throw new Error('Continuous fan speed support not confirmed');
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > 100
  )
    throw new Error('Fan percentage must be an integer from 0 to 100');
  if (value === 0)
    return mode === OPERATIONAL_MODE.AUTO ? FAN_SPEED.FIXED : FAN_SPEED.AUTO;
  return value as FAN_SPEED;
}

/** A moving louver has no fixed angle, represented by enum value "0". */
export function swingingLouverCapabilities(mode: unknown): string[] {
  switch (mode) {
    case SWING_MODE.BOTH:
      return ['thermostat_vertical_angle', 'thermostat_horizontal_angle'];
    case SWING_MODE.VERTICAL:
      return ['thermostat_vertical_angle'];
    case SWING_MODE.HORIZONTAL:
      return ['thermostat_horizontal_angle'];
    default:
      return [];
  }
}

export const BASE_CAPABILITIES = [
  'onoff',
  'thermostat_mode',
  'target_temperature',
  'measure_temperature',
  'measure_temperature.outside',
];

const OPTIONAL: Record<string, BooleanCapability[]> = {
  thermostat_boost: ['turboCool', 'turboHeat'],
  thermostat_fan_speed: ['fanSpeedControl'],
  thermostat_fan_speed_percentage: ['fanCustom'],
  thermostat_swing_mode: ['updownFan', 'leftrightFan'],
  thermostat_eco: ['ecoMode'],
  thermostat_freeze_protection: ['frostProtectionMode'],
};

export function supportedHomeyCapabilities(caps: DeviceCapabilities): string[] {
  return BASE_CAPABILITIES.concat(
    Object.keys(OPTIONAL).filter(id =>
      OPTIONAL[id].some(name => caps.getSupport(name) === 'supported'),
    ),
  );
}

const MODE_FEATURES: Record<string, BooleanCapability> = {
  auto: 'autoMode',
  cool: 'coolMode',
  dry: 'dryMode',
  heat: 'heatMode',
};
const FAN_FEATURES: Record<string, BooleanCapability> = {
  silent: 'fanSilent',
  low: 'fanLow',
  medium: 'fanMedium',
  high: 'fanHigh',
  auto: 'fanAuto',
};
const FAN_TITLES: Record<string, {en: string; nl: string}> = {
  silent: {en: 'Silent (20%)', nl: 'Stil (20%)'},
  low: {en: 'Low (40%)', nl: 'Laag (40%)'},
  medium: {en: 'Medium (60%)', nl: 'Gemiddeld (60%)'},
  high: {en: 'High (80%)', nl: 'Hoog (80%)'},
  full: {en: 'Full (100%)', nl: 'Volledig (100%)'},
  auto: {en: 'Auto', nl: 'Automatisch'},
  custom: {en: 'Custom', nl: 'Aangepast'},
};
const MODE_NAMES: Record<number, 'Auto' | 'Cool' | 'Heat'> = {
  1: 'Auto',
  2: 'Cool',
  4: 'Heat',
};
const TITLES: Record<string, {en: string; nl: string}> = {
  off: {en: 'Off', nl: 'Uit'},
  fan: {en: 'Fan', nl: 'Ventileren'},
  auto: {en: 'Auto', nl: 'Automatisch'},
  cool: {en: 'Cool', nl: 'Koelen'},
  dry: {en: 'Dry', nl: 'Ontvochtigen'},
  heat: {en: 'Heat', nl: 'Verwarmen'},
  vertical: {en: 'Vertical', nl: 'Verticaal'},
  horizontal: {en: 'Horizontal', nl: 'Horizontaal'},
  both: {en: 'Both', nl: 'Beide'},
};

/** Unknown features are hidden on new devices; existing devices retain them. */
export function capabilityOptions(
  caps: DeviceCapabilities,
  existing = false,
): Record<string, object> {
  const modes = [
    'off',
    'fan',
    ...Object.keys(MODE_FEATURES).filter(
      mode =>
        caps.getSupport(MODE_FEATURES[mode]) === 'supported' ||
        (existing && caps.getSupport(MODE_FEATURES[mode]) === 'unknown'),
    ),
  ];
  const vertical = caps.getSupport('updownFan');
  const horizontal = caps.getSupport('leftrightFan');
  const swing = ['off'];
  if (vertical === 'supported' || (existing && vertical === 'unknown'))
    swing.push('vertical');
  if (horizontal === 'supported' || (existing && horizontal === 'unknown'))
    swing.push('horizontal');
  if (swing.includes('vertical') && swing.includes('horizontal'))
    swing.push('both');
  const knownFan = Object.values(FAN_FEATURES).some(
    name => caps.getSupport(name) !== 'unknown',
  );
  const fan = Object.keys(FAN_TITLES).filter(id => {
    if (id === 'custom') return caps.getSupport('fanCustom') === 'supported';
    if (id === 'full')
      return (
        caps.getSupport('fanCustom') === 'supported' || existing || !knownFan
      );
    const status = caps.getSupport(FAN_FEATURES[id]);
    return (
      status === 'supported' ||
      (status === 'unknown' && (existing || !knownFan))
    );
  });
  return {
    ...(fan.length
      ? {
          thermostat_fan_speed: {
            values: fan.map(id => ({id, title: FAN_TITLES[id]})),
          },
        }
      : {}),
    thermostat_mode: {values: modes.map(id => ({id, title: TITLES[id]}))},
    thermostat_swing_mode: {values: swing.map(id => ({id, title: TITLES[id]}))},
    target_temperature: temperatureOptions(caps),
  };
}

export function temperatureOptions(
  caps: DeviceCapabilities,
  mode?: number,
): {min?: number; max?: number; step?: number} {
  const modes =
    mode !== undefined
      ? MODE_NAMES[mode]
        ? [MODE_NAMES[mode]]
        : []
      : (['auto', 'cool', 'heat'] as const)
          .filter(name => caps.getSupport(MODE_FEATURES[name]) === 'supported')
          .map(
            name =>
              (({auto: 'Auto', cool: 'Cool', heat: 'Heat'}) as const)[name],
          );
  const pairs = modes
    .map(name => [
      caps.getReportedValue(`minTemp${name}`),
      caps.getReportedValue(`maxTemp${name}`),
    ])
    .filter(
      (pair): pair is [number, number] =>
        typeof pair[0] === 'number' &&
        typeof pair[1] === 'number' &&
        Number.isFinite(pair[0]) &&
        Number.isFinite(pair[1]) &&
        pair[0] > 0 &&
        pair[1] >= pair[0],
    );
  const options: {min?: number; max?: number; step?: number} = {};
  if (pairs.length) {
    options.min = Math.min(...pairs.map(pair => pair[0]));
    options.max = Math.max(...pairs.map(pair => pair[1]));
  }
  const decimals = caps.getSupport('decimals');
  if (decimals !== 'unknown') options.step = decimals === 'supported' ? 0.5 : 1;
  return options;
}

/** Explicitly unsupported operations are rejected before writing to the AC. */
export function assertSupported(
  caps: DeviceCapabilities,
  id: string,
  value: unknown,
  mode?: number,
): void {
  const features = OPTIONAL[id];
  if (
    features &&
    features.every(name => caps.getSupport(name) === 'unsupported')
  ) {
    throw new Error(`This air conditioner does not support ${id}`);
  }
  if (id === 'thermostat_mode') {
    const name = MODE_FEATURES[String(value)];
    if (name && caps.getSupport(name) === 'unsupported')
      throw new Error(`Unsupported mode: ${value}`);
  }
  // ECO and frost protection implicitly change the operating mode.
  if (value === true && id === 'thermostat_eco') {
    assertSupported(caps, 'thermostat_mode', 'cool');
  }
  if (value === true && id === 'thermostat_freeze_protection') {
    assertSupported(caps, 'thermostat_mode', 'heat');
  }
  if (id === 'thermostat_boost' && value === true) {
    const name =
      mode === 2 ? 'turboCool' : mode === 4 ? 'turboHeat' : undefined;
    if (name && caps.getSupport(name) === 'unsupported')
      throw new Error('Turbo is unsupported in this mode');
  }
  if (id === 'thermostat_fan_speed') {
    if (value === 'custom' && caps.getSupport('fanCustom') !== 'supported')
      throw new Error('Continuous fan speed support not confirmed');
    const feature = FAN_FEATURES[String(value)];
    if (feature && caps.getSupport(feature) === 'unsupported')
      throw new Error('Unsupported fan speed: ' + String(value));
  }
  if (id === 'thermostat_swing_mode') {
    if (
      (value === 'vertical' || value === 'both') &&
      caps.getSupport('updownFan') === 'unsupported'
    ) {
      throw new Error('Vertical swing is unsupported');
    }
    if (
      (value === 'horizontal' || value === 'both') &&
      caps.getSupport('leftrightFan') === 'unsupported'
    ) {
      throw new Error('Horizontal swing is unsupported');
    }
  }
  if (id === 'target_temperature') {
    const t = Number(value);
    const options = temperatureOptions(caps, mode);
    if (
      !Number.isFinite(t) ||
      (options.min !== undefined && t < options.min) ||
      (options.max !== undefined && t > options.max) ||
      (options.step !== undefined &&
        Math.abs(t / options.step - Math.round(t / options.step)) > 1e-6)
    ) {
      throw new Error('Temperature is outside the supported range or step');
    }
  }
}
