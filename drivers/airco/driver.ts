import {PairingController} from './connection/pairing';
import {COMPARISON_SPECS, compareReading, crossed} from './flow-comparisons';
import {
  EXTENDED_BOOLEAN_CONTROLS,
  EXTENDED_VALUE_CONTROLS,
  EXTENDED_ALARMS,
} from './extended';
import {
  fanModeFromSpeed,
  fanSliderFromPercentage,
  fanPercentageFromSlider,
} from './capabilities';
import Homey from 'homey';
import type {MideaDevice} from './device';
import {
  _LOGGER,
  DeviceState,
  GetStateCommand,
} from 'midea-msmarthome-ac-euosk105';
import {
  SWING_MODE,
  OPERATIONAL_MODE,
} from 'midea-msmarthome-ac-euosk105/dist/DeviceState';

class MideaDriver extends Homey.Driver {
  /**
   * onInit is called when the driver is initialized.
   */
  async onInit() {
    this.log('MideaDriver has been initialized');

    this.homey.flow
      .getActionCard('midea_external_temperature')
      .registerRunListener(async ({device, value}) =>
        device.receiveReading('temperature', value),
      );
    this.homey.flow
      .getActionCard('midea_external_humidity')
      .registerRunListener(async ({device, value}) =>
        device.receiveReading('humidity', value),
      );
    this.homey.flow
      .getActionCard('midea_external_power')
      .registerRunListener(async ({device, value}) =>
        device.receiveReading('power', value),
      );
    this.homey.flow
      .getActionCard('midea_external_energy')
      .registerRunListener(async ({device, value}) =>
        device.receiveReading('energy', value),
      );
    for (const spec of COMPARISON_SPECS) {
      const condition = spec.base + (spec.kind === 'enum' ? '_is' : '_compare');
      this.homey.flow
        .getConditionCard(condition)
        .registerRunListener(async args => {
          if (!args.device.hasCapability(spec.capability))
            throw new Error('Capability not available');
          const raw = args.device.getCapabilityValue(spec.capability);
          const value =
            spec.capability === 'thermostat_fan_speed_percentage'
              ? fanPercentageFromSlider(raw)
              : raw;
          if (spec.kind === 'enum') {
            if (typeof value !== 'string' || typeof args.value !== 'string')
              throw new Error('No reported enum value');
            return value === args.value;
          }
          if (spec.kind === 'discrete' && args.operator !== 'eq')
            throw new Error('Only equality supported');
          return compareReading(value, args.operator, args.threshold);
        });
      const directions: ('above' | 'below' | 'equals')[] =
        spec.kind === 'number' ? ['above', 'below'] : ['equals'];
      for (const direction of directions) {
        this.homey.flow
          .getDeviceTriggerCard(spec.base + '_' + direction)
          .registerRunListener(async (args, state) => {
            if (!args.device.hasCapability(spec.capability)) return false;
            return crossed(
              state.previous,
              state.value,
              spec.kind === 'enum' ? args.value : args.threshold,
              direction,
            );
          });
      }
    }
    this.homey.flow
      .getConditionCard('midea_flow_bb_detected_is_true')
      .registerRunListener(async args => {
        if (!args.device.hasCapability('midea_bb_detected'))
          throw new Error('Capability not available');
        const value = args.device.getCapabilityValue('midea_bb_detected');
        if (typeof value !== 'boolean')
          throw new Error('No reported protocol status');
        return value;
      });

    for (const id of [...EXTENDED_BOOLEAN_CONTROLS, ...EXTENDED_ALARMS]) {
      this.homey.flow
        .getConditionCard(id + '_is_true')
        .registerRunListener(async args => {
          if (!args.device.hasCapability(id))
            throw new Error('Capability not available');
          const value = args.device.getCapabilityValue(id);
          if (typeof value !== 'boolean') throw new Error('No reported value');
          return value;
        });
      if (EXTENDED_BOOLEAN_CONTROLS.includes(id)) {
        for (const value of [true, false]) {
          this.homey.flow
            .getActionCard(id + '_set_' + value)
            .registerRunListener(async args => {
              await args.device.onCapability(id, value, null);
              return true;
            });
        }
      }
    }
    for (const id of EXTENDED_VALUE_CONTROLS) {
      this.homey.flow
        .getActionCard(id + '_set')
        .registerRunListener(async args => {
          await args.device.onCapability(id, args.value, null);
          return true;
        });
    }
    this.homey.flow
      .getActionCard('midea_follow_me_temperature')
      .registerRunListener(async args => {
        await args.device.sendMideaFollowMeTemperature(args.temperature);
        return true;
      });
    this.homey.flow
      .getActionCard('midea_rescan_features')
      .registerRunListener(async args => {
        await args.device.refreshMideaFeatures();
        return true;
      });
    this.homey.flow
      .getActionCard('midea_probe_energy')
      .registerRunListener(async args => ({
        report: await args.device.probeMideaEnergy(),
      }));
    this.homey.flow
      .getActionCard('midea_reset_filter')
      .registerRunListener(async args => {
        await args.device.resetMideaFilter();
        return true;
      });

    this.homey.flow
      .getActionCard('midea_filter_confirm_cleaning')
      .registerRunListener(async args => {
        await args.device.confirmLocalFilterCleaning();
        return true;
      });
    this.homey.flow
      .getActionCard('midea_filter_set_interval')
      .registerRunListener(async args => {
        await args.device.setLocalFilterInterval(args.hours);
        return true;
      });
    this.homey.flow
      .getActionCard('midea_filter_refresh')
      .registerRunListener(async args => {
        await args.device.refreshLocalFilter();
        return true;
      });
    this.homey.flow
      .getConditionCard('midea_filter_cleaned_ago')
      .registerRunListener(async args => {
        const view = args.device.getLocalFilterMaintenance();
        if (
          !view.initialized ||
          typeof args.days !== 'number' ||
          !Number.isFinite(args.days) ||
          args.days < 0
        )
          throw new Error(
            'No confirmed cleaning date or invalid number of days',
          );
        return Date.now() - Date.parse(view.cleanedAt) > args.days * 86400000;
      });

    // THERMOSTAT BOOST
    this.homey.flow
      .getConditionCard('thermostat_boost_is_true')
      .registerRunListener(async (args, state) => {
        let deviceState: DeviceState = await args.device.readMideaState();
        return deviceState.turboMode;
      });

    this.homey.flow
      .getActionCard('thermostat_boost_set_true')
      .registerRunListener(async (args, state) => {
        await args.device.onCapability('thermostat_boost', true, null);
      });

    this.homey.flow
      .getActionCard('thermostat_boost_set_false')
      .registerRunListener(async (args, state) => {
        await args.device.onCapability('thermostat_boost', false, null);
      });

    // THERMOSTAT ECO MODE
    this.homey.flow
      .getConditionCard('thermostat_eco_is_true')
      .registerRunListener(async (args, state) => {
        let deviceState: DeviceState = await args.device.readMideaState();
        return deviceState.ecoMode;
      });

    this.homey.flow
      .getActionCard('thermostat_eco_set_true')
      .registerRunListener(async (args, state) => {
        await args.device.onCapability('thermostat_eco', true, null);
      });

    this.homey.flow
      .getActionCard('thermostat_eco_set_false')
      .registerRunListener(async (args, state) => {
        await args.device.onCapability('thermostat_eco', false, null);
      });

    // THERMOSTAT FREEZE PROTECTION MODE
    this.homey.flow
      .getConditionCard('thermostat_freeze_protection_is_true')
      .registerRunListener(async (args, state) => {
        let deviceState: DeviceState = await args.device.readMideaState();
        return deviceState.freezeProtectionMode;
      });

    this.homey.flow
      .getActionCard('thermostat_freeze_protection_set_true')
      .registerRunListener(async (args, state) => {
        await args.device.onCapability(
          'thermostat_freeze_protection',
          true,
          null,
        );
      });

    this.homey.flow
      .getActionCard('thermostat_freeze_protection_set_false')
      .registerRunListener(async (args, state) => {
        await args.device.onCapability(
          'thermostat_freeze_protection',
          false,
          null,
        );
      });

    // THERMOSTAT FAN SPEED
    this.homey.flow
      .getTriggerCard('thermostat_fan_speed_changed')
      .registerRunListener(async (args, state) => {
        return args.fan_speed === state.value;
      });

    this.homey.flow
      .getConditionCard('thermostat_fan_speed_is')
      .registerRunListener(async (args, state) => {
        let deviceState: DeviceState = await args.device.readMideaState();
        const mode = fanModeFromSpeed(deviceState.toStateSnapshot().fanSpeed);
        return mode !== undefined && args.fan_speed === mode;
      });

    this.homey.flow
      .getActionCard('thermostat_fan_speed_set')
      .registerRunListener(async (args, state) => {
        await args.device.onCapability(
          'thermostat_fan_speed',
          args.fan_speed,
          null,
        );
      });

    this.homey.flow
      .getActionCard('thermostat_fan_speed_percentage_set')
      .registerRunListener(async args => {
        await args.device.onCapability(
          'thermostat_fan_speed_percentage',
          fanSliderFromPercentage(args.value),
          null,
        );
        return true;
      });

    // THERMOSTAT SWING MODE
    this.homey.flow
      .getTriggerCard('thermostat_swing_mode_changed')
      .registerRunListener(async (args, state) => {
        return args.swing_mode === state.value;
      });

    this.homey.flow
      .getConditionCard('thermostat_swing_mode_is')
      .registerRunListener(async (args, state) => {
        let deviceState: DeviceState = await args.device.readMideaState();
        switch (deviceState.swingMode) {
          case SWING_MODE.OFF:
            return args.swing_mode === 'off';
          case SWING_MODE.BOTH:
            return args.swing_mode === 'both';
          case SWING_MODE.VERTICAL:
            return args.swing_mode === 'vertical';
          case SWING_MODE.HORIZONTAL:
            return args.swing_mode === 'horizontal';
        }
        return false;
      });

    this.homey.flow
      .getActionCard('thermostat_swing_mode_set')
      .registerRunListener(async (args, state) => {
        await args.device.onCapability(
          'thermostat_swing_mode',
          args.swing_mode,
          null,
        );
      });

    // THERMOSTAT MODE
    this.homey.flow
      .getTriggerCard('thermostat_mode_changed')
      .registerRunListener(async (args, state) => {
        return args.thermostat_mode === state.value;
      });

    this.homey.flow
      .getConditionCard('thermostat_mode_is')
      .registerRunListener(async (args, state) => {
        let deviceState: DeviceState = await args.device.readMideaState();
        switch (deviceState.operationalMode) {
          case OPERATIONAL_MODE.AUTO:
            return args.thermostat_mode === 'auto';
          case OPERATIONAL_MODE.COOL:
            return args.thermostat_mode === 'cool';
          case OPERATIONAL_MODE.HEAT:
            return args.thermostat_mode === 'heat';
          case OPERATIONAL_MODE.DRY:
            return args.thermostat_mode === 'dry';
          case OPERATIONAL_MODE.FAN:
            return args.thermostat_mode === 'fan';
        }
        return false;
      });

    this.homey.flow
      .getActionCard('thermostat_mode_set')
      .registerRunListener(async (args, state) => {
        await args.device.onCapability(
          'thermostat_mode',
          args.thermostat_mode,
          null,
        );
      });
  }

  private readonly pairing: PairingController = new PairingController(this);

  async onPair(session: any): Promise<void> {
    return this.pairing.onPair(session);
  }

  async onRepair(session: any, device: MideaDevice): Promise<void> {
    return this.pairing.onRepair(session, device);
  }
}

module.exports = MideaDriver;
