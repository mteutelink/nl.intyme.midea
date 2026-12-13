const {test} = require('node:test');
const assert = require('node:assert/strict');
const {
  OutdoorEnergyTracker,
  energySource,
  calibratedOutdoorPower,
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

test('calibration is neutral by default and bounds explicit correction', () => {
  assert.equal(calibratedOutdoorPower(1000, undefined), 1000);
  assert.equal(calibratedOutdoorPower(1000, 100), 1000);
  assert.equal(calibratedOutdoorPower(1000, 107), 1070);
  assert.equal(calibratedOutdoorPower(0, 107), 0);
  assert.equal(calibratedOutdoorPower(1000, 0), 1000);
  assert.equal(calibratedOutdoorPower(1000, NaN), 1000);
  assert.equal(calibratedOutdoorPower(1000, 151), 1000);
});

test('fast sampling integrates elapsed time but skips long gaps', () => {
  const t = new OutdoorEnergyTracker();
  t.load(0, 0);
  t.observe(calibratedOutdoorPower(1000, 107), 1000, 5);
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

const {OutdoorPairEvidence, energyQualityText} =
  require('../.homeybuild/drivers/airco/energy-estimate');

test('distinct simultaneous compressor signals require repeated fresh evidence', () => {
  const e = new OutdoorPairEvidence();
  const sample = (at, watts, hz, on = true) => ({
    on, stateAt: at, watts, wattsAt: at, hz, hzAt: at,
  });
  assert.equal(e.observe(sample(1000, 900, 45), sample(1000, 1500, 70), 1000), false);
  assert.equal(e.observe(sample(1000, 900, 45), sample(1000, 1500, 70), 2000), false);
  assert.equal(e.observe(sample(15000, 900, 45), sample(15000, 1500, 70), 15000), false);
  assert.equal(e.observe(sample(30000, 900, 45), sample(30000, 1500, 70), 30000), true);
  assert.equal(e.observe(sample(31000, 900, 45), sample(31000, 910, 45), 31000), false);
  assert.equal(e.observe(sample(32000, 900, 45), sample(32000, 1500, 70), 55000), false);
  assert.equal(e.observe(sample(56000, 900, 45), sample(56000, 1500, 70, false), 56000), false);
});

test('energy quality text distinguishes estimates and missing readings', () => {
  assert.notEqual(energyQualityText('native', 'nl'), energyQualityText('estimated', 'nl'));
  assert.notEqual(energyQualityText('ambiguous', 'en'), energyQualityText('unavailable', 'en'));
});
