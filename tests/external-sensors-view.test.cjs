const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(
  path.join(__dirname, '../drivers/airco/repair/external_sensors.html'),
  'utf8',
);
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

async function mount({language = 'en', countedBy = 'meter'} = {}) {
  const elements = new Map(
    Array.from(html.matchAll(/\bid="([^"]+)"/g), ([, id]) => [
      id,
      {
        id,
        value: '',
        options: [],
        disabled: false,
        replaceChildren() {
          this.options.length = 0;
        },
        add(option) {
          this.options.push(option);
        },
      },
    ]),
  );
  const meters = [
    {id: 'meter-a', name: 'Meter A', available: true},
    {id: 'meter-b', name: 'Meter B', available: true},
    {id: 'offline', name: 'Offline', available: false},
  ];
  const climate = {
    temperature: null,
    humidity: null,
  };
  let link = null;
  let fail = '';
  const calls = [];
  const errors = [];
  const Homey = {
    getLanguage: () => language,
    showLoadingOverlay() {},
    hideLoadingOverlay() {},
    error: error => errors.push(error),
    emit(event, data, callback) {
      calls.push({event, data: JSON.parse(JSON.stringify(data))});
      queueMicrotask(() => {
        if (event === fail) return callback(new Error('Action failed'));
        if (event === 'externalSensorOptions')
          return callback(null, {
            link,
            countedBy,
            source: link ? 'external' : 'disabled',
            meters,
            temperature: [
              {
                id: 'temp',
                name: 'Room temp',
                capability: 'measure_temperature',
                available: true,
              },
            ],
            humidity: [
              {
                id: 'humid',
                name: 'Room humidity',
                capability: 'measure_humidity',
                available: true,
              },
            ],
            climate,
            orphaned: [],
          });
        if (event === 'linkExternalEnergy') {
          if (link) return callback(new Error('Already linked'));
          link = {
            ...meters.find(meter => meter.id === data.id),
            phase: 'active',
          };
        }
        if (event === 'unlinkExternalEnergy') link = null;
        if (event === 'saveExternalClimate') Object.assign(climate, data);
        callback(null, {});
      });
    },
  };
  vm.runInNewContext(script, {
    document: {getElementById: id => elements.get(id)},
    Option: class {
      constructor(label, value) {
        this.label = label;
        this.value = value;
      }
    },
    Homey,
    Error,
  });
  await new Promise(resolve => setImmediate(resolve));
  return {
    elements,
    calls,
    errors,
    getLink: () => link,
    climate,
    fail: event => {
      fail = event;
    },
    select: async (id, value) => {
      const element = elements.get(id);
      assert.equal(element.disabled, false);
      element.value = value;
      await element.onchange();
    },
  };
}

test('the energy dropdown links, switches and unlinks without separate buttons', async () => {
  const f = await mount();
  assert(!f.elements.has('link-meter'));
  assert(!f.elements.has('unlink-meter'));
  assert.equal(
    f.elements
      .get('energy-meter')
      .options.find(option => option.value === 'offline').disabled,
    true,
  );
  assert.deepEqual(
    f.calls.map(call => call.event),
    ['externalSensorOptions'],
  );
  await f.select('energy-meter', 'meter-a');
  assert.equal(f.getLink().id, 'meter-a');
  assert.equal(f.elements.get('energy-meter').value, 'meter-a');
  await f.select('energy-meter', 'meter-b');
  assert.equal(f.getLink().id, 'meter-b');
  assert.deepEqual(
    f.calls.map(call => call.event),
    [
      'externalSensorOptions',
      'linkExternalEnergy',
      'externalSensorOptions',
      'unlinkExternalEnergy',
      'linkExternalEnergy',
      'externalSensorOptions',
    ],
  );
  await f.select('energy-meter', '');
  assert.equal(f.getLink(), null);
  assert.equal(f.elements.get('energy-meter').value, '');
  assert.equal(f.errors.length, 0);
});

test('failed energy selections reload the actual link state', async () => {
  const f = await mount();
  await f.select('energy-meter', 'meter-a');
  f.fail('unlinkExternalEnergy');
  await f.select('energy-meter', '');
  assert.equal(f.getLink().id, 'meter-a');
  assert.equal(f.elements.get('energy-meter').value, 'meter-a');
  f.fail('linkExternalEnergy');
  await f.select('energy-meter', 'meter-b');
  assert.equal(f.getLink(), null);
  assert.equal(f.elements.get('energy-meter').value, '');
  assert.equal(f.errors.length, 2);
});

test('temperature and humidity selections are automatically saved and cleared independently', async () => {
  const f = await mount();
  assert(!f.elements.has('save-climate'));
  const temp = JSON.stringify(['temp', 'measure_temperature']);
  const humid = JSON.stringify(['humid', 'measure_humidity']);
  await f.select('temperature-sensor', temp);
  assert.equal(f.climate.temperature.id, 'temp');
  await f.select('humidity-sensor', humid);
  assert.equal(f.climate.humidity.id, 'humid');
  assert.equal(f.climate.temperature.id, 'temp');
  await f.select('temperature-sensor', '');
  assert.equal(f.climate.temperature, null);
  assert.equal(f.climate.humidity.id, 'humid');
  assert.equal(f.errors.length, 0);
});

test('Dutch explanation and Energy status distinguish display from Energy accounting', async () => {
  const f = await mount({language: 'nl', countedBy: 'none'});
  assert.match(
    f.elements.get('energy-accounting-note').textContent,
    /zonder ze nogmaals te tellen/,
  );
  assert.match(
    f.elements.get('energy-unlink-note').textContent,
    /dubbeltelling/,
  );
  assert.match(
    f.elements.get('energy-state').textContent,
    /Interne energiemeting uit/,
  );
  await f.select('energy-meter', 'meter-a');
  assert.match(
    f.elements.get('energy-state').textContent,
    /Meter uitgesloten van Energie/,
  );
});
