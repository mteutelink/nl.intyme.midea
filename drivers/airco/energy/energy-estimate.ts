// Estimated energy from internal measured power.
export const ENERGY_STORE = 'mideaOutdoorEnergyV1';
export type EnergySource =
  | 'auto'
  | 'native'
  | 'outdoor'
  | 'external'
  | 'disabled';

export function energySource(value: unknown): EnergySource {
  return value === 'native' ||
    value === 'outdoor' ||
    value === 'external' ||
    value === 'disabled'
    ? value
    : 'auto';
}

const nonnegative = (x: unknown): x is number =>
  typeof x === 'number' && Number.isFinite(x) && x >= 0;

export class OutdoorEnergyTracker {
  private total = 0;
  private loaded = false;
  private last?: {watts: number; at: number};

  load(saved: unknown, baseline: unknown) {
    if (!this.loaded) {
      const state =
        saved && typeof saved === 'object'
          ? (saved as {
              total?: unknown;
            })
          : undefined;
      this.total = nonnegative(saved)
        ? saved
        : nonnegative(state?.total)
          ? state.total
          : 0;
      this.loaded = true;
    }
    if (nonnegative(baseline)) this.total = Math.max(this.total, baseline);
  }

  snapshot() {
    return {total: this.total};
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
    if (previous && at <= previous.at) return undefined;
    this.last = {watts, at};
    const seconds = Number(interval);
    // Allow normal scheduling jitter and one missed poll, but never bridge long gaps.
    const maxGap = Math.min(
      120000,
      Math.max(
        15000,
        Number.isFinite(seconds) && seconds > 0 ? seconds * 3000 : 45000,
      ),
    );
    if (previous && at - previous.at <= maxGap)
      this.total +=
        (((previous.watts + watts) / 2) * (at - previous.at)) / 3600000000;
    return this.total;
  }
}

export type AutoPowerSample = {
  source: 'native' | 'outdoor';
  watts: number;
  at: number;
};

/** Prefer a supported native sample, then a proven nonzero outdoor signal.
 * A zero-only outdoor response never establishes support.
 */
export class AutoEnergySelector {
  private native?: AutoPowerSample;
  private outdoor?: AutoPowerSample;
  private outdoorEvidence = 0;

  reset() {
    this.native = undefined;
    this.outdoor = undefined;
    this.outdoorEvidence = 0;
  }

  observe(
    source: 'native' | 'outdoor',
    watts: unknown,
    at: number,
    powerOn: boolean,
  ) {
    if (!nonnegative(watts) || !Number.isFinite(at)) {
      this.invalidate(source);
      return;
    }
    const sample = {source, watts, at};
    if (source === 'native') {
      this.native = sample;
    } else {
      if (powerOn && watts > 100 && this.outdoor?.at !== at)
        this.outdoorEvidence = Math.min(2, this.outdoorEvidence + 1);
      this.outdoor = sample;
    }
  }

  invalidate(source: 'native' | 'outdoor') {
    if (source === 'native') this.native = undefined;
    else this.outdoor = undefined;
  }

  choose(now: number): AutoPowerSample | undefined {
    const fresh = (sample?: AutoPowerSample) =>
      sample !== undefined && now >= sample.at && now - sample.at <= 45000;

    const native = fresh(this.native) ? this.native : undefined;
    const outdoor = fresh(this.outdoor) ? this.outdoor : undefined;
    if (native && !(native.watts === 0 && outdoor && outdoor.watts > 100))
      return native;
    if (outdoor && this.outdoorEvidence >= 2) return outdoor;
    return undefined;
  }
}

export type EnergyQuality =
  | 'native'
  | 'estimated'
  | 'external'
  | 'unavailable'
  | 'disabled';

export function energyQualityText(
  quality: EnergyQuality,
  language: string,
): string {
  const nl = language === 'nl';
  const labels = {
    native: nl
      ? 'Native vermogen (kWh berekend)'
      : 'Native power (integrated kWh)',
    estimated: nl ? 'Geschat buitenunitvermogen' : 'Estimated outdoor power',
    external: nl ? 'Externe energiemeter' : 'External energy meter',
    unavailable: nl ? 'Geen geldige energiemeting' : 'No valid energy sample',
    disabled: nl
      ? 'Energiemeting uitgeschakeld'
      : 'Energy measurement disabled',
  };
  return labels[quality];
}
