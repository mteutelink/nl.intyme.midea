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
