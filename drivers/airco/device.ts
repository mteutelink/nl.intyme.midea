import {publishReportedState} from './control/state-mapping';
import {TelemetryDiagnostics} from './telemetry/diagnostics';
import {
  ExternalSensors, MeterJournal, MeterLink, SensorRef, ClimateLinks,
  METER_JOURNAL, CLIMATE_STORE, EXTERNAL_POLL_SECONDS,
  canMeasureEnergy, supportsSensor, readSensorValue, serializeMeterTransaction,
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
  safeOutdoorFallback,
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
  private _energyStateAt = 0;
  private _energyStateOn?: boolean;
  private _pollTickBusy = false;
  private _externalSensorInterval?: ReturnType<typeof setInterval>;
  private _externalPollBusy = false;
  private _externalDeleted = false;
  private _externalClimate: ClimateLinks = {};
  private _externalEnergyBlocked = false;
  private readonly _externalSensors = new ExternalSensors(this.homey.api);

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

  private async _publishExtended(id: string, value: boolean | number | string, externalClimate = false) {
    if (!externalClimate && (
      (id === 'measure_temperature' && this._externalClimate.temperature) ||
      (id === 'measure_humidity' && this._externalClimate.humidity)
    )) return;
    if (!validReading(value)) return;
    if (swingingLouverCapabilities(this._reportedSwingMode).includes(id))
      value = '0';
    if (!this.hasCapability(id)) await this.addCapability(id);
    const options =
      id === 'measure_power'
        ? {
            approximated:
              energySource(this.getSettings().midea_energy_source) === 'outdoor' ||
              this._lastAutoSample?.source === 'outdoor',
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

  public readMideaState() {
    return new GetStateCommand(
      this._device,
      stateProfile(this.getSettings()),
    ).execute();
  }

  private async _pollExtended(state: DeviceState, initializing: boolean) {
    const settings = this._featureSettings();
    const source = this._meterLink() ? 'external' : energySource(settings.midea_energy_source);
    if (source === 'external') settings.midea_energy_source = 'external';
    const energyEpoch = this._energyEpoch;
    const reportedPower = state.toStateSnapshot().powerOn;
    const powerOn = reportedPower === true;
    this._energyStateAt = Date.now();
    this._energyStateOn = typeof reportedPower === 'boolean' ? reportedPower : undefined;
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
        this._featureManager.record(
          task.key,
          readings,
          Date.now(),
        );
        if (source === 'auto' && (task.key === 'energy' || task.key === 'telemetry.7')) {
          const kind = task.key === 'energy' ? 'native' : 'outdoor';
          const id = kind === 'native' ? 'measure_power' : 'measure_outdoor_unit_power';
          const watts = readings.find(([key]) => key === id)?.[1];
          this._autoEnergy.observe(kind, watts, Date.now(), powerOn);
        }
        for (const [id, value] of readings) {
          // In automatic mode one estimator owns both Homey energy capabilities.
          if (source === 'auto' && task.key === 'energy') continue;
          if ((id === 'measure_temperature' && this._externalClimate.temperature) ||
              (id === 'measure_humidity' && this._externalClimate.humidity)) continue;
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
          (source !== 'auto' && task.key === 'energy' &&
            !readings.some(([id]) => id === 'measure_power'))
        ) {
          await this._invalidateOutdoorEnergy();
        }
      } catch (error) {
        if (source === 'auto' && task.key === 'energy') this._autoEnergy.invalidate('native');
        if (source === 'auto' && task.key === 'telemetry.7') this._autoEnergy.invalidate('outdoor');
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
        await this._publishAutoEnergy(powerOn, energyEpoch);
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

  private async _publishAutoEnergy(powerOn: boolean, epoch: number) {
    const now = Date.now();
    const peers = this.driver.getDevices()
      .filter(device => device !== this)
      .map(device => {
        const peer = device as MideaDevice;
        return {
          powerOn: peer._energyStateOn,
          fresh: peer._energyStateAt > 0 && now - peer._energyStateAt <= 45000,
        };
      });
    const allowed = safeOutdoorFallback(powerOn, peers);
    const sample = this._autoEnergy.choose(now, allowed);
    if (!sample) {
      await this._invalidateOutdoorEnergy(
        !allowed && this._autoEnergy.choose(now, true)?.source === 'outdoor'
          ? 'ambiguous'
          : 'unavailable',
      );
      return;
    }
    if (this._lastAutoSample?.source !== sample.source) this._outdoorEnergy.breakContinuity();
    if (this._lastAutoSample?.source === sample.source && this._lastAutoSample.at === sample.at) return;
    this._lastAutoSample = sample;
    // Native W and outdoor W share a monotonic local kWh counter. Never splice
    // unrelated cumulative counters when automatically switching sources.
    try {
      await this._publishOutdoorEnergy(sample.watts, epoch, sample.at);
      await this._publishEnergyQuality(sample.source === 'native' ? 'native' : 'estimated');
    } catch (error) {
      await this._invalidateOutdoorEnergy();
      this.log('Cannot publish automatic energy sample', String(error));
    }
  }

  private async _publishEnergyQuality(quality: EnergyQuality) {
    try {
      await this._publishExtended(
        'midea_energy_quality',
        energyQualityText(quality, this.homey.i18n.getLanguage()),
      );
    } catch (error) {
      this.log('Cannot publish energy quality', String(error));
    }
  }

  private async _invalidateOutdoorEnergy(quality?: EnergyQuality) {
    this._outdoorEnergy.breakContinuity();
    this._lastAutoSample = undefined;
    this._telemetryReadAt.delete('measure_power');
    await this._publishEnergyQuality(
      quality ?? (energySource(this.getSettings().midea_energy_source) === 'disabled'
        ? 'disabled' : 'unavailable'),
    );
    if (
      this.hasCapability('measure_power') &&
      this.getCapabilityValue('measure_power') !== null
    ) {
      try {
        await this.setCapabilityValue('measure_power', null);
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
    meterKwh?: number,
  ) {
    if (epoch !== this._energyEpoch) return;
    this._outdoorEnergy.load(
      this.getStoreValue(ENERGY_STORE),
      this.hasCapability('meter_power')
        ? this.getCapabilityValue('meter_power')
        : undefined,
    );
    const total = this._outdoorEnergy.observe(
      watts,
      at,
      interval,
      meterKwh,
    );
    if (total === undefined) return;
    // Save before publishing so a restart never loses a published estimate.
    await this.setStoreValue(ENERGY_STORE, total);
    if (epoch !== this._energyEpoch) return;
    await this._publishExtended('measure_power', watts);
    this._telemetryReadAt.set('measure_power', Date.now());
    await this._publishExtended(
      'meter_power',
      Math.floor(total * 10000) / 10000,
    );
  }

  private _externalOwner(): string {
    return String(this.getData().id);
  }

  private _meterJournal(): MeterJournal {
    return (this.homey.settings.get(METER_JOURNAL) || {}) as MeterJournal;
  }

  private _writeMeterRecord(link: MeterLink) {
    const journal = this._meterJournal();
    journal[link.id] = link;
    this.homey.settings.set(METER_JOURNAL, journal);
  }

  private _removeMeterRecord(id: string) {
    const journal = this._meterJournal();
    delete journal[id];
    this.homey.settings.set(METER_JOURNAL, journal);
  }

  private _meterLink(): MeterLink | undefined {
    return Object.values(this._meterJournal()).find(link => link.owner === this._externalOwner());
  }

  private async _resetEnergyForLink() {
    this._energyEpoch++;
    this._autoEnergy.reset();
    this._lastAutoSample = undefined;
    this._featureManager.reset();
    await this._invalidateOutdoorEnergy();
    if (this.hasCapability('measure_power')) {
      const remaining = this.getCapabilityValue('measure_power');
      if (remaining !== null && remaining !== undefined && remaining !== 0)
        throw new Error('Cannot confirm AC live power was cleared; meter settings unchanged');
    }
    if (this.hasCapability('measure_cycle_energy'))
      await this.setCapabilityValue('measure_cycle_energy', null);
  }

  public async externalSensorOptions() {
    const devices = await this._externalSensors.list();
    const journal = this._meterJournal();
    const owner = this._externalOwner();
    const owners = new Set(this.driver.getDevices().map(device => String(device.getData().id)));
    const climate = (base: string) => devices.flatMap(device =>
      (device.capabilities || []).filter(cap => supportsSensor(device, cap, base)).map(cap => ({
        id: device.id, name: device.name, capability: cap, available: device.available === true,
      })),
    );
    return {
      meters: devices.filter(device => canMeasureEnergy(device) &&
        (!journal[device.id] || journal[device.id].owner === owner))
        .map(device => ({id: device.id, name: device.name, available: device.available === true})),
      temperature: climate('measure_temperature'),
      humidity: climate('measure_humidity'),
      link: this._meterLink() || null,
      climate: this.getStoreValue(CLIMATE_STORE) || {},
      orphaned: Object.values(journal).filter(link => !owners.has(link.owner)),
    };
  }

  public linkExternalEnergy(id: string, hide: boolean) {
    return this._serial(() => serializeMeterTransaction(async () => {
      if (this._externalDeleted) throw new Error('Air conditioner was deleted');
      if (this._meterLink()) throw new Error('Unlink the existing meter first');
      if (this._meterJournal()[id]) throw new Error('Meter is already linked to another air conditioner');
      const meter = await this._externalSensors.get(id);
      if (!canMeasureEnergy(meter) || meter.available !== true)
        throw new Error('Select an available dedicated power meter, not a whole-home meter');
      const priorExcluded = meter.settings?.energy_exclude;
      if (typeof priorExcluded !== 'boolean')
        throw new Error('Cannot read the Energy exclusion setting');
      if (hide && typeof meter.hidden !== 'boolean')
        throw new Error('This Homey does not expose reversible device visibility; turn off Hide');
      const previousSource = energySource(this.getSettings().midea_energy_source);
      const link: MeterLink = {
        id, owner: this._externalOwner(), name: meter.name, phase: 'pending',
        priorExcluded, priorHidden: meter.hidden, hide, previousSource,
      };
      this._externalEnergyBlocked = true;
      // Journal before writing another device so a crash cannot lose the restore information.
      this._writeMeterRecord(link);
      try {
        await this._resetEnergyForLink();
        await this.setSettings({midea_energy_source: 'external'});
        if (!priorExcluded) await this._externalSensors.setExcluded(id, true);
        if (hide && meter.hidden === false) await this._externalSensors.setHidden(id, true);
        const verified = await this._externalSensors.get(id);
        if (verified.settings?.energy_exclude !== true || (hide && verified.hidden !== true))
          throw new Error('Energy exclusion or visibility not confirmed');
        this._writeMeterRecord({...link, phase: 'active'});
      } catch (error) {
        try {
          await this._restoreMeterLink(link, true);
        } catch (restoreError) {
          this.error('External meter recovery required', restoreError);
          throw new Error('Link failed; original settings recorded. Retry unlink: ' + String(error));
        }
        throw error;
      } finally {
        this._externalEnergyBlocked = false;
      }
    }));
  }

  private async _restoreMeterLink(link: MeterLink, rollback = false) {
    this._writeMeterRecord({...link, phase: 'restoring'});
    await this._resetEnergyForLink();
    // Stop mirroring BEFORE restoring the physical meter to Energy.
    await this.setSettings({midea_energy_source: 'disabled'});
    await this._externalSensors.restore(link);
    if ((rollback || link.priorExcluded) && link.previousSource !== 'external')
      await this.setSettings({midea_energy_source: energySource(link.previousSource)});
    // If the physical meter is included again, keep AC energy disabled to avoid
    // immediately double counting its native power. Users can opt back into auto.
    this._removeMeterRecord(link.id);
  }

  public unlinkExternalEnergy() {
    return this._serial(() => serializeMeterTransaction(async () => {
      const link = this._meterLink();
      if (!link) return;
      this._externalEnergyBlocked = true;
      try {
        await this._restoreMeterLink(link);
      } finally {
        this._externalEnergyBlocked = false;
      }
    }));
  }

  /** Recovery remains possible if the original air conditioner was deleted. */
  public recoverExternalMeter(id: string) {
    return serializeMeterTransaction(async () => {
      const link = this._meterJournal()[id];
      if (!link) return;
      if (this.driver.getDevices().some(device => String(device.getData().id) === link.owner))
        throw new Error('Use External sensors on the linked air conditioner');
      this._writeMeterRecord({...link, phase: 'restoring'});
      await this._externalSensors.restore(link);
      this._removeMeterRecord(id);
    });
  }

  public saveExternalClimate(temperature?: SensorRef, humidity?: SensorRef) {
    return this._serial(async () => {
      const links: ClimateLinks = {};
      for (const [kind, ref, base] of [
        ['temperature', temperature, 'measure_temperature'],
        ['humidity', humidity, 'measure_humidity'],
      ] as const) {
        if (!ref) continue;
        if (typeof ref.id !== 'string' || typeof ref.capability !== 'string' ||
            !supportsSensor(await this._externalSensors.get(ref.id), ref.capability, base))
          throw new Error('Invalid external climate sensor');
        links[kind] = {id: ref.id, capability: ref.capability};
      }
      const previous = this._externalClimate;
      await this.setStoreValue(CLIMATE_STORE, links);
      this._externalClimate = links;
      for (const [kind, capability] of [
        ['temperature', 'measure_temperature'],
        ['humidity', 'measure_humidity'],
      ] as const) {
        if ((links[kind] || previous[kind]) && this.hasCapability(capability))
          await this.setCapabilityValue(capability, null);
      }
    });
  }

  private _startExternalSensorPolling() {
    if (this._externalSensorInterval) this.homey.clearInterval(this._externalSensorInterval);
    this._externalSensorInterval = this.homey.setInterval(() => {
      if (this._externalPollBusy || this._externalDeleted) return;
      this._externalPollBusy = true;
      void this._serial(() => this._pollExternalSensors())
        .catch(error => this.log('External sensor poll failed', String(error)))
        .finally(() => { this._externalPollBusy = false; });
    }, EXTERNAL_POLL_SECONDS * 1000);
  }

  private async _pollExternalSensors() {
    if (this._externalDeleted) return;
    const link = this._meterLink();
    const source = energySource(this.getSettings().midea_energy_source);
    const now = Date.now();
    const cache = new Map<string, ReturnType<ExternalSensors['get']>>();
    const get = (id: string) => {
      if (!cache.has(id)) cache.set(id, this._externalSensors.get(id));
      return cache.get(id)!;
    };
    if (source === 'external' || link) {
      try {
        if (source !== 'external' || this._externalEnergyBlocked || link?.phase !== 'active')
          throw new Error('External meter link is incomplete');
        const meter = await get(link.id);
        if (!canMeasureEnergy(meter) || meter.settings?.energy_exclude !== true)
          throw new Error('External meter is not excluded from Homey Energy');
        const watts = readSensorValue(meter, 'measure_power', now, 300000, 0, Infinity);
        if (watts === undefined) throw new Error('External power unavailable or stale');
        const kwh = readSensorValue(meter, 'meter_power', now, Infinity, 0, Infinity);
        this._lastAutoSample = undefined;
        await this._publishOutdoorEnergy(watts, this._energyEpoch, now, EXTERNAL_POLL_SECONDS, kwh);
        await this._publishEnergyQuality('external');
        this._capabilityWarnings.delete('external-energy:measure_power');
      } catch (error) {
        await this._invalidateOutdoorEnergy();
        this._warnCapabilityOnce('external-energy', 'measure_power', error);
      }
    }
    for (const [kind, capability, min, max] of [
      ['temperature', 'measure_temperature', -40, 85],
      ['humidity', 'measure_humidity', 0, 100],
    ] as const) {
      const ref = this._externalClimate[kind];
      if (!ref) continue;
      try {
        const sensor = await get(ref.id);
        if (!supportsSensor(sensor, ref.capability, capability))
          throw new Error('External climate capability removed');
        const value = readSensorValue(sensor, ref.capability, now, 7200000, min, max);
        if (value === undefined) throw new Error('External climate reading unavailable or stale');
        await this._publishExtended(capability, value, true);
        this._telemetryReadAt.set(capability, now);
        this._capabilityWarnings.delete('external-climate:' + capability);
      } catch (error) {
        this._telemetryReadAt.delete(capability);
        if (this.hasCapability(capability)) await this.setCapabilityValue(capability, null);
        this._warnCapabilityOnce('external-climate', capability, error);
      }
    }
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
      this._featureManager.reset();
      await this._loadCapabilities();
      this._registerCore();
      await this._refreshStateUnlocked(false, true);
    });
  }

  public sendMideaFollowMeTemperature(value: number) {
    return this._serial(async () => {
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
    this._externalDeleted = false;
    this._externalClimate = (this.getStoreValue(CLIMATE_STORE) || {}) as ClimateLinks;
    this._startExternalSensorPolling();
    this._outdoorEnergy.breakContinuity();
    this._energyEpoch++;
    this._autoEnergy.reset();
    this._lastAutoSample = undefined;
    this._energyStateAt = 0;
    this._energyStateOn = undefined;
    this._comparisonTracker.reset();
    this._filterTracker.breakContinuity();
    this._reportedSwingMode = undefined;
    if (this._intervalId) this.homey.clearInterval(this._intervalId);
    if (!connectedDevice) this._device?.close();

    try {
      // Compressor diagnostics are not mains measurements.
      for (const id of ['measure_current', 'measure_voltage']) {
        if (this.hasCapability(id)) await this.removeCapability(id);
      }
      // Never retain an old live power value before a new confirmed sample.
      await this._invalidateOutdoorEnergy();
      for (const [kind, capability] of [
        ['temperature', 'measure_temperature'], ['humidity', 'measure_humidity'],
      ] as const) {
        if (this._externalClimate[kind] && this.hasCapability(capability))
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
      this._maximumFailureCount =
        +settings.max_number_of_errors_before_device_unavailable;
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
      await this.setUnavailable(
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
    if (id === 'measure_temperature' && this._externalClimate.temperature) return;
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

  private _initializePolling(pollingInterval: number) {
    // CLEAR POLLING
    if (this._intervalId) this.homey.clearInterval(this._intervalId);

    // SET POLLER
    this._intervalId = this.homey.setInterval(async () => {
      if (this._pollTickBusy) return;
      this._pollTickBusy = true;
      try {
        await this._refreshState();
      } catch (err) {
        this.error(
          'Error during polling: ' +
            (err instanceof Error ? err.message : JSON.stringify(err)),
        );
        this.setUnavailable(
          'Device [' +
            this.getName() +
            '] is unavailable; failure count: ' +
            this._failureCount,
        );
      } finally {
        this._pollTickBusy = false;
      }
    }, Math.max(15, pollingInterval || 15) * 1000);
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
    if (this._updatingState) {
      this.log('Skipping state refresh because another update is in progress');
      return;
    }

    this._updatingState = true;
    try {
      // EXECUTE THE GETSTATECOMMAND TO RETREIVE THE STATE AND REFRESH HOMEY'S DEVICE STATE
      let state: DeviceState;
      try {
        state = await this.readMideaState();
      } catch (error) {
        this._filterTracker.breakContinuity();
        if (!(await this.recoverAddress())) throw error;
        state = await this.readMideaState();
      }
      if (!initializing && this._pendingCapabilityConfiguration)
        await this._configureCapabilities();
      this._registerCore();
      for (const id of EXTENDED_WRITABLE) this._registerExtended(id);
      this._updateState(state);
      await this._sampleLocalFilter(state);
      if (includeOptional) await this._pollExtended(state, initializing);
      if (this._failureCount >= this._maximumFailureCount)
        await this.setAvailable();

      // AT THS STAGE REFRESHING HAS BEEN SUCCESFUL, WHICH RESETS THE FAILURE COUNT
      this._failureCount = 0;
    } catch (err) {
      this._filterTracker.breakContinuity();
      this._energyStateAt = 0;
      this._autoEnergy.invalidate('native');
      this._autoEnergy.invalidate('outdoor');
      if (!this._meterLink() && energySource(this.getSettings().midea_energy_source) !== 'external')
        await this._invalidateOutdoorEnergy();
      if (initializing) throw err;
      // Keep polling so the device can become available again after a network outage.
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
        throw new Error(
          'Device [' +
            this.getName() +
            '] is failing multiple times; failure count: ' +
            this._failureCount,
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
    this.log('state = ' + JSON.stringify(state.toStateSnapshot()) + ')');
    const reported = state.toStateSnapshot();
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
    if (changedKeys.includes('midea_energy_source') || changedKeys.includes('midea_energy_format')) {
      if (changedKeys.includes('midea_energy_source')) {
        const link = this._meterLink();
        if (link || energySource(newSettings.midea_energy_source) === 'external')
          throw new Error('Manage the external meter through Repair → External sensors');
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
      this.onInit();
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
    this._externalDeleted = true;
    if (this._externalSensorInterval) this.homey.clearInterval(this._externalSensorInterval);
    this.homey.clearInterval(this._intervalId);
    try {
      await this.unlinkExternalEnergy();
    } catch (error) {
      // The app-level recovery journal remains accessible after device deletion.
      this.error('External meter needs recovery through another AC repair screen', error);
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
          this._updateState(await this.readMideaState());
        }
        await this._publishExtended(id, actual);
        return;
      }
      let state: DeviceState = await this.readMideaState();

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
        state = await this.readMideaState();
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
