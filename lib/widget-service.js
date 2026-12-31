'use strict';
const definitions = require('./widget-capabilities');
const basic = [
  'onoff',
  'target_temperature',
  'thermostat_mode',
  'thermostat_fan_speed',
  'thermostat_fan_speed_percentage',
  'thermostat_swing_mode',
];
const comfort = Object.keys(definitions).filter(
  id => definitions[id].setable && !basic.includes(id),
);
const kinds = new Set([
  'control',
  'overview',
  'comfort',
  'technical',
  'maintenance',
]);
const multi = new Set(['overview', 'maintenance']);

const finite = v => typeof v === 'number' && Number.isFinite(v);

const primitive = v =>
  typeof v === 'boolean' || typeof v === 'string' || finite(v);

const writeFor = kind =>
  kind === 'control'
    ? [...basic, ...comfort]
    : kind === 'overview'
      ? ['onoff', 'target_temperature', 'thermostat_mode']
      : kind === 'comfort'
        ? comfort
        : [];

const localized = (v, lang) =>
  typeof v === 'string' ? v : (v?.[lang] ?? v?.en ?? '');

function listDevices(homey) {
  return homey.drivers
    .getDriver('airco')
    .getDevices()
    .map(device => ({id: String(device.getData().id), device}));
}

function selectionKey(kind, instance) {
  if (
    !kinds.has(kind) ||
    typeof instance !== 'string' ||
    !instance.trim() ||
    instance.length > 256
  )
    throw Error('Invalid widget instance');
  // Keep old UUID keys unchanged; safely encode other valid SDK identifiers.
  const key = /^[a-zA-Z0-9_-]{1,128}$/.test(instance)
    ? instance
    : 'encoded.' + Buffer.from(instance, 'utf8').toString('base64url');
  return 'mideaWidgetSelection.' + kind + '.' + key;
}

function selection(homey, kind, instance, entries) {
  const key = selectionKey(kind, instance);
  const saved = homey.settings.get(key);
  const ids = Array.isArray(saved)
    ? saved.filter(
        id => typeof id === 'string' && entries.some(e => e.id === id),
      )
    : [];
  // Single widgets require explicit selection unless there is just one device.
  return Array.isArray(saved)
    ? ids.slice(0, multi.has(kind) ? 50 : 1)
    : multi.has(kind)
      ? entries.map(e => e.id).slice(0, 50)
      : entries.length === 1
        ? [entries[0].id]
        : [];
}

function setSelection(homey, kind, instance, ids) {
  const entries = listDevices(homey),
    key = selectionKey(kind, instance);
  if (
    !Array.isArray(ids) ||
    ids.length > (multi.has(kind) ? 50 : 1) ||
    ids.some(id => typeof id !== 'string' || !entries.some(e => e.id === id)) ||
    new Set(ids).size !== ids.length
  )
    throw Error('Invalid device selection');
  homey.settings.set(key, ids);
  return true;
}

function capMeta(device, id, lang) {
  if (
    !device.hasCapability(id) ||
    !Object.prototype.hasOwnProperty.call(definitions, id)
  )
    return null;
  const def = definitions[id];
  let raw;
  try {
    raw = device.getCapabilityValue(id);
  } catch {
    // A newly attached capability may not be readable yet.
    return null;
  }
  let options;
  try {
    options = device.getCapabilityOptions(id) || {};
  } catch {
    // Fall back to the manifest for display; do not allow unvalidated writes.
    options = {};
    return {
      id,
      type: def.type,
      label: localized(def.title, lang) || id,
      unit: localized(def.units, lang),
      value:
        id === 'thermostat_fan_speed_percentage'
          ? finite(raw) && raw >= 0 && raw <= 1
            ? Math.round(raw * 100)
            : null
          : primitive(raw)
            ? raw
            : null,
      // A present, readable native onoff boolean has no range or enum options
      // to validate. Homey can reject getCapabilityOptions for native caps.
      writable:
        id === 'onoff' && def.setable === true && typeof raw === 'boolean',
      ...(Array.isArray(def.values)
        ? {
            choices: def.values.map(v => ({
              id: v.id,
              label: localized(v.title || v.label, lang) || v.id,
            })),
          }
        : {}),
    };
  }
  // Widgets use human-readable percentages, unlike the native Homey slider.
  if (id === 'thermostat_fan_speed_percentage') {
    return {
      id,
      type: def.type,
      label: localized(def.title, lang) || id,
      unit: '%',
      value: finite(raw) && raw >= 0 && raw <= 1 ? Math.round(raw * 100) : null,
      writable: def.setable === true,
      min: 0,
      max: 100,
      step: 1,
    };
  }
  const values = Array.isArray(options.values) ? options.values : def.values;
  const value = primitive(raw) ? raw : null;
  return {
    id,
    type: def.type,
    label: localized(options.title || def.title, lang) || id,
    unit: localized(def.units, lang),
    value,
    writable: def.setable === true,
    ...(finite(options.min ?? def.min) ? {min: options.min ?? def.min} : {}),
    ...(finite(options.max ?? def.max) ? {max: options.max ?? def.max} : {}),
    ...(finite(options.step ?? def.step)
      ? {step: options.step ?? def.step}
      : {}),
    ...(Array.isArray(values)
      ? {
          choices: values
            .filter(v => typeof v.id === 'string')
            .map(v => ({
              id: v.id,
              label: localized(v.title || v.label, lang) || v.id,
            })),
        }
      : {}),
  };
}

function snapshotDevice(entry, homey, kind, lang) {
  const {device, id} = entry,
    available = device.getAvailable() === true,
    capabilities = {};
  for (const cap of device.getCapabilities()) {
    const data = capMeta(device, cap, lang);
    if (data) {
      if (
        (kind === 'technical' ||
          (kind === 'control' && cap === 'measure_fan_speed_indoor')) &&
        typeof device.isMideaTelemetryFresh === 'function' &&
        !device.isMideaTelemetryFresh(cap)
      ) {
        data.value = null;
        data.stale = true;
      }
      if (cap === 'measure_power' || cap === 'meter_power') {
        const source =
          typeof device.getSettings === 'function' &&
          device.getSettings().midea_energy_source;
        if (source === 'outdoor')
          data.label =
            lang === 'nl'
              ? cap === 'measure_power'
                ? 'Buitenunitvermogen (schatting)'
                : 'Geschatte buitenunitenergie'
              : cap === 'measure_power'
                ? 'Outdoor unit power (estimate)'
                : 'Estimated outdoor unit energy';
      }
      data.writable =
        data.writable && writeFor(kind).includes(cap) && available;
      capabilities[cap] = data;
    }
  }
  const result = {
    id,
    name: device.getName(),
    available,
    capabilities,
    outdoorTemperatureFresh:
      typeof device.isMideaOutdoorTemperatureFresh === 'function' &&
      device.isMideaOutdoorTemperatureFresh(),
  };
  if (kind === 'technical' && typeof device.getSensorSources === 'function') {
    result.sensorSources = device.getSensorSources();
  }
  if (kind === 'maintenance') {
    try {
      result.localFilter =
        typeof device.getLocalFilterMaintenance === 'function'
          ? device.getLocalFilterMaintenance()
          : null;
    } catch {
      result.localFilter = null;
    }
    const reported = device.getStoreValue('mideaCapabilities')?.reported;
    result.features =
      reported && typeof reported === 'object'
        ? Object.entries(reported)
            .filter(
              ([k, v]) =>
                /^[a-zA-Z0-9_]{1,80}$/.test(k) &&
                (typeof v === 'boolean' || finite(v)),
            )
            .map(([name, value]) => ({name, value}))
        : [];
    const probes = device.getStoreValue('mideaFeatureDiagnostics');
    result.probes =
      probes && typeof probes === 'object'
        ? Object.entries(probes)
            .filter(
              ([k, v]) =>
                /^[a-zA-Z0-9_.-]{1,100}$/.test(k) &&
                v &&
                ['confirmed', 'unknown'].includes(v.status),
            )
            .map(([name, v]) => ({name, status: v.status}))
        : [];
  }
  return result;
}

function snapshot(homey, kind, instance) {
  const entries = listDevices(homey),
    selected = selection(homey, kind, instance, entries),
    locale = homey.i18n.getLanguage() || 'en',
    lang = locale.split('-')[0] === 'nl' ? 'nl' : 'en';
  return {
    language: lang,
    locale,
    imperial: homey.i18n.getUnits?.() === 'imperial',
    selected,
    choices: entries.map(e => ({id: e.id, name: e.device.getName()})),
    devices: entries
      .filter(e => selected.includes(e.id))
      .map(e => snapshotDevice(e, homey, kind, lang)),
  };
}

function validateWrite(meta, value) {
  if (!meta?.writable) throw Error('Capability not writable');
  if (meta.type === 'boolean' && typeof value === 'boolean') return;
  if (
    meta.type === 'enum' &&
    typeof value === 'string' &&
    meta.choices?.some(c => c.id === value)
  )
    return;
  if (
    meta.type === 'number' &&
    finite(value) &&
    (!finite(meta.min) || value >= meta.min) &&
    (!finite(meta.max) || value <= meta.max)
  ) {
    const step = meta.step;
    if (
      !finite(step) ||
      step <= 0 ||
      Math.abs(
        (value - (meta.min ?? 0)) / step -
          Math.round((value - (meta.min ?? 0)) / step),
      ) < 1e-6
    )
      return;
  }
  throw Error('Invalid capability value');
}

async function setValue(homey, kind, body) {
  const entries = listDevices(homey);
  const selected = selection(homey, kind, body?.instance, entries);
  if (typeof body?.id !== 'string' || !selected.includes(body.id))
    throw Error('Device not selected');
  const device = entries.find(e => e.id === body.id)?.device;
  if (!device || device.getAvailable() !== true)
    throw Error('Device unavailable');
  if (
    typeof body.capability !== 'string' ||
    !writeFor(kind).includes(body.capability)
  )
    throw Error('Capability not allowed for widget');
  const meta = capMeta(device, body.capability, 'en');
  validateWrite(meta, body.value);
  const value =
    body.capability === 'thermostat_fan_speed_percentage'
      ? body.value / 100
      : body.value;
  await device.onCapability(body.capability, value, null);
  return {accepted: true};
}

async function rescan(homey, kind, body) {
  if (kind !== 'maintenance') throw Error('Rescan is not available');
  const entries = listDevices(homey);
  if (!selection(homey, kind, body?.instance, entries).includes(body?.id))
    throw Error('Device not selected');
  const device = entries.find(e => e.id === body.id)?.device;
  if (!device || device.getAvailable() !== true)
    throw Error('Device unavailable');
  await device.refreshMideaFeatures();
  return {accepted: true};
}

async function localFilterAction(homey, kind, body, action) {
  if (kind !== 'maintenance') throw Error('Filter management is not available');
  const entries = listDevices(homey);
  if (!selection(homey, kind, body?.instance, entries).includes(body?.id))
    throw Error('Device not selected');
  const device = entries.find(e => e.id === body.id)?.device;
  if (!device) throw Error('Unknown device');
  if (action === 'cleaned') {
    if (body.confirmed !== true) throw Error('Cleaning confirmation required');
    await device.confirmLocalFilterCleaning();
  } else if (action === 'interval') {
    await device.setLocalFilterInterval(body.hours);
  } else {
    throw Error('Invalid filter action');
  }
  return {accepted: true};
}

module.exports = {
  localFilterAction,
  snapshot,
  setSelection,
  setValue,
  rescan,
  validateWrite,
  capMeta,
};
