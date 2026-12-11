import {
  Device,
  DeviceCapabilities,
  GetStateCommand,
  SetStateCommand,
} from 'midea-msmarthome-ac-euosk105';
import {
  Reading,
  Settings,
  stateProfile,
  support,
} from '../capabilities/extended-model';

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
