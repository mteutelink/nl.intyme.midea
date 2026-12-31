function tr(k) {
  return dictionary[k]?.[data?.language === 'nl' ? 1 : 0] || k;
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = String(text);
  return n;
}

function append(parent, ...children) {
  children.filter(Boolean).forEach(n => parent.append(n));
  return parent;
}

function cap(d, id) {
  return d.capabilities[id];
}

function known(c) {
  return c && c.value !== null && c.value !== undefined;
}

function fmt(c) {
  if (!known(c)) return '—';
  if (c.type === 'string') return String(c.value);
  if (c.type === 'boolean') return tr(c.value ? 'on' : 'off');
  if (c.type === 'enum')
    return c.choices?.find(x => x.id === c.value)?.label || String(c.value);
  return number(c.value, c.unit);
}

// Homey capability values, limits and commands always stay in Celsius.
function number(v, unit = '', digits = 2, difference = false) {
  if (!Number.isFinite(v)) return '—';
  if (unit === '°C' && data?.imperial) {
    v = v * 1.8 + (difference ? 0 : 32);
    unit = '°F';
    digits = Math.min(1, digits);
  }
  const locale = data?.locale || data?.language || 'en';
  const options = {maximumFractionDigits: digits};
  let formatted;
  try {
    formatted = new Intl.NumberFormat(locale, options).format(v);
  } catch {
    formatted = new Intl.NumberFormat('en', options).format(v);
  }
  return formatted + (unit ? ' ' + unit : '');
}

function btn(label, fn, disabled = false, pressed) {
  const b = el('button', '', label);
  b.type = 'button';
  b.disabled = busy || disabled;
  if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
  b.addEventListener('click', fn);
  return b;
}

function updateHeight() {
  // scrollHeight also includes the previous viewport height and cannot shrink.
  const h = Math.max(
    120,
    Math.ceil(
      root.getBoundingClientRect().height +
        notice.getBoundingClientRect().height +
        24,
    ),
  );
  if (h !== lastHeight && H?.setHeight) {
    lastHeight = h;
    Promise.resolve(H.setHeight(h)).catch(() => {});
  }
}

function devicePicker() {
  const box = el('details');
  box.open = pickerOpen || !data.selected.length;
  box.addEventListener('toggle', () => {
    if (box.isConnected) pickerOpen = box.open;
    updateHeight();
  });
  box.append(
    el(
      'summary',
      'sub',
      tr(MULTI ? 'selectMany' : 'select') + ' · ' + data.selected.length,
    ),
  );
  if (!data.choices.length) {
    box.append(el('p', 'sub', tr('empty')));
    return box;
  }
  if (!MULTI) {
    const select = el('select');
    select.setAttribute('aria-label', tr('select'));
    const first = el('option', '', tr('choose'));
    first.value = '';
    select.append(first);
    for (const choice of data.choices) {
      const o = el('option', '', choice.name);
      o.value = choice.id;
      select.append(o);
    }
    select.value = data.selected[0] || '';
    select.disabled = busy;
    select.addEventListener('change', () =>
      runAction('/selection', {ids: select.value ? [select.value] : []}),
    );
    box.append(select);
  } else {
    const fieldset = el('fieldset', 'pick');
    const inputs = [];
    for (const choice of data.choices) {
      const input = el('input');
      input.type = 'checkbox';
      input.value = choice.id;
      input.checked = data.selected.includes(choice.id);
      input.disabled = busy;
      inputs.push(input);
      append(fieldset, append(el('label'), input, el('span', '', choice.name)));
    }
    box.append(
      fieldset,
      btn(tr('save'), () =>
        runAction('/selection', {
          ids: inputs.filter(x => x.checked).map(x => x.value),
        }),
      ),
    );
  }
  return box;
}

function tile(c) {
  return append(
    el('div', 'tile'),
    el('small', '', c.label),
    el('span', 'value', fmt(c)),
  );
}

function tiles(d, ids) {
  const g = el('div', 'tiles');
  for (const id of ids) {
    const c = cap(d, id);
    if (c) g.append(tile(c));
  }
  return g.children.length ? g : null;
}

function status(d) {
  const s = el('small', 'connection-status');
  s.append(
    el('span', 'dot' + (d.available ? ' online' : '')),
    document.createTextNode(tr(d.available ? 'online' : 'offline')),
  );
  return s;
}

function heading(d) {
  return append(
    el('div', 'row spread device-heading'),
    el('span', 'name grow', d.name),
    status(d),
  );
}

function command(d, c, value) {
  if (!d.available || !c?.writable || busy) return;
  return runAction('/value', {id: d.id, capability: c.id, value});
}

function toggle(d, c) {
  return btn(
    c.label,
    () => command(d, c, !c.value),
    !c.writable || typeof c.value !== 'boolean',
    c.value === true,
  );
}

function selector(d, c) {
  const select = el('select');
  select.setAttribute('aria-label', c.label);
  const ph = el('option', '', tr('unknown'));
  ph.value = '';
  ph.disabled = true;
  select.append(ph);
  for (const choice of c.choices || []) {
    const o = el('option', '', choice.label);
    o.value = choice.id;
    select.append(o);
  }
  select.value = known(c) ? c.value : '';
  select.disabled = busy || !c.writable || !c.choices?.length;
  select.addEventListener('change', () => command(d, c, select.value));
  return append(el('label'), el('span', 'sub', c.label), select);
}

function adjustment(d, c) {
  const r = el('div', 'temp');
  if (!known(c)) return append(r, el('span', 'value', '—'));
  const step = Number.isFinite(c.step) && c.step > 0 ? c.step : 1;

  const change = delta => Math.round((c.value + delta) * 1000) / 1000;

  append(
    r,
    btn(
      '−',
      () => command(d, c, change(-step)),
      !c.writable || change(-step) < (c.min ?? -Infinity),
    ),
    el('span', 'value', fmt(c)),
    btn(
      '+',
      () => command(d, c, change(step)),
      !c.writable || change(step) > (c.max ?? Infinity),
    ),
  );
  return r;
}

function comfortControls(d, all) {
  const excluded = new Set([
    'onoff',
    'target_temperature',
    'thermostat_mode',
    'thermostat_fan_speed',
    'thermostat_fan_speed_percentage',
    'thermostat_swing_mode',
  ]);
  const cs = Object.values(d.capabilities).filter(
    c => c.writable && !excluded.has(c.id),
  );
  const chosen = all
    ? cs
    : cs.filter(c =>
        [
          'thermostat_eco',
          'thermostat_ieco',
          'thermostat_boost',
          'thermostat_sleep',
          'thermostat_silent',
          'thermostat_display',
        ].includes(c.id),
      );
  const group = el('div', 'controls'),
    buttons = el('div', 'toggles');
  for (const c of chosen) {
    if (c.type === 'boolean') buttons.append(toggle(d, c));
    else if (c.type === 'enum') group.append(selector(d, c));
    else if (c.type === 'number')
      group.append(
        append(el('label'), el('span', 'sub', c.label), adjustment(d, c)),
      );
  }
  if (buttons.children.length) group.prepend(buttons);
  return group.children.length ? group : el('div', 'sub', tr('noFeature'));
}
