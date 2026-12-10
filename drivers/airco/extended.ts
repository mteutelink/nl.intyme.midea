import {energySource} from './energy-estimate';
import {
  BooleanCapability,
  DeviceCapabilities,
  DeviceState,
  Device,
  EnergyDecodeMode,
  GetPowerUsageCommand,
  GetSensorStateCommand,
  GetTelemetryCommand,
  GetPropertiesCommand,
  SetPropertiesCommand,
  GetStateCommand,
  SetStateCommand,
  ToggleDisplayCommand,
  PROPERTY_ID,
  PropertyValue,
  TelemetryGroup,
  SetFollowMeTemperatureCommand,
  StateProtocolProfile,
  resolveModelProfile,
  BBQueryCommand,
  BBGroup,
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
type Settings = Record<string, unknown>;
export type Task = {key: string; read: () => Promise<Reading[]>};
const support = (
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
const PROFILE_CONTROLS: Record<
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
function advancedSupported(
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
const BASIC: Record<string, {field: string; features: BooleanCapability[]}> = {
  thermostat_sleep: {field: 'sleepMode', features: []},
  thermostat_display: {field: 'displayOn', features: ['lightControl']},
  thermostat_ionizer: {field: 'anionMode', features: ['anionMode']},
  thermostat_follow_me: {field: 'followMe', features: ['followMe']},
  thermostat_fahrenheit: {field: 'fahrenheit', features: ['unitChangeable']},
};
const PROPERTIES: Record<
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

const VALUE_PROPERTIES: Record<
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
function numeric(value: unknown): value is number {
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
function basicSupported(
  id: string,
  caps: DeviceCapabilities | null,
  settings: Settings,
): boolean {
  return id === 'thermostat_sleep'
    ? settings.midea_sleep_control === true
    : Boolean(BASIC[id] && support(caps, ...BASIC[id].features));
}
/**
 * C0 byte 16 is a raw device error code, not a universal display-code table.
 * Only zero is confirmed as no reported fault for this protocol.
 */
export function errorDescription(
  code: unknown,
  language = 'en',
): string | undefined {
  if (
    typeof code !== 'number' ||
    !Number.isInteger(code) ||
    code < 0 ||
    code > 255
  )
    return undefined;
  const nl = language === 'nl';
  if (code === 0) return nl ? 'Geen storing gemeld' : 'No fault reported';
  return nl
    ? 'Onbekende statuscode (' + code + ')'
    : 'Unknown status code (' + code + ')';
}

export function basicExtendedReadings(
  state: DeviceState,
  caps: DeviceCapabilities | null,
  settings: Settings,
  language = 'en',
): Reading[] {
  const reported = state.toStateSnapshot();
  const values: Reading[] = [];
  for (const [id, def] of Object.entries(BASIC)) {
    if (
      basicSupported(id, caps, settings) &&
      typeof reported[def.field] === 'boolean'
    )
      values.push([id, reported[def.field]]);
  }
  for (const [id, def] of Object.entries(PROFILE_CONTROLS)) {
    const value = reported[def.field];
    if (
      typeof value === 'boolean' &&
      advancedSupported(id, caps, settings, value)
    )
      values.push([id, value]);
  }
  if (
    support(caps, 'filterReminder', 'filterCleanReminder') &&
    typeof reported.filterAlert === 'boolean'
  )
    values.push(['alarm_filter', reported.filterAlert]);
  if (
    support(caps, 'manualSetHumidity') &&
    numeric(reported.targetHumidity) &&
    reported.targetHumidity >= 1 &&
    reported.targetHumidity <= 100
  )
    values.push(['midea_target_humidity', reported.targetHumidity]);
  const description = errorDescription(reported.statusCode, language);
  if (description !== undefined) {
    values.push(['midea_error_code', reported.statusCode]);
    values.push(['midea_error_description', description]);
  }
  return values;
}
export function propertyBoolean(
  value: PropertyValue | undefined,
): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (value && typeof value === 'object' && typeof value.enabled === 'boolean')
    return value.enabled;
  return undefined;
}
export function extendedTasks(
  device: Device,
  caps: DeviceCapabilities | null,
  settings: Settings,
): Task[] {
  const tasks: Task[] = [];
  for (const [id, def] of Object.entries(PROPERTIES)) {
    if (!support(caps, ...def.features)) continue;
    tasks.push({
      key: id,
      read: async () => {
        const result = await new GetPropertiesCommand(
          device,
          [def.id],
          caps ?? undefined,
        ).execute();
        if (result.errors.has(def.id)) throw new Error('Property rejected');
        const value = propertyBoolean(result.get(def.id));
        return value === undefined ? [] : [[id, value]];
      },
    });
  }
  for (const [id, def] of Object.entries(VALUE_PROPERTIES)) {
    if (!support(caps, ...def.features)) continue;
    tasks.push({
      key: id,
      read: async () => {
        const result = await new GetPropertiesCommand(
          device,
          [def.id],
          caps ?? undefined,
        ).execute();
        if (result.errors.has(def.id)) throw new Error('Property rejected');
        const value = result.get(def.id);
        if (
          !numeric(value) ||
          !Number.isInteger(value) ||
          (def.choices && !def.choices.includes(value)) ||
          (def.id === PROPERTY_ID.FRESH_AIR && value > 100)
        )
          return [];
        return [[id, def.choices ? String(value) : value]];
      },
    });
  }
  const source = energySource(settings.midea_energy_source);
  const format = energyFormat(settings, caps);
  // Never infer energy scaling from a missing or ambiguous B5 feature.
  if ((source === 'auto' || source === 'native') && format && support(caps, 'energyStats', 'powerCal'))
    tasks.push({
      key: 'energy',
      read: async () => {
        const r = await new GetPowerUsageCommand(device, format).execute();
        const readings: Reading[] = [];
        if (numeric(r.realTimePower))
          readings.push(['measure_power', r.realTimePower]);
        if (numeric(r.totalEnergy))
          readings.push(['meter_power', r.totalEnergy]);
        if (numeric(r.currentEnergy))
          readings.push(['measure_cycle_energy', r.currentEnergy]);
        return readings;
      },
    });
  const previouslyConfirmed = Array.isArray(settings.midea_confirmed_readings)
    ? settings.midea_confirmed_readings
    : [];
  const mayRead = (feature: BooleanCapability, id: string, positive: boolean) =>
    caps?.getSupport(feature) !== 'unsupported' &&
    (support(caps, feature) || previouslyConfirmed.includes(id) || positive);
  if (
    support(caps, 'indoorHumidity', 'defrostSensor', 'outdoorFanSpeedSensor') ||
    (settings.midea_auto_telemetry === true &&
      ['indoorHumidity', 'defrostSensor', 'outdoorFanSpeedSensor'].some(
        feature =>
          caps?.getSupport(feature as BooleanCapability) !== 'unsupported',
      ))
  )
    tasks.push({
      key: 'sensors',
      read: async () => {
        const r = await new GetSensorStateCommand(device).execute();
        const values: Reading[] = [];
        if (
          numeric(r.humidity) &&
          r.humidity > 0 &&
          r.humidity <= 100 &&
          mayRead('indoorHumidity', 'measure_humidity', true)
        )
          values.push(['measure_humidity', r.humidity]);
        if (
          typeof r.defrost === 'boolean' &&
          mayRead('defrostSensor', 'alarm_defrost', r.defrost)
        )
          values.push(['alarm_defrost', r.defrost]);
        if (
          settings.midea_experimental_group5 !== true && numeric(r.outdoorFanSpeed) &&
          mayRead(
            'outdoorFanSpeedSensor',
            'measure_fan_speed_outdoor',
            r.outdoorFanSpeed > 0,
          )
        )
          values.push(['measure_fan_speed_outdoor', r.outdoorFanSpeed]);
        return values;
      },
    });
  const groups: Array<[string, TelemetryGroup, Record<string, string>]> = [
    [
      'midea_telemetry_hours',
      0,
      {
        totalOperatingHours: 'measure_operating_hours',
        poweredHours: 'measure_powered_hours',
        currentOperatingHours: 'measure_cycle_hours',
      },
    ],
    [
      'midea_telemetry_compressor',
      1,
      {
        compressorFrequency: 'measure_compressor_frequency',
        compressorCurrent: 'measure_current',
        compressorVoltage: 'measure_voltage',
        targetCompressorFrequency: 'measure_compressor_target_frequency',
        indoorCoilTemperature: 'measure_coil_temperature_indoor',
        outdoorCoilTemperature: 'measure_coil_temperature_outdoor',
        dischargePipeTemperature: 'measure_discharge_temperature',
      },
    ],
    [
      'midea_telemetry_indoor_fan',
      2,
      {
        indoorFanSpeed: 'measure_fan_speed_indoor',
        targetIndoorFanSpeed: 'measure_fan_target_speed',
        waterPumpRunning: 'midea_water_pump_running',
      },
    ],
    [
      'midea_telemetry_outdoor_fan',
      3,
      {outdoorFanSpeed: 'measure_fan_speed_outdoor'},
    ],
    [
      'midea_auto_telemetry',
      7,
      {outdoorUnitPower: 'measure_outdoor_unit_power'},
    ],
    [
      'midea_auto_telemetry',
      11,
      {
        verticalSwingAngle: 'measure_diagnostic_vertical_angle',
        horizontalSwingAngle: 'measure_diagnostic_horizontal_angle',
      },
    ],
  ];
  for (const [setting, group, mapping] of groups)
    if (settings[setting] === true || settings.midea_auto_telemetry === true || (group === 7 && source === 'outdoor'))
      tasks.push({
        key: 'telemetry.' + group,
        read: async () => {
          const result = await new GetTelemetryCommand(device, group).execute();
          const values: Reading[] = [];
          for (const [field, id] of Object.entries(mapping)) {
            const value = result.values[field];
            // AA70 reports zero voltage and discharge temperature after the outdoor unit sleeps.
            // Keep genuine zero frequency, fan speed and temperature readings otherwise.
            if (group === 1 && ((field === 'compressorVoltage' && value === 0) ||
              (field === 'dischargePipeTemperature' && value === 0 && result.values.compressorVoltage === 0))) continue;
            if (
              typeof value === 'boolean' &&
              field === 'waterPumpRunning' &&
              (value || previouslyConfirmed.includes(id))
            )
              values.push([id, value]);
            else if (
              typeof value === 'number' &&
              Number.isFinite(value) &&
              (value >= 0 || field.endsWith('Temperature')) &&
              !(
                group === 3 &&
                settings.midea_experimental_group5 !== true &&
                (caps?.getSupport('outdoorFanSpeedSensor') === 'supported' ||
                  !mayRead(
                    'outdoorFanSpeedSensor',
                    'measure_fan_speed_outdoor',
                    value > 0,
                  ))
              )
            )
              values.push([id, value]);
          }
          return values;
        },
      });
  if (settings.midea_experimental_group5 === true) {
    tasks.push({
      key: 'telemetry.5',
      read: async () => {
        const {values} = await new GetTelemetryCommand(device, 5, {experimentalGroup5:true}).execute();
        const mapping = {
          compressorCurrentRuntime:'measure_compressor_runtime',
          compressorCumulativeHours:'measure_compressor_total_hours',
          targetOutdoorFanSpeed:'measure_outdoor_fan_target_speed',
          defrostPhase:'midea_defrost_phase',
        };
        const readings: Reading[] = [];
        for (const [field,id] of Object.entries(mapping)) {
          const value = values[field];
          if (typeof value === 'number' && Number.isFinite(value)) readings.push([id,value]);
        }
        return readings;
      },
    });
    if (!tasks.some(task => task.key === 'telemetry.3'))
      tasks.push({key:'telemetry.3',read:async () => {
        const {values} = await new GetTelemetryCommand(device,3).execute();
        return typeof values.outdoorFanSpeed === 'number' ? [['measure_fan_speed_outdoor',values.outdoorFanSpeed]] : [];
      }});
  }
  if (settings.midea_probe_bb === true) {
    const groups: BBGroup[] = [0x10, 0x30, 0x11];
    for (const group of groups)
      tasks.push({
        key: 'bb.' + group,
        read: async () => {
          const state = await new BBQueryCommand(device, group).execute();
          const values: Reading[] = [['midea_bb_detected', true]];
          const mapping: Record<string, string> = {
            indoorTemperature: 'measure_bb_indoor_temperature',
            outdoorTemperature: 'measure_bb_outdoor_temperature',
            indoorHumidity: 'measure_bb_humidity',
            compressorFrequency: 'measure_bb_compressor_frequency',
          };
          for (const [field, id] of Object.entries(mapping))
            if (typeof state[field] === 'number')
              values.push([id, state[field]]);
          return values;
        },
      });
  }
  return tasks;
}

export async function writeExtended(
  device: Device,
  caps: DeviceCapabilities | null,
  settings: Settings,
  id: string,
  value: unknown,
): Promise<Reading> {
  const def = VALUE_PROPERTIES[id];
  if (def) {
    if (!def.writable || !support(caps, ...def.features))
      throw new Error('Property support not confirmed');
    const requested =
      def.choices &&
      typeof value === 'string' &&
      def.choices.map(String).includes(value)
        ? Number(value)
        : value;
    if (
      !numeric(requested) ||
      !Number.isInteger(requested) ||
      (def.choices && !def.choices.includes(requested)) ||
      (def.id === PROPERTY_ID.FRESH_AIR && requested > 100)
    )
      throw new Error('Invalid property value');
    if (def.id === PROPERTY_ID.RATE_SELECT) {
      const allowed = support(caps, 'rateSelect5Level')
        ? [1, 20, 40, 60, 80, 100]
        : [50, 75, 100];
      if (!allowed.includes(requested))
        throw new Error('Unsupported power limit for this model');
    }
    const result = await new SetPropertiesCommand(
      device,
      new Map([[def.id, requested]]),
      caps ?? undefined,
    ).execute();
    if (result.get(def.id) !== requested)
      throw new Error('Property readback did not confirm requested state');
    return [id, def.choices ? String(requested) : requested];
  }
  if (id === 'midea_target_humidity') {
    if (
      !support(caps, 'manualSetHumidity') ||
      !numeric(value) ||
      !Number.isInteger(value) ||
      value < 1 ||
      value > 100
    )
      throw new Error('Humidity target unsupported or invalid');
    const state = await new GetStateCommand(
      device,
      stateProfile(settings),
    ).execute();
    if (!numeric(state.toStateSnapshot().targetHumidity))
      throw new Error('Humidity target not reported');
    state.targetHumidity = value;
    const result = await new SetStateCommand(device, state).execute();
    if (result.toStateSnapshot().targetHumidity !== value)
      throw new Error('Humidity target not confirmed');
    return [id, value];
  }
  if (typeof value !== 'boolean') throw new Error('Expected boolean value');
  const advanced = PROFILE_CONTROLS[id];
  if (advanced) {
    if (!advancedSupported(id, caps, settings))
      throw new Error('Advanced feature or model profile not confirmed');
    const state = await new GetStateCommand(
      device,
      stateProfile(settings),
    ).execute();
    if (typeof state.toStateSnapshot()[advanced.field] !== 'boolean')
      throw new Error('Advanced state not reported');
    if (state.toStateSnapshot()[advanced.field] === value) return [id, value];
    switch (id) {
      case 'thermostat_smart_eye':
        state.smartEye = value;
        break;
      case 'thermostat_aux_heat':
        state.auxHeat = value;
        break;
      case 'thermostat_independent_aux_heat':
        state.independentAuxHeat = value;
        break;
      case 'thermostat_natural_wind':
        state.naturalWind = value;
        break;
      case 'thermostat_comfort':
        state.comfortMode = value;
        break;
      case 'thermostat_internal_dry':
        state.dryFunction = value;
        break;
      case 'thermostat_power_saving':
        state.powerSaving = value;
        break;
    }
    const result = await new SetStateCommand(device, state).execute();
    if (result.toStateSnapshot()[advanced.field] !== value)
      throw new Error('Advanced state not confirmed');
    return [id, value];
  }
  const property = PROPERTIES[id];
  if (property) {
    if (!support(caps, ...property.features))
      throw new Error('Property support not confirmed');
    // Read the iECO generation from the device, never invent a generation.
    let requested: PropertyValue = value;
    if (property.id === PROPERTY_ID.IECO) {
      const current = await new GetPropertiesCommand(
        device,
        [property.id],
        caps ?? undefined,
      ).execute();
      const raw = current.get(property.id);
      if (
        current.errors.has(property.id) ||
        !raw ||
        typeof raw !== 'object' ||
        ![1, 3, 8].includes(raw.number)
      )
        throw new Error('iECO generation not confirmed');
      if (raw.enabled === value) return [id, value];
      requested = {enabled: value, number: raw.number};
    }
    const result = await new SetPropertiesCommand(
      device,
      new Map([[property.id, requested]]),
      caps ?? undefined,
    ).execute();
    const actual = propertyBoolean(result.get(property.id));
    if (actual !== value)
      throw new Error('Property readback did not confirm requested state');
    return [id, actual];
  }
  if (!basicSupported(id, caps, settings))
    throw new Error('Control support not confirmed');
  const field = BASIC[id].field;
  const state = await new GetStateCommand(
    device,
    stateProfile(settings),
  ).execute();
  const before = state.toStateSnapshot()[field];
  if (typeof before !== 'boolean')
    throw new Error('Current state is not reported');
  if (before === value) return [id, before];
  let result: DeviceState;
  if (id === 'thermostat_display')
    result = await new ToggleDisplayCommand(device).execute();
  else {
    if (id === 'thermostat_sleep') state.sleepMode = value;
    else if (id === 'thermostat_ionizer') state.anionMode = value;
    else if (id === 'thermostat_follow_me') state.followMe = value;
    else if (id === 'thermostat_fahrenheit') state.fahrenheit = value;
    else throw new Error('Unknown extended control');
    result = await new SetStateCommand(device, state).execute();
  }
  const actual = result.toStateSnapshot()[field];
  if (actual !== value)
    throw new Error('State readback did not confirm requested state');
  return [id, actual];
}

export async function resetFilter(
  device: Device,
  caps: DeviceCapabilities | null,
  settings: Settings,
): Promise<Reading> {
  if (
    stateProfile(settings) !== 'standard' ||
    settings.midea_filter_reset !== true ||
    !support(caps, 'filterReminder', 'filterCleanReminder')
  )
    throw new Error(
      'Filter reset requires confirmed support and explicit standard-profile opt-in',
    );
  const state = await new GetStateCommand(device, 'standard').execute();
  if (state.toStateSnapshot().filterAlert === false)
    return ['alarm_filter', false];
  if (state.toStateSnapshot().filterAlert !== true)
    throw new Error('Filter status not reported');
  const result = await new SetStateCommand(device, state, {
    resetFilter: true,
  }).execute();
  if (result.toStateSnapshot().filterAlert !== false)
    throw new Error('Filter reset not confirmed');
  return ['alarm_filter', false];
}

export async function sendFollowMeTemperature(
  device: Device,
  caps: DeviceCapabilities | null,
  temperature: number,
  settings: Settings = {},
): Promise<void> {
  if (!support(caps, 'followMe'))
    throw new Error('Follow Me support not confirmed');
  if (
    typeof temperature !== 'number' ||
    !Number.isFinite(temperature) ||
    temperature < -25 ||
    temperature > 102
  )
    throw new Error('Invalid external temperature');
  const state = await new GetStateCommand(
    device,
    stateProfile(settings),
  ).execute();
  if (state.toStateSnapshot().followMe !== true)
    throw new Error('Follow Me must be active');
  await new SetFollowMeTemperatureCommand(device, temperature).execute();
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
