// Local filter maintenance estimates confirmed powered-on time, not dirt level.
export const FILTER_STORE = 'mideaLocalFilterMaintenance';
const HOUR = 3600000;
const CHECKPOINT = 60000;
type RecordV1 = {version: 1; cleanedAt: number; usedMs: number};
type Sample = {at: number; active: boolean};
type FilterView = {
  interval: number;
  source: 'local_power_estimate';
} & (
  | {
      initialized: false;
      status: 'uninitialized';
      usedHours: null;
      remainingHours: null;
      percent: null;
      due: null;
      cleanedAt: null;
    }
  | {
      initialized: true;
      status: 'ok' | 'soon' | 'due';
      usedHours: number;
      remainingHours: number;
      percent: number;
      due: boolean;
      cleanedAt: string;
    }
);

export function filterInterval(value: unknown): number {
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 200 &&
    value <= 2000
    ? value
    : 240;
}

export function assertFilterInterval(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 200 ||
    value > 2000
  )
    throw new Error(
      'Filter interval must be an integer from 200 to 2000 hours',
    );
  return value;
}

export function readFilterRecord(raw: unknown): RecordV1 | undefined {
  const r = raw as RecordV1;
  if (
    r?.version !== 1 ||
    !Number.isSafeInteger(r.cleanedAt) ||
    r.cleanedAt <= 0 ||
    r.cleanedAt > 8640000000000000 ||
    !Number.isSafeInteger(r.usedMs) ||
    r.usedMs < 0
  )
    return undefined;
  return {version: 1, cleanedAt: r.cleanedAt, usedMs: r.usedMs};
}

export function cleanFilterRecord(now: number): RecordV1 {
  if (!Number.isSafeInteger(now) || now <= 0 || now > 8640000000000000)
    throw new Error('Invalid cleaning time');
  return {version: 1, cleanedAt: now, usedMs: 0};
}

export function filterView(raw: unknown, configured: unknown): FilterView {
  const interval = filterInterval(configured);
  const record = readFilterRecord(raw);
  if (!record)
    return {
      initialized: false as const,
      interval,
      source: 'local_power_estimate',
      status: 'uninitialized',
      usedHours: null,
      remainingHours: null,
      percent: null,
      due: null,
      cleanedAt: null,
    };
  const limit = interval * HOUR;
  const left = Math.max(0, limit - record.usedMs);
  const percent = Math.ceil((left / limit) * 100);
  return {
    initialized: true as const,
    interval,
    source: 'local_power_estimate',
    status: left === 0 ? 'due' : percent <= 20 ? 'soon' : 'ok',
    usedHours: Math.floor((record.usedMs / HOUR) * 10) / 10,
    remainingHours: Math.ceil((left / HOUR) * 10) / 10,
    percent,
    due: left === 0,
    cleanedAt: new Date(record.cleanedAt).toISOString(),
  };
}

export class FilterTracker {
  private record?: RecordV1;
  private loaded = false;
  private savedMs = 0;
  private last?: Sample;

  load(stored: unknown) {
    if (this.loaded) return;
    this.loaded = true;
    this.record = readFilterRecord(stored);
    this.savedMs = this.record?.usedMs ?? 0;
  }

  replace(record: RecordV1) {
    this.record = {...record};
    this.loaded = true;
    this.savedMs = record.usedMs;
    this.breakContinuity();
  }

  breakContinuity() {
    this.last = undefined;
  }

  observe(power: unknown, now: number, pollSeconds: unknown) {
    if (
      !this.record ||
      typeof power !== 'boolean' ||
      !Number.isSafeInteger(now)
    ) {
      this.breakContinuity();
      return;
    }
    const seconds =
      typeof pollSeconds === 'number' && Number.isFinite(pollSeconds)
        ? Math.min(600, Math.max(15, pollSeconds))
        : 15;
    const maxGap = seconds * 1500 + 5000;
    const last = this.last;
    const delta = last ? now - last.at : 0;
    if (last?.active && power && delta > 0 && delta <= maxGap) {
      this.record.usedMs = Math.min(
        Number.MAX_SAFE_INTEGER,
        this.record.usedMs + delta,
      );
    }
    this.last = {at: now, active: power};
  }

  checkpoint(force = false): RecordV1 | undefined {
    if (!this.record || this.record.usedMs === this.savedMs) return undefined;
    if (!force && this.record.usedMs - this.savedMs < CHECKPOINT)
      return undefined;
    return {...this.record};
  }

  markSaved(record: RecordV1) {
    if (this.record?.cleanedAt === record.cleanedAt)
      this.savedMs = record.usedMs;
  }

  view(interval: unknown) {
    return filterView(this.record, interval);
  }
}

export function filterStatusText(status: string, lang: string): string {
  const messages: Record<string, [string, string]> = {
    uninitialized: [
      'Confirm first filter cleaning to start',
      'Bevestig de eerste filterreiniging',
    ],
    ok: ['Filter maintenance not due', 'Filteronderhoud nog niet nodig'],
    soon: ['Clean filter soon', 'Filter binnenkort reinigen'],
    due: ['Please clean the filter', 'Reinig het luchtfilter'],
  };
  return (messages[status] ?? messages.uninitialized)[lang === 'nl' ? 1 : 0];
}
