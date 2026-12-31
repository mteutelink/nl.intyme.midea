const {test} = require('node:test');
const assert = require('node:assert/strict');
const {flow} = require('../app.json');

test('Dutch Turbo and Eco titles match each mode and switch direction', () => {
  for (const [mode, label] of [
    ['boost', 'turbomodus'],
    ['eco', 'ecostand'],
  ]) {
    const id = 'thermostat_' + mode;
    for (const enabled of [true, false]) {
      const direction = enabled ? 'in' : 'uit';
      assert.equal(
        flow.triggers.find(card => card.id === id + '_' + enabled).title.nl,
        'De ' + label + ' is ' + direction + 'geschakeld',
      );
      assert.equal(
        flow.actions.find(card => card.id === id + '_set_' + enabled).title.nl,
        'Schakel de ' + label + ' ' + direction,
      );
    }
    assert.equal(
      flow.conditions.find(card => card.id === id + '_is_true').title.nl,
      'De ' + label + ' is !{{ingeschakeld|uitgeschakeld}}',
    );
  }
});
