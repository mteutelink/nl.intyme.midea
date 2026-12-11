import {DeviceCapabilities, DeviceState} from 'midea-msmarthome-ac-euosk105';
import {
  FAN_SPEED,
  OPERATIONAL_MODE,
  SWING_MODE,
} from 'midea-msmarthome-ac-euosk105/dist/DeviceState';
import {fanSpeedFromPercentage, fanPercentageFromSlider} from '../capabilities';

/** Apply a validated native capability request to the current state before sending SET. */
export function applyClimateControl(
  state: DeviceState,
  capability: string,
  value: any,
  caps: DeviceCapabilities | null,
  hasCapability: boolean,
  log: (message: string) => void,
): void {
  switch (capability) {
    case 'onoff':
      state.powerOn = value;
      break;
    case 'target_temperature':
      state.targetTemperature = value;
      break;
    case 'thermostat_mode': {
      switch (value) {
        case 'auto':
          state.powerOn = true;
          state.operationalMode = OPERATIONAL_MODE.AUTO;
          break;
        case 'cool':
          state.powerOn = true;
          state.operationalMode = OPERATIONAL_MODE.COOL;
          break;
        case 'heat':
          state.powerOn = true;
          state.operationalMode = OPERATIONAL_MODE.HEAT;
          break;
        case 'dry':
          state.powerOn = true;
          state.operationalMode = OPERATIONAL_MODE.DRY;
          break;
        case 'fan':
          state.powerOn = true;
          state.operationalMode = OPERATIONAL_MODE.FAN;
          break;
        case 'off':
          state.powerOn = false;
          break; /* this behaves exactly the same as the onoff button */
        default:
          log(
            "Value '" +
              value +
              "' for capability 'thermostat_mode' does not exist",
          );
          break;
      }
      break;
    }
    case 'thermostat_boost': {
      if (value) {
        /* boost mode disables ECO and freeze protection */
        state.ecoMode = false;
        state.freezeProtectionMode = false;
      }
      state.turboMode = value;
      break; /* only available in thermostat_mode 'heat' or 'cool' */
    }
    case 'thermostat_eco': {
      /* only available in thermostat_mode 'cool' */
      if (value) {
        state.operationalMode = OPERATIONAL_MODE.COOL;

        /* ECO mode disables boost and freeze protection */
        state.turboMode = false;
        state.freezeProtectionMode = false;
      }
      state.ecoMode = value;
      break;
    }
    case 'thermostat_freeze_protection': {
      /* only available in thermostat_mode 'heat' */
      if (value) {
        state.operationalMode = OPERATIONAL_MODE.HEAT;

        /* freeze protection mode disables boost and ECO */
        state.ecoMode = false;
        state.turboMode = false;
      }
      state.freezeProtectionMode = value;
      break;
    }
    case 'thermostat_fan_speed_percentage':
      if (!hasCapability) throw new Error('Capability not available');
      state.fanSpeed = fanSpeedFromPercentage(
        caps,
        fanPercentageFromSlider(value),
        state.operationalMode,
      );
      break;
    case 'thermostat_fan_speed': {
      switch (value) {
        case 'auto': {
          if (state.operationalMode == OPERATIONAL_MODE.AUTO) {
            state.fanSpeed =
              FAN_SPEED.FIXED; /* this is the default setting when thermostat_mode in 'auto' */
          } else {
            state.fanSpeed =
              FAN_SPEED.AUTO; /* only available in thermostat_mode 'heat' or 'cool' */
          }
          break;
        }
        case 'silent':
          state.fanSpeed = FAN_SPEED.SILENT;
          break;
        case 'low':
          state.fanSpeed = FAN_SPEED.LOW;
          break;
        case 'medium':
          state.fanSpeed = FAN_SPEED.MEDIUM;
          break;
        case 'high':
          state.fanSpeed = FAN_SPEED.HIGH;
          break;
        case 'full':
          state.fanSpeed = FAN_SPEED.FULL;
          break;
        default:
          log(
            "Value '" +
              value +
              "' for capability 'thermostat_fan_speed' does not exist",
          );
          break;
      }
      break;
    }
    case 'thermostat_swing_mode': {
      switch (value) {
        case 'off':
          state.swingMode = SWING_MODE.OFF;
          break;
        case 'both':
          state.swingMode = SWING_MODE.BOTH;
          break;
        case 'vertical':
          state.swingMode = SWING_MODE.VERTICAL;
          break;
        case 'horizontal':
          state.swingMode = SWING_MODE.HORIZONTAL;
          break;
        default:
          log(
            "Value '" +
              value +
              "' for capability 'thermostat_swing_mode' does not exist",
          );
          break;
      }
      break;
    }
    default:
      log("Capability '" + capability + "' does not exist");
      break;
  }
}
