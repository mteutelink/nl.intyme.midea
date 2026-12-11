const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('standalone widgets contain only their live renderer and shared runtime', () => {
  for (const kind of ['control', 'technical', 'maintenance']) {
    const source = fs.readFileSync(
      path.join(
        __dirname,
        '..',
        'widgets',
        'airco-' + kind,
        'public',
        'widget.js',
      ),
      'utf8',
    );
    assert.doesNotThrow(() => new vm.Script(source));
    assert.equal((source.match(/function renderDevice\(/g) || []).length, 1);
    assert.doesNotMatch(
      source,
      /function (energy|trend|control|technical|maintenance)\(/,
    );
    assert.match(source, /window\.onHomeyReady = onHomeyReady/);
  }
});
