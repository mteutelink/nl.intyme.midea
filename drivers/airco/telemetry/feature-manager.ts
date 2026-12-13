import {Device, DeviceCapabilities} from 'midea-msmarthome-ac-euosk105';
import {extendedTasks, Task, Reading} from '../extended';

export type DiscoveryResult = {
  status: 'confirmed' | 'unknown';
  failures: number;
  nextAt: number;
  capabilities: string[];
};
// Dynamic confirmed groups get priority, but unknown probes retain a bounded
// round-robin budget. All requests remain serialized by the device.
const FAST_KEYS = new Set([
  'telemetry.1',
  'telemetry.2',
  'telemetry.3',
  'telemetry.5',
  'telemetry.7',
  'sensors',
  'energy',
]);

export class FeatureManager {
  private cursor = 0;
  private results: Record<string, DiscoveryResult> = {};
  private nextPollAt = 0;
  private nextRefreshAt = 0;

  public reset() {
    this.cursor = 0;
    // Retain positive evidence across rescans; never turn a timeout into unsupported.
    for (const result of Object.values(this.results)) {
      result.failures = 0;
      result.nextAt = 0;
    }
    this.nextPollAt = 0;
    this.nextRefreshAt = 0;
  }

  public restore(snapshot: unknown) {
    if (!snapshot || typeof snapshot !== 'object') return;
    for (const [key, value] of Object.entries(snapshot)) {
      if (
        value &&
        value.status === 'confirmed' &&
        Array.isArray(value.capabilities) &&
        value.capabilities.every((id: unknown) => typeof id === 'string')
      )
        this.results[key] = {
          status: 'confirmed',
          failures: 0,
          nextAt: 0,
          capabilities: value.capabilities,
        };
    }
  }

  public shouldRefresh(now = Date.now()): boolean {
    if (!this.nextRefreshAt) {
      this.nextRefreshAt = now + 6 * 3600000;
      return false;
    }
    if (now < this.nextRefreshAt) return false;
    this.nextRefreshAt = now + 6 * 3600000;
    return true;
  }

  public next(
    device: Device,
    caps: DeviceCapabilities | null,
    settings: Record<string, unknown>,
    now = Date.now(),
  ): Task | undefined {
    if (now < this.nextPollAt) return undefined;
    // The automatic path only sends reads; individual opt-ins remain usable when disabled.
    const tasks = extendedTasks(device, caps, {
      ...settings,
      midea_auto_telemetry: settings.midea_auto_telemetry !== false,
      midea_auto_energy: settings.midea_energy_source === 'auto' || settings.midea_energy_source === undefined,
      midea_confirmed_readings: Object.values(this.results).flatMap(
        result => result.capabilities,
      ),
    });
    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[this.cursor++ % tasks.length];
      if ((this.results[task.key]?.nextAt ?? 0) > now) continue;
      this.nextPollAt = now + 30000;
      return task;
    }
    return undefined;
  }

  public nextBatch(
    device: Device,
    caps: DeviceCapabilities | null,
    settings: Record<string, unknown>,
    now = Date.now(),
  ): Task[] {
    const tasks = extendedTasks(device, caps, {
      ...settings,
      midea_auto_telemetry: settings.midea_auto_telemetry !== false,
      midea_auto_energy: settings.midea_energy_source === 'auto' || settings.midea_energy_source === undefined,
      midea_confirmed_readings: Object.values(this.results).flatMap(
        result => result.capabilities,
      ),
    });
    const automatic = settings.midea_energy_source === 'auto';
    const fast = tasks.filter(
      task =>
        (FAST_KEYS.has(task.key) && this.results[task.key]?.status === 'confirmed') ||
        (automatic && (task.key === 'telemetry.7' || task.key === 'energy')),
    );
    const due = fast.filter(
      task => (this.results[task.key]?.nextAt ?? 0) <= now,
    );
    // Energy samples get priority, but retain serialized reads and backoff.
    if (settings.midea_energy_source === 'outdoor' || settings.midea_energy_source === 'auto')
      due.sort(
        (a, b) =>
          Number(b.key === 'telemetry.7') - Number(a.key === 'telemetry.7'),
      );
    const background = tasks.filter(task => !fast.includes(task));
    // At most one background probe every 30 seconds; prioritize ongoing
    // measurements without starving unknown or infrequently changing features.
    if (now >= this.nextPollAt) {
      for (let i = 0; i < background.length; i++) {
        const task = background[this.cursor++ % background.length];
        if ((this.results[task.key]?.nextAt ?? 0) > now) continue;
        due.push(task);
        this.nextPollAt = now + 30000;
        break;
      }
    }
    return due;
  }

  public record(
    key: string,
    readings: Reading[] | null,
    now = Date.now(),
    fastOutdoor = false,
  ) {
    const previous = this.results[key];
    if (readings && readings.length) {
      this.results[key] = {
        status: 'confirmed',
        failures: 0,
        nextAt:
          now +
          ((key === 'telemetry.7' || key === 'energy') && fastOutdoor
            ? 4000
            : FAST_KEYS.has(key)
              ? 14000
              : key === 'telemetry.0'
                ? 300000
                : 60000),
        capabilities: [
          ...new Set([
            ...(previous?.capabilities ?? []),
            ...readings.map(([id]) => id),
          ]),
        ],
      };
    } else {
      const failures = (previous?.failures ?? 0) + 1;
      this.results[key] = {
        status: previous?.status ?? 'unknown',
        failures,
        nextAt: now + Math.min(6 * 3600000, 60000 * 2 ** Math.min(failures, 8)),
        capabilities: previous?.capabilities ?? [],
      };
    }
  }

  public snapshot() {
    return JSON.parse(JSON.stringify(this.results)) as Record<
      string,
      DiscoveryResult
    >;
  }
}
