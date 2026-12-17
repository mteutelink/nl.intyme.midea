// Browser regression screenshots only; never overwrite App Store preview artwork.
const {chromium} = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const {capMeta} = require('../lib/widget-service');
const root = path.join(__dirname, '..');
const screenshotDir = process.env.WIDGET_SCREENSHOT_DIR
  ? path.resolve(process.env.WIDGET_SCREENSHOT_DIR)
  : fs.mkdtempSync(path.join(os.tmpdir(), 'midea-widget-screenshots-'));
fs.mkdirSync(screenshotDir, {recursive: true});
const kinds = ['control', 'maintenance', 'technical'];
const state = {
  onoff: true,
  thermostat_mode: 'heat',
  target_temperature: 22,
  measure_temperature: 21.5,
  'measure_temperature.outside': 8.5,
  thermostat_fan_speed_percentage: 0,
  thermostat_fan_speed: 'auto',
  thermostat_swing_mode: 'off',
  thermostat_eco: false,
  thermostat_boost: false,
  measure_coil_temperature_indoor: 41.5,
  measure_coil_temperature_outdoor: 3.5,
  measure_fan_speed_indoor: 1064,
  measure_fan_speed_outdoor: 752,
  measure_compressor_frequency: 36,
  measure_compressor_current: 3,
  measure_compressor_voltage: 232,
  measure_discharge_temperature: 52,
  measure_outdoor_unit_power: 620,
  measure_compressor_runtime: 512,
  measure_compressor_total_hours: 2523,
  measure_outdoor_fan_target_speed: 760,
  midea_defrost_phase: 0,
  alarm_filter: false,
  alarm_defrost: false,
  midea_error_code: 0,
  midea_error_description: 'No error',
};
const fixtureDevice = {
  hasCapability: id => Object.hasOwn(state, id),
  getCapabilityValue: id => state[id],
  getCapabilityOptions: id =>
    id === 'target_temperature' ? {min: 16, max: 30, step: 1} : {},
};

function fixture(kind, dark) {
  const capabilities = {};
  for (const id of Object.keys(state)) {
    const meta = capMeta(fixtureDevice, id, 'en');
    if (meta)
      capabilities[id] = {
        ...meta,
        writable: kind === 'control' && meta.writable,
      };
  }
  return {
    language: 'en',
    selected: ['preview'],
    choices: [{id: 'preview', name: 'Living room'}],
    weather: {code: 2, isDay: !dark},
    devices: [
      {
        id: 'preview',
        name: 'Living room',
        available: true,
        capabilities,
        outdoorTemperatureFresh: true,
        localFilter: {
          initialized: true,
          percent: 72,
          status: 'ok',
          remainingHours: 172.8,
          usedHours: 67.2,
          interval: 240,
          cleanedAt: '2026-11-15T12:00:00Z',
        },
        features: [{name: 'outdoorFanSpeedSensor', value: true}],
        probes: [],
      },
    ],
  };
}

async function main() {
  const browser = await chromium.launch({headless: true});
  try {
    for (const kind of kinds)
      for (const theme of ['light', 'dark']) {
        const dir = path.join(root, 'widgets', 'airco-' + kind);
        const html = fs.readFileSync(
          path.join(dir, 'public', 'index.html'),
          'utf8',
        );
        const page = await browser.newPage({
          viewport: {width: 480, height: 300},
          deviceScaleFactor: 1,
          colorScheme: theme,
          timezoneId: 'Europe/Amsterdam',
        });
        try {
          await page.route('**/*', route => route.abort());
          await page.setContent(html);
          await page.evaluate(
            async data => {
              await window.onHomeyReady({
                ready() {},
                setHeight() {},
                getSettings: () => ({weather_background: true}),
                getWidgetInstanceId: () => 'preview',
                api: async (method, endpoint, body) => {
                  if (method !== 'POST') throw Error('Unexpected preview API');
                  if (
                    endpoint === '/value' &&
                    body.capability === 'onoff' &&
                    typeof body.value === 'boolean'
                  ) {
                    data.devices[0].capabilities.onoff.value = body.value;
                    return {accepted: true};
                  }
                  if (endpoint !== '/snapshot')
                    throw Error('Unexpected preview API');
                  return data;
                },
              });
            },
            fixture(kind, theme === 'dark'),
          );
          await page.locator('#root .name').waitFor();
          assert.equal(
            await page.locator('details[open]').count(),
            0,
            kind + ' preview must be collapsed',
          );
          assert.equal(await page.locator('#notice').textContent(), '');
          await page.addStyleTag({
            content: `
          html {background:${theme === 'dark' ? '#20242c' : '#ffffff'};font:14px Arial,sans-serif;}
          body {width:380px;position:absolute;left:0;top:0; transform-origin:top left;}
          *,*::before,*::after {animation:none!important;transition:none!important;}
        `,
          });
          await page.evaluate(() => {
            const b = document.body;
            const h = b.getBoundingClientRect().height;
            const scale = Math.min(1, (300 - 12) / h, (480 - 12) / 380);
            b.style.transform = 'scale(' + scale + ')';
            b.style.left = (480 - 380 * scale) / 2 + 'px';
            b.style.top = (300 - h * scale) / 2 + 'px';
          });
          if (kind === 'control') {
            for (const selector of [
              'button.power-shortcut',
              'button.unit-shortcut',
            ]) {
              const shortcut = page.locator(selector);
              const hit = await shortcut.evaluate(button => {
                const b = button.getBoundingClientRect();
                const top = document.elementFromPoint(
                  b.x + b.width / 2,
                  b.y + b.height / 2,
                );
                return top === button || button.contains(top);
              });
              assert(
                hit,
                'Power shortcut must be the topmost clickable element',
              );
              await shortcut.click({timeout: 5000});
              await page
                .locator('button.power-shortcut[aria-pressed="false"]')
                .waitFor({timeout: 5000});
              await shortcut.click({timeout: 5000});
              await page
                .locator('button.power-shortcut[aria-pressed="true"]')
                .waitFor({timeout: 5000});
              console.log(
                'Verified actual browser hit-testing and power off/on (' +
                  theme +
                  ', ' +
                  selector +
                  ')',
              );
            }
            await page.evaluate(() => {
              document.getElementById('notice').textContent = '';
            });
          }
          await page.screenshot({
            path: path.join(
              screenshotDir,
              'airco-' + kind + '-' + theme + '.png',
            ),
            animations: 'disabled',
          });
          console.log(
            'Captured diagnostic screenshot of ' + kind + ' ' + theme,
          );
        } finally {
          await page.close();
        }
      }
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
