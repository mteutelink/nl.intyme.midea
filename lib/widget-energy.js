'use strict';
function localDay(time, zone) {
  if (typeof zone !== 'string' || !zone) throw Error('Missing timezone');
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(time));
  const get = type => parts.find(p => p.type === type)?.value;
  return [get('year'), get('month'), get('day')].join('-');
}
function sampleEnergy(previous, value, now, zone, format) {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0 ||
    !Number.isFinite(now)
  )
    return null;
  const day = localDay(now, zone);
  if (
    !previous ||
    previous.day !== day ||
    previous.zone !== zone ||
    previous.format !== format ||
    !Number.isFinite(previous.last) ||
    !Number.isFinite(previous.delta) ||
    !Number.isFinite(previous.startedAt)
  ) {
    return {
      day,
      zone,
      format,
      startedAt: now,
      lastAt: now,
      last: value,
      delta: 0,
      reset: false,
      samples: 1,
    };
  }
  if (now < previous.lastAt) return null;
  if (value < previous.last)
    return {
      ...previous,
      last: value,
      lastAt: now,
      reset: true,
      samples: previous.samples + 1,
    };
  if (value === previous.last)
    return previous.samples === 1
      ? {...previous, lastAt: now, samples: 2}
      : previous;
  return {
    ...previous,
    last: value,
    lastAt: now,
    delta: previous.delta + value - previous.last,
    samples: previous.samples + 1,
  };
}
function dayReading(state, now, zone) {
  if (
    !state ||
    state.day !== localDay(now, zone) ||
    state.zone !== zone ||
    state.samples < 2 ||
    !Number.isFinite(state.delta)
  )
    return null;
  return {
    kwh: state.delta,
    startedAt: state.startedAt,
    lastAt: state.lastAt,
    partial: true,
    reset: state.reset === true,
  };
}
module.exports = {localDay, sampleEnergy, dayReading};
