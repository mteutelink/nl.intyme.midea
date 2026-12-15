import {
  BooleanCapability,
  DeviceCapabilities,
  DeviceState,
  Device,
  GetPowerUsageCommand,
  GetSensorStateCommand,
  GetTelemetryCommand,
  GetPropertiesCommand,
  PROPERTY_ID,
  TelemetryGroup,
  BBQueryCommand,
  BBGroup,
} from 'midea-msmarthome-ac-euosk105';
import {energySource} from '../energy-estimate';
import {
  BASIC,
  PROFILE_CONTROLS,
  PROPERTIES,
  VALUE_PROPERTIES,
  Reading,
  Settings,
  Task,
  support,
  basicSupported,
  advancedSupported,
  numeric,
  energyFormat,
  propertyBoolean,
} from '../capabilities/extended-model';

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
  if (
    (source === 'auto' || source === 'native') &&
    format &&
    support(caps, 'energyStats', 'powerCal')
  )
    tasks.push({
      key: 'energy',
      read: async () => {
        const r = await new GetPowerUsageCommand(device, format).execute();
        const readings: Reading[] = [];
        // Some appliances reply with an all-zero placeholder even under load.
        // Do not publish it as a valid native power/energy measurement.
        if (
          r.realTimePower === 0 &&
          r.totalEnergy === 0 &&
          r.currentEnergy === 0
        )
          return readings;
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
          settings.midea_experimental_group5 !== true &&
          numeric(r.outdoorFanSpeed) &&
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
        compressorCurrent: 'measure_compressor_current',
        compressorVoltage: 'measure_compressor_voltage',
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
    if (
      settings[setting] === true ||
      settings.midea_auto_telemetry === true ||
      (group === 7 &&
        (source === 'outdoor' || settings.midea_auto_energy === true))
    )
      tasks.push({
        key: 'telemetry.' + group,
        read: async () => {
          const result = await new GetTelemetryCommand(device, group).execute();
          const values: Reading[] = [];
          for (const [field, id] of Object.entries(mapping)) {
            const value = result.values[field];
            // AA70 reports zero voltage and discharge temperature after the outdoor unit sleeps.
            // Keep genuine zero frequency, fan speed and temperature readings otherwise.
            if (
              group === 1 &&
              ((field === 'compressorVoltage' && value === 0) ||
                (field === 'dischargePipeTemperature' &&
                  value === 0 &&
                  result.values.compressorVoltage === 0))
            )
              continue;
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
        const {values} = await new GetTelemetryCommand(device, 5, {
          experimentalGroup5: true,
        }).execute();
        const mapping = {
          compressorCurrentRuntime: 'measure_compressor_runtime',
          compressorCumulativeHours: 'measure_compressor_total_hours',
          targetOutdoorFanSpeed: 'measure_outdoor_fan_target_speed',
          defrostPhase: 'midea_defrost_phase',
        };
        const readings: Reading[] = [];
        for (const [field, id] of Object.entries(mapping)) {
          const value = values[field];
          if (typeof value === 'number' && Number.isFinite(value))
            readings.push([id, value]);
        }
        return readings;
      },
    });
    if (!tasks.some(task => task.key === 'telemetry.3'))
      tasks.push({
        key: 'telemetry.3',
        read: async () => {
          const {values} = await new GetTelemetryCommand(device, 3).execute();
          return typeof values.outdoorFanSpeed === 'number'
            ? [['measure_fan_speed_outdoor', values.outdoorFanSpeed]]
            : [];
        },
      });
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
