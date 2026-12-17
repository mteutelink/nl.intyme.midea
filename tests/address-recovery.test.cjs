const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const source = readFileSync(
  require.resolve('../drivers/airco/device.ts'),
  'utf8',
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;

function fixture(id = 42, failure) {
  const stored = {host: '192.0.2.1', port: 6444, token: 'token', key: 'key'};
  let attempts = 0;
  let closed = false;
  let oldClosed = false;
  const candidate = {
    deviceContext: {id, host: '192.0.2.2', port: 6445},
    async authenticate(credentials) {
      attempts++;
      assert.equal(credentials.token, stored.token);
      assert.equal(credentials.key, stored.key);
      assert.equal(stored.host, '192.0.2.1');
      if (failure) throw failure;
    },
    close() {
      closed = true;
    },
  };

  class HomeyDevice {
    homey = {api: {}, settings: {get: () => undefined}};

    getData() {
      return {id: 42};
    }

    getStore() {
      return {...stored};
    }

    async setStoreValue(field, value) {
      stored[field] = value;
    }
  }

  const library = {
    Driver: {listDevices: async () => [candidate]},
    LANSecurityContext: class {
      constructor(token, key) {
        Object.assign(this, {token, key});
      }
    },
  };
  const mod = {exports: {}};
  vm.runInNewContext(compiled, {
    module: mod,
    exports: mod.exports,
    require: name =>
      name === 'homey'
        ? {default: {Device: HomeyDevice}}
        : name.startsWith('./')
          ? require('../.homeybuild/drivers/airco/' + name.slice(2))
          : library,
  });
  const device = new mod.exports();
  device._device = {
    close() {
      oldClosed = true;
    },
  };
  return {
    device,
    candidate,
    stored,
    attempts: () => attempts,
    closed: () => closed,
    oldClosed: () => oldClosed,
  };
}

test('same air conditioner is adopted only after one successful handshake', async () => {
  const f = fixture();
  const first = f.device.recoverAddress();
  assert.equal(f.device.recoverAddress(), first);
  assert.equal(await first, true);
  assert.equal(f.attempts(), 1);
  assert.equal(f.device._device, f.candidate);
  assert.equal(f.stored.host, '192.0.2.2');
  assert.equal(f.stored.port, 6445);
  assert.equal(f.stored.token, 'token');
  assert.equal(f.stored.key, 'key');
  assert(f.oldClosed());
  assert(!f.closed());
});

test('an unrelated device is never sent the saved credentials', async () => {
  const f = fixture(43);
  assert.equal(await f.device.recoverAddress(), false);
  assert.equal(await f.device.recoverAddress(f.candidate), false);
  assert.equal(f.attempts(), 0);
});

for (const message of ['LAN request timed out', 'Authentication failed']) {
  test(message + ' leaves the old address and credentials intact', async () => {
    const f = fixture(42, new Error(message));
    await assert.rejects(f.device.recoverAddress(), {message});
    assert.deepEqual(f.stored, {
      host: '192.0.2.1',
      port: 6444,
      token: 'token',
      key: 'key',
    });
    assert(f.closed());
    assert(!f.oldClosed());
  });
}

test('absent airco stops polling after the configured failure limit and requires Repair', async () => {
  const f = fixture();
  const d = f.device;
  let tick;
  let reads = 0;
  let discoveries = 0;
  let cleared = 0;
  let unavailable;
  d.homey.setInterval = fn => {
    tick = fn;
    return 1;
  };
  d.homey.clearInterval = id => {
    assert.equal(id, 1);
    cleared++;
  };
  d.getSettings = () => ({midea_energy_source: 'disabled'});
  d.getName = () => 'Test AC';
  d.log = d.error = () => {};
  d.setUnavailable = async message => {
    unavailable = message;
  };
  d._invalidateOutdoorEnergy = async () => {};
  d._diagnostics.ready = true;
  d._maximumFailureCount = 2;
  d._readMideaStateUnlocked = async () => {
    reads++;
    throw new Error('Airco absent');
  };
  d.recoverAddress = async () => {
    discoveries++;
    return false;
  };
  d._initializePolling(15);
  await tick();
  assert.equal(reads, 1);
  assert.equal(discoveries, 1);
  assert.equal(cleared, 0);
  assert.equal(d._diagnostics.ready, true);
  await tick();
  assert.equal(reads, 2);
  assert.equal(discoveries, 1, 'No repeated network discovery');
  assert.equal(cleared, 1);
  assert.equal(d._diagnostics.ready, false);
  assert(f.oldClosed());
  assert.match(unavailable, /Repair to reconnect/);
  await tick();
  assert.equal(reads, 2, 'An already queued tick cannot reconnect');
  await assert.rejects(d.readMideaState(), /Repair to reconnect/);
  assert.equal(reads, 2, 'Flow conditions cannot reconnect an absent device');
  d.onInit = async () => {
    throw new Error('unexpected restart');
  };
  await d.onSettings({
    oldSettings: {},
    newSettings: {
      polling_interval: 30,
      max_number_of_errors_before_device_unavailable: 5,
    },
    changedKeys: [
      'polling_interval',
      'max_number_of_errors_before_device_unavailable',
    ],
  });
  assert.equal(
    d._intervalId,
    undefined,
    'Changing settings does not restart polling',
  );
});

test('live Flow reads wait for the same serialized device queue as commands', async () => {
  const {device: d} = fixture();
  d._diagnostics.ready = true;
  let release;
  let reads = 0;
  d._readMideaStateUnlocked = async () => {
    reads++;
    return 'reported state';
  };
  const pending = d._serial(
    () =>
      new Promise(resolve => {
        release = resolve;
      }),
  );
  const read = d.readMideaState();
  await Promise.resolve();
  assert.equal(reads, 0);
  release();
  await pending;
  assert.equal(await read, 'reported state');
  assert.equal(reads, 1);
});
