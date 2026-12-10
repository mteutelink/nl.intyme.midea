'use strict';
const KIND = 'technical';
const MULTI = ['overview', 'energy'].includes(KIND);
let H,
  settings = {},
  data = null,
  busy = false,
  stopped = false,
  timer,
  lastHeight = 0,
  pickerOpen = false,
  instance;
const samples = new Map();
const root = document.getElementById('root'),
  notice = document.getElementById('notice');
const dictionary = {
  select: ['Select air conditioner', 'Selecteer airco'],
  selectMany: ['Select air conditioners', 'Selecteer airco’s'],
  save: ['Save selection', 'Selectie opslaan'],
  choose: [
    'Choose a device to continue.',
    'Kies een apparaat om verder te gaan.',
  ],
  empty: [
    'No paired Midea air conditioners.',
    'Geen gekoppelde Midea-airco’s.',
  ],
  online: ['Online', 'Online'],
  offline: ['Unavailable', 'Niet beschikbaar'],
  unknown: ['Unknown', 'Onbekend'],
  off: ['Off', 'Uit'],
  on: ['On', 'Aan'],
  loading: ['Loading…', 'Laden…'],
  failed: ['Unable to retrieve data.', 'Gegevens ophalen mislukt.'],
  writeFailed: [
    'Change rejected or not confirmed.',
    'Wijziging geweigerd of niet bevestigd.',
  ],
  saved: [
    'Command accepted; reading back state.',
    'Commando geaccepteerd; status wordt uitgelezen.',
  ],
  refresh: ['Refresh', 'Vernieuwen'],
  comfort: ['Comfort', 'Comfort'],
  noFeature: [
    'No compatible readings or controls yet.',
    'Nog geen bevestigde metingen of bediening.',
  ],
  mode: ['Mode', 'Modus'],
  target: ['Target', 'Gewenst'],
  inside: ['Inside', 'Binnen'],
  today: ['Measured today', 'Vandaag gemeten'],
  total: ['Combined power', 'Gezamenlijk vermogen'],
  partial: [
    'Partial: since first measurement today.',
    'Gedeeltelijk: sinds eerste meting vandaag.',
  ],
  reset: [
    'Counter reset; consumption may be incomplete.',
    'Meterreset; verbruik kan onvolledig zijn.',
  ],
  cost: ['Estimated cost', 'Geschatte kosten'],
  since: ['Since', 'Sinds'],
  live: ['Current session trend', 'Trend deze dashboardsessie'],
  features: ['Detected features', 'Gedetecteerde functies'],
  probes: ['Read-only probes', 'Alleen-lezen detectie'],
  rescan: ['Detect features again', 'Functies opnieuw detecteren'],
  last: ['Dashboard refreshed', 'Dashboard bijgewerkt'],
  filter: ['Filter maintenance needed', 'Filteronderhoud nodig'],
  filterOK: ['No filter alert reported', 'Geen filtermelding gerapporteerd'],
  defrost: ['Defrost active', 'Ontdooien actief'],
  code: ['Raw status code', 'Ruwe statuscode'],
  yes: ['Yes', 'Ja'],
  no: ['No', 'Nee'],
  confirmed: ['Confirmed', 'Bevestigd'],
  unsupported: ['Not supported', 'Niet ondersteund'],
  sensors: ['Sensors', 'Sensoren'],
  controls: ['Controls', 'Bediening'],
  energyCount: ['Reporting devices', 'Rapporterende apparaten'],
  pending: ['Working…', 'Bezig…'],
};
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
  return (
    new Intl.NumberFormat(data?.language === 'nl' ? 'nl-NL' : 'en-GB', {
      maximumFractionDigits: 2,
    }).format(c.value) + (c.unit ? ' ' + c.unit : '')
  );
}
function number(v, unit = '', digits = 2) {
  return Number.isFinite(v)
    ? new Intl.NumberFormat(data?.language === 'nl' ? 'nl-NL' : 'en-GB', {
        maximumFractionDigits: digits,
      }).format(v) + (unit ? ' ' + unit : '')
    : '—';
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
function status(d) {
  const s = el('small');
  s.append(
    el('span', 'dot' + (d.available ? ' online' : '')),
    document.createTextNode(tr(d.available ? 'online' : 'offline')),
  );
  return s;
}
function command(d, c, value) {
  if (!d.available || !c?.writable || busy) return;
  runAction('/value', {id: d.id, capability: c.id, value});
}
async function runAction(path, body) {
  if (busy) return;
  busy = true;
  notice.textContent = tr('pending');
  render();
  try {
    await H.api('POST', path, {instance, ...body});
    if (path === '/selection') pickerOpen = false;
    notice.textContent = path === '/selection' ? '' : tr('saved');
  } catch (error) {
    console.error('Midea widget action failed', error);
    notice.textContent = tr('writeFailed');
  } finally {
    busy = false;
    await refresh(true);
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

// Lightweight SVG instruments, using reported values only.
function instrument(label, width=240, height=140) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox', '0 0 '+width+' '+height);
  svg.setAttribute('class','instrument');
  svg.setAttribute('role','img');
  svg.setAttribute('aria-label',label);
  return svg;
}
function draw(svg, tag, attrs, value) {
  const node=document.createElementNS(svg.namespaceURI,tag);
  Object.entries(attrs).forEach(([key,val])=>node.setAttribute(key,String(val)));
  if(value!==undefined) node.textContent=value;
  svg.append(node);
  return node;
}
function instrumentText(svg,x,y,value,size=12,color='var(--ink)') {
  return draw(svg,'text',{x,y,fill:color,'font-size':size,'text-anchor':'middle'},value);
}
function ring(svg,x,y,r,fraction,color,offset=0,width=12) {
  draw(svg,'circle',{cx:x,cy:y,r,fill:'none',stroke:color,'stroke-width':width,pathLength:100,'stroke-dasharray':(Math.max(0,Math.min(1,fraction))*100)+' 100','stroke-dashoffset':-offset*100,transform:'rotate(-90 '+x+' '+y+')'});
}

function unitImage(d) {
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 220 100');
  svg.setAttribute('class', 'unit');
  svg.setAttribute('aria-hidden', 'true');
  const add = (tag, attrs, text) => {
    const n = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, String(v)));
    if (text !== undefined) n.textContent = text;
    svg.append(n);
  };
  add('rect', {
    x: 7,
    y: 8,
    width: 206,
    height: 57,
    rx: 11,
    fill: '#eceff3',
    stroke: '#c1cbd4',
  });
  add('path', {
    d: 'M11 45 H209 V55 Q209 62 202 62 H18 Q11 62 11 55Z',
    fill: '#424b57',
  });
  add('path', {
    d: 'M19 52 H201 M19 57 H201',
    stroke: '#8f9aa5',
    'stroke-width': 1,
  });
  add(
    'text',
    {
      x: 188,
      y: 34,
      'font-size': 15,
      'font-weight': 600,
      'text-anchor': 'middle',
      fill: '#586573',
    },
    known(cap(d, 'measure_temperature'))
      ? String(Math.round(cap(d, 'measure_temperature').value)) + '°'
      : '—',
  );
  if (cap(d, 'onoff')?.value === true && d.available) {
    const mode = cap(d, 'thermostat_mode')?.value;
    const color = ({heat: '#f3a14c', cool: '#498ff2', dry: '#36a9a2', fan: '#8494a8', fan_only: '#8494a8'})[mode] || '#8494a8';
    svg.setAttribute('data-active', 'true');
    svg.style.setProperty('--unit-glow', color + '66');
    for (const x of [55, 110, 165])
      add('path', {
        d: 'M' + x + ' 68 q-8 13 0 26',
        fill: 'none',
        stroke: color,
        'stroke-width': 3,
        'stroke-linecap': 'round',
        opacity: 0.8,
      });
  }
  return svg;
}
function heading(d) {
  return append(
    el('div', 'row spread'),
    el('span', 'name grow', d.name),
    status(d),
  );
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
function control(d, compact = false) {
  const wrap = el('div', 'stack device' + (!d.available ? ' offline' : ''));
  const power = cap(d, 'onoff'),
    mode = cap(d, 'thermostat_mode'),
    target = cap(d, 'target_temperature'),
    inside = cap(d, 'measure_temperature');
  wrap.append(heading(d));
  if (!compact) {
    const left = append(
      el('div', 'stack'),
      el('small', '', tr('inside')),
      el('div', 'large', fmt(inside)),
      el('small', 'mode-' + mode?.value, fmt(mode)),
    );
    wrap.append(append(el('div', 'hero'), unitImage(d), left));
  } else {
    wrap.append(
      append(
        el('div', 'row spread'),
        el('span', 'value', fmt(inside)),
        el('small', 'mode-' + mode?.value, fmt(mode)),
      ),
    );
  }
  const powerRow = el('div', 'row spread');
  if (target)
    powerRow.append(
      append(
        el('div', 'stack grow'),
        el('small', '', tr('target')),
        adjustment(d, target),
      ),
    );
  if (power) powerRow.append(toggle(d, power));
  if (powerRow.children.length) wrap.append(powerRow);
  const ctr = el('div', 'controls');
  for (const id of compact
    ? ['thermostat_mode']
    : ['thermostat_mode', 'thermostat_fan_speed', 'thermostat_swing_mode']) {
    const c = cap(d, id);
    if (c) ctr.append(selector(d, c));
  }
  if (!compact) {
    const percentage = cap(d, 'thermostat_fan_speed_percentage');
    if (percentage) {
      ctr.append(
        append(
          el('label'),
          el('span', 'sub', percentage.label),
          adjustment(d, percentage),
        ),
      );
    }
  }
  if (ctr.children.length) wrap.append(ctr);
  if (!compact) {
    const extras = tiles(d, [
      'measure_temperature.outside',
      'measure_humidity',
      'measure_power',
    ]);
    if (extras) wrap.append(extras);
    wrap.append(comfortControls(d, false));
  }
  return wrap;
}
function trend(key, value) {
  if (!Number.isFinite(value)) return null;
  const a = samples.get(key) || [];
  const now = Date.now();
  if (!a.length || now - a[a.length - 1].time >= 5000) {
    a.push({time: now, value});
    while (a.length > 45) a.shift();
    samples.set(key, a);
  }
  if (a.length < 2) return null;
  const min = Math.min(...a.map(v => v.value)),
    max = Math.max(...a.map(v => v.value)),
    span = Math.max(1, max - min);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 240 50');
  svg.setAttribute('class', 'chart');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute(
    'd',
    a
      .map(
        (v, i) =>
          (i ? 'L' : 'M') +
          (i * 240) / (a.length - 1) +
          ' ' +
          (45 - ((v.value - min) / span) * 40),
      )
      .join(' '),
  );
  svg.append(path);
  return svg;
}
function energy() {
  const ds = data.devices,
    reporting = ds.filter(d => d.available && known(cap(d, 'measure_power'))),
    sum = reporting.length
      ? reporting.reduce((s, d) => s + cap(d, 'measure_power').value, 0)
      : null;
  const box = el('div', 'stack');
  box.append(
    el('small', '', tr('total')),
    append(
      el('div', 'total'),
      el('span', 'large', number(sum, 'W', 0)),
      el('small', '', reporting.length + '/' + ds.length),
    ),
  );
  const chart = trend('combined:' + ds.map(d => d.id).join(','), sum);
  if (chart) box.append(chart, el('small', '', tr('live')));
  for (const d of ds) {
    const item = append(el('div', 'stack device'), heading(d));
    const g = tiles(d, [
      'measure_power',
      'meter_power',
      'measure_cycle_energy',
      'measure_outdoor_unit_power',
    ]);
    if (g) item.append(g);
    if (d.today) {
      item.append(
        append(
          el('div', 'row spread'),
          el('small', '', tr('today')),
          el('span', 'value', number(d.today.kwh, 'kWh')),
        ),
        el(
          'small',
          '',
          tr('partial') +
            ' ' +
            tr('since') +
            ' ' +
            new Date(d.today.startedAt).toLocaleTimeString(data.language, {
              hour: '2-digit',
              minute: '2-digit',
            }),
        ),
      );
      if (d.today.reset) item.append(el('small', 'warn', tr('reset')));
      if (
        settings.cost_enabled === true &&
        Number.isFinite(settings.tariff) &&
        settings.tariff >= 0
      )
        item.append(
          append(
            el('div', 'row spread'),
            el('small', '', tr('cost')),
            el('span', 'value', number(d.today.kwh * settings.tariff, '€')),
          ),
        );
    }
    if (!g && !d.today) item.append(el('small', '', tr('noFeature')));
    box.append(item);
  }
  return box;
}
const technicalExpanded = new Set();
const technicalDetailsExpanded = new Set();
function technical(d) {
  const nl = data.language === 'nl', box = el('div','stack'), head=heading(d);
  const read=id=>cap(d,id), val=id=>read(id)?.value;
  const mode=read('thermostat_mode');
  box.append(head);
  const on=val('onoff');
  box.append(el('small','sub',!d.available?tr('offline'):on===false?tr('off'):on===true&&known(mode)?fmt(mode):on===true?(nl?'Aan':'On'):tr('unknown')));
  if(d.available && val('alarm_defrost')===true) box.append(el('div','status warn',tr('defrost')));
  const enabled=d.available && val('onoff')===true;
  const colors={heat:['#f3a14c','#498ff2'],cool:['#498ff2','#f3a14c'],dry:['#36a9a2','#36a9a2']};
  const [warm,cold]=enabled && colors[mode?.value] || ['#8494a8','#8494a8'];
  const indoor=val('measure_fan_speed_indoor'), outdoor=val('measure_fan_speed_outdoor'), hz=val('measure_compressor_frequency');
  const positive=v=>enabled && Number.isFinite(v) && v>0;
  const ids=['measure_coil_temperature_indoor','measure_coil_temperature_outdoor','measure_fan_speed_indoor','measure_fan_speed_outdoor','measure_temperature','measure_temperature.outside'];
  const shown=new Set();
  {
    const svg=instrument(nl?'Binnen- en buitenunit':'Indoor and outdoor unit',320,192);
    svg.classList.add('unit-monitor');
    for(const x of [3,181])draw(svg,'rect',{x,y:3,width:136,height:186,rx:9,fill:'var(--panel)',stroke:'var(--line)'});
    instrumentText(svg,71,19,nl?'Binnenunit':'Indoor unit',11);
    instrumentText(svg,249,19,nl?'Buitenunit':'Outdoor unit',11);
    draw(svg,'rect',{x:20,y:31,width:102,height:29,rx:6,fill:'#e1e6eb'});
    draw(svg,'path',{d:'M26 52 H116',stroke:'#606b78','stroke-width':6,'stroke-linecap':'round'});
    if(positive(indoor))for(const x of [36,59,82,105])draw(svg,'path',{d:'M'+x+' 63 q-5 8 0 17',stroke:warm,fill:'none','stroke-width':2,'stroke-dasharray':'5 3',class:'flow-motion'});
    draw(svg,'rect',{x:216,y:27,width:66,height:57,rx:5,fill:'#667480'});
    draw(svg,'circle',{cx:249,cy:55,r:24,fill:'#28323c',stroke:'#aab4bf'});
    const fan=draw(svg,'g',{class:positive(outdoor)?'fan-motion':'',style:'--fan-period:'+Math.max(.45,Math.min(4,600/Math.max(1,outdoor||1)))+'s'});
    for(const a of [0,90,180,270]){const blade=draw(svg,'path',{d:'M249 55 Q230 36 248 37 Q265 40 249 55',fill:'#a2afbb',transform:'rotate('+a+' 249 55)'});fan.append(blade);}
    draw(svg,'circle',{cx:249,cy:55,r:4,fill:'#687481'});
    for(const [y,color] of [[37,warm],[49,cold]])draw(svg,'path',{d:'M122 '+y+' H216',stroke:positive(hz)?color:'var(--muted)','stroke-width':2.5,fill:'none',class:positive(hz)?'pipe-motion':'','stroke-dasharray':positive(hz)?'7 4':'none'});
    for(const [id,x,y,label,color] of [[ids[0],71,104,nl?'Wisselaar':'Coil',warm],[ids[1],249,104,nl?'Wisselaar':'Coil',cold],[ids[2],71,140,nl?'Ventilator':'Fan','var(--ink)'],[ids[3],249,140,nl?'Ventilator':'Fan','var(--ink)'],[ids[4],71,174,nl?'Binnen':'Inside','var(--ink)'],[ids[5],249,174,nl?'Buiten':'Outside','var(--ink)']]){
      const available=d.available && known(read(id));
      instrumentText(svg,x,y,available?fmt(read(id)):'—',16,available?color:'var(--muted)');
      instrumentText(svg,x,y+12,label,9,'var(--muted)');
      shown.add(id);
    }
    box.append(svg);
  }
  const detailsBody=el('div','stack technical-details-body');
  if(!d.available)detailsBody.append(el('small','sub',nl?'Laatst bekende waarden; airco offline.':'Last known values; unit offline.'));
  const freq=read('measure_compressor_frequency'), goal=read('measure_compressor_target_frequency');
  if(d.available&&(known(freq)||known(goal))){
    const row=el('div','row compressor-row');
    const gauge=instrument('Compressor '+fmt(freq),140,92);
    draw(gauge,'path',{d:'M15 70 A55 55 0 0 1 125 70',stroke:'var(--line)','stroke-width':8,fill:'none',pathLength:100});
    if(Number.isFinite(freq?.value)&&Number.isFinite(goal?.value)&&goal.value>0)draw(gauge,'path',{d:'M15 70 A55 55 0 0 1 125 70',stroke:warm,'stroke-width':8,fill:'none',pathLength:100,'stroke-dasharray':Math.max(0,Math.min(100,freq.value/goal.value*100))+' 100'});
    instrumentText(gauge,70,56,fmt(freq),20);
    instrumentText(gauge,70,77,'Compressor',10,'var(--muted)');
    row.append(gauge); const readings=el('div','stack grow');
    for(const id of ['measure_compressor_target_frequency','measure_discharge_temperature','measure_voltage','measure_current']){const c=read(id);if(known(c)){readings.append(append(el('div','row spread'),el('small','grow',c.label),el('span','value',fmt(c))));shown.add(id);}}
    row.append(readings);detailsBody.append(row);shown.add('measure_compressor_frequency');
  }
  const groups=[[nl?'Elektriciteit':'Electricity',['measure_current','measure_voltage','measure_power','measure_outdoor_unit_power']],[nl?'Ventilatoren':'Fans',['measure_fan_speed_indoor','measure_fan_target_speed','measure_fan_speed_outdoor']],[nl?'Temperaturen':'Temperatures',['measure_coil_temperature_indoor','measure_coil_temperature_outdoor','measure_discharge_temperature']],[nl?'Compressor':'Compressor',['measure_compressor_frequency','measure_compressor_target_frequency']],['BB',['measure_bb_compressor_frequency','measure_bb_indoor_temperature','measure_bb_outdoor_temperature','measure_bb_humidity']],[nl?'Overige diagnose':'Other diagnostics',['measure_diagnostic_vertical_angle','measure_diagnostic_horizontal_angle','midea_water_pump_running','midea_breeze_control_raw','midea_airflow_direction_raw','midea_cascade_raw']]];
  for(const [label,ids] of groups){const grid=tiles(d,ids.filter(id=>!shown.has(id)));if(grid)detailsBody.append(el('div','section',label),grid);}
  if(d.available){
    const history=el('details');history.open=technicalExpanded.has(d.id);
    history.append(el('summary','sub',nl?'Trends deze dashboardsessie':'Current dashboard session trends'));
    for(const id of ['measure_compressor_frequency','measure_temperature','measure_power']){const c=read(id);if(!known(c))continue;const graph=trend(d.id+':'+id,c.value);if(graph)history.append(el('small','',c.label+' · '+fmt(c)),graph);}
    if(history.children.length>1){history.addEventListener('toggle',()=>{if(!history.isConnected)return;if(history.open)technicalExpanded.add(d.id);else technicalExpanded.delete(d.id);updateHeight();});detailsBody.append(history);}
  }
  if(detailsBody.children.length){
    const details=el('details','technical-details');
    details.open=technicalDetailsExpanded.has(d.id);
    details.append(el('summary','sub',nl?'Technische details':'Technical details'),detailsBody);
    details.addEventListener('toggle',()=>{
      if(!details.isConnected)return;
      if(details.open)technicalDetailsExpanded.add(d.id);else technicalDetailsExpanded.delete(d.id);
      updateHeight();
    });
    box.append(details);
  }
  return box;
}

function maintenance(d) {
  const box = append(el('div', 'stack'), heading(d));
  const filter = cap(d, 'alarm_filter');
  if (known(filter))
    box.append(
      el(
        'div',
        'status' + (filter.value ? ' warn' : ''),
        tr(filter.value ? 'filter' : 'filterOK'),
      ),
    );
  if (cap(d, 'alarm_defrost')?.value === true)
    box.append(el('div', 'status warn', tr('defrost')));
  const message = cap(d, 'midea_error_description');
  if (known(message)) box.append(el('div', 'status', fmt(message)));
  const g = tiles(d, [
    'midea_error_code',
    'measure_operating_hours',
    'measure_powered_hours',
    'measure_cycle_hours',
    'midea_bb_detected',
  ]);
  if (g) box.append(g);
  if (d.features?.length) {
    const list = el('details');
    list.append(
      el(
        'summary',
        'sub',
        tr('features') +
          ' · ' +
          d.features.filter(f => f.value === true).length,
      ),
    );
    for (const f of d.features) {
      list.append(
        append(
          el('div', 'row spread'),
          el('small', '', f.name),
          el(
            'small',
            'value',
            typeof f.value === 'boolean'
              ? tr(f.value ? 'confirmed' : 'unsupported')
              : String(f.value),
          ),
        ),
      );
    }
    box.append(list);
  }
  if (d.probes?.length) {
    const list = el('details');
    list.append(el('summary', 'sub', tr('probes') + ' · ' + d.probes.length));
    for (const p of d.probes)
      list.append(
        append(
          el('div', 'row spread'),
          el('small', '', p.name),
          el('small', '', tr(p.status)),
        ),
      );
    box.append(list);
  }
  box.append(
    btn(tr('rescan'), () => runAction('/rescan', {id: d.id}), !d.available),
  );
  return box;
}
function render() {
  if (!data) return;
  root.replaceChildren(devicePicker());
  if (!data.devices.length) {
    root.append(
      el('div', 'status', tr(data.choices.length ? 'choose' : 'empty')),
    );
    updateHeight();
    return;
  }
  if (KIND === 'energy') root.append(energy());
  else
    for (const d of data.devices) {
      if (KIND === 'control' || KIND === 'overview')
        root.append(control(d, KIND === 'overview'));
      else if (KIND === 'comfort')
        root.append(
          append(el('div', 'stack'), heading(d), comfortControls(d, true)),
        );
      else if (KIND === 'technical') root.append(technical(d));
      else if (KIND === 'maintenance') root.append(maintenance(d));
    }
  root.append(
    append(
      el('div', 'refresh'),
      el(
        'small',
        '',
        tr('last') +
          ' ' +
          new Date().toLocaleTimeString(data.language, {
            hour: '2-digit',
            minute: '2-digit',
          }),
      ),
      btn('↻', () => refresh(true), busy),
    ),
  );
  updateHeight();
}
let refreshing = false,
  refreshAgain = false,
  snapshotFailed = false;
function snapshotError(error) {
  console.error('Midea widget snapshot failed', error);
  const detail = String(error?.message || error || 'Unknown error').slice(
    0,
    160,
  );
  notice.textContent = tr('failed') + ' (' + detail + ')';
  snapshotFailed = true;
  if (!data) root.replaceChildren(btn(tr('refresh'), () => refresh(true)));
  updateHeight();
}
async function requestSnapshot() {
  let timeout;
  try {
    return await Promise.race([
      H.api('POST', '/snapshot', {instance}),
      new Promise((resolve, reject) => {
        timeout = setTimeout(
          () => reject(new Error('Snapshot timeout')),
          12000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}
async function refresh(force = false) {
  if (stopped || busy) return;
  if (refreshing) {
    if (force) refreshAgain = true;
    return;
  }
  // Do not discard an open picker or a native dropdown interaction.
  if (!force && (pickerOpen || document.activeElement?.tagName === 'SELECT'))
    return;
  refreshing = true;
  try {
    const result = await requestSnapshot();
    if (
      !result ||
      !Array.isArray(result.devices) ||
      !Array.isArray(result.selected) ||
      !Array.isArray(result.choices)
    )
      throw Error('Invalid snapshot response');
    if (!busy) {
      data = result;
      if (snapshotFailed) notice.textContent = '';
      snapshotFailed = false;
      render();
    }
  } catch (error) {
    snapshotError(error);
  } finally {
    refreshing = false;
    if (refreshAgain && !busy) {
      refreshAgain = false;
      void refresh(true);
    }
  }
}
async function onHomeyReady(Homey) {
  if (H) return;
  H = Homey;
  root.replaceChildren(el('div', 'status', tr('loading')));
  // Always release the native loading state, even if initialization fails.
  H.ready({height: 180});
  try {
    settings = H.getSettings() || {};
    instance = H.getWidgetInstanceId();
    if (typeof instance !== 'string' || !instance.trim())
      throw new Error('Missing widget instance ID; add the widget first');
    await refresh(true);
  } catch (error) {
    snapshotError(error);
  }
  const seconds = Math.max(
    5,
    Math.min(60, Number(settings.refresh_seconds) || 15),
  );
  timer = setInterval(() => {
    if (!document.hidden) refresh();
  }, seconds * 1000);
  window.addEventListener('pagehide', () => {
    stopped = true;
    clearInterval(timer);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh(true);
  });
  if (typeof ResizeObserver === 'function')
    new ResizeObserver(updateHeight).observe(document.body);
}
// Homey looks up this callback on the window, not a CommonJS module.
window.onHomeyReady = onHomeyReady;
