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
        15000,
        Number.isFinite(seconds) && seconds > 0 ? seconds * 3000 : 45000,
      ),
    );
    if (previous && at > previous.at && at - previous.at <= maxGap)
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

/** No topology inference from a model name or an absent response. */
export function safeOutdoorFallback(
  powerOn: boolean,
  peers: Array<{powerOn: boolean | undefined; fresh: boolean}>,
): boolean {
  return (
    peers.length === 0 ||
    (powerOn && peers.every(peer => peer.fresh && peer.powerOn === false))
  );
}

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

  choose(now: number, allowOutdoor: boolean): AutoPowerSample | undefined {
    const fresh = (sample?: AutoPowerSample) =>
      sample !== undefined && now >= sample.at && now - sample.at <= 45000;
    const native = fresh(this.native) ? this.native : undefined;
    const outdoor = fresh(this.outdoor) ? this.outdoor : undefined;
    if (native && !(native.watts === 0 && outdoor && outdoor.watts > 100))
      return native;
    if (allowOutdoor && outdoor && this.outdoorEvidence >= 2)
      return outdoor;
    return undefined;
  }
}

export type OutdoorSignal = {
  on: boolean | undefined;
  stateAt: number;
  watts: unknown;
  wattsAt: number;
  hz: unknown;
  hzAt: number;
};

/** Evidence of distinct simultaneous signals, not proof of wiring topology. */
export class OutdoorPairEvidence {
  private count = 0;
  private firstAt = 0;
  private lastAt = 0;
  private lastPair = '';
  private sign = 0;

  observe(a: OutdoorSignal, b: OutdoorSignal, now: number): boolean {
    const fresh = (at: number) => at > 0 && at <= now && now - at <= 20000;
    if (
      a.on !== true || b.on !== true ||
      ![a.stateAt, b.stateAt, a.wattsAt, b.wattsAt, a.hzAt, b.hzAt].every(fresh) ||
      Math.abs(a.wattsAt - b.wattsAt) > 5000 ||
      Math.abs(a.hzAt - b.hzAt) > 5000 ||
      !nonnegative(a.watts) || !nonnegative(b.watts) ||
      !nonnegative(a.hz) || !nonnegative(b.hz) ||
      a.watts < 150 || b.watts < 150 || a.hz < 10 || b.hz < 10
    ) {
      this.count = 0;
      this.lastPair = '';
      return false;
    }
    const sign = Math.sign(a.hz - b.hz);
    const distinct = Math.abs(a.hz - b.hz) >= 12 &&
      Math.abs(a.watts - b.watts) >= 150;
    if (!distinct) {
      this.count = 0;
      this.lastPair = '';
      return false;
    }
    const pair = [a.hzAt, b.hzAt, a.wattsAt, b.wattsAt].join(':');
    if (this.count === 0 || sign !== this.sign || now - this.lastAt > 30000) {
      this.count = 0;
      this.firstAt = now;
      this.lastPair = '';
    }
    // Require a new compressor sample from both sides, not repeated polling of
    // the same evidence. The signal must remain distinct over at least 20s.
    const previous = this.lastPair.split(':').map(Number);
    if (!this.lastPair || (a.hzAt > previous[0] && b.hzAt > previous[1])) {
      this.count++;
      this.lastAt = now;
      this.lastPair = pair;
      this.sign = sign;
    }
    return this.count >= 3 && now - this.firstAt >= 20000;
  }
}

export type EnergyQuality = 'native' | 'estimated' | 'ambiguous' | 'unavailable' | 'disabled';

export function energyQualityText(quality: EnergyQuality, language: string): string {
  const nl = language === 'nl';
  const labels = {
    native: nl ? 'Native vermogen (kWh berekend)' : 'Native power (integrated kWh)',
    estimated: nl ? 'Geschat buitenunitvermogen' : 'Estimated outdoor power',
    ambiguous: nl ? 'Buitenunit niet eenduidig' : 'Outdoor unit ambiguous',
    unavailable: nl ? 'Geen geldige energiemeting' : 'No valid energy sample',
    disabled: nl ? 'Energiemeting uitgeschakeld' : 'Energy measurement disabled',
  };
  return labels[quality];
}
