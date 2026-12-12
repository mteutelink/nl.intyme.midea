const {test} = require('node:test');
const assert = require('node:assert/strict');
const {
  COMPARISON_SPECS,
  ComparisonTracker,
  crossed,
  compareReading,
} = require('../.homeybuild/drivers/airco/flow-comparisons');
const manifest = require('../app.json');
test('threshold crossing is strict and occurs once per crossing', () => {
  assert.equal(crossed(799, 801, 800, 'above'), true);
  assert.equal(crossed(801, 900, 800, 'above'), false);
  assert.equal(crossed(800, 801, 800, 'above'), true);
  assert.equal(crossed(800, 799, 800, 'below'), true);
  assert.equal(crossed(799, 700, 800, 'below'), false);
  assert.equal(crossed(null, 801, 800, 'above'), false);
  assert.equal(crossed(799, NaN, 800, 'above'), false);
});
test('comparison tracker ignores first sample, duplicate and invalid measurements', () => {
  const t = new ComparisonTracker();
  assert.equal(t.observe('measure_power', 800), undefined);
  assert.equal(t.observe('measure_power', 800), undefined);
  assert.equal(t.observe('measure_power', null), undefined);
  assert.equal(t.observe('measure_power', NaN), undefined);
  const e = t.observe('measure_power', 900);
  assert.equal(e.previous, 800);
  assert.deepEqual(e.directions, ['above']);
  assert.deepEqual(t.observe('measure_power', 700).directions, ['below']);
  assert.equal(t.observe('measure_humidity', 50), undefined);
  t.reset();
  assert.equal(t.observe('measure_power', 200), undefined);
});
test('enum and discrete triggers fire only for changes to the chosen value', () => {
  assert.equal(crossed('25', '50', '50', 'equals'), true);
  assert.equal(crossed('50', '50', '50', 'equals'), false);
  assert.equal(crossed(0, 7, 7, 'equals'), true);
  assert.equal(crossed(7, 7, 7, 'equals'), false);
  assert.equal(crossed(undefined, 7, 7, 'equals'), false);
  const t = new ComparisonTracker();
  t.observe('midea_error_code', 0);
  assert.deepEqual(t.observe('midea_error_code', 7).directions, ['equals']);
});
test('conditions reject missing readings instead of treating them as zero', () => {
  assert.throws(() => compareReading(null, 'eq', 0), /valid/);
  assert.throws(() => compareReading(0, 'gt', '0'), /valid/);
  assert.equal(compareReading(0, 'eq', 0), true);
  assert.equal(compareReading(-5, 'lt', 0), true);
  assert.equal(compareReading(5, 'gte', 5), true);
  assert.equal(compareReading(5, 'lte', 5), true);
  assert.throws(() => compareReading(5, 'unknown', 5), /Unsupported/);
});
test('all generated flow cards are present, unique and device filtered', () => {
  for (const type of ['triggers', 'conditions', 'actions'])
    assert.equal(
      new Set(manifest.flow[type].map(c => c.id)).size,
      manifest.flow[type].length,
    );
  for (const spec of COMPARISON_SPECS) {
    const condition = manifest.flow.conditions.find(
      c => c.id === spec.base + (spec.kind === 'enum' ? '_is' : '_compare'),
    );
    assert(condition);
    assert.equal(
      condition.args[0].filter,
      'driver_id=airco&capabilities=' + spec.capability,
    );
    for (const direction of spec.kind === 'number'
      ? ['above', 'below']
      : ['equals']) {
      const card = manifest.flow.triggers.find(
        c => c.id === spec.base + '_' + direction,
      );
      assert(card);
      assert.equal(card.args[0].filter, condition.args[0].filter);
      assert.deepEqual(
        card.tokens.map(t => t.name),
        ['value', 'previous'],
      );
    }
  }
});

test('existing compressor comparison card IDs survive diagnostic migration', () => {
  for (const kind of ['current', 'voltage']) {
    const spec = COMPARISON_SPECS.find(
      s => s.base === 'midea_flow_measure_' + kind,
    );
    assert.equal(spec.capability, 'measure_compressor_' + kind);
    assert(manifest.capabilities[spec.capability]);
  }
});
