const DYNAMIC_TELEMETRY = new Set([
  'measure_compressor_frequency',
  'measure_compressor_target_frequency',
  'measure_compressor_voltage',
  'measure_compressor_current',
  'measure_outdoor_unit_power',
  'measure_fan_speed_indoor',
  'measure_fan_speed_outdoor',
  'measure_fan_target_speed',
  'measure_coil_temperature_indoor',
  'measure_coil_temperature_outdoor',
  'measure_discharge_temperature',
  'measure_power',
  'alarm_defrost',
  'measure_compressor_runtime',
  'measure_compressor_total_hours',
  'measure_outdoor_fan_target_speed',
  'midea_defrost_phase',
]);

export function telemetryFresh(
  readAt: Map<string, number>,
  id: string,
  interval: unknown,
  now = Date.now(),
): boolean {
  if (!DYNAMIC_TELEMETRY.has(id)) return true;
  const sampled = readAt.get(id);
  const seconds = Number(interval);
  const ttl = Math.max(
    45000,
    Number.isFinite(seconds) ? seconds * 3000 : 45000,
  );
  return sampled !== undefined && now - sampled <= ttl;
}
