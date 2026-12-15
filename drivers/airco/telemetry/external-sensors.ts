/** Local Homey Web API device adapter. No external service or npm dependency. */
export const METER_JOURNAL = 'mideaExternalMeterJournalV1';
export const CLIMATE_STORE = 'mideaExternalClimateV1';
export const EXTERNAL_POLL_SECONDS = 15;

type HomeyDevice = {
  id: string;
  name: string;
  driverId?: string;
  ownerUri?: string;
  data?: {id?: unknown};
  class?: string;
  virtualClass?: string;
  zone?: string;
  available?: boolean;
  hidden?: boolean;
  settings?: Record<string, unknown>;
  energy?: {cumulative?: unknown};
  capabilities?: string[];
  capabilitiesObj?: Record<
    string,
    {value?: unknown; lastUpdated?: string | number}
  >;
};

export type SensorRef = {id: string; capability: string};
export type ClimateLinks = {temperature?: SensorRef; humidity?: SensorRef};
export type MeterLink = {
  id: string;
  owner: string;
  name: string;
  phase: 'pending' | 'active' | 'restoring';
  priorExcluded: boolean;
  readOnly?: true;
  priorAcExcluded?: boolean;
  priorHidden?: boolean;
  hide: boolean;
  previousSource: string;
};
export type MeterJournal = Record<string, MeterLink>;

/** Only legacy properties that the app could actually have changed need restoring. */
export function needsMeterRestore(link: MeterLink): boolean {
  return (
    !link.readOnly &&
    (!link.priorExcluded || (link.hide && link.priorHidden === false))
  );
}

type LocalApi = {
  get(uri: string): Promise<any>;
  put(uri: string, body: unknown): Promise<any>;
};

let transactionTail: Promise<void> = Promise.resolve();

export function serializeMeterTransaction<T>(
  work: () => Promise<T>,
): Promise<T> {
  const operation = transactionTail.then(work, work);
  transactionTail = operation.then(
    (): void => undefined,
    (): void => undefined,
  );
  return operation;
}

const validId = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);

function isMideaAirco(device: HomeyDevice, owner: string): boolean {
  return (
    validId(device?.id) &&
    (device.driverId === 'homey:app:nl.intyme.midea:airco' ||
      (device.ownerUri === 'homey:app:nl.intyme.midea' &&
        device.driverId === 'airco')) &&
    device.data?.id != null &&
    String(device.data.id) === owner
  );
}

export function isExternalDevice(device: HomeyDevice): boolean {
  return (
    validId(device?.id) &&
    ![device.driverId, device.ownerUri].some(
      value => typeof value === 'string' && value.includes('nl.intyme.midea'),
    )
  );
}

export function canMeasureEnergy(device: HomeyDevice): boolean {
  return (
    isExternalDevice(device) &&
    device.capabilities?.includes('measure_power') === true &&
    device.settings?.energy_cumulative_include !== true &&
    !['solarpanel', 'battery', 'car', 'evcharger'].includes(
      device.virtualClass || device.class || '',
    ) &&
    !(
      device.energy?.cumulative === true &&
      device.settings?.energy_cumulative_include !== false
    )
  );
}

export function supportsSensor(
  device: HomeyDevice,
  capability: string,
  base: string,
): boolean {
  return (
    isExternalDevice(device) &&
    (capability === base || capability.startsWith(base + '.')) &&
    device.capabilities?.includes(capability) === true
  );
}

export function readSensorValue(
  device: HomeyDevice,
  capability: string,
  now: number,
  maxAgeMs: number,
  min: number,
  max: number,
): number | undefined {
  if (device.available !== true) return undefined;
  const entry = device.capabilitiesObj?.[capability];
  const value = entry?.value;
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < min ||
    value > max
  )
    return undefined;
  if (Number.isFinite(maxAgeMs)) {
    const timestamp =
      typeof entry?.lastUpdated === 'number'
        ? entry.lastUpdated
        : Date.parse(entry?.lastUpdated || '');
    if (
      !Number.isFinite(timestamp) ||
      timestamp > now + 5000 ||
      now - timestamp > maxAgeMs
    )
      return undefined;
  }
  return value;
}

export class ExternalSensors {
  private ownDeviceId?: string;

  constructor(private readonly api: LocalApi) {}

  private path(id: string): string {
    if (!validId(id)) throw new Error('Invalid Homey device ID');
    return '/manager/devices/device/' + encodeURIComponent(id);
  }

  private async allDevices(): Promise<HomeyDevice[]> {
    const devices = await this.api.get('/manager/devices/device');
    if (!devices || typeof devices !== 'object')
      throw new Error('Homey device list unavailable');
    return Object.values(devices as Record<string, HomeyDevice>);
  }

  async list(): Promise<HomeyDevice[]> {
    return (await this.allDevices()).filter(isExternalDevice);
  }

  /** Homey-generated Energy settings may not be exposed in SDK getSettings. */
  async ownEnergyExcluded(owner: string): Promise<boolean> {
    let device: HomeyDevice;
    if (this.ownDeviceId) {
      device = (await this.api.get(this.path(this.ownDeviceId))) as HomeyDevice;
      if (!isMideaAirco(device, owner) || device.id !== this.ownDeviceId) {
        this.ownDeviceId = undefined;
        throw new Error('Homey AC device identity changed');
      }
    } else {
      const matches = (await this.allDevices()).filter(candidate =>
        isMideaAirco(candidate, owner),
      );
      if (matches.length !== 1)
        throw new Error('Cannot identify this AC in the Homey device list');
      device = matches[0];
      this.ownDeviceId = device.id;
    }
    const excluded = device.settings?.energy_exclude;
    if (typeof excluded !== 'boolean')
      throw new Error('Homey does not expose this AC Energy exclusion setting');
    return excluded;
  }

  async get(id: string): Promise<HomeyDevice> {
    const device = (await this.api.get(this.path(id))) as HomeyDevice;
    if (!device || device.id !== id || !isExternalDevice(device))
      throw new Error(
        'External sensor unavailable or belongs to the Midea app',
      );
    return device;
  }

  async setExcluded(id: string, value: boolean): Promise<void> {
    await this.api.put(this.path(id) + '/settings', {
      settings: {energy_exclude: value},
    });
    const device = await this.get(id);
    if (device.settings?.energy_exclude !== value)
      throw new Error(
        'Homey did not confirm Energy exclusion; no mirrored energy will be published',
      );
  }

  async setHidden(id: string, value: boolean): Promise<void> {
    await this.api.put(this.path(id), {device: {hidden: value}});
    if ((await this.get(id)).hidden !== value)
      throw new Error('Homey did not confirm device visibility');
  }

  /** Restore only properties changed by our link. Each write is verified. */
  async restore(link: MeterLink): Promise<void> {
    if (!needsMeterRestore(link)) return;
    const restoreExcluded = !link.priorExcluded;
    const restoreHidden = link.hide && link.priorHidden === false;
    const device = await this.get(link.id);
    if (restoreHidden && device.hidden === true)
      await this.setHidden(link.id, false);
    if (restoreExcluded && device.settings?.energy_exclude === true)
      await this.setExcluded(link.id, false);
    const restored = await this.get(link.id);
    if (
      (restoreExcluded && restored.settings?.energy_exclude !== false) ||
      (restoreHidden && restored.hidden !== false)
    )
      throw new Error(
        'Meter restoration not confirmed; retry unlink in External sensors',
      );
  }
}
