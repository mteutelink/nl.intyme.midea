const {test} = require('node:test');
const assert = require('node:assert/strict');
const lib = require('midea-msmarthome-ac-euosk105');
const {
  PairingController,
} = require('../.homeybuild/drivers/airco/connection/pairing');
const controller = new PairingController({
  homey: {__: key => key},
  error: () => {},
});
const account = {
  provider: 'msmarthome',
  username: 'user@example.test',
  password: 'example',
};
test('SmartHome automatic and manual routes, NetHome Plus default account', () => {
  for (const [region, wanted] of [
    [undefined, 'auto'],
    ['us', 'us'],
    ['default', 'default'],
    ['https://example.test', 'auto'],
  ]) {
    assert.equal(
      controller.cloudContext({...account, region}).smartHomeRegion,
      wanted,
    );
  }
  assert.equal(controller.cloudContext({provider: 'nethomeplus'}), null);
});
test('pairing and repair both pass the region and translate provider errors', async t => {
  let problem = '';
  t.mock.method(
    lib.Driver,
    'retrieveTokenAndKeyFromCloud',
    async (device, ctx) => {
      assert.equal(ctx.smartHomeRegion, 'us');
      throw new Error(problem);
    },
  );
  const handlers = {};
  const session = {setHandler: (key, handler) => (handlers[key] = handler)};
  const device = {data: {id: 123}, store: {host: '192.0.2.1', port: 6444}};
  const request = {...account, region: 'us', devices: [device]};
  await controller.onPair(session);
  problem = 'Cloud API error 3102: server message';
  await assert.rejects(handlers.login(request), /cloudErrors.credentials/);
  t.mock.method(lib.Driver, 'listDevices', async () => [
    {deviceContext: {id: 123, host: device.store.host}},
  ]);
  await controller.onRepair(session, {
    getData: () => device.data,
    getStore: () => device.store,
  });
  await handlers.reinitializeDevice();
  problem = 'Cloud login returned no loginId';
  await assert.rejects(handlers.login(request), /cloudErrors.missing/);
  problem = 'SmartHome server unavailable';
  await assert.rejects(handlers.login(request), /cloudErrors.unavailable/);
});
test('9999 is specific to NetHome Plus and no raw response is shown', async t => {
  t.mock.method(lib.Driver, 'retrieveTokenAndKeyFromCloud', async () => {
    throw new Error('Cloud API error 9999: private data');
  });
  await assert.rejects(controller.cloudKeys({}, {provider: 'nethomeplus'}), {
    message: 'cloudErrors.netHome',
  });
  await assert.rejects(controller.cloudKeys({}, account), {
    message: 'cloudErrors.other',
  });
});
