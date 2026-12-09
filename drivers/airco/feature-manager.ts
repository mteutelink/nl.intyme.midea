import {Device, DeviceCapabilities} from 'midea-msmarthome-ac-euosk105';
import {extendedTasks, Task, Reading} from './extended';

export type DiscoveryResult = {
  status: 'confirmed' | 'unknown';
  failures: number;
  nextAt: number;
  capabilities: string[];
};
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
  public record(key: string, readings: Reading[] | null, now = Date.now()) {
    const previous = this.results[key];
    if (readings && readings.length) {
      this.results[key] = {
        status: 'confirmed',
        failures: 0,
        nextAt: now + 30000,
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
