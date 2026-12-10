'use strict';
const KIND = 'control';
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
  const s = el('small','connection-status');
  s.append(
    el('span', 'dot' + (d.available ? ' online' : '')),
    document.createTextNode(tr(d.available ? 'online' : 'offline')),
  );
  return s;
}
function command(d, c, value) {
  if (!d.available || !c?.writable || busy) return;
  return runAction('/value', {id: d.id, capability: c.id, value});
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
    notice.textContent = tr('writeFailed') + (error?.message ? ' (' + String(error.message).slice(0,160) + ')' : '');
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
    el('div', 'row spread device-heading'),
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
function paintWeather(svg,w) {
  const c=w.code,night=w.isDay===false,clear=c===0,cloud=c>=1&&c<=3,fog=c===45||c===48,snow=(c>=71&&c<=77)||c===85||c===86,rain=(c>=51&&c<=67)||(c>=80&&c<=82)||c>=95;
  const defs=draw(svg,'defs',{}), id='sky-'+(++weatherSceneId);
  const grad=draw(defs,'linearGradient',{id,x1:'0%',y1:'0%',x2:'0%',y2:'100%'});
  draw(grad,'stop',{offset:'0%','stop-color':night?'#172641':clear?'#477fa8':'#53677e'});
  draw(grad,'stop',{offset:'100%','stop-color':night?'#111a2b':'#303e50'});
  draw(svg,'rect',{width:340,height:172,rx:10,fill:'url(#'+id+')'});
  if(clear||c===1||c===2){
    if(night){draw(svg,'path',{d:'M266 9 A16 16 0 1 0 282 33 A15 15 0 0 1 266 9',fill:'#c6d9fc'});for(let i=0;i<16;i++)draw(svg,'circle',{cx:i*83%340,cy:i*29%85,r:i%3===0?1.4:.7,fill:'#dbe7ff',opacity:.65});}
    else draw(svg,'circle',{cx:264,cy:25,r:14,fill:'#ffe2a1'});
  }
  if(cloud||fog||snow||rain){const g=draw(svg,'g',{class:'weather-cloud',fill:'#b9c9dc',opacity:.22});draw(g,'path',{d:'M-25 43Q-5 24 18 32Q31 4 58 22Q83 13 96 37Q123 35 135 57H-25Z M177 25Q193 7 211 18Q233 -6 261 18Q287 11 301 29Q330 21 355 44V53H177Z'});}
  if(fog)for(let y=35;y<145;y+=28)draw(svg,'path',{d:'M0 '+y+' H340',stroke:'#dbe2ea',opacity:.15,'stroke-width':12});
  if(snow||rain){const g=draw(svg,'g',{class:snow?'weather-snow':'weather-rain',opacity:.45});for(let i=0;i<34;i++){const x=i*79%340,y=i*43%220-30;if(snow)draw(g,'circle',{cx:x,cy:y,r:1+i%3*.45,fill:'#dbeaff'});else draw(g,'line',{x1:x,y1:y,x2:x-5,y2:y+16,stroke:'#b3d5fa','stroke-width':1.2});}}
  draw(svg,'rect',{width:340,height:172,rx:10,fill:'#111827',opacity:.12});
}
let weatherSceneId=0;
const controlAirflowExpanded = new Set();
function control(d, compact = false) {
  const wrap = el('div', 'stack device' + (!d.available ? ' offline' : ''));
  const power = cap(d, 'onoff'),
    mode = cap(d, 'thermostat_mode'),
    target = cap(d, 'target_temperature'),
    inside = cap(d, 'measure_temperature');
  const state = !d.available ? tr('offline') : power?.value === false ? tr('off') : power?.value === true ? fmt(mode) : tr('unknown');
  const head = heading(d);
  if (power) {
    const isOn = power.value === true;
    const label = data.language === 'nl' ? (isOn ? 'Uitschakelen' : 'Inschakelen') : (isOn ? 'Turn off' : 'Turn on');
    const button = btn('', async event => {
      event?.preventDefault?.();
      event?.stopPropagation?.();
      await command(d, power, !isOn);
    }, !d.available || !power.writable || typeof power.value !== 'boolean', isOn);
    button.className = 'power-shortcut';
    button.setAttribute('aria-label', label);
    button.title = label;
    const glyph = instrument(label,24,24);
    glyph.setAttribute('class','power-shortcut-icon');
    glyph.setAttribute('aria-hidden','true');
    draw(glyph,'path',{d:'M12 3 V12 M6.2 6.2 A8 8 0 1 0 17.8 6.2',fill:'none',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round'});
    button.append(glyph);
    head.append(button);
  }
  wrap.append(head);
  if(!d.available || power?.value!==true)wrap.append(el('small','sub control-state',state));
  const readings=el('div','row compact-readings');
  const outside=cap(d,'measure_temperature.outside');
  const middle=el('div','stack grow');
  if(!compact && d.available && Number.isFinite(target?.value) && Number.isFinite(target.min) && Number.isFinite(target.max) && target.max>target.min){
    const gauge=instrument(tr('inside')+' '+fmt(inside)+'; '+tr('target')+' '+fmt(target),340,172);
    gauge.classList.add('weather-dial');
    const weather=settings.weather_background!==false ? data.weather : null;
    const weatherActive=weather && Number.isFinite(weather.code);
    const night=weatherActive && weather.isDay===false;
    const color=power?.value===true?({heat:'#f3a14c',cool:'#83baff',dry:'#70d4cb',auto:'#7ac5a2',fan:'#aab6c6',fan_only:'#aab6c6'})[mode?.value]||'#b7c8dd':'#aab6c6';
    const ink=weatherActive?'#fff':'var(--ink)';
    if(weatherActive)paintWeather(gauge,weather);
    const min=target.min,max=target.max;
    const point=v=>{const a=Math.PI+(Math.max(min,Math.min(max,v))-min)/(max-min)*Math.PI;return [170+88*Math.cos(a),140+88*Math.sin(a)]};
    draw(gauge,'path',{d:'M82 140 A88 88 0 0 1 258 140',fill:'none',stroke:weatherActive?'rgba(255,255,255,.25)':'var(--line)','stroke-width':8,'stroke-linecap':'round'});
    if(Number.isFinite(inside?.value))draw(gauge,'path',{d:'M82 140 A88 88 0 0 1 258 140',fill:'none',stroke:color,'stroke-width':8,'stroke-linecap':'round',pathLength:100,'stroke-dasharray':Math.max(0,Math.min(100,(inside.value-min)/(max-min)*100))+' 100'});
    const [tx,ty]=point(target.value);
    if(Number.isFinite(inside?.value)){const [ix,iy]=point(inside.value);draw(gauge,'circle',{cx:ix,cy:iy,r:5,fill:ink});}
    draw(gauge,'circle',{cx:tx,cy:ty,r:7,fill:'none',stroke:color,'stroke-width':3});
    instrumentText(gauge,170,106,fmt(inside),35,ink);
    instrumentText(gauge,170,137,fmt(target),22,color);
    instrumentText(gauge,170,151,data.language==='nl'?'Gewenst':'Target',10,weatherActive?'#e1e6eb':'var(--muted)');
    if(known(outside))draw(gauge,'text',{x:326,y:33,fill:ink,'font-size':21,'font-weight':600,'text-anchor':'end'},fmt(outside));
    const step=Number.isFinite(target.step)&&target.step>0?target.step:1;
    const change=delta=>Math.round((target.value+delta)*1000)/1000;
    const minus=btn('−',()=>command(d,target,change(-step)),!target.writable||change(-step)<target.min);
    const plus=btn('+',()=>command(d,target,change(step)),!target.writable||change(step)>target.max);
    minus.setAttribute('aria-label',tr('target')+' −');plus.setAttribute('aria-label',tr('target')+' +');
    const scene=append(el('div','weather-scene'+(weatherActive?' weather-active':'')),gauge,minus,plus);
    minus.classList.add('weather-minus');plus.classList.add('weather-plus');
    if(weatherActive){const credit=el('a','weather-credit','Open-Meteo');credit.href='https://open-meteo.com/';credit.target='_blank';credit.rel='noopener noreferrer';scene.append(credit);}
    middle.append(scene);
  } else {
    middle.append(append(el('div','row spread'),el('strong','large',fmt(inside)),...(known(outside)?[el('strong','outside-reading',fmt(outside))]:[])));
    if(target)middle.append(append(el('div','row spread'),el('small','',tr('target')),adjustment(d,target)));
  }
  readings.append(middle);
  wrap.append(readings);
  const ctr = el('div', 'controls');
  const airflow = el('div','controls');
  for (const id of compact
    ? ['thermostat_mode']
    : ['thermostat_mode', 'thermostat_swing_mode']) {
    const c = cap(d, id);
    if (c && id === 'thermostat_mode' && c.choices?.length && d.available) {
      const modes = el('div', 'mode-buttons');
      for (const choice of c.choices) {
        const icons={auto:'↻',heat:'☀',cool:'❄',dry:'◈',fan:'✣',fan_only:'✣',off:'⏻'};
        if(choice.id==='off' && power?.writable)continue;
        const b = btn(icons[choice.id]||choice.label, () => command(d, c, choice.id), !d.available || !c.writable, c.value === choice.id);
        b.title=choice.label;b.setAttribute('aria-label',choice.label);
        b.style.setProperty('--mode-color', ({heat: '#f3a14c', cool: '#83baff', dry: '#70d4cb', fan: '#aab6c6', fan_only: '#aab6c6'})[choice.id] || '#a5bfe5');
        modes.append(b);
      }
      ctr.append(modes);
    } else if (c) (id==='thermostat_mode'?ctr:airflow).append(selector(d, c));
  }
  if (!compact) {
    const preset = cap(d, 'thermostat_fan_speed');
    const percentage = cap(d, 'thermostat_fan_speed_percentage');
    // Use model-specific presets when advertised; custom-only devices retain
    // the same six choices via their validated numeric write path.
    if (preset?.writable && preset.choices?.length) {
      airflow.prepend(selector(d, preset));
    } else if (percentage?.writable) {
      const nl = data.language === 'nl';
      const choices = [
        [0, nl?'Automatisch':'Auto'],
        [20, nl?'Stil (20%)':'Silent (20%)'],
        [40, nl?'Laag (40%)':'Low (40%)'],
        [60, nl?'Gemiddeld (60%)':'Medium (60%)'],
        [80, nl?'Hoog (80%)':'High (80%)'],
        [100, nl?'Turbo (100%)':'Turbo (100%)'],
      ].filter(([value]) => value >= percentage.min && value <= percentage.max);
      const select = el('select');
      const label = nl?'Ventilatorsnelheid':'Fan speed';
      select.setAttribute('aria-label', label);
      const current = percentage.value;
      const exact = choices.some(([value])=>value===current);
      if (!exact) {
        const option = el('option','',Number.isFinite(current)?String(current)+'%':tr('unknown'));
        option.value = '';
        option.disabled = true;
        select.append(option);
      }
      for (const [value,name] of choices) {
        const option=el('option','',name);
        option.value=String(value);
        select.append(option);
      }
      select.value=exact?String(current):'';
      select.disabled=busy||!d.available||!choices.length;
      select.addEventListener('change',()=>{
        if (select.value !== '' && choices.some(([value])=>String(value)===select.value))
          command(d,percentage,Number(select.value));
      });
      airflow.prepend(append(el('label'),el('span','sub',label),select));
    } else if (preset) {
      airflow.prepend(selector(d,preset));
    }
  }
  if(ctr.children.length || airflow.children.length){
    const details=el('details','airflow-details');
    details.open=controlAirflowExpanded.has(d.id);
    const summary=el('summary','sub',data.language==='nl'?'Bediening':'Controls');
    const modeIcons={auto:'↻',heat:'☀',cool:'❄',dry:'◈',fan:'✣',fan_only:'✣'};
    if(power?.value===true && modeIcons[mode?.value]){const symbol=el('span','controls-mode',modeIcons[mode.value]);symbol.title=fmt(mode);symbol.style.color=({heat:'#f3a14c',cool:'#83baff',dry:'#70d4cb',auto:'#7ac5a2'})[mode.value]||'var(--muted)';summary.append(symbol);}
    details.append(summary,ctr,airflow);
    details.addEventListener('toggle',()=>{if(!details.isConnected)return;if(details.open)controlAirflowExpanded.add(d.id);else controlAirflowExpanded.delete(d.id);updateHeight();});
    wrap.append(details);
  }
  if (!compact) {
    const extras = tiles(d, [
      'measure_humidity',
    ]);
    if (extras) wrap.append(extras);
    const comfort=comfortControls(d,false);
    if(comfort.className==='controls'){const details=wrap.querySelector('.airflow-details');if(details)details.append(comfort);else wrap.append(comfort);}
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
function technical(d) {
  const ids = [
    'measure_compressor_frequency',
    'measure_compressor_target_frequency',
    'measure_current',
    'measure_voltage',
    'measure_fan_speed_indoor',
    'measure_fan_target_speed',
    'measure_fan_speed_outdoor',
    'measure_coil_temperature_indoor',
    'measure_coil_temperature_outdoor',
    'measure_discharge_temperature',
    'measure_outdoor_unit_power',
    'measure_bb_compressor_frequency',
    'measure_bb_indoor_temperature',
    'measure_bb_outdoor_temperature',
    'measure_bb_humidity',
    'measure_diagnostic_vertical_angle',
    'measure_diagnostic_horizontal_angle',
    'midea_water_pump_running',
    'midea_breeze_control_raw',
    'midea_airflow_direction_raw',
    'midea_cascade_raw',
  ];
  return append(
    el('div', 'stack'),
    heading(d),
    tiles(d, ids) || el('p', 'sub', tr('noFeature')),
  );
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
  updateHeight();
}
let pointerActive = false;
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
      H.api('POST', '/snapshot', {instance,weather:settings.weather_background!==false}),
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
  if (!force && (pointerActive || pickerOpen || document.activeElement?.tagName === 'SELECT'))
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
    if (!busy && !pointerActive) {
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
  // Never replace a pressed button between pointerdown and its click.
  document.addEventListener('pointerdown', () => { pointerActive = true; }, true);
  for (const event of ['pointerup','pointercancel'])
    document.addEventListener(event, () => { pointerActive = false; }, true);
  window.addEventListener('blur', () => { pointerActive = false; });
  timer = setInterval(() => {
    if (!document.hidden) refresh();
  }, 5000);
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
