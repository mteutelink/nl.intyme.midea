const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class Element {
  constructor(tagName, text = '') {
    this.tagName = tagName.toUpperCase();
    this.textContent = text;
    this.children = [];
    this.style = {
      setProperty(name, value) {
        this[name] = String(value);
      },
    };
    this.className = '';
    this.classList = {
      add: (...names) => {
        this.className = [
          ...new Set([
            ...this.className.split(/\s+/).filter(Boolean),
            ...names,
          ]),
        ].join(' ');
      },
      contains: name => this.className.split(/\s+/).includes(name),
    };
    this.open = false;
    this.listeners = {};
    this.isConnected = true;
  }

  append(...nodes) {
    this.children.push(...nodes);
  }

  prepend(...nodes) {
    this.children.unshift(...nodes);
  }

  replaceChildren(...nodes) {
    this.children = nodes;
    this.textContent = '';
  }

  setAttribute(name, value) {
    if (name === 'class') this.className = String(value);
    else this[name] = String(value);
  }

  querySelector(selector) {
    for (const child of this.children) {
      if (
        selector.startsWith('.') &&
        child.classList.contains(selector.slice(1))
      )
        return child;
      const found = child.querySelector(selector);
      if (found) return found;
    }
    return null;
  }

  addEventListener(name, fn) {
    this.listeners[name] = fn;
  }

  getBoundingClientRect() {
    return {height: 80};
  }
}

function flatten(node) {
  return [node.textContent, ...node.children.flatMap(flatten)].join(' ');
}

const state = {
  onoff: true,
  thermostat_mode: 'heat',
  target_temperature: 22,
  measure_temperature: 21,
  measure_power: 400,
  measure_fan_speed_indoor: 1136,
  thermostat_eco: false,
  thermostat_fan_speed_percentage: 0.6,
};

function createFixture(kind, fail = false) {
  const readings = {...state};
  const root = new Element('main');
  const notice = new Element('p');
  const document = {
    body: new Element('body'),
    activeElement: null,
    getElementById: id => (id === 'root' ? root : notice),
    createElement: tag => new Element(tag),
    createElementNS: (ns, tag) => new Element(tag),
    createTextNode: text => new Element('text', text),
    addEventListener() {},
  };
  const window = {addEventListener() {}};
  const calls = [];
  const device = {
    getData: () => ({id: 'device-a'}),
    getName: () => 'Test airco',
    getAvailable: () => true,
    getCapabilities: () => Object.keys(readings),
    hasCapability: id => Object.hasOwn(readings, id),
    getCapabilityValue: id => readings[id],
    getCapabilityOptions: id => {
      if (id === 'onoff') throw new Error('Invalid Capability');
      return id === 'target_temperature' ? {min: 16, max: 30, step: 1} : {};
    },
    getStoreValue: () => undefined,
    onCapability: async (id, value) => {
      calls.push(['capability', id, value]);
      readings[id] = value;
    },
    getLocalFilterMaintenance: () => ({initialized: false, interval: 240}),
  };
  const homey = {
    drivers: {getDriver: () => ({getDevices: () => [device]})},
    settings: {get: () => undefined},
    i18n: {getLanguage: () => 'nl'},
    clock: {getTimezone: () => 'Europe/Amsterdam'},
  };
  const dir = path.join(__dirname, '..', '.homeybuild', 'widgets', kind);
  const api = require(path.join(dir, 'api.js'));
  const sdk = {
    ready: options => calls.push(['ready', options.height]),
    getSettings: () => ({}),
    getWidgetInstanceId: () => 'dashboard:widget-123',
    setHeight: async height => calls.push(['height', height]),
    api: async (method, endpoint, body) => {
      calls.push([method, endpoint, body.instance]);
      if (fail) throw new Error('test API failure');
      if (endpoint === '/value') return api.value({homey, body});
      assert.equal(endpoint, '/snapshot');
      return api.snapshot({homey, body});
    },
  };
  const html = fs.readFileSync(path.join(dir, 'public', 'index.html'), 'utf8');
  assert(!/<script[^>]+src=/.test(html));
  assert(!/<link[^>]+stylesheet/.test(html));
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  vm.runInNewContext(script, {
    document,
    window,
    console: {error() {}},
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval() {},
  });
  return {root, notice, calls, window, sdk};
}

for (const kind of ['airco-control', 'airco-technical', 'airco-maintenance']) {
  test(kind + ' packaged widget initializes and renders API data', async () => {
    const {root, notice, calls, window, sdk} = createFixture(kind);
    assert.equal(typeof window.onHomeyReady, 'function');
    await window.onHomeyReady(sdk);
    assert.deepEqual(calls[0], ['ready', 180]);
    assert.deepEqual(calls[1], ['POST', '/snapshot', 'dashboard:widget-123']);
    assert.match(flatten(root), /Test airco/);
    if (kind === 'airco-maintenance')
      assert.match(flatten(root), /Teller niet gestart/);
    assert.equal(notice.textContent, '');

    const closed = node =>
      (node.tagName !== 'DETAILS' || !node.open) && node.children.every(closed);

    assert(closed(root), 'all widget sections should start collapsed');
    if (kind === 'airco-control') {
      const find = node => [node, ...node.children.flatMap(find)];

      const fan = find(root).find(
        node =>
          node.tagName === 'SELECT' &&
          node['aria-label'] === 'Ventilatorsnelheid',
      );
      assert(fan, 'fan speed must use a dropdown');
      assert.deepEqual(
        fan.children.map(option => option.value),
        ['0', '20', '40', '60', '80', '100'],
      );
      assert.equal(fan.value, '60');
    }
    assert(calls.some(call => call[0] === 'height' && call[1] >= 120));
  });
}
test('snapshot failure releases loading state and exposes error', async () => {
  const fixture = createFixture('airco-control', true);
  const {root, notice, calls, window, sdk} = fixture;
  await window.onHomeyReady(sdk);
  assert.deepEqual(calls[0], ['ready', 180]);
  assert.match(notice.textContent, /test API failure/);
  assert.match(flatten(root), /Refresh|Vernieuwen/);
});

test('collapsed control power shortcut sends off and on via widget API', async () => {
  const {root, notice, calls, window, sdk} = createFixture('airco-control');
  await window.onHomeyReady(sdk);

  const power = () => root.querySelector('.power-shortcut');

  const heading = root.querySelector('.device-heading');
  assert(heading.children.includes(power()), 'shortcut shares the heading row');
  assert(
    heading.children.includes(root.querySelector('.connection-status')),
    'connection status shares the heading row',
  );
  assert.equal(power().children.length, 1, 'icon-only shortcut');
  assert.equal(power().disabled, false);
  assert.equal(power()['aria-pressed'], 'true');
  await power().listeners.click();
  assert(
    calls.some(
      c => c[0] === 'capability' && c[1] === 'onoff' && c[2] === false,
    ),
  );
  assert.equal(power()['aria-pressed'], 'false');
  await power().listeners.click();
  assert(
    calls.some(c => c[0] === 'capability' && c[1] === 'onoff' && c[2] === true),
  );
  assert.equal(power()['aria-pressed'], 'true');
  assert.doesNotMatch(notice.textContent, /geweigerd|mislukt/i);
});
