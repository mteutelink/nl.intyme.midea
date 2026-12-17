// Explicit threshold triggers. Existing automatic capability-changed cards remain unchanged.
type Reading = number | string;
type Kind = 'number' | 'discrete' | 'enum';
type Direction = 'above' | 'below' | 'equals';
type Spec = {capability: string; base: string; kind: Kind};
export const COMPARISON_SPECS: Spec[] = [
  {
    capability: 'measure_filter_hours',
    base: 'midea_flow_measure_filter_hours',
    kind: 'number',
  },
  {
    capability: 'measure_filter_remaining_hours',
    base: 'midea_flow_measure_filter_remaining_hours',
    kind: 'number',
  },
  {
    capability: 'measure_filter_life',
    base: 'midea_flow_measure_filter_life',
    kind: 'number',
  },
  {
    capability: 'thermostat_fan_speed_percentage',
    base: 'midea_flow_thermostat_fan_speed_percentage',
    kind: 'number',
  },
  {
    capability: 'measure_operating_hours',
    base: 'midea_flow_measure_operating_hours',
    kind: 'number',
  },
  {
    capability: 'measure_compressor_frequency',
    base: 'midea_flow_measure_compressor_frequency',
    kind: 'number',
  },
  {
    capability: 'measure_fan_speed_indoor',
    base: 'midea_flow_measure_fan_speed_indoor',
    kind: 'number',
  },
  {
    capability: 'measure_fan_speed_outdoor',
    base: 'midea_flow_measure_fan_speed_outdoor',
    kind: 'number',
  },
  {
    capability: 'midea_error_code',
    base: 'midea_flow_midea_error_code',
    kind: 'discrete',
  },
  {
    capability: 'thermostat_fresh_air_speed',
    base: 'midea_flow_thermostat_fresh_air_speed',
    kind: 'number',
  },
  {
    capability: 'midea_target_humidity',
    base: 'midea_flow_midea_target_humidity',
    kind: 'number',
  },
  {
    capability: 'midea_breeze_control_raw',
    base: 'midea_flow_midea_breeze_control_raw',
    kind: 'discrete',
  },
  {
    capability: 'midea_airflow_direction_raw',
    base: 'midea_flow_midea_airflow_direction_raw',
    kind: 'discrete',
  },
  {
    capability: 'midea_cascade_raw',
    base: 'midea_flow_midea_cascade_raw',
    kind: 'discrete',
  },
  {
    capability: 'measure_powered_hours',
    base: 'midea_flow_measure_powered_hours',
    kind: 'number',
  },
  {
    capability: 'measure_cycle_hours',
    base: 'midea_flow_measure_cycle_hours',
    kind: 'number',
  },
  {
    capability: 'measure_cycle_energy',
    base: 'midea_flow_measure_cycle_energy',
    kind: 'number',
  },
  {
    capability: 'measure_compressor_target_frequency',
    base: 'midea_flow_measure_compressor_target_frequency',
    kind: 'number',
  },
  {
    capability: 'measure_fan_target_speed',
    base: 'midea_flow_measure_fan_target_speed',
    kind: 'number',
  },
  {
    capability: 'measure_outdoor_unit_power',
    base: 'midea_flow_measure_outdoor_unit_power',
    kind: 'number',
  },
  {
    capability: 'measure_coil_temperature_indoor',
    base: 'midea_flow_measure_coil_temperature_indoor',
    kind: 'number',
  },
  {
    capability: 'measure_coil_temperature_outdoor',
    base: 'midea_flow_measure_coil_temperature_outdoor',
    kind: 'number',
  },
  {
    capability: 'measure_discharge_temperature',
    base: 'midea_flow_measure_discharge_temperature',
    kind: 'number',
  },
  {
    capability: 'measure_diagnostic_vertical_angle',
    base: 'midea_flow_measure_diagnostic_vertical_angle',
    kind: 'discrete',
  },
  {
    capability: 'measure_diagnostic_horizontal_angle',
    base: 'midea_flow_measure_diagnostic_horizontal_angle',
    kind: 'discrete',
  },
  {
    capability: 'measure_bb_indoor_temperature',
    base: 'midea_flow_measure_bb_indoor_temperature',
    kind: 'number',
  },
  {
    capability: 'measure_bb_outdoor_temperature',
    base: 'midea_flow_measure_bb_outdoor_temperature',
    kind: 'number',
  },
  {
    capability: 'measure_bb_humidity',
    base: 'midea_flow_measure_bb_humidity',
    kind: 'number',
  },
  {
    capability: 'measure_bb_compressor_frequency',
    base: 'midea_flow_measure_bb_compressor_frequency',
    kind: 'number',
  },
  {
    capability: 'target_temperature',
    base: 'midea_flow_target_temperature',
    kind: 'number',
  },
  {
    capability: 'measure_temperature',
    base: 'midea_flow_measure_temperature',
    kind: 'number',
  },
  {
    capability: 'measure_temperature.outside',
    base: 'midea_flow_measure_temperature_outside',
    kind: 'number',
  },
  {
    capability: 'measure_power',
    base: 'midea_flow_measure_power',
    kind: 'number',
  },
  {
    capability: 'meter_power',
    base: 'midea_flow_meter_power',
    kind: 'number',
  },
  {
    capability: 'measure_humidity',
    base: 'midea_flow_measure_humidity',
    kind: 'number',
  },
  {
    capability: 'measure_compressor_current',
    base: 'midea_flow_measure_current',
    kind: 'number',
  },
  {
    capability: 'measure_compressor_voltage',
    base: 'midea_flow_measure_voltage',
    kind: 'number',
  },
  {
    capability: 'thermostat_vertical_angle',
    base: 'midea_flow_thermostat_vertical_angle',
    kind: 'enum',
  },
  {
    capability: 'thermostat_horizontal_angle',
    base: 'midea_flow_thermostat_horizontal_angle',
    kind: 'enum',
  },
  {
    capability: 'thermostat_power_limit',
    base: 'midea_flow_thermostat_power_limit',
    kind: 'enum',
  },
];
const byCapability = new Map(
  COMPARISON_SPECS.map(spec => [spec.capability, spec]),
);

export function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function compareReading(
  value: unknown,
  operator: unknown,
  threshold: unknown,
): boolean {
  if (!finite(value) || !finite(threshold))
    throw new Error('No valid numeric reading or threshold');
  switch (operator) {
    case 'gt':
      return value > threshold;
    case 'lt':
      return value < threshold;
    case 'eq':
      return value === threshold;
    case 'gte':
      return value >= threshold;
    case 'lte':
      return value <= threshold;
    default:
      throw new Error('Unsupported comparison');
  }
}

export function crossed(
  previous: unknown,
  value: unknown,
  threshold: unknown,
  direction: Direction,
): boolean {
  if (direction === 'equals')
    return (
      ((finite(value) && finite(previous) && finite(threshold)) ||
        (typeof value === 'string' &&
          typeof previous === 'string' &&
          typeof threshold === 'string')) &&
      previous !== value &&
      value === threshold
    );
  if (!finite(previous) || !finite(value) || !finite(threshold)) return false;
  return direction === 'above'
    ? previous <= threshold && value > threshold
    : previous >= threshold && value < threshold;
}

export class ComparisonTracker {
  private readings = new Map<string, Reading>();

  reset() {
    this.readings.clear();
  }

  observe(
    capability: string,
    value: unknown,
  ):
    | {spec: Spec; previous: Reading; value: Reading; directions: Direction[]}
    | undefined {
    const spec = byCapability.get(capability);
    if (!spec) return undefined;
    if (
      spec.kind === 'enum'
        ? typeof value !== 'string' || value.length === 0
        : !finite(value)
    )
      return undefined;
    const valid = value as Reading;
    const previous = this.readings.get(capability);
    this.readings.set(capability, valid);
    if (previous === undefined || previous === valid) return undefined;
    const directions: Direction[] =
      spec.kind === 'number'
        ? [valid > previous ? 'above' : 'below']
        : ['equals'];
    return {spec, previous, value: valid, directions};
  }
}
