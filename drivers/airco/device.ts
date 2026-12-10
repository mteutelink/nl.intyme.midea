import {ENERGY_STORE, OutdoorEnergyTracker, energySource} from './energy-estimate';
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
  temperatureOptions,
  swingingLouverCapabilities,
  fanModeFromSpeed,
  fanPercentageFromSpeed,
  fanSpeedFromPercentage,
  fanSliderFromPercentage,
  fanPercentageFromSlider,
} from './capabilities';
import Homey from 'homey';
import {
  Driver as MDriver,
  Device as MDevice,
  DeviceContext as MDeviceContext,
  GetStateCommand,
  discoverTelemetry,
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
import {
  FAN_SPEED,
  OPERATIONAL_MODE,
  SWING_MODE,
} from 'midea-msmarthome-ac-euosk105/dist/DeviceState';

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
    const at=this._telemetryReadAt.get('measure_temperature.outside');
    return at!==undefined && Date.now()-at<=Math.max(45000,Number(this.getSettings().polling_interval)*3000 || 45000);
  }
  private static readonly DYNAMIC_TELEMETRY = new Set([
    'measure_compressor_frequency', 'measure_compressor_target_frequency',
    'measure_voltage', 'measure_current', 'measure_outdoor_unit_power',
    'measure_fan_speed_indoor', 'measure_fan_speed_outdoor', 'measure_fan_target_speed',
    'measure_coil_temperature_indoor', 'measure_coil_temperature_outdoor',
    'measure_discharge_temperature', 'measure_power', 'alarm_defrost',
    'measure_compressor_runtime','measure_compressor_total_hours','measure_outdoor_fan_target_speed','midea_defrost_phase',
  ]);

  /** Widget freshness is based on successful samples, including unchanged values.
   * Keep native capabilities and existing Flows intact. */
  public isMideaTelemetryFresh(id: string, now = Date.now()): boolean {
    if (!MideaDevice.DYNAMIC_TELEMETRY.has(id)) return true;
    const sampled = this._telemetryReadAt.get(id);
    const interval = Number(this.getSettings().polling_interval);
    const ttl = Math.max(45000, Number.isFinite(interval) ? interval * 3000 : 45000);
    return sampled !== undefined && now - sampled <= ttl;
  }
  private _coreListeners = new Set<string>();
  private _comparisonTracker = new ComparisonTracker();
  private _capabilityWarnings = new Set<string>();
  private _pendingCapabilityConfiguration = false;
  private _reportedSwingMode?: SWING_MODE;
  private _filterTracker = new FilterTracker();
  private _outdoorEnergy = new OutdoorEnergyTracker();
  private _energyEpoch = 0;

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

  private _discoveryReady = false;
  private _discoveryPending = false;

  private async _runTelemetryDiscovery(group: number, raw: boolean): Promise<void> {
    if (!this._discoveryReady || this._discoveryPending || this._validationSession || this._validationBusy) {
      this.log('[Telemetry Discovery] Device not ready or discovery already running');
      return;
    }
    this._discoveryPending = true;
    try {
      await this._serial(async () => {
        if (!this._discoveryReady) return;
        this.log('[Telemetry Discovery] ' + this.getName() + ' group ' + group);
        const results = await discoverTelemetry(this._device, [group]);
        for (const result of results) {
          this.log('[Telemetry Discovery] ' + this.getName() + ' ' + JSON.stringify({
            at: result.at,
            group: result.group,
            status: result.status,
            mode: this.getCapabilityValue('thermostat_mode'),
            powerOn: this.getCapabilityValue('onoff'),
            frames: result.frames.map(({payloadHex, ...frame}) =>
              raw ? {...frame, payloadHex} : frame),
          }));
        }
      });
    } catch {
      this.log('[Telemetry Discovery] Request failed');
    } finally {
      this._discoveryPending = false;
    }
  }

  private _validationTimer?: ReturnType<typeof setTimeout>;
  private _validationSession?: { started: number; samples: number; cancelled: boolean };
  private _validationBusy = false;

  private _stopTelemetryValidation(reason: string) {
    if (this._validationTimer) clearTimeout(this._validationTimer);
    this._validationTimer = undefined;
    const session = this._validationSession;
    if (!session) return;
    session.cancelled = true;
    this._validationSession = undefined;
    this.log('[Telemetry Validation] ' + this.getName() + ' ' + JSON.stringify({
      event: 'end', session: session.started, reason, samples: session.samples,
    }));
  }

  private _startTelemetryValidation() {
    if (!this._discoveryReady || this._discoveryPending || this._validationBusy || this._validationSession)
      throw new Error('Device not ready or diagnostic session already running');
    const session = {started: Date.now(), samples: 0, cancelled: false};
    this._validationSession = session;
    const deadline = session.started + 15 * 60 * 1000;
    const groups = [0,1,2,3,4,5,6,7,12];
    const ids = [
      'onoff','thermostat_mode','target_temperature','measure_temperature',
      'measure_temperature.outside','measure_humidity','measure_power','meter_power',
      'measure_cycle_energy','measure_voltage','measure_current','measure_outdoor_unit_power',
      'measure_compressor_frequency','measure_fan_speed_indoor','measure_fan_speed_outdoor',
      'measure_coil_temperature_indoor','measure_coil_temperature_outdoor',
      'measure_discharge_temperature','measure_operating_hours','measure_cycle_hours',
      'measure_powered_hours','alarm_defrost',
    ];
    const snapshot = () => Object.fromEntries(ids.filter(id => this.hasCapability(id))
      .map(id => [id, this.getCapabilityValue(id)]));
    this.log('[Telemetry Validation] ' + this.getName() + ' ' + JSON.stringify({
      event:'start', session:session.started, groups, intervalSeconds:30, durationMinutes:15,
    }));
    const active = () => this._validationSession === session && !session.cancelled && this._discoveryReady;
    const tick = async () => {
      if (!active()) return;
      if (Date.now() >= deadline || session.samples >= 30) {
        this._stopTelemetryValidation('completed'); return;
      }
      this._validationBusy = true;
      const started = Date.now();
      try {
        const sample = ++session.samples;
        const before = snapshot();
        const results = [];
        // Release the device operation queue between groups so controls/polling can interleave.
        for (const group of groups) {
          if (!active() || Date.now() >= deadline) break;
          const result = await this._serial(async () => {
            if (!active() || Date.now() >= deadline) return undefined;
            return (await discoverTelemetry(this._device, [group], true))[0];
          });
          if (!result || !active()) break;
          results.push(result);
          if (result.status === 'error') break;
        }
        if (!active()) return;
        this.log('[Telemetry Validation] ' + this.getName() + ' ' + JSON.stringify({
          event:'sample', session:session.started, sample, at:new Date(started).toISOString(),
          elapsedMs:Date.now()-started, before, after:snapshot(), results,
        }));
        if (results.some(result => result.status === 'error')) {
          this._stopTelemetryValidation('transport-error'); return;
        }
      } catch {
        if (active()) this._stopTelemetryValidation('validation-error');
      } finally {
        this._validationBusy = false;
        if (active()) {
          if (Date.now() >= deadline || session.samples >= 30)
            this._stopTelemetryValidation('completed');
          else this._validationTimer = setTimeout(() => { void tick(); },
            Math.min(Math.max(0, 30000 - (Date.now()-started)), Math.max(0, deadline-Date.now())));
        }
      }
    };
    void tick();
  }

  private _registerExtended(id: string) {
    if (EXTENDED_WRITABLE.includes(id))
      this._registerListener(id, this._extendedListeners);
  }

  private async _publishExtended(id: string, value: boolean | number | string) {
    if (!validReading(value)) return;
    if (swingingLouverCapabilities(this._reportedSwingMode).includes(id))
      value = '0';
    if (!this.hasCapability(id)) await this.addCapability(id);
    const options = extendedOptions(id, this._capabilities);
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
    const source = energySource(settings.midea_energy_source);
    const energyEpoch = this._energyEpoch;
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
    if (source === 'outdoor' && this.hasCapability('measure_power') && !this.isMideaTelemetryFresh('measure_power')) await this._invalidateOutdoorEnergy();
    if (!tasks.length) return;
    for (const task of tasks) {
      try {
        const readings = await task.read();
        if (energyEpoch !== this._energyEpoch) break;
        this._featureManager.record(task.key, readings);
        for (const [id, value] of readings) {
          await this._publishExtended(id, value);
          this._telemetryReadAt.set(id, Date.now());
          if (source === 'outdoor' && task.key === 'telemetry.7' && id === 'measure_outdoor_unit_power' && typeof value === 'number') {
            await this._publishOutdoorEnergy(value, energyEpoch);
          }
        }
        if (source === 'outdoor' && task.key === 'telemetry.7' && !readings.some(([id]) => id === 'measure_outdoor_unit_power')) {
          await this._invalidateOutdoorEnergy();
        }
      } catch (error) {
        if (source === 'outdoor') await this._invalidateOutdoorEnergy();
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

  private async _invalidateOutdoorEnergy() {
    this._outdoorEnergy.breakContinuity();
    this._telemetryReadAt.delete('measure_power');
    if (this.hasCapability('measure_power')) {
      try { await this.setCapabilityValue('measure_power', null); }
      catch (error) { this.log('Cannot clear unavailable energy reading', String(error)); }
    }
  }

  private async _publishOutdoorEnergy(watts: number, epoch: number) {
    if (epoch !== this._energyEpoch) return;
    this._outdoorEnergy.load(this.getStoreValue(ENERGY_STORE),
      this.hasCapability('meter_power') ? this.getCapabilityValue('meter_power') : undefined);
    const total = this._outdoorEnergy.observe(watts, Date.now(), this.getSettings().polling_interval);
    if (total === undefined) return;
    // Save before publishing so a restart never loses a published estimate.
    await this.setStoreValue(ENERGY_STORE,total);
    if (epoch !== this._energyEpoch) return;
    await this._publishExtended('measure_power',watts);
    this._telemetryReadAt.set('measure_power',Date.now());
    await this._publishExtended('meter_power',Math.floor(total*10000)/10000);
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
    const {id} = this.getData();
    const {host, port, token, key} = this.getStore();
    if (!token || !key) return false;
    const found =
      candidate ??
      (await MDriver.listDevices()).find(
        device => device.deviceContext.id === id,
      );
    if (!found || found.deviceContext.id !== id) return false;
    const next = found.deviceContext;
    if (!candidate && next.host === host && next.port === port) return false;

    const previous = this._device;
    let adopted = false;
    try {
      await found.authenticate(new LANSecurityContext(token, key));
      const stored = this.getStore();
      if (
        this._device !== previous ||
        stored.host !== host ||
        stored.port !== port ||
        stored.token !== token ||
        stored.key !== key
      )
        return false;
      if (next.host !== host) await this.setStoreValue('host', next.host);
      if (next.port !== port) await this.setStoreValue('port', next.port);
      previous?.close();
      this._device = found;
      adopted = true;
      return true;
    } finally {
      if (!adopted) found.close();
    }
  }

  /**
   * onInit is called when the device is initialized.
   */
  async onInit(connectedDevice?: MDevice) {
    this.log('Midea AC [' + this.getName() + '] initializing ...');
    this._stopTelemetryValidation('device-reinitializing');
    this._discoveryReady = false;
    this._failureCount = 0;
    this._telemetryReadAt.clear();
    this._outdoorEnergy.breakContinuity();
    this._energyEpoch++;
    this._comparisonTracker.reset();
    this._filterTracker.breakContinuity();
    this._reportedSwingMode = undefined;
    if (this._intervalId) this.homey.clearInterval(this._intervalId);
    if (!connectedDevice) this._device?.close();

    try {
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

      this._discoveryReady = true;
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
      }
    }, pollingInterval * 1000);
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
      if (energySource(this.getSettings().midea_energy_source) === 'outdoor') await this._invalidateOutdoorEnergy();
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
    this._setStateValue('onoff', state.powerOn);
    if (state.powerOn) {
      switch (state.operationalMode) {
        case OPERATIONAL_MODE.AUTO:
          this._setStateValue('thermostat_mode', 'auto');
          break;
        case OPERATIONAL_MODE.COOL:
          this._setStateValue('thermostat_mode', 'cool');
          break;
        case OPERATIONAL_MODE.HEAT:
          this._setStateValue('thermostat_mode', 'heat');
          break;
        case OPERATIONAL_MODE.DRY:
          this._setStateValue('thermostat_mode', 'dry');
          break;
        case OPERATIONAL_MODE.FAN:
          this._setStateValue('thermostat_mode', 'fan');
          break;
      }
    } else {
      this._setStateValue('thermostat_mode', 'off');
    }
    this._setStateValue('thermostat_boost', state.turboMode);

    if (this._capabilities) {
      const options = temperatureOptions(
        this._capabilities,
        state.operationalMode,
      );
      if (Object.keys(options).length) {
        void this._applyCapabilityOptions('target_temperature', options);
      }
    }
    this._setStateValue('target_temperature', state.targetTemperature);
    if (
      state.operationalMode == OPERATIONAL_MODE.FAN &&
      reported.indoorTemperature !== undefined
    ) {
      this._setStateValue('target_temperature', state.indoorTemperature);
    }
    if (reported.indoorTemperature !== undefined)
      this._setStateValue('measure_temperature', state.indoorTemperature);

    if (
      reported.outdoorTemperature !== undefined &&
      state.outdoorTemperature < 60
    ) {
      this._telemetryReadAt.set('measure_temperature.outside',Date.now());
      this._setStateValue(
        'measure_temperature.outside',
        state.outdoorTemperature,
      );
    } else {
      this._telemetryReadAt.delete('measure_temperature.outside');
      this.log(
        'Ignoring invalid outdoor temperature:',
        state.outdoorTemperature,
      );
    }

    const fanMode = fanModeFromSpeed(reported.fanSpeed);
    if (fanMode !== undefined)
      this._setStateValue('thermostat_fan_speed', fanMode);
    const fanPercentage = fanPercentageFromSpeed(reported.fanSpeed);
    if (fanPercentage !== undefined)
      this._setStateValue(
        'thermostat_fan_speed_percentage',
        fanSliderFromPercentage(fanPercentage),
      );
    switch (state.swingMode) {
      case SWING_MODE.OFF:
        this._setStateValue('thermostat_swing_mode', 'off');
        break;
      case SWING_MODE.BOTH:
        this._setStateValue('thermostat_swing_mode', 'both');
        break;
      case SWING_MODE.VERTICAL:
        this._setStateValue('thermostat_swing_mode', 'vertical');
        break;
      case SWING_MODE.HORIZONTAL:
        this._setStateValue('thermostat_swing_mode', 'horizontal');
        break;
    }
    // Clear only the axes confirmed to be swinging, without sending a SET.
    for (const id of swingingLouverCapabilities(this._reportedSwingMode)) {
      this._setStateValue(id, '0');
    }
    this._setStateValue('thermostat_eco', state.ecoMode);
    if (reported.freezeProtectionMode !== undefined)
      this._setStateValue(
        'thermostat_freeze_protection',
        state.freezeProtectionMode,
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
      changedKeys.some(key => ['midea_discovery_enabled', 'midea_discovery_group', 'midea_discovery_raw'].includes(key))
    ) {
      const group = Number(newSettings.midea_discovery_group ?? '6');
      if (!Number.isInteger(group) || group < 0 || group > 15)
        throw new Error('Invalid telemetry discovery group');
      if (!this._discoveryReady || this._discoveryPending || this._validationSession || this._validationBusy || newSettings.midea_validation_enabled === true)
        throw new Error('Device not ready or diagnostic session already running');
      // Do not block the settings dialog on an experimental LAN timeout.
      void this._runTelemetryDiscovery(group, newSettings.midea_discovery_raw === true);
    }
    if (changedKeys.includes('midea_filter_interval'))
      assertFilterInterval(newSettings.midea_filter_interval);
    if (changedKeys.includes('midea_energy_source')) {
      this._energyEpoch++;
      await this._invalidateOutdoorEnergy();
      this._featureManager.reset();
      if (this.hasCapability('measure_cycle_energy'))
        await this.setCapabilityValue('measure_cycle_energy',null);
    }
    if (changedKeys.includes('midea_experimental_group5')) {
      this._featureManager.reset();
      for (const id of ['measure_fan_speed_outdoor','measure_compressor_runtime','measure_compressor_total_hours','measure_outdoor_fan_target_speed','midea_defrost_phase'])
        this._telemetryReadAt.delete(id);
      if (newSettings.midea_experimental_group5 !== true) {
        for (const id of ['measure_compressor_runtime','measure_compressor_total_hours','measure_outdoor_fan_target_speed','midea_defrost_phase'])
          if (this.hasCapability(id)) await this.removeCapability(id);
      }
    }
    if (changedKeys.includes('midea_validation_enabled')) {
      if (newSettings.midea_validation_enabled === true) this._startTelemetryValidation();
      else this._stopTelemetryValidation('user-disabled');
    }
    if (changedKeys.includes('polling_interval')) {
      this._filterTracker.breakContinuity();
      this._outdoorEnergy.breakContinuity();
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
    this._stopTelemetryValidation('device-deleted');
    this._discoveryReady = false;
    this.homey.clearInterval(this._intervalId);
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
              this.log(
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
          if (!this.hasCapability(capability))
            throw new Error('Capability not available');
          state.fanSpeed = fanSpeedFromPercentage(
            this._capabilities,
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
              this.log(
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
              this.log(
                "Value '" +
                  value +
                  "' for capability 'thermostat_swing_mode' does not exist",
              );
              break;
          }
          break;
        }
        default:
          this.log("Capability '" + capability + "' does not exist");
          break;
      }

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
