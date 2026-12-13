// Estimated outdoor-unit energy, not a calibrated whole-appliance meter.
export const ENERGY_STORE = 'mideaOutdoorEnergyV1';
export type EnergySource = 'auto' | 'native' | 'outdoor' | 'disabled';

export function energySource(value: unknown): EnergySource {
  return value === 'native' || value === 'outdoor' || value === 'disabled'
    ? value
    : 'auto';
}

const nonnegative = (x: unknown): x is number =>
  typeof x === 'number' && Number.isFinite(x) && x >= 0;

/** Apply an explicit per-installation calibration; never guess a model factor. */
export function calibratedOutdoorPower(watts: number, percent: unknown): number {
  const factor =
    typeof percent === 'number' &&
    Number.isFinite(percent) &&
    percent >= 50 &&
    percent <= 150
      ? percent / 100
      : 1;
  return watts * factor;
}

export class OutdoorEnergyTracker {
  private total = 0;
  private loaded = false;
  private last?: {watts: number; at: number};

  load(saved: unknown, baseline: unknown) {
    if (!this.loaded) {
      this.total = nonnegative(saved) ? saved : 0;
      this.loaded = true;
    }
    if (nonnegative(baseline)) this.total = Math.max(this.total, baseline);
  }

  breakContinuity() {
    this.last = undefined;
  }

  observe(watts: unknown, at: number, interval: unknown): number | undefined {
    if (!nonnegative(watts) || !Number.isFinite(at)) {
      this.breakContinuity();
      return undefined;
    }
    const previous = this.last;
    this.last = {watts, at};
    const seconds = Number(interval);
    // Allow normal scheduling jitter and one missed poll, but never bridge long gaps.
    const maxGap = Math.min(
      120000,
      Math.max(
        45000,
        Number.isFinite(seconds) && seconds > 0 ? seconds * 2500 : 45000,
      ),
    );
    if (previous && at > previous.at && at - previous.at <= maxGap)
      this.total +=
        (((previous.watts + watts) / 2) * (at - previous.at)) / 3600000000;
    return this.total;
  }
}
