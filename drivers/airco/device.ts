import {publishReportedState} from './control/state-mapping';
import {TelemetryDiagnostics} from './telemetry/diagnostics';
import {ExternalSensorController} from './telemetry/external-sensor-controller';
import {
  EXTERNAL_POWER,
  EXTERNAL_ENERGY,
  SensorRef,
} from './telemetry/external-sensors';
import {telemetryFresh} from './telemetry/freshness';
import {recoverDeviceAddress} from './connection/address-recovery';
import {applyClimateControl} from './control/climate-control';
import {
  ENERGY_STORE,
  OutdoorEnergyTracker,
  energySource,
  AutoEnergySelector,
  AutoPowerSample,
  EnergyQuality,
  energyQualityText,
} from './energy-estimate';
import {
  FILTER_STORE,
  FilterTracker,
  assertFilterInterval,
  cleanFilterRecord,
  filterStatusText,
} from './filter-maintenance';
import {ComparisonTracker} from './flow-comparisons';
import {FeatureManager} from './feature-manager';
import {
  EXTENDED_WRITABLE,
  basicExtendedReadings,
  validReading,
  writeExtended,
  resetFilter,
  extendedOptions,
  sendFollowMeTemperature,
  stateProfile,
  PROFILE_OBSERVED_CONTROLS,
} from './extended';
import {
  supportedHomeyCapabilities,
  capabilityOptions,
  assertSupported,
  swingingLouverCapabilities,
  fanPercentageFromSpeed,
  fanPercentageFromSlider,
} from './capabilities';
import Homey from 'homey';
import {
  Driver as MDriver,
  Device as MDevice,
  DeviceContext as MDeviceContext,
  GetStateCommand,
  GetCapabilitiesCommand,
  DeviceCapabilities,
  CapabilitySnapshot,
  DeviceState,
  LANSecurityContext,
  CloudSecurityContext,
  CONNECTION_TYPE,
  SetStateCommand,
  _LOGGER,
} from 'midea-msmarthome-ac-euosk105';
import {SWING_MODE} from 'midea-msmarthome-ac-euosk105/dist/DeviceState';

export class MideaDevice extends Homey.Device {
  public _device: MDevice;
  private _intervalId: any;
  private _updatingState: boolean = false;
  private _maximumFailureCount: number = 5;
  private _failureCount: number = 0;
  private _capabilities: DeviceCapabilities | null = null;

  private _addressRecovery?: Promise<boolean>;
  private _operationTail: Promise<void> = Promise.resolve();
  private _extendedListeners = new Set<string>();
  private _featureManager = new FeatureManager();
  private _telemetryReadAt = new Map<string, number>();

  public isMideaOutdoorTemperatureFresh(): boolean {
    const at = this._telemetryReadAt.get('measure_temperature.outside');
    return (
      at !== undefined &&
      Date.now() - at <=
        Math.max(
          45000,
          Number(this.getSettings().polling_interval) * 3000 || 45000,
        )
    );
  }

  /** Widget freshness is based on successful samples, including unchanged values. */
  public isMideaTelemetryFresh(id: string, now = Date.now()): boolean {
    return telemetryFresh(
      this._telemetryReadAt,
      id,
      this.getSettings().polling_interval,
      now,
    );
  }

  private _coreListeners = new Set<string>();
  private _comparisonTracker = new ComparisonTracker();
  private _capabilityWarnings = new Set<string>();
  private _pendingCapabilityConfiguration = false;
  private _reportedSwingMode?: SWING_MODE;
  private _filterTracker = new FilterTracker();
  private _outdoorEnergy = new OutdoorEnergyTracker();
  private _energyEpoch = 0;
  private _autoEnergy = new AutoEnergySelector();
  private _lastAutoSample?: AutoPowerSample;
  private _energyQuality: EnergyQuality = 'unavailable';
  private _pollTickBusy = false;
  private readonly _external = new ExternalSensorController(this, {
    serial: operation => this._serial(operation),
    resetEnergy: () => this._resetEnergyForLink(),
    invalidateEnergy: () => this._invalidateOutdoorEnergy(),
    suppressStandardEnergy: () => this._suppressStandardEnergy(),
    publishEnergy: (watts, at, kwh) =>
      this._publishExternalEnergy(watts, at, kwh),
    publishClimate: async (capability, value, at) => {
      await this._publishExtended(capability, value, true);
      this._telemetryReadAt.set(capability, at);
    },
    clearFreshness: capability => this._telemetryReadAt.delete(capability),
    clearWarning: (stage, capability) =>
      this._capabilityWarnings.delete(stage + ':' + capability),
    warnOnce: (stage, capability, error) =>
      this._warnCapabilityOnce(stage, capability, error),
  });

  private _warnCapabilityOnce(stage: string, id: string, error: unknown) {
    const key = stage + ':' + id;
    if (this._capabilityWarnings.has(key)) return;
    this._capabilityWarnings.add(key);
    this.log('Capability ' + stage + ' deferred for ' + id, String(error));
  }

  private _readCapabilityOptions(id: string): Record<string, any> {
    try {
      const options = this.getCapabilityOptions(id) || {};
      this._capabilityWarnings.delete('options:' + id);
      return options;
    } catch (error) {
      // Homey may list a capability before its options are accessible.
      this._warnCapabilityOnce('options', id, error);
      return {};
    }
  }

  private async _applyCapabilityOptions(id: string, patch: object) {
    if (!this.hasCapability(id) || !Object.keys(patch).length) return;
    try {
      const current = this._readCapabilityOptions(id);
      if (
        Object.entries(patch).some(
          ([key, value]) =>
            JSON.stringify(current[key]) !== JSON.stringify(value),
        )
      ) {
        await this.setCapabilityOptions(id, {...current, ...patch});
      }
      this._capabilityWarnings.delete('configure:' + id);
    } catch (error) {
      this._pendingCapabilityConfiguration = true;
      this._warnCapabilityOnce('configure', id, error);
    }
  }

  private _registerListener(id: string, registered: Set<string>) {
    if (!this.hasCapability(id) || registered.has(id)) return;
    try {
      this.registerCapabilityListener(id, (value, opts) =>
        this.onCapability(id, value, opts),
      );
      registered.add(id);
      this._capabilityWarnings.delete('listener:' + id);
    } catch (error) {
      this._warnCapabilityOnce('listener', id, error);
    }
  }

  private async _observeComparison(id: string, value: unknown): Promise<void> {
    const reading =
      id === 'thermostat_fan_speed_percentage'
        ? typeof value === 'number' && value >= 0 && value <= 1
          ? fanPercentageFromSlider(value)
          : undefined
        : value;
    const event = this._comparisonTracker.observe(id, reading);
    if (!event) return;
    for (const direction of event.directions) {
      try {
        await this.homey.flow
          .getDeviceTriggerCard(event.spec.base + '_' + direction)
          .trigger(
            this,
            {value: event.value, previous: event.previous},
            {value: event.value, previous: event.previous},
          );
      } catch (error) {
        this.error('Comparison Flow trigger failed', error);
      }
    }
  }

  private _serial<T>(operation: () => Promise<T>): Promise<T> {
    const run = this._operationTail.then(operation, operation);
    this._operationTail = run.then(
      (): undefined => undefined,
      (): undefined => undefined,
    );
    return run;
  }

  private readonly _diagnostics = new TelemetryDiagnostics({
    getDevice: () => this._device,
    serial: operation => this._serial(operation),
    log: (...args) => this.log(...args),
    getName: () => this.getName(),
    hasCapability: id => this.hasCapability(id),
    getCapabilityValue: id => this.getCapabilityValue(id),
  });

  private _registerExtended(id: string) {
    if (EXTENDED_WRITABLE.includes(id))
      this._registerListener(id, this._extendedListeners);
  }

  private async _publishExtended(
    id: string,
    value: boolean | number | string,
    externalClimate = false,
  ) {
    if (!externalClimate && this._external.overrides(id)) return;
    if (!validReading(value)) return;
    if (swingingLouverCapabilities(this._reportedSwingMode).includes(id))
      value = '0';
    if (!this.hasCapability(id)) await this.addCapability(id);
    const options =
      id === 'measure_power'
        ? {
            approximated:
              energySource(this.getSettings().midea_energy_source) ===
                'outdoor' || this._lastAutoSample?.source === 'outdoor',
          }
        : extendedOptions(id, this._capabilities);
    if (options) await this._applyCapabilityOptions(id, options);
    this._registerExtended(id);
    if (this.getCapabilityValue(id) !== value)
      await this.setCapabilityValue(id, value);
    await this._observeComparison(id, value);
  }

  private _featureSettings() {
    const prior = this.getStoreValue('mideaConfirmedBasic');
    const confirmed: string[] = Array.isArray(prior)
      ? prior.filter((id: unknown) => typeof id === 'string')
      : [];
    return {...this.getSettings(), midea_confirmed_basic: confirmed};
  }

  /** Flow conditions use the same device queue as polling and commands. */
  public readMideaState() {
    return this._serial(() => {
      this._assertConnectionReady();
      return this._readMideaStateUnlocked();
    });
  }

  private _readMideaStateUnlocked() {
    return new GetStateCommand(
      this._device,
      stateProfile(this.getSettings()),
    ).execute();
  }

  private async _pollExtended(state: DeviceState, initializing: boolean) {
    const settings = this._featureSettings();
    const source = this._external.effectiveEnergySource();
    if (source === 'external') settings.midea_energy_source = 'external';
    const energyEpoch = this._energyEpoch;
    const reportedPower = state.toStateSnapshot().powerOn;
    const powerOn = reportedPower === true;
    for (const [id, value] of basicExtendedReadings(
      state,
      this._capabilities,
      settings,
      this.homey.i18n.getLanguage(),
    )) {
      if (
        value === true &&
        PROFILE_OBSERVED_CONTROLS.includes(id) &&
        !settings.midea_confirmed_basic.includes(id)
      ) {
        settings.midea_confirmed_basic.push(id);
        await this.setStoreValue(
          'mideaConfirmedBasic',
          settings.midea_confirmed_basic,
        );
      }
      try {
        await this._publishExtended(id, value);
      } catch (error) {
        this.error('Optional state ' + id, error);
      }
    }
    if (initializing) return;
    if (this._featureManager.shouldRefresh()) {
      try {
        await this._loadCapabilities();
        this._registerCore();
      } catch (error) {
        this.log('Feature refresh failed', String(error));
      }
    }
    const tasks = this._featureManager.nextBatch(
      this._device,
      this._capabilities,
      settings,
    );
    if (
      source !== 'external' &&
      this.hasCapability('measure_power') &&
      (source === 'disabled' || !this.isMideaTelemetryFresh('measure_power'))
    )
      await this._invalidateOutdoorEnergy();
    for (const task of tasks) {
      try {
        const readings = await task.read();
        if (energyEpoch !== this._energyEpoch) break;
        this._featureManager.record(task.key, readings, Date.now());
        if (
          source === 'auto' &&
          (task.key === 'energy' || task.key === 'telemetry.7')
        ) {
          const kind = task.key === 'energy' ? 'native' : 'outdoor';
          const id =
            kind === 'native' ? 'measure_power' : 'measure_outdoor_unit_power';
          const watts = readings.find(([key]) => key === id)?.[1];
          this._autoEnergy.observe(kind, watts, Date.now(), powerOn);
        }
        for (const [id, value] of readings) {
          // In automatic mode one estimator owns both Homey energy capabilities.
          if (source === 'auto' && task.key === 'energy') continue;
          if (this._external.overrides(id)) continue;
          await this._publishExtended(id, value);
          this._telemetryReadAt.set(id, Date.now());
          if (task.key === 'energy' && id === 'measure_power')
            await this._publishEnergyQuality('native');
          if (
            source === 'outdoor' &&
            task.key === 'telemetry.7' &&
            id === 'measure_outdoor_unit_power' &&
            typeof value === 'number'
          ) {
            await this._publishOutdoorEnergy(value, energyEpoch);
            await this._publishEnergyQuality('estimated');
          }
        }
        if (
          (source === 'outdoor' &&
            task.key === 'telemetry.7' &&
            !readings.some(([id]) => id === 'measure_outdoor_unit_power')) ||
          (source !== 'auto' &&
            task.key === 'energy' &&
            !readings.some(([id]) => id === 'measure_power'))
        ) {
          await this._invalidateOutdoorEnergy();
        }
      } catch (error) {
        if (source === 'auto' && task.key === 'energy')
          this._autoEnergy.invalidate('native');
        if (source === 'auto' && task.key === 'telemetry.7')
          this._autoEnergy.invalidate('outdoor');
        if (
          (source !== 'auto' && task.key === 'energy') ||
          (source === 'outdoor' && task.key === 'telemetry.7')
        )
          await this._invalidateOutdoorEnergy();
        this._featureManager.record(task.key, null);
        this.log(
          'Optional query failed: ' + task.key,
          error instanceof Error ? error.message : String(error),
        );
        // A transport failure can affect later groups, too. Do not send a
        // burst of additional queries after a failed optional request.
        break;
      }
    }
    if (source === 'auto' && energyEpoch === this._energyEpoch) {
      if (typeof reportedPower === 'boolean')
        await this._publishAutoEnergy(energyEpoch);
      else await this._invalidateOutdoorEnergy();
    }
    // Diagnostic evidence contains feature identifiers and probe outcomes only.
    try {
      await this.setStoreValue(
        'mideaFeatureDiagnostics',
        this._featureManager.snapshot(),
      );
    } catch (error) {
      this.log('Cannot persist feature diagnostics', String(error));
    }
  }

  private async _publishAutoEnergy(epoch: number) {
    const sample = this._autoEnergy.choose(Date.now());
    if (!sample) {
      await this._invalidateOutdoorEnergy();
      return;
    }
    if (this._lastAutoSample?.source !== sample.source)
      this._outdoorEnergy.breakContinuity();
    if (
      this._lastAutoSample?.source === sample.source &&
      this._lastAutoSample.at === sample.at
    )
      return;
    this._lastAutoSample = sample;
    // Native W and outdoor W share a monotonic local kWh counter. Never splice
    // unrelated cumulative counters when automatically switching sources.
    try {
      await this._publishOutdoorEnergy(sample.watts, epoch, sample.at);
      await this._publishEnergyQuality(
        sample.source === 'native' ? 'native' : 'estimated',
      );
    } catch (error) {
      await this._invalidateOutdoorEnergy();
      this.log('Cannot publish automatic energy sample', String(error));
    }
  }

  private async _publishEnergyQuality(quality: EnergyQuality) {
    this._energyQuality = quality;
    try {
      await this._publishExtended(
        'midea_energy_quality',
        energyQualityText(quality, this.homey.i18n.getLanguage()),
      );
    } catch (error) {
      this.log('Cannot publish energy quality', String(error));
    }
  }

  private async _clearEnergyCapability(id: string) {
    this._telemetryReadAt.delete(id);
    if (this.hasCapability(id) && this.getCapabilityValue(id) !== null)
      await this.setCapabilityValue(id, null);
  }

  private async _suppressStandardEnergy() {
    await this._clearEnergyCapability('measure_power');
    this._telemetryReadAt.delete('meter_power');
    if (this.hasCapability('measure_power')) {
      const remaining = this.getCapabilityValue('measure_power');
      if (remaining !== null && remaining !== undefined && remaining !== 0)
        throw new Error('Cannot clear AC live power; external reading blocked');
    }
    // Never update meter_power while linked. Its old cumulative value is
    // retained so existing history and flows are not broken.
  }

  private async _publishExternalEnergy(
    watts: number,
    at: number,
    kwh?: number,
  ) {
    // Display the socket's actual values, not another accounting counter.
    await this._publishExtended(EXTERNAL_POWER, watts);
    this._telemetryReadAt.set(EXTERNAL_POWER, at);
    if (kwh !== undefined) {
      await this._publishExtended(EXTERNAL_ENERGY, kwh);
      this._telemetryReadAt.set(EXTERNAL_ENERGY, at);
    } else {
      await this._clearEnergyCapability(EXTERNAL_ENERGY);
    }
    await this._publishEnergyQuality('external');
  }

  private async _invalidateOutdoorEnergy(quality?: EnergyQuality) {
    this._outdoorEnergy.breakContinuity();
    this._lastAutoSample = undefined;
    this._telemetryReadAt.delete('meter_power');
    await this._publishEnergyQuality(
      quality ??
        (this._external.effectiveEnergySource() === 'disabled'
          ? 'disabled'
          : 'unavailable'),
    );
    for (const id of ['measure_power', EXTERNAL_POWER, EXTERNAL_ENERGY]) {
      try {
        await this._clearEnergyCapability(id);
      } catch (error) {
        this.log('Cannot clear unavailable energy reading', String(error));
      }
    }
  }

  private async _publishOutdoorEnergy(
    watts: number,
    epoch: number,
    at = Date.now(),
    interval = Math.max(15, Number(this.getSettings().polling_interval) || 15),
  ) {
    if (
      epoch !== this._energyEpoch ||
      this._external.effectiveEnergySource() === 'external'
    )
      return;
    this._loadEnergyTracker();
    const total = this._outdoorEnergy.observe(watts, at, interval);
    if (total === undefined) return;
    // Save before publishing so a restart never loses a published estimate.
    await this.setStoreValue(ENERGY_STORE, this._outdoorEnergy.snapshot());
    if (epoch !== this._energyEpoch) return;
    await this._publishExtended('measure_power', watts);
    this._telemetryReadAt.set('measure_power', Date.now());
    await this._publishExtended(
      'meter_power',
      Math.floor(total * 10000) / 10000,
    );
    this._telemetryReadAt.set('meter_power', Date.now());
  }

  private _loadEnergyTracker() {
    this._outdoorEnergy.load(
      this.getStoreValue(ENERGY_STORE),
      this.hasCapability('meter_power')
        ? this.getCapabilityValue('meter_power')
        : undefined,
    );
  }

  private async _resetEnergyForLink() {
    this._energyEpoch++;
    this._autoEnergy.reset();
    this._lastAutoSample = undefined;
    this._featureManager.reset();
    await this._invalidateOutdoorEnergy();
    await this._suppressStandardEnergy();
    if (this.hasCapability('measure_cycle_energy'))
      await this.setCapabilityValue('measure_cycle_energy', null);
  }

  public getSensorSources() {
    const links = this._external.sourceStatus();

    const value = (capability: string) => {
      if (!this.hasCapability(capability)) return null;
      const reading = this.getCapabilityValue(capability);
      return typeof reading === 'number' && Number.isFinite(reading)
        ? reading
        : null;
    };

    const powerCapability = links.energy ? EXTERNAL_POWER : 'measure_power';
    const energyCapability = links.energy ? EXTERNAL_ENERGY : 'meter_power';

    return {
      energy: {
        source: this._external.effectiveEnergySource(),
        quality: this._energyQuality,
        name: links.energy?.name,
        excluded: links.energy?.excluded,
        countedBy: links.energy?.countedBy,
        available:
          this.isMideaTelemetryFresh(powerCapability) &&
          value(powerCapability) !== null,
        value: this.isMideaTelemetryFresh(powerCapability)
          ? value(powerCapability)
          : null,
        total: this.isMideaTelemetryFresh(energyCapability)
          ? value(energyCapability)
          : null,
      },
      temperature: {
        source: links.temperature ? 'external' : 'internal',
        name: links.temperature?.name,
        available: links.temperature
          ? links.temperature.available
          : this.getAvailable() === true &&
            value('measure_temperature') !== null,
        value: value('measure_temperature'),
      },
      humidity: {
        source: links.humidity ? 'external' : 'internal',
        name: links.humidity?.name,
        available: links.humidity
          ? links.humidity.available
          : this.getAvailable() === true && value('measure_humidity') !== null,
        value: value('measure_humidity'),
      },
    };
  }

  public externalSensorOptions() {
    return this._external.externalSensorOptions();
  }

  public linkExternalEnergy(id: string) {
    return this._external.linkExternalEnergy(id);
  }

  public unlinkExternalEnergy() {
    return this._external.unlinkExternalEnergy();
  }

  public recoverExternalMeter(id: string) {
    return this._external.recoverExternalMeter(id);
  }

  public saveExternalClimate(temperature?: SensorRef, humidity?: SensorRef) {
    return this._external.saveExternalClimate(temperature, humidity);
  }

  private _registerCore() {
    for (const id of [
      'onoff',
      'target_temperature',
      'thermostat_mode',
      'thermostat_boost',
      'thermostat_fan_speed',
      'thermostat_fan_speed_percentage',
      'thermostat_swing_mode',
      'thermostat_eco',
      'thermostat_freeze_protection',
    ]) {
      this._registerListener(id, this._coreListeners);
    }
  }

  public probeMideaEnergy() {
    return this._diagnostics.probeEnergy();
  }

  public refreshMideaFeatures() {
    return this._serial(async () => {
      this._assertConnectionReady();
      this._featureManager.reset();
      await this._loadCapabilities();
      this._registerCore();
      await this._refreshStateUnlocked(false, true);
    });
  }

  public sendMideaFollowMeTemperature(value: number) {
    return this._serial(async () => {
      this._assertConnectionReady();
      if (!this.hasCapability('thermostat_follow_me'))
        throw new Error('Follow Me unavailable');
      await sendFollowMeTemperature(
        this._device,
        this._capabilities,
        value,
        this.getSettings(),
      );
    });
  }

  public getLocalFilterMaintenance(
    interval = this.getSettings().midea_filter_interval,
  ) {
    this._filterTracker.load(this.getStoreValue(FILTER_STORE));
    return this._filterTracker.view(interval);
  }

  private async _publishLocalFilter(
    interval = this.getSettings().midea_filter_interval,
  ) {
    const view = this.getLocalFilterMaintenance(interval);
    const readings: [string, string | boolean | number][] = [
      [
        'midea_filter_status',
        filterStatusText(view.status, this.homey.i18n.getLanguage()),
      ],
    ];
    if (view.initialized) {
      readings.push(
        ['alarm_filter_local', view.due],
        ['measure_filter_hours', view.usedHours],
        ['measure_filter_remaining_hours', view.remainingHours],
        ['measure_filter_life', view.percent],
        ['midea_filter_last_cleaned', view.cleanedAt],
      );
    }
    for (const [id, value] of readings) {
      try {
        await this._publishExtended(id, value);
      } catch (error) {
        this.error('Local filter capability ' + id, error);
      }
    }
  }

  private async _sampleLocalFilter(state: DeviceState) {
    try {
      const settings = this.getSettings();
      this._filterTracker.load(this.getStoreValue(FILTER_STORE));
      const power = state.toStateSnapshot().powerOn;
      this._filterTracker.observe(power, Date.now(), settings.polling_interval);
      const checkpoint = this._filterTracker.checkpoint(power !== true);
      if (checkpoint) {
        await this.setStoreValue(FILTER_STORE, checkpoint);
        this._filterTracker.markSaved(checkpoint);
      }
      await this._publishLocalFilter(settings.midea_filter_interval);
    } catch (error) {
      this.error('Local filter tracking failed', error);
    }
  }

  public confirmLocalFilterCleaning() {
    return this._serial(async () => {
      const record = cleanFilterRecord(Date.now());
      await this.setStoreValue(FILTER_STORE, record);
      this._filterTracker.replace(record);
      await this._publishLocalFilter();
      try {
        await this.homey.flow
          .getDeviceTriggerCard('midea_filter_cleaned')
          .trigger(
            this,
            {cleaned_at: new Date(record.cleanedAt).toISOString()},
            {},
          );
      } catch (error) {
        this.error('Filter cleaned Flow failed', error);
      }
    });
  }

  public setLocalFilterInterval(value: unknown) {
    const interval = assertFilterInterval(value);
    return this._serial(async () => {
      await this.setSettings({midea_filter_interval: interval});
      await this._publishLocalFilter(interval);
    });
  }

  public refreshLocalFilter() {
    return this._serial(() => this._publishLocalFilter());
  }

  public resetMideaFilter() {
    return this._serial(async () => {
      this._assertConnectionReady();
      if (!this.hasCapability('alarm_filter'))
        throw new Error('Filter status is not available');
      const [id, value] = await resetFilter(
        this._device,
        this._capabilities,
        this.getSettings(),
      );
      await this._publishExtended(id, value);
    });
  }

  public recoverAddress(candidate?: MDevice): Promise<boolean> {
    if (!this._addressRecovery) {
      this._addressRecovery = this._recoverAddress(candidate).finally(() => {
        this._addressRecovery = undefined;
      });
    }
    return this._addressRecovery;
  }

  private async _recoverAddress(candidate?: MDevice): Promise<boolean> {
    return recoverDeviceAddress(
      this,
      candidate,
      () => MDriver.listDevices(),
      (found, token, key) =>
        found.authenticate(new LANSecurityContext(token, key)),
    );
  }

  /**
   * onInit is called when the device is initialized.
   */
  async onInit(connectedDevice?: MDevice) {
    this.log('Midea AC [' + this.getName() + '] initializing ...');
    this._diagnostics.stop('device-reinitializing');
    this._diagnostics.ready = false;
    this._failureCount = 0;
    this._telemetryReadAt.clear();
    this._external.start();
    this._outdoorEnergy.breakContinuity();
    this._energyEpoch++;
    this._autoEnergy.reset();
    this._lastAutoSample = undefined;
    this._comparisonTracker.reset();
    this._filterTracker.breakContinuity();
    this._reportedSwingMode = undefined;
    this._stopPolling();
    if (!connectedDevice) this._device?.close();

    try {
      // Compressor diagnostics are not mains measurements.
      for (const id of ['measure_current', 'measure_voltage']) {
        if (this.hasCapability(id)) await this.removeCapability(id);
      }
      // Never retain an old live power value before a new confirmed sample.
      await this._invalidateOutdoorEnergy();
      for (const capability of ['measure_temperature', 'measure_humidity']) {
        if (
          this._external.overrides(capability) &&
          this.hasCapability(capability)
        )
          await this.setCapabilityValue(capability, null);
      }
      if (connectedDevice) {
        this._device = connectedDevice;
      } else {
        const deviceContext: MDeviceContext = new MDeviceContext();
        deviceContext.id = this.getData().id;
        deviceContext.macAddress = this.getData().macAddress;
        deviceContext.udpId = this.getData().udpId;
        deviceContext.host = this.getStore().host;
        deviceContext.port = this.getStore().port;
        this._device = new MDevice(deviceContext);

        // RETRIEVE TOKEN AND KEY FROM USERNAME PASSWORD IF NOT ADDED DURING PAIRING
        if (!this.getStore().token || !this.getStore().key) {
          let cloudSecurityContext: CloudSecurityContext =
            new CloudSecurityContext(
              this.getStore().username,
              this.getStore().password,
              this.getStore().cloudProvider === 'msmarthome'
                ? CONNECTION_TYPE.MSMARTHOME
                : CONNECTION_TYPE.NETHOMEPLUS,
            );
          let lanSecurityContext: LANSecurityContext =
            await MDriver.retrieveTokenAndKeyFromCloud(
              this._device,
              cloudSecurityContext,
            );
          await this.setStoreValue('token', lanSecurityContext.token);
          await this.setStoreValue('key', lanSecurityContext.key);
        }
        try {
          await this._device.authenticate(
            new LANSecurityContext(this.getStore().token, this.getStore().key),
          );
        } catch (error) {
          if (!(await this.recoverAddress())) throw error;
        }
      }

      this._featureManager.reset();
      this._featureManager.restore(
        this.getStoreValue('mideaFeatureDiagnostics'),
      );
      await this._loadCapabilities();

      this._registerCore();
      for (const id of EXTENDED_WRITABLE) this._registerExtended(id);
      // INITIALLY UPDATE STATE AND SET DEVICE TO AVAILABLE
      await this._refreshState(true);
      await this.setAvailable();

      // INITIALIZE POLLING
      const settings = this.getSettings();
      this._maximumFailureCount = Number(
        settings.max_number_of_errors_before_device_unavailable ?? 5,
      );
      this._initializePolling(settings.polling_interval);

      this._diagnostics.ready = true;
      this.log('Midea AC [' + this.getName() + '] initialized successfully');
    } catch (err) {
      this.error(
        'Cannot initialize device[' +
          this.getName() +
          ']: ' +
          (err instanceof Error ? err.message : JSON.stringify(err)),
      );
      if (err instanceof Error && err.stack) this.error(err.stack);
      await this._markConnectionUnavailable(
        'Cannot initialize device[' +
          this.getName() +
          ']: ' +
          (err instanceof Error ? err.message : JSON.stringify(err)),
      );
      if (connectedDevice) throw err;
    }
  }

  private async _loadCapabilities() {
    const saved = this.getStoreValue('mideaCapabilities') as
      | CapabilitySnapshot
      | undefined;
    if (saved) {
      try {
        this._capabilities = DeviceCapabilities.fromSnapshot(saved);
      } catch (error) {
        this.log('Ignoring an invalid capability snapshot');
      }
    }
    try {
      const current = await new GetCapabilitiesCommand(this._device).execute();
      this._capabilities = this._capabilities
        ? this._capabilities.merge(current)
        : current;
      await this.setStoreValue(
        'mideaCapabilities',
        this._capabilities.toSnapshot(),
      );
    } catch (error) {
      this.log('Capability query failed; keeping previously reported support');
    }
    await this._configureCapabilities();
  }

  private async _configureCapabilities() {
    this._pendingCapabilityConfiguration = false;
    if (!this._capabilities) return;
    for (const id of supportedHomeyCapabilities(this._capabilities)) {
      if (!this.hasCapability(id)) {
        try {
          await this.addCapability(id);
          this._capabilityWarnings.delete('add:' + id);
        } catch (error) {
          this._pendingCapabilityConfiguration = true;
          this._warnCapabilityOnce('add', id, error);
        }
      }
    }
    // Never remove existing capabilities, which may be referenced by Flows.
    const options = capabilityOptions(
      this._capabilities,
      this.getStoreValue('mideaCapabilitiesPolicy') !== 'reported',
    );
    for (const [id, value] of Object.entries(options)) {
      await this._applyCapabilityOptions(id, value);
    }
  }

  private _setStateValue(id: string, value: any) {
    if (this._external.overrides(id)) return;
    if (!this.hasCapability(id)) return;
    const values = this._readCapabilityOptions(id).values;
    if (
      Array.isArray(values) &&
      !values.some((option: {id: string}) => option.id === value)
    )
      return;
    try {
      this.setCapabilityValue(id, value)
        .then(() => {
          this._capabilityWarnings.delete('value:' + id);
          return this._observeComparison(id, value);
        })
        .catch(error => this._warnCapabilityOnce('value', id, error));
    } catch (error) {
      this._warnCapabilityOnce('value', id, error);
    }
  }

  private _stopPolling() {
    if (this._intervalId !== undefined)
      this.homey.clearInterval(this._intervalId);
    this._intervalId = undefined;
  }

  private _assertConnectionReady() {
    if (!this._diagnostics.ready)
      throw new Error('Air conditioner unavailable. Use Repair to reconnect.');
  }

  private async _markConnectionUnavailable(message: string) {
    this._diagnostics.ready = false;
    this._diagnostics.stop('connection-unavailable');
    this._stopPolling();
    try {
      this._device?.close();
    } catch (error) {
      this.log('Cannot close unavailable air conditioner', String(error));
    }
    await this.setUnavailable(message + '. Use Repair to reconnect.');
  }

  private _initializePolling(pollingInterval: number) {
    this._stopPolling();
    this._intervalId = this.homey.setInterval(
      async () => {
        if (this._pollTickBusy || !this._diagnostics.ready) return;
        this._pollTickBusy = true;
        try {
          await this._refreshState();
        } catch (err) {
          this.error(
            'Error during polling: ' +
              (err instanceof Error ? err.message : JSON.stringify(err)),
          );
          await this._markConnectionUnavailable(
            'Connection unavailable: ' + this.getName(),
          );
        } finally {
          this._pollTickBusy = false;
        }
      },
      Math.max(15, pollingInterval || 15) * 1000,
    );
  }

  /**
   * _refreshState is called when the device state has to be updated.
   */
  private async _refreshState(initializing = false) {
    if (!initializing && this._updatingState) return;
    return this._serial(() => this._refreshStateUnlocked(initializing));
  }

  private async _refreshStateUnlocked(
    initializing = false,
    includeOptional = true,
  ) {
    if (!initializing && !this._diagnostics.ready) return;
    if (this._updatingState) {
      this.log('Skipping state refresh because another update is in progress');
      return;
    }

    this._updatingState = true;
    try {
      // EXECUTE THE GETSTATECOMMAND TO RETREIVE THE STATE AND REFRESH HOMEY'S DEVICE STATE
      let state: DeviceState;
      try {
        state = await this._readMideaStateUnlocked();
      } catch (error) {
        this._filterTracker.breakContinuity();
        // One address discovery per consecutive failure series is sufficient.
        // Do not repeatedly scan the LAN for an absent appliance.
        if (
          initializing ||
          this._failureCount > 0 ||
          !(await this.recoverAddress())
        )
          throw error;
        state = await this._readMideaStateUnlocked();
      }
      if (!initializing && this._pendingCapabilityConfiguration)
        await this._configureCapabilities();
      this._registerCore();
      for (const id of EXTENDED_WRITABLE) this._registerExtended(id);
      this._updateState(state);
      await this._sampleLocalFilter(state);
      if (includeOptional) await this._pollExtended(state, initializing);
      // A successful read resets the consecutive failure count.
      this._failureCount = 0;
    } catch (err) {
      this._filterTracker.breakContinuity();
      this._autoEnergy.invalidate('native');
      this._autoEnergy.invalidate('outdoor');
      if (this._external.effectiveEnergySource() !== 'external')
        await this._invalidateOutdoorEnergy();
      if (initializing) throw err;
      this._failureCount++;
      this.error(
        'Error during polling of device [' +
          this.getName() +
          ']; failure count = ' +
          this._failureCount +
          ' : ' +
          (err instanceof Error ? err.message : JSON.stringify(err)),
      );
      if (this._failureCount < this._maximumFailureCount) {
        this.log('Retrying');
      } else {
        await this._markConnectionUnavailable(
          'Connection unavailable after ' +
            this._failureCount +
            ' failed reads',
        );
      }
    } finally {
      this._updatingState = false;
    }
  }

  /**
   * _updateState is called when the device state has been retreived ia the local API and the Homey's device state needs to be updated.
   * @param {DeviceState} state The new state
   */
  private _updateState(state: DeviceState) {
    const reported = state.toStateSnapshot();
    if (['verbose', 'debug', 'silly'].includes(this.getSettings().debug_level))
      this.log('state = ' + JSON.stringify(reported));
    this._reportedSwingMode =
      typeof reported.swingMode === 'number' ? reported.swingMode : undefined;
    publishReportedState(
      state,
      this._capabilities,
      this._reportedSwingMode,
      this._telemetryReadAt,
      (id, value) => this._setStateValue(id, value),
      (id, options) => this._applyCapabilityOptions(id, options),
      (...args) => this.log(...args),
    );
  }

  /**
   * onAdded is called when the user adds the device, called just after pairing.
   */
  async onAdded() {
    this.log('Midea AC [' + this.getName() + '] has been added');
  }

  /**
   * onSettings is called when the user updates the device's settings.
   * @param {object} event the onSettings event data
   * @param {object} event.oldSettings The old settings object
   * @param {object} event.newSettings The new settings object
   * @param {string[]} event.changedKeys An array of keys changed since the previous version
   * @returns {Promise<string|void>} return a custom message that will be displayed
   */
  async onSettings({
    oldSettings,
    newSettings,
    changedKeys,
  }: {
    oldSettings: {[key: string]: boolean | string | number | undefined | null};
    newSettings: {[key: string]: boolean | string | number | undefined | null};
    changedKeys: string[];
  }): Promise<string | void> {
    if (
      newSettings.midea_discovery_enabled === true &&
      changedKeys.some(key =>
        [
          'midea_discovery_enabled',
          'midea_discovery_group',
          'midea_discovery_raw',
        ].includes(key),
      )
    ) {
      const group = Number(newSettings.midea_discovery_group ?? '6');
      if (!Number.isInteger(group) || group < 0 || group > 15)
        throw new Error('Invalid telemetry discovery group');
      if (
        !this._diagnostics.ready ||
        this._diagnostics.pending ||
        this._diagnostics.session ||
        this._diagnostics.busy ||
        newSettings.midea_validation_enabled === true
      )
        throw new Error(
          'Device not ready or diagnostic session already running',
        );
      // Do not block the settings dialog on an experimental LAN timeout.
      void this._diagnostics.discover(
        group,
        newSettings.midea_discovery_raw === true,
      );
    }
    if (changedKeys.includes('midea_filter_interval'))
      assertFilterInterval(newSettings.midea_filter_interval);
    if (
      changedKeys.includes('midea_energy_source') ||
      changedKeys.includes('midea_energy_format')
    ) {
      if (changedKeys.includes('midea_energy_source')) {
        const link = this._external.meterLink();
        if (
          link ||
          energySource(newSettings.midea_energy_source) === 'external'
        )
          throw new Error(
            'Manage the external meter through Repair → External sensors',
          );
      }
      await this._serial(() => this._resetEnergyForLink());
    }
    if (changedKeys.includes('midea_experimental_group5')) {
      this._featureManager.reset();
      for (const id of [
        'measure_fan_speed_outdoor',
        'measure_compressor_runtime',
        'measure_compressor_total_hours',
        'measure_outdoor_fan_target_speed',
        'midea_defrost_phase',
      ])
        this._telemetryReadAt.delete(id);
      if (newSettings.midea_experimental_group5 !== true) {
        for (const id of [
          'measure_compressor_runtime',
          'measure_compressor_total_hours',
          'measure_outdoor_fan_target_speed',
          'midea_defrost_phase',
        ])
          if (this.hasCapability(id)) await this.removeCapability(id);
      }
    }
    if (changedKeys.includes('midea_validation_enabled')) {
      if (newSettings.midea_validation_enabled === true)
        this._diagnostics.start();
      else this._diagnostics.stop('user-disabled');
    }
    if (changedKeys.includes('polling_interval')) {
      this._filterTracker.breakContinuity();
      this._outdoorEnergy.breakContinuity();
      this._featureManager.reset();
      if (this._diagnostics.ready)
        this._initializePolling(+newSettings.polling_interval);
    }
    if (changedKeys.includes('debug_level')) {
      _LOGGER.level = newSettings.debug_level.toString();
    }
    if (
      changedKeys.includes('max_number_of_errors_before_device_unavailable')
    ) {
      this._maximumFailureCount =
        +newSettings.max_number_of_errors_before_device_unavailable;
    }
  }

  /**
   * onRenamed is called when the user updates the device's name.
   * This method can be used this to synchronise the name to the device.
   * @param {string} name The new name
   */
  async onRenamed(name: string) {
    this.log('Midea AC [' + this.getName() + '] was renamed to "' + name + '"');
  }

  /**
   * onDeleted is called when the user deleted the device.
   */
  async onDeleted() {
    this._diagnostics.stop('device-deleted');
    this._diagnostics.ready = false;
    this._external.stop();
    this._stopPolling();
    try {
      await this.unlinkExternalEnergy();
    } catch (error) {
      // The app-level recovery journal remains accessible after device deletion.
      this.error(
        'External meter needs recovery through another AC repair screen',
        error,
      );
    }
    this._energyEpoch++;
    this._device?.close();
    this.log('Midea AC [' + this.getName() + '] has been deleted');
  }

  async onCapability(capability: string, value: any, opts: any) {
    return this._serial(() =>
      this._onCapabilityUnlocked(capability, value, opts),
    );
  }

  private async _onCapabilityUnlocked(
    capability: string,
    value: any,
    opts: any,
  ) {
    this._assertConnectionReady();
    this.log(
      "Device::onCapability(capability='" + capability + "', value='",
      value,
      "')",
    );
    try {
      this._updatingState = true;
      if (capability === 'onoff' || capability === 'thermostat_mode')
        this._filterTracker.breakContinuity();
      if (EXTENDED_WRITABLE.includes(capability)) {
        if (!this.hasCapability(capability))
          throw new Error('Capability not available');
        const [id, actual] = await writeExtended(
          this._device,
          this._capabilities,
          this._featureSettings(),
          capability,
          value,
        );
        if (
          id === 'thermostat_vertical_angle' ||
          id === 'thermostat_horizontal_angle'
        ) {
          // A fixed-angle command can also change the hardware swing mode.
          this._updateState(await this._readMideaStateUnlocked());
        }
        await this._publishExtended(id, actual);
        return;
      }
      let state: DeviceState = await this._readMideaStateUnlocked();

      if (this._capabilities) {
        assertSupported(
          this._capabilities,
          capability,
          value,
          state.operationalMode,
        );
      }
      applyClimateControl(
        state,
        capability,
        value,
        this._capabilities,
        this.hasCapability(capability),
        message => this.log(message),
      );

      state = await new SetStateCommand(this._device, state).execute();
      if (capability === 'onoff') {
        // A widget calls the driver directly, so it must wait for the real
        // device readback and Homey state publication, not just SET acceptance.
        state = await this._readMideaStateUnlocked();
        const actual = state.toStateSnapshot().powerOn;
        if (typeof actual !== 'boolean' || actual !== value)
          throw new Error('Power state not confirmed by hardware');
      }
      this._updateState(state);
      if (capability === 'onoff' && this.hasCapability('onoff'))
        await this.setCapabilityValue('onoff', value);
      if (
        capability === 'thermostat_fan_speed_percentage' &&
        fanPercentageFromSpeed(state.toStateSnapshot().fanSpeed) !==
          fanPercentageFromSlider(value)
      )
        throw new Error('Fan percentage not confirmed by hardware');
    } catch (err) {
      this.error(err);
      this._updatingState = false;
      try {
        await this._refreshStateUnlocked(false, false);
      } catch (refreshError) {
        this.error(refreshError);
      } // No automatic write replay
      throw new Error(
        'Error during adjustment of settings from device [' +
          this.getName() +
          ']',
      );
    } finally {
      this._updatingState = false;
    }
  }
}

module.exports = MideaDevice;
