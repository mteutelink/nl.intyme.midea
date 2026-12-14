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
  assert(Math.abs(total - 1070 * 5 / 3600000) < 1e-10);
  assert.equal(t.observe(1070, 26000, 5), total);
});

const {AutoEnergySelector, safeOutdoorFallback} =
  require('../.homeybuild/drivers/airco/energy-estimate');

test('auto mode needs positive outdoor evidence, prefers native and expires stale data', () => {
  const selector = new AutoEnergySelector();
  selector.observe('outdoor', 0, 1000, true);
  assert.equal(selector.choose(1000, true), undefined);
  selector.observe('outdoor', 800, 2000, true);
  assert.equal(selector.choose(2000, true), undefined);
  selector.observe('outdoor', 850, 3000, true);
  assert.equal(selector.choose(3000, true).watts, 850);
  assert.equal(selector.choose(3000, false), undefined);
  selector.observe('native', 900, 4000, true);
  assert.equal(selector.choose(4000, true).source, 'native');
  selector.observe('native', 0, 5000, true);
  assert.equal(selector.choose(5000, true).source, 'outdoor');
  assert.equal(selector.choose(5000, false), undefined);
  selector.invalidate('native');
  assert.equal(selector.choose(50000, true), undefined);
});

test('outdoor fallback suppresses ambiguous simultaneous or stale peer states', () => {
  assert.equal(safeOutdoorFallback(false, []), true);
  assert.equal(safeOutdoorFallback(true, [{powerOn: false, fresh: true}]), true);
  assert.equal(safeOutdoorFallback(true, [{powerOn: true, fresh: true}]), false);
  assert.equal(safeOutdoorFallback(true, [{powerOn: false, fresh: false}]), false);
  assert.equal(safeOutdoorFallback(true, [{powerOn: undefined, fresh: true}]), false);
  assert.equal(safeOutdoorFallback(false, [{powerOn: false, fresh: true}]), false);
});

const {energyQualityText} = require('../.homeybuild/drivers/airco/energy-estimate');

test('energy quality text distinguishes estimates and missing readings', () => {
  assert.notEqual(energyQualityText('native', 'nl'), energyQualityText('estimated', 'nl'));
  assert.notEqual(energyQualityText('ambiguous', 'en'), energyQualityText('unavailable', 'en'));
});

const {externalMeterAllowed, EXTERNAL_ENERGY_INTERVAL} =
  require('../.homeybuild/drivers/airco/energy-estimate');

test('external meter requires exclusion confirmation and a unique matching key', () => {
  assert.equal(energySource('external'), 'external');
  assert.equal(externalMeterAllowed('external', 'Office', true, ' office ', []), true);
  assert.equal(externalMeterAllowed('auto', 'Office', true, 'Office', []), false);
  assert.equal(externalMeterAllowed('external', 'Office', false, 'Office', []), false);
  assert.equal(externalMeterAllowed('external', 'Office', true, 'Other', []), false);
  assert.equal(externalMeterAllowed('external', 'Office', true, 'Office', ['OFFICE']), false);
  assert.equal(externalMeterAllowed('external', '', true, '', []), false);
});

test('external cumulative energy uses deltas without importing meter history', () => {
  const t = new OutdoorEnergyTracker();
  t.load(2, 3);
  assert.equal(t.observe(600, 1000, EXTERNAL_ENERGY_INTERVAL, 1000), 3);
  const a = t.observe(600, 61000, EXTERNAL_ENERGY_INTERVAL, 1000.01);
  assert(Math.abs(a - 3.01) < 1e-10);
  assert.equal(t.observe(600, 121000, EXTERNAL_ENERGY_INTERVAL, 0), a);
  const b = t.observe(600, 181000, EXTERNAL_ENERGY_INTERVAL, 0.02);
  assert(Math.abs(b - 3.03) < 1e-10);
  assert.equal(t.observe(600, 361000, EXTERNAL_ENERGY_INTERVAL, 2), b);
  assert.equal(t.observe(600, 361000, EXTERNAL_ENERGY_INTERVAL, 3), undefined);
  assert.equal(t.observe(600, 421000, EXTERNAL_ENERGY_INTERVAL, NaN), undefined);
  assert.equal(t.observe(600, 481000, EXTERNAL_ENERGY_INTERVAL, 4), b);
});

test('external power-only integration includes standby and stops across source changes', () => {
  const t = new OutdoorEnergyTracker();
  t.load(0, 0);
  assert.equal(t.observe(2, 1000, EXTERNAL_ENERGY_INTERVAL), 0);
  const a = t.observe(2, 61000, EXTERNAL_ENERGY_INTERVAL);
  assert(Math.abs(a - 2 * 60 / 3600000) < 1e-10);
  t.breakContinuity();
  assert.equal(t.observe(600, 121000, 15), a);
  assert.equal(t.observe(600, 136000, 15, 500), a);
});
