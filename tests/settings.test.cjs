const {test} = require('node:test');
const assert = require('node:assert/strict');
const settings = require('../drivers/airco/driver.settings.compose.json');
const app = require('../app.json');
test('advanced settings have five groups and localized hints without duplicate IDs', () => {
  assert.equal(settings.length, 5);
  assert(
    settings.every(
      g =>
        g.type === 'group' &&
        g.label.en &&
        g.label.nl &&
        Array.isArray(g.children),
    ),
  );
  const leaves = settings.flatMap(g => g.children);
  assert.equal(leaves.length, 21);
  assert.equal(new Set(leaves.map(s => s.id)).size, 21);
  for (const s of leaves) {
    assert(s.hint.en && s.hint.nl, s.id);
    assert(Object.hasOwn(s, 'value'), s.id);
  }
  assert.deepEqual(app.drivers.find(d => d.id === 'airco').settings, settings);
});
