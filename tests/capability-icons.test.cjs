const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const manifest = require('../app.json');

test('every custom capability has a matching monochrome SVG icon', () => {
  const root = path.join(__dirname, '..');
  const composeDir = path.join(root, '.homeycompose', 'capabilities');
  for (const [id, capability] of Object.entries(manifest.capabilities)) {
    const compose = require(path.join(composeDir, id + '.json'));
    assert.deepEqual(compose, capability, id);
    assert.equal(capability.icon, '/assets/capabilities/' + id + '.svg');
    const svg = fs.readFileSync(path.join(root, capability.icon), 'utf8');
    assert.match(svg, /<svg[\s>]/);
    assert.match(svg, /viewBox="0 0 24 24"/);
    assert.match(svg, /<path fill="#000000" d="M[^"]+"/);
    assert.equal((svg.match(/<path\b/g) || []).length, 1, id);
    assert.doesNotMatch(
      svg,
      /\bstroke(?:-|=)|fill="none"|<script|<image|<foreignObject|href=/i,
    );
    assert.doesNotMatch(svg, /<(?:g|rect|circle|line|polyline|polygon)\b/i);
  }
});
