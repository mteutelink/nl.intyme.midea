const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createServer} = require('node:http');
const {
  ownerApi,
} = require('../.homeybuild/drivers/airco/telemetry/homey-owner-api');

test('local Web API uses one owner session, renews rejected sessions and only exposes reads', async t => {
  let tokenCount = 0;
  const calls = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', data => {
      body += data;
    });
    req.on('end', () => {
      calls.push({
        path: req.url,
        method: req.method,
        authorization: req.headers.authorization,
        body,
      });
      const valid = req.headers.authorization === 'Bearer test-session-2';
      res.writeHead(valid ? 200 : 401, {'Content-Type': 'application/json'});
      res.end(JSON.stringify(valid ? {ok: true} : {error: 'Missing Session'}));
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const manager = {
    getLocalUrl: async () => 'http://127.0.0.1:' + server.address().port,
    getOwnerApiToken: async () => 'test-session-' + ++tokenCount,
  };
  const api = ownerApi(manager);
  assert.equal(ownerApi(manager), api);
  const path = '/manager/devices/device';
  assert.deepEqual(await Promise.all([api.get(path), api.get(path)]), [
    {ok: true},
    {ok: true},
  ]);
  assert.equal(tokenCount, 2);
  assert.equal(typeof api.put, 'undefined');
  assert.deepEqual(await api.get(path + '/meter-1'), {ok: true});
  assert.equal(tokenCount, 2);
  assert.equal(calls.length, 5);
  assert(calls.every(call => call.method === 'GET' && call.body === ''));
  assert.deepEqual(calls.at(-1), {
    path: '/api/manager/devices/device/meter-1',
    method: 'GET',
    authorization: 'Bearer test-session-2',
    body: '',
  });
});
