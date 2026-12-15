const {test} = require('node:test');
const assert = require('node:assert/strict');
const {
  OutdoorEnergyTracker,
  energySource,
} = require('../.homeybuild/drivers/airco/energy-estimate');
test('outdoor energy integrates trapezoids in kWh and preserves baseline', () => {
  const t = new OutdoorEnergyTracker();
  t.load(2, 3);
  assert.equal(t.observe(1000, 1000, 15), 3);
  assert(Math.abs(t.observe(2000, 31000, 15) - 3.0125) < 1e-10);
  const saved = t.observe(2000, 46000, 15);
  const restarted = new OutdoorEnergyTracker();
  restarted.load(saved, 0);
  assert.equal(restarted.observe(1000, 10000000, 15), saved);
});
test('gaps, invalid data and explicit continuity breaks do not add energy', () => {
  const t = new OutdoorEnergyTracker();
  t.load(0, 0);
  t.observe(1000, 1000, 15);
  assert.equal(t.observe(1000, 100000, 15), 0);
  assert.equal(t.observe(null, 115000, 15), undefined);
  assert.equal(t.observe(1000, 130000, 15), 0);
  t.breakContinuity();
  assert.equal(t.observe(2000, 145000, 15), 0);
  assert.equal(energySource('unknown'), 'auto');
});

test('fast sampling integrates elapsed time but skips long gaps', () => {
  const t = new OutdoorEnergyTracker();
  t.load(0, 0);
  t.observe(1070, 1000, 5);
  const total = t.observe(1070, 6000, 5);
  assert(Math.abs(total - (1070 * 5) / 3600000) < 1e-10);
  assert.equal(t.observe(1070, 26000, 5), total);
});

const {
  AutoEnergySelector,
} = require('../.homeybuild/drivers/airco/energy-estimate');

test('auto mode needs positive outdoor evidence, prefers native and expires stale data', () => {
  const selector = new AutoEnergySelector();
  selector.observe('outdoor', 0, 1000, true);
  assert.equal(selector.choose(1000), undefined);
  selector.observe('outdoor', 800, 2000, true);
  assert.equal(selector.choose(2000), undefined);
  selector.observe('outdoor', 850, 3000, true);
  assert.equal(selector.choose(3000).watts, 850);
  selector.observe('native', 900, 4000, true);
  assert.equal(selector.choose(4000).source, 'native');
  selector.observe('native', 0, 5000, true);
  assert.equal(selector.choose(5000).source, 'outdoor');
  selector.invalidate('native');
  assert.equal(selector.choose(50000), undefined);
});

const {
  energyQualityText,
} = require('../.homeybuild/drivers/airco/energy-estimate');

test('energy quality text distinguishes estimates and missing readings', () => {
  assert.notEqual(
    energyQualityText('native', 'nl'),
    energyQualityText('estimated', 'nl'),
  );
  assert.notEqual(
    energyQualityText('disabled', 'en'),
    energyQualityText('unavailable', 'en'),
  );
});

test('external power-only integration includes standby and skips long gaps', () => {
  const t = new OutdoorEnergyTracker();
  t.load(0, 0);
  assert.equal(t.observeExternal('socket', 2, 1000, 15, false), 0);
  const a = t.observeExternal('socket', 2, 16000, 15, false);
  assert(Math.abs(a - (2 * 15) / 3600000) < 1e-10);
  assert.equal(t.observeExternal('socket', 2, 180000, 15, false), a);
  t.resetExternal();
  assert.equal(t.observeExternal('socket', 600, 195000, 15, true, 500), a);
});

test('verified external counter survives restart, gaps and reset', () => {
  const first = new OutdoorEnergyTracker();
  first.load(25, 0);
  assert.equal(first.observeExternal('socket-a', 600, 1000, 15, true, 150), 25);
  const next = new OutdoorEnergyTracker();
  next.load(first.snapshot(), 25);
  assert(
    Math.abs(
      next.observeExternal('socket-a', 600, 3601000, 15, true, 151.2) - 26.2,
    ) < 1e-10,
  );
  const total = next.snapshot().total;
  assert.equal(next.observeExternal('socket-a', 500, 3616000, 15, true), total);
  assert.equal(
    next.observeExternal('socket-a', 500, 3631000, 15, true, 0),
    total,
  );
  assert(
    Math.abs(
      next.observeExternal('socket-a', 500, 3646000, 15, true, 0.1) - 26.3,
    ) < 1e-10,
  );
  const afterReset = next.snapshot().total;
  assert.equal(
    next.observeExternal('socket-b', 500, 3661000, 15, true, 900),
    afterReset,
  );
  next.resetExternal();
  assert.equal(
    next.observeExternal('socket-b', 500, 3676000, 15, true, 901),
    afterReset,
  );
});
