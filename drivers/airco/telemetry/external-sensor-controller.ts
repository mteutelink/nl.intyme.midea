import type Homey from 'homey';
import {energySource} from '../energy-estimate';
import {readings, Reading} from './external-sensors';

type SensorHost = {
  serial<T>(operation: () => Promise<T>): Promise<T>;
  suppressStandardEnergy(): Promise<void>;
  publishEnergy(id: string, value: number, at: number): Promise<void>;
  publishClimate(id: string, value: number, at: number): Promise<void>;
  clear(id: string): Promise<void>;
  unavailable(): Promise<void>;
};

export class ExternalSensorController {
  private interval?: ReturnType<typeof setInterval>;
  private expires = new Map<Reading, number>();
  constructor(
    private readonly device: Homey.Device,
    private readonly host: SensorHost,
  ) {}
  public effectiveEnergySource() {
    return energySource(this.device.getSettings().midea_energy_source);
  }
  public overrides(id: string) {
    if (id === 'measure_temperature') return this.expires.has('temperature');
    if (id === 'measure_humidity') return this.expires.has('humidity');
    return (
      ['measure_power', 'meter_power', 'measure_cycle_energy'].includes(id) &&
      this.effectiveEnergySource() === 'external'
    );
  }
  public sourceStatus() {
    const climate = (key: Reading) =>
      this.expires.has(key) ? {name: 'Flow', available: true} : null;
    return {
      temperature: climate('temperature'),
      humidity: climate('humidity'),
      energy:
        this.effectiveEnergySource() === 'external'
          ? {name: 'Flow'}
          : null,
    };
  }
  public async start() {
    this.stop();
    // Discard old room sensor references. Preserve the external source choice
    // and legacy recovery journal without accessing the physical meter.
    const key = 'mideaExternalClimateV1';
    if (this.device.getStoreValue(key)) await this.device.unsetStoreValue(key);
    for (const id of ['measure_temperature', 'measure_humidity'])
      await this.host.clear(id);
    this.interval = this.device.homey.setInterval(() => {
      if (this.expires.size)
        this.host
          .serial(() => this.expire())
          .catch(error => this.device.error(error));
    }, 15000);
  }
  public stop() {
    if (this.interval) this.device.homey.clearInterval(this.interval);
    this.interval = undefined;
    this.expires.clear();
  }
  public resetMeter() {
    this.expires.delete('power');
    this.expires.delete('energy');
  }
  public async expire(now = Date.now()) {
    for (const [kind, until] of this.expires) {
      if (now < until) continue;
      await this.host.clear(readings[kind][0]);
      if (kind === 'power') await this.host.unavailable();
      this.expires.delete(kind);
    }
  }
  public async receive(kind: Reading, value: number) {
    const [id, min, max] = readings[kind];
    if (!Number.isFinite(value) || value < min || value > max)
      throw new Error('Invalid ' + kind);
    return this.host.serial(async () => {
      const now = Date.now();
      if (kind === 'power' || kind === 'energy') {
        if (this.effectiveEnergySource() !== 'external')
          throw new Error(
            this.device.homey.i18n.getLanguage() === 'nl'
              ? 'Kies eerst Externe meter (Flow) als energiebron.'
              : 'Select External meter (Flow) first.',
          );
        await this.host.suppressStandardEnergy();
        await this.host.publishEnergy(id, value, now);
      } else await this.host.publishClimate(id, value, now);
      this.expires.set(kind, now + 300000);
      return true;
    });
  }
}
