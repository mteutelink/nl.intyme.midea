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
