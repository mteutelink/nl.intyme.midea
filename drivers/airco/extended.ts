import { BooleanCapability, DeviceCapabilities, DeviceState, Device, EnergyDecodeMode,
  GetPowerUsageCommand, GetSensorStateCommand, GetTelemetryCommand, GetPropertiesCommand,
  SetPropertiesCommand, GetStateCommand, SetStateCommand, ToggleDisplayCommand, PROPERTY_ID,
  PropertyValue, TelemetryGroup } from 'midea-msmarthome-ac-euosk105';

export const EXTENDED_WRITABLE = ["thermostat_sleep","thermostat_display","thermostat_ionizer","thermostat_silent","thermostat_follow_me","thermostat_self_clean","thermostat_ieco"];
export const EXTENDED_ALARMS = ["alarm_filter","alarm_defrost"];
type Reading = [string, boolean | number];
type Settings = Record<string, unknown>;
type Task = { key: string; read: () => Promise<Reading[]> };
const support = (caps: DeviceCapabilities | null, ...features: BooleanCapability[]) =>
  features.some(feature => caps?.getSupport(feature) === 'supported');

const BASIC: Record<string, {field: string; features: BooleanCapability[]}> = {
  thermostat_sleep: {field:'sleepMode', features:[]},
  thermostat_display: {field:'displayOn', features:['lightControl']},
  thermostat_ionizer: {field:'anionMode', features:['anionMode']},
  thermostat_follow_me: {field:'followMe', features:['followMe']},
};
const PROPERTIES: Record<string, {id: PROPERTY_ID; features: BooleanCapability[]}> = {
  thermostat_silent: {id:PROPERTY_ID.OUT_SILENT, features:['outSilent']},
  thermostat_self_clean: {id:PROPERTY_ID.SELF_CLEAN, features:['selfClean','activeClean']},
  thermostat_ieco: {id:PROPERTY_ID.IECO, features:['iEcoMode']},
};

export function validReading(value: unknown): value is boolean | number {
  return typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value));
}
function numeric(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}
export function energyFormat(settings: Settings): EnergyDecodeMode | undefined {
  const format = settings.midea_energy_format;
  return ['bcd','binary','binary100','mixed','bcdEnergyBinaryPower'].includes(String(format))
    ? format as EnergyDecodeMode : undefined;
}
function basicSupported(id: string, caps: DeviceCapabilities | null, settings: Settings): boolean {
  return id === 'thermostat_sleep' ? settings.midea_sleep_control === true :
    Boolean(BASIC[id] && support(caps, ...BASIC[id].features));
}
export function basicExtendedReadings(state: DeviceState, caps: DeviceCapabilities | null, settings: Settings): Reading[] {
  const reported = state.toStateSnapshot();
  const values: Reading[] = [];
  for (const [id, def] of Object.entries(BASIC)) {
    if (basicSupported(id,caps,settings) && typeof reported[def.field] === 'boolean') values.push([id,reported[def.field]]);
  }
  if (support(caps,'filterReminder','filterCleanReminder') && typeof reported.filterAlert === 'boolean')
    values.push(['alarm_filter',reported.filterAlert]);
  if (numeric(reported.statusCode)) values.push(['midea_error_code',reported.statusCode]);
  return values;
}
export function propertyBoolean(value: PropertyValue | undefined): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (value && typeof value === 'object' && typeof value.enabled === 'boolean') return value.enabled;
  return undefined;
}
export function extendedTasks(device: Device, caps: DeviceCapabilities | null, settings: Settings): Task[] {
  const tasks: Task[] = [];
  for (const [id, def] of Object.entries(PROPERTIES)) {
    if (!support(caps,...def.features)) continue;
    tasks.push({key:id,read:async()=>{
      const result = await new GetPropertiesCommand(device,[def.id],caps ?? undefined).execute();
      if (result.errors.has(def.id)) throw new Error('Property rejected');
      const value = propertyBoolean(result.get(def.id));
      return value === undefined ? [] : [[id,value]];
    }});
  }
  const format = energyFormat(settings);
  // Never infer energy scaling from a missing or ambiguous B5 feature.
  if (format && support(caps,'energyStats','powerCal')) tasks.push({key:'energy',read:async()=>{
    const r = await new GetPowerUsageCommand(device,format).execute();
    const readings: Reading[] = [];
    if (numeric(r.realTimePower)) readings.push(['measure_power',r.realTimePower]);
    if (numeric(r.totalEnergy)) readings.push(['meter_power',r.totalEnergy]);
    return readings;
  }});
  if (support(caps,'indoorHumidity','defrostSensor','outdoorFanSpeedSensor')) tasks.push({key:'sensors',read:async()=>{
    const r = await new GetSensorStateCommand(device).execute();
    const values: Reading[] = [];
    if (support(caps,'indoorHumidity') && numeric(r.humidity) && r.humidity <= 100) values.push(['measure_humidity',r.humidity]);
    if (support(caps,'defrostSensor') && typeof r.defrost === 'boolean') values.push(['alarm_defrost',r.defrost]);
    if (support(caps,'outdoorFanSpeedSensor') && numeric(r.outdoorFanSpeed)) values.push(['measure_fan_speed_outdoor',r.outdoorFanSpeed]);
    return values;
  }});
  const groups: Array<[string,TelemetryGroup,Record<string,string>]> = [
    ['midea_telemetry_hours',0,{totalOperatingHours:'measure_operating_hours'}],
    ['midea_telemetry_compressor',1,{compressorFrequency:'measure_compressor_frequency',compressorCurrent:'measure_current',compressorVoltage:'measure_voltage'}],
    ['midea_telemetry_indoor_fan',2,{indoorFanSpeed:'measure_fan_speed_indoor'}],
    ['midea_telemetry_outdoor_fan',3,{outdoorFanSpeed:'measure_fan_speed_outdoor'}],
  ];
  for (const [setting,group,mapping] of groups) if (settings[setting] === true) tasks.push({key:'telemetry.'+group,read:async()=>{
    const result = await new GetTelemetryCommand(device,group).execute();
    const values: Reading[] = [];
    for (const [field,id] of Object.entries(mapping)) {
      const value = result.values[field];
      if (numeric(value)) values.push([id,value]);
    }
    return values;
  }});
  return tasks;
}

export async function writeExtended(device: Device, caps: DeviceCapabilities | null, settings: Settings, id: string, value: unknown): Promise<Reading> {
  if (typeof value !== 'boolean') throw new Error('Expected boolean value');
  const property = PROPERTIES[id];
  if (property) {
    if (!support(caps,...property.features)) throw new Error('Property support not confirmed');
    // Read the iECO generation from the device, never invent a generation.
    let requested: PropertyValue = value;
    if (property.id === PROPERTY_ID.IECO) {
      const current = await new GetPropertiesCommand(device,[property.id],caps ?? undefined).execute();
      const raw = current.get(property.id);
      if (current.errors.has(property.id) || !raw || typeof raw !== 'object' || ![1,3,8].includes(raw.number))
        throw new Error('iECO generation not confirmed');
      if (raw.enabled === value) return [id,value];
      requested = {enabled:value,number:raw.number};
    }
    const result = await new SetPropertiesCommand(device,new Map([[property.id,requested]]),caps ?? undefined).execute();
    const actual = propertyBoolean(result.get(property.id));
    if (actual !== value) throw new Error('Property readback did not confirm requested state');
    return [id,actual];
  }
  if (!basicSupported(id,caps,settings)) throw new Error('Control support not confirmed');
  const field = BASIC[id].field;
  const state = await new GetStateCommand(device).execute();
  const before = state.toStateSnapshot()[field];
  if (typeof before !== 'boolean') throw new Error('Current state is not reported');
  if (before === value) return [id,before];
  let result: DeviceState;
  if (id === 'thermostat_display') result = await new ToggleDisplayCommand(device).execute();
  else {
    if (id === 'thermostat_sleep') state.sleepMode = value;
    else if (id === 'thermostat_ionizer') state.anionMode = value;
    else if (id === 'thermostat_follow_me') state.followMe = value;
    else throw new Error('Unknown extended control');
    result = await new SetStateCommand(device,state).execute();
  }
  const actual = result.toStateSnapshot()[field];
  if (actual !== value) throw new Error('State readback did not confirm requested state');
  return [id,actual];
}

export async function resetFilter(device: Device, caps: DeviceCapabilities | null, settings: Settings): Promise<Reading> {
  if (settings.midea_filter_reset !== true || !support(caps,'filterReminder','filterCleanReminder'))
    throw new Error('Filter reset requires confirmed support and explicit standard-profile opt-in');
  const state = await new GetStateCommand(device,'standard').execute();
  if (state.toStateSnapshot().filterAlert === false) return ['alarm_filter',false];
  if (state.toStateSnapshot().filterAlert !== true) throw new Error('Filter status not reported');
  const result = await new SetStateCommand(device,state,{resetFilter:true}).execute();
  if (result.toStateSnapshot().filterAlert !== false) throw new Error('Filter reset not confirmed');
  return ['alarm_filter',false];
}
