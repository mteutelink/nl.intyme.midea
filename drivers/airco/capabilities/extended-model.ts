import {
  BooleanCapability,
  DeviceCapabilities,
  EnergyDecodeMode,
  PROPERTY_ID,
  PropertyValue,
  StateProtocolProfile,
  resolveModelProfile,
} from 'midea-msmarthome-ac-euosk105';

export const EXTENDED_WRITABLE = [
  'thermostat_sleep',
  'thermostat_display',
  'thermostat_ionizer',
  'thermostat_silent',
  'thermostat_follow_me',
  'thermostat_self_clean',
  'thermostat_ieco',
  'thermostat_breezeless',
  'thermostat_indirect_wind',
  'thermostat_jet_cool',
  'thermostat_sound',
  'thermostat_fahrenheit',
  'thermostat_vertical_angle',
  'thermostat_horizontal_angle',
  'thermostat_power_limit',
  'thermostat_fresh_air_speed',
  'midea_target_humidity',
  'thermostat_smart_eye',
  'thermostat_aux_heat',
  'thermostat_independent_aux_heat',
  'thermostat_natural_wind',
  'thermostat_comfort',
  'thermostat_internal_dry',
  'thermostat_power_saving',
];
export const EXTENDED_ALARMS = [
  'alarm_filter',
  'alarm_filter_local',
  'alarm_defrost',
  'midea_water_pump_running',
];
export const EXTENDED_VALUE_CONTROLS = [
  'thermostat_vertical_angle',
  'thermostat_horizontal_angle',
  'thermostat_power_limit',
  'thermostat_fresh_air_speed',
  'midea_target_humidity',
];
export const EXTENDED_BOOLEAN_CONTROLS = [
  'thermostat_sleep',
  'thermostat_display',
  'thermostat_ionizer',
  'thermostat_silent',
  'thermostat_follow_me',
  'thermostat_self_clean',
  'thermostat_ieco',
  'thermostat_breezeless',
  'thermostat_indirect_wind',
  'thermostat_jet_cool',
  'thermostat_sound',
  'thermostat_fahrenheit',
  'thermostat_smart_eye',
  'thermostat_aux_heat',
  'thermostat_independent_aux_heat',
  'thermostat_natural_wind',
  'thermostat_comfort',
  'thermostat_internal_dry',
  'thermostat_power_saving',
];
export type Reading = [string, boolean | number | string];
export type Settings = Record<string, unknown>;
export type Task = {key: string; read: () => Promise<Reading[]>};

export const support = (
  caps: DeviceCapabilities | null,
  ...features: BooleanCapability[]
) => features.some(feature => caps?.getSupport(feature) === 'supported');

export function stateProfile(settings: Settings): StateProtocolProfile {
  return resolveModelProfile({
    stateProfile:
      settings.midea_confirm_c0_profile === true &&
      settings.midea_state_profile === 'msmartAuxHeat'
        ? 'msmartAuxHeat'
        : 'standard',
  }).stateProfile;
}

export const PROFILE_CONTROLS: Record<
  string,
  {field: string; features: BooleanCapability[]; profile?: StateProtocolProfile}
> = {
  thermostat_smart_eye: {
    field: 'smartEye',
    features: ['smartEye'],
    profile: 'standard',
  },
  thermostat_aux_heat: {field: 'auxHeat', features: ['electricAuxHeating']},
  thermostat_independent_aux_heat: {
    field: 'independentAuxHeat',
    features: ['auxHeatMode'],
    profile: 'msmartAuxHeat',
  },
  thermostat_natural_wind: {field: 'naturalWind', features: []},
  thermostat_comfort: {field: 'comfortMode', features: []},
  thermostat_internal_dry: {field: 'dryFunction', features: []},
  thermostat_power_saving: {field: 'powerSaving', features: []},
};

export function advancedSupported(
  id: string,
  caps: DeviceCapabilities | null,
  settings: Settings,
  positive = false,
): boolean {
  const def = PROFILE_CONTROLS[id];
  if (
    !def ||
    settings.midea_confirm_c0_profile !== true ||
    (def.profile && def.profile !== stateProfile(settings))
  )
    return false;
  if (def.features.length) return support(caps, ...def.features);
  const known = Array.isArray(settings.midea_confirmed_basic)
    ? settings.midea_confirmed_basic
    : [];
  return positive || known.includes(id);
}

export const BASIC: Record<
  string,
  {field: string; features: BooleanCapability[]}
> = {
  thermostat_sleep: {field: 'sleepMode', features: []},
  thermostat_display: {field: 'displayOn', features: ['lightControl']},
  thermostat_ionizer: {field: 'anionMode', features: ['anionMode']},
  thermostat_follow_me: {field: 'followMe', features: ['followMe']},
  thermostat_fahrenheit: {field: 'fahrenheit', features: ['unitChangeable']},
};
export const PROPERTIES: Record<
  string,
  {id: PROPERTY_ID; features: BooleanCapability[]}
> = {
  thermostat_silent: {id: PROPERTY_ID.OUT_SILENT, features: ['outSilent']},
  thermostat_self_clean: {
    id: PROPERTY_ID.SELF_CLEAN,
    features: ['selfClean', 'activeClean'],
  },
  thermostat_ieco: {id: PROPERTY_ID.IECO, features: ['iEcoMode']},
  thermostat_breezeless: {id: PROPERTY_ID.BREEZELESS, features: ['breezeless']},
  thermostat_indirect_wind: {
    id: PROPERTY_ID.INDIRECT_WIND,
    features: ['oneKeyNoWindOnMe'],
  },
  thermostat_jet_cool: {id: PROPERTY_ID.JET_COOL, features: ['jetCool']},
  thermostat_sound: {id: PROPERTY_ID.SOUND, features: ['buzzer']},
};

export const VALUE_PROPERTIES: Record<
  string,
  {
    id: PROPERTY_ID;
    features: BooleanCapability[];
    choices?: number[];
    writable: boolean;
  }
> = {
  thermostat_vertical_angle: {
    id: PROPERTY_ID.SWING_UD_ANGLE,
    features: ['swingVerticalAngle'],
    choices: [0, 1, 25, 50, 75, 100],
    writable: true,
  },
  thermostat_horizontal_angle: {
    id: PROPERTY_ID.SWING_LR_ANGLE,
    features: ['swingHorizontalAngle'],
    choices: [0, 1, 25, 50, 75, 100],
    writable: true,
  },
  thermostat_power_limit: {
    id: PROPERTY_ID.RATE_SELECT,
    features: ['rateSelect2Level', 'rateSelect5Level'],
    choices: [1, 20, 40, 50, 60, 75, 80, 100],
    writable: true,
  },
  thermostat_fresh_air_speed: {
    id: PROPERTY_ID.FRESH_AIR,
    features: ['freshAir'],
    writable: true,
  },
  midea_breeze_control_raw: {
    id: PROPERTY_ID.BREEZE_CONTROL,
    features: ['breezeControl'],
    writable: false,
  },
  midea_airflow_direction_raw: {
    id: PROPERTY_ID.BREEZE_AWAY_DIRECTION,
    features: ['breezeAwayDirection'],
    writable: false,
  },
  midea_cascade_raw: {
    id: PROPERTY_ID.CASCADE,
    features: ['cascade'],
    writable: false,
  },
};

export function validReading(
  value: unknown,
): value is boolean | number | string {
  return (
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value)) ||
    (typeof value === 'string' && value.length > 0)
  );
}

export function numeric(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function energyFormat(
  settings: Settings,
  caps?: DeviceCapabilities | null,
): EnergyDecodeMode | undefined {
  const format = settings.midea_energy_format;
  if (
    (format === 'auto' || format === undefined) &&
    caps?.getSupport('energyBcd') === 'supported'
  )
    return 'bcd';
  return [
    'bcd',
    'binary',
    'binary100',
    'mixed',
    'bcdEnergyBinaryPower',
  ].includes(String(format))
    ? (format as EnergyDecodeMode)
    : undefined;
}

export function basicSupported(
  id: string,
  caps: DeviceCapabilities | null,
  settings: Settings,
): boolean {
  return id === 'thermostat_sleep'
    ? settings.midea_sleep_control === true
    : Boolean(BASIC[id] && support(caps, ...BASIC[id].features));
}

export function propertyBoolean(
  value: PropertyValue | undefined,
): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (value && typeof value === 'object' && typeof value.enabled === 'boolean')
    return value.enabled;
  return undefined;
}

export const PROFILE_OBSERVED_CONTROLS = Object.keys(PROFILE_CONTROLS).filter(
  id => !PROFILE_CONTROLS[id].features.length,
);

export function extendedOptions(
  id: string,
  caps: DeviceCapabilities | null,
): Record<string, unknown> | undefined {
  if (id !== 'thermostat_power_limit') return undefined;
  const values = support(caps, 'rateSelect5Level')
    ? [1, 20, 40, 60, 80, 100]
    : [50, 75, 100];
  return {
    values: values.map(value => ({
      id: String(value),
      title: {en: String(value), nl: String(value)},
    })),
  };
}
