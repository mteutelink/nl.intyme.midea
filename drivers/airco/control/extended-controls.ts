import {
  Device,
  DeviceCapabilities,
  DeviceState,
  PROPERTY_ID,
  PropertyValue,
  GetPropertiesCommand,
  SetPropertiesCommand,
  GetStateCommand,
  SetStateCommand,
  ToggleDisplayCommand,
  SetFollowMeTemperatureCommand,
} from 'midea-msmarthome-ac-euosk105';
import {
  BASIC,
  PROFILE_CONTROLS,
  PROPERTIES,
  VALUE_PROPERTIES,
  Reading,
  Settings,
  support,
  basicSupported,
  advancedSupported,
  numeric,
  stateProfile,
  propertyBoolean,
} from '../capabilities/extended-model';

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
