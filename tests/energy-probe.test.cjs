const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const manifest = require('../app.json');

function diagnostics(discoverTelemetry) {
  const mod = {exports: {}};
  vm.runInNewContext(
    fs.readFileSync(
      require.resolve('../.homeybuild/drivers/airco/telemetry/diagnostics'),
      'utf8',
    ),
    {
      module: mod,
      exports: mod.exports,
      require: () => ({discoverTelemetry}),
      Error,
    },
  );
  return new mod.exports.TelemetryDiagnostics({
    getDevice: () => ({}),
    serial: operation => operation(),
    log: () => {},
    getName: () => 'Test',
    getCapabilityValue: () => false,
  });
}

test('native energy probe requests only group 4 with candidate decoding', async () => {
  const d = diagnostics(async (device, groups, validation) => {
    assert.equal(JSON.stringify(groups), '[4]');
    assert.equal(validation, true);
    return [
      {
        at: 'test',
        status: 'returned',
        frames: [
          {
            family: 'c1',
            group: 4,
            payloadHex: 'c1',
            decoded: {energyCandidates: {bcd: null}},
          },
          {family: 'c1', group: 7},
        ],
      },
    ];
  });
  d.ready = true;
  const report = JSON.parse(await d.probeEnergy());
  assert.equal(report.frames.length, 1);
  assert.equal(report.frames[0].group, 4);
  assert.equal(report.status, 'returned');
  assert.equal(d.pending, false);
});

test('native probe respects busy state and clears pending on error', async () => {
  const d = diagnostics(async () => {
    throw new Error('transport');
  });
  await assert.rejects(d.probeEnergy(), /not ready/);
  d.ready = true;
  await assert.rejects(d.probeEnergy(), /transport/);
  assert.equal(d.pending, false);
});

test('native probe action exposes a text report token', () => {
  const card = manifest.flow.actions.find(a => a.id === 'midea_probe_energy');
  assert.deepEqual(
    card,
    require('../.homeycompose/flow/actions/midea_probe_energy.json'),
  );
  assert.equal(card.tokens[0].type, 'string');
});
