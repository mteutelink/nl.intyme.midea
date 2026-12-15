import type Homey from 'homey';
import {energySource} from '../energy-estimate';
import {ownerApi} from './homey-owner-api';
import {
  ExternalSensors,
  MeterJournal,
  MeterLink,
  SensorRef,
  ClimateLinks,
  METER_JOURNAL,
  CLIMATE_STORE,
  EXTERNAL_POLL_SECONDS,
  canMeasureEnergy,
  supportsSensor,
  readSensorValue,
  serializeMeterTransaction,
} from './external-sensors';

type SensorHost = {
  serial<T>(operation: () => Promise<T>): Promise<T>;
  resetEnergy(): Promise<void>;
  invalidateEnergy(): Promise<void>;
  discardCounter(): Promise<void>;
  publishEnergy(
    watts: number,
    at: number,
    meterId: string,
    hasCounter: boolean,
    kwh?: number,
  ): Promise<void>;
  publishClimate(capability: string, value: number, at: number): Promise<void>;
  clearFreshness(capability: string): void;
  clearWarning(stage: string, capability: string): void;
  warnOnce(stage: string, capability: string, error: unknown): void;
};

/** Per indoor unit; only the meter journal and write lock are shared. */
export class ExternalSensorController {
  private interval?: ReturnType<typeof setInterval>;
  private pollBusy = false;
  private deleted = false;
  private climate: ClimateLinks = {};
  private energyBlocked = false;
  private excluded?: boolean;
  private climateStatus: Partial<
    Record<
      keyof ClimateLinks,
      {
        name?: string;
        available: boolean;
      }
    >
  > = {};
  private readonly api: ExternalSensors;

  constructor(
    private readonly device: Homey.Device,
    private readonly host: SensorHost,
    api = new ExternalSensors(ownerApi(device.homey.api)),
  ) {
    this.api = api;
  }

  public overrides(capability: string): boolean {
    return (
      (capability === 'measure_temperature' && !!this.climate.temperature) ||
      (capability === 'measure_humidity' && !!this.climate.humidity)
    );
  }

  public start() {
    this.deleted = false;
    this.excluded = undefined;
    this.climateStatus = {};
    this.climate = (this.device.getStoreValue(CLIMATE_STORE) ||
      {}) as ClimateLinks;
    this.startPolling();
  }

  public stop() {
    this.deleted = true;
    if (this.interval) this.device.homey.clearInterval(this.interval);
    this.interval = undefined;
  }

  private owner(): string {
    return String(this.device.getData().id);
  }

  private journal(): MeterJournal {
    return (this.device.homey.settings.get(METER_JOURNAL) ||
      {}) as MeterJournal;
  }

  private writeRecord(link: MeterLink) {
    const journal = this.journal();
    journal[link.id] = link;
    this.device.homey.settings.set(METER_JOURNAL, journal);
  }

  private removeRecord(id: string) {
    const journal = this.journal();
    delete journal[id];
    this.device.homey.settings.set(METER_JOURNAL, journal);
  }

  public meterLink(): MeterLink | undefined {
    return Object.values(this.journal()).find(
      link => link.owner === this.owner(),
    );
  }

  public sourceStatus() {
    const link = this.meterLink();

    const climate = (kind: keyof ClimateLinks) =>
      this.climate[kind]
        ? this.climateStatus[kind] || {available: false}
        : null;

    return {
      energy: link ? {name: link.name, excluded: this.excluded} : null,
      temperature: climate('temperature'),
      humidity: climate('humidity'),
    };
  }

  public async externalSensorOptions() {
    const devices = await this.api.list();
    const journal = this.journal();
    const owner = this.owner();
    const owners = new Set(
      this.device.driver
        .getDevices()
        .map(device => String(device.getData().id)),
    );

    const climate = (base: string) =>
      devices.flatMap(device =>
        (device.capabilities || [])
          .filter(cap => supportsSensor(device, cap, base))
          .map(cap => ({
            id: device.id,
            name: device.name,
            capability: cap,
            available: device.available === true,
          })),
      );

    return {
      meters: devices
        .filter(
          device =>
            canMeasureEnergy(device) &&
            (!journal[device.id] || journal[device.id].owner === owner),
        )
        .map(device => ({
          id: device.id,
          name: device.name,
          available: device.available === true,
        })),
      temperature: climate('measure_temperature'),
      humidity: climate('measure_humidity'),
      link: this.meterLink() || null,
      climate: this.device.getStoreValue(CLIMATE_STORE) || {},
      orphaned: Object.values(journal).filter(link => !owners.has(link.owner)),
    };
  }

  public linkExternalEnergy(id: string, hide: boolean) {
    return this.host.serial(() =>
      serializeMeterTransaction(async () => {
        if (this.deleted) throw new Error('Air conditioner was deleted');
        if (this.meterLink())
          throw new Error('Unlink the existing meter first');
        if (this.journal()[id])
          throw new Error('Meter is already linked to another air conditioner');
        const meter = await this.api.get(id);
        if (!canMeasureEnergy(meter) || meter.available !== true)
          throw new Error(
            'Select an available dedicated power meter, not a whole-home meter',
          );
        const priorExcluded = meter.settings?.energy_exclude;
        if (typeof priorExcluded !== 'boolean')
          throw new Error('Cannot read the Energy exclusion setting');
        if (hide && typeof meter.hidden !== 'boolean')
          throw new Error(
            'This Homey does not expose reversible device visibility; turn off Hide',
          );
        const previousSource = energySource(
          this.device.getSettings().midea_energy_source,
        );
        const link: MeterLink = {
          id,
          owner: this.owner(),
          name: meter.name,
          phase: 'pending',
          priorExcluded,
          priorHidden: meter.hidden,
          hide,
          previousSource,
        };
        this.energyBlocked = true;
        // Save original settings before changing another device.
        this.writeRecord(link);
        try {
          await this.host.resetEnergy();
          await this.device.setSettings({midea_energy_source: 'external'});
          if (!priorExcluded) await this.api.setExcluded(id, true);
          if (hide && meter.hidden === false)
            await this.api.setHidden(id, true);
          const verified = await this.api.get(id);
          if (
            verified.settings?.energy_exclude !== true ||
            (hide && verified.hidden !== true)
          )
            throw new Error('Energy exclusion or visibility not confirmed');
          this.writeRecord({...link, phase: 'active'});
          this.excluded = true;
        } catch (error) {
          try {
            await this.restoreMeterLink(link, true);
          } catch (restoreError) {
            this.device.error('External meter recovery required', restoreError);
            throw new Error(
              'Link failed; original settings recorded. Retry unlink: ' +
                String(error),
            );
          }
          throw error;
        } finally {
          this.energyBlocked = false;
        }
      }),
    );
  }

  private async restoreMeterLink(link: MeterLink, rollback = false) {
    this.writeRecord({...link, phase: 'restoring'});
    await this.host.resetEnergy();
    // Stop mirroring BEFORE restoring the physical meter to Energy.
    await this.device.setSettings({midea_energy_source: 'disabled'});
    await this.api.restore(link);
    if ((rollback || link.priorExcluded) && link.previousSource !== 'external')
      await this.device.setSettings({
        midea_energy_source: energySource(link.previousSource),
      });
    // If the physical meter is included again, keep AC energy disabled to avoid
    // immediately double counting its native power. Users can opt back into auto.
    this.removeRecord(link.id);
    this.excluded = undefined;
  }

  public unlinkExternalEnergy() {
    return this.host.serial(() =>
      serializeMeterTransaction(async () => {
        const link = this.meterLink();
        if (!link) return;
        this.energyBlocked = true;
        try {
          await this.restoreMeterLink(link);
        } finally {
          this.energyBlocked = false;
        }
      }),
    );
  }

  /** Recovery remains possible if the original air conditioner was deleted. */
  public recoverExternalMeter(id: string) {
    return serializeMeterTransaction(async () => {
      const link = this.journal()[id];
      if (!link) return;
      if (
        this.device.driver
          .getDevices()
          .some(device => String(device.getData().id) === link.owner)
      )
        throw new Error('Use External sensors on the linked air conditioner');
      this.writeRecord({...link, phase: 'restoring'});
      await this.api.restore(link);
      this.removeRecord(id);
    });
  }

  public saveExternalClimate(temperature?: SensorRef, humidity?: SensorRef) {
    return this.host.serial(async () => {
      const links: ClimateLinks = {};
      for (const [kind, ref, base] of [
        ['temperature', temperature, 'measure_temperature'],
        ['humidity', humidity, 'measure_humidity'],
      ] as const) {
        if (!ref) continue;
        if (
          typeof ref.id !== 'string' ||
          typeof ref.capability !== 'string' ||
          !supportsSensor(await this.api.get(ref.id), ref.capability, base)
        )
          throw new Error('Invalid external climate sensor');
        links[kind] = {id: ref.id, capability: ref.capability};
      }
      const previous = this.climate;
      await this.device.setStoreValue(CLIMATE_STORE, links);
      this.climate = links;
      this.climateStatus = {};
      for (const [kind, capability] of [
        ['temperature', 'measure_temperature'],
        ['humidity', 'measure_humidity'],
      ] as const) {
        if (
          (links[kind] || previous[kind]) &&
          this.device.hasCapability(capability)
        )
          await this.device.setCapabilityValue(capability, null);
      }
    });
  }

  private startPolling() {
    if (this.interval) this.device.homey.clearInterval(this.interval);
    this.interval = this.device.homey.setInterval(() => {
      if (this.pollBusy || this.deleted) return;
      this.pollBusy = true;
      void this.host
        .serial(() => this.poll())
        .catch(error =>
          this.device.log('External sensor poll failed', String(error)),
        )
        .finally(() => {
          this.pollBusy = false;
        });
    }, EXTERNAL_POLL_SECONDS * 1000);
  }

  private async poll() {
    if (this.deleted) return;
    const link = this.meterLink();
    const source = energySource(this.device.getSettings().midea_energy_source);
    const now = Date.now();
    const cache = new Map<string, ReturnType<ExternalSensors['get']>>();

    const get = (id: string) => {
      if (!cache.has(id)) cache.set(id, this.api.get(id));
      return cache.get(id)!;
    };

    if (source === 'external' || link) {
      try {
        if (
          source !== 'external' ||
          this.energyBlocked ||
          link?.phase !== 'active'
        )
          throw new Error('External meter link is incomplete');
        const meter = await get(link.id);
        this.excluded = meter.settings?.energy_exclude === true;
        if (!canMeasureEnergy(meter) || !this.excluded) {
          await this.host.discardCounter();
          throw new Error('External meter is not excluded from Homey Energy');
        }
        const watts = readSensorValue(
          meter,
          'measure_power',
          now,
          300000,
          0,
          Infinity,
        );
        if (watts === undefined)
          throw new Error('External power unavailable or stale');
        const kwh = readSensorValue(
          meter,
          'meter_power',
          now,
          Infinity,
          0,
          Infinity,
        );
        await this.host.publishEnergy(
          watts,
          now,
          link.id,
          meter.capabilities?.includes('meter_power') === true,
          kwh,
        );
        this.host.clearWarning('external-energy', 'measure_power');
      } catch (error) {
        if (this.excluded !== false) this.excluded = undefined;
        await this.host.invalidateEnergy();
        this.host.warnOnce('external-energy', 'measure_power', error);
      }
    }
    for (const [kind, capability, min, max] of [
      ['temperature', 'measure_temperature', -40, 85],
      ['humidity', 'measure_humidity', 0, 100],
    ] as const) {
      const ref = this.climate[kind];
      if (!ref) continue;
      try {
        const sensor = await get(ref.id);
        this.climateStatus[kind] = {name: sensor.name, available: false};
        if (!supportsSensor(sensor, ref.capability, capability))
          throw new Error('External climate capability removed');
        const value = readSensorValue(
          sensor,
          ref.capability,
          now,
          7200000,
          min,
          max,
        );
        if (value === undefined)
          throw new Error('External climate reading unavailable or stale');
        await this.host.publishClimate(capability, value, now);
        this.climateStatus[kind] = {name: sensor.name, available: true};
        this.host.clearWarning('external-climate', capability);
      } catch (error) {
        this.climateStatus[kind] = {
          ...this.climateStatus[kind],
          available: false,
        };
        this.host.clearFreshness(capability);
        if (this.device.hasCapability(capability))
          await this.device.setCapabilityValue(capability, null);
        this.host.warnOnce('external-climate', capability, error);
      }
    }
  }
}
