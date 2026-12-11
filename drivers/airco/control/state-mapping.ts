import {DeviceCapabilities, DeviceState} from 'midea-msmarthome-ac-euosk105';
import {OPERATIONAL_MODE, SWING_MODE} from 'midea-msmarthome-ac-euosk105/dist/DeviceState';
import {temperatureOptions, fanModeFromSpeed, fanPercentageFromSpeed, fanSliderFromPercentage, swingingLouverCapabilities} from '../capabilities';

/** Map reported appliance state to Homey capabilities without issuing a SET. */
export function publishReportedState(
  state:DeviceState,
  caps:DeviceCapabilities | null,
  swingMode:SWING_MODE | undefined,
  readAt:Map<string,number>,
  publish:(id:string,value:any)=>void,
  applyOptions:(id:string,options:object)=>Promise<void>,
  log:(...args:any[])=>void,
) {
  const reported=state.toStateSnapshot();
  publish('onoff', state.powerOn);
  if (state.powerOn) {
    switch (state.operationalMode) {
      case OPERATIONAL_MODE.AUTO:
        publish('thermostat_mode', 'auto');
        break;
      case OPERATIONAL_MODE.COOL:
        publish('thermostat_mode', 'cool');
        break;
      case OPERATIONAL_MODE.HEAT:
        publish('thermostat_mode', 'heat');
        break;
      case OPERATIONAL_MODE.DRY:
        publish('thermostat_mode', 'dry');
        break;
      case OPERATIONAL_MODE.FAN:
        publish('thermostat_mode', 'fan');
        break;
    }
  } else {
    publish('thermostat_mode', 'off');
  }
  publish('thermostat_boost', state.turboMode);

  if (caps) {
    const options = temperatureOptions(
      caps,
      state.operationalMode,
    );
    if (Object.keys(options).length) {
      void applyOptions('target_temperature', options);
    }
  }
  publish('target_temperature', state.targetTemperature);
  if (
    state.operationalMode == OPERATIONAL_MODE.FAN &&
    reported.indoorTemperature !== undefined
  ) {
    publish('target_temperature', state.indoorTemperature);
  }
  if (reported.indoorTemperature !== undefined)
    publish('measure_temperature', state.indoorTemperature);

  if (
    reported.outdoorTemperature !== undefined &&
    state.outdoorTemperature < 60
  ) {
    readAt.set('measure_temperature.outside',Date.now());
    publish(
      'measure_temperature.outside',
      state.outdoorTemperature,
    );
  } else {
    readAt.delete('measure_temperature.outside');
    log(
      'Ignoring invalid outdoor temperature:',
      state.outdoorTemperature,
    );
  }

  const fanMode = fanModeFromSpeed(reported.fanSpeed);
  if (fanMode !== undefined)
    publish('thermostat_fan_speed', fanMode);
  const fanPercentage = fanPercentageFromSpeed(reported.fanSpeed);
  if (fanPercentage !== undefined)
    publish(
      'thermostat_fan_speed_percentage',
      fanSliderFromPercentage(fanPercentage),
    );
  switch (state.swingMode) {
    case SWING_MODE.OFF:
      publish('thermostat_swing_mode', 'off');
      break;
    case SWING_MODE.BOTH:
      publish('thermostat_swing_mode', 'both');
      break;
    case SWING_MODE.VERTICAL:
      publish('thermostat_swing_mode', 'vertical');
      break;
    case SWING_MODE.HORIZONTAL:
      publish('thermostat_swing_mode', 'horizontal');
      break;
  }
  // Clear only the axes confirmed to be swinging, without sending a SET.
  for (const id of swingingLouverCapabilities(swingMode)) {
    publish(id, '0');
  }
  publish('thermostat_eco', state.ecoMode);
  if (reported.freezeProtectionMode !== undefined)
    publish(
      'thermostat_freeze_protection',
      state.freezeProtectionMode,
    );
}
