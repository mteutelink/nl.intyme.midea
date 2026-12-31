const technicalDetailsExpanded = new Set();
const sensorSourcesExpanded = new Set();

function renderSensorSources(d, nl) {
  const sources = d.sensorSources;
  if (!sources) return null;
  const details = el('details', 'technical-details');
  details.open = sensorSourcesExpanded.has(d.id);
  details.append(el('summary', 'sub', nl ? 'Meetbronnen' : 'Sensor sources'));
  const body = el('div', 'stack technical-details-body');
  const quality = {
    native: nl ? 'Midea · groep 04' : 'Midea · group 04',
    estimated: nl ? 'Buitenunit · schatting' : 'Outdoor unit · estimate',
    external: nl ? 'Externe meter' : 'External meter',
    disabled: nl ? 'Uitgeschakeld' : 'Disabled',
    unavailable: nl ? 'Geen geldige meting' : 'No valid measurement',
  };
  for (const [kind, label, unit] of [
    ['energy', nl ? 'Vermogen' : 'Power', 'W'],
    ['temperature', nl ? 'Temperatuur' : 'Temperature', '°C'],
    ['humidity', nl ? 'Luchtvochtigheid' : 'Humidity', '%'],
  ]) {
    const source = sources[kind];
    if (!source) continue;
    const external = source.source === 'external';
    const name =
      kind === 'energy'
        ? external
          ? source.name || quality.external
          : quality[source.quality] || quality.unavailable
        : external
          ? source.name || (nl ? 'Externe sensor' : 'External sensor')
          : 'Midea';
    body.append(
      append(
        el('div', 'row spread'),
        append(
          el('div', 'stack grow'),
          el('span', '', label),
          el('small', 'sub', name),
        ),
        el(
          'span',
          'value',
          source.available ? number(source.value, unit) : '—',
        ),
      ),
    );
  }
  if (Number.isFinite(sources.energy?.total)) {
    body.append(
      append(
        el('div', 'row spread'),
        el('span', '', nl ? 'Energie' : 'Energy'),
        el('span', 'value', number(sources.energy.total, 'kWh')),
      ),
    );
  }
  if (sources.energy?.source === 'external') {
    const countedBy = sources.energy.countedBy;
    body.append(
      el(
        'small',
        'sub',
        countedBy === 'meter'
          ? nl
            ? 'Homey Energie telt de externe meter'
            : 'Homey Energy counts the external meter'
          : countedBy === 'none'
            ? nl
              ? 'Externe meter uitgesloten van Homey Energie'
              : 'External meter excluded from Homey Energy'
            : nl
              ? 'Energiestatus van de externe meter onbekend'
              : 'External meter Energy status unknown',
      ),
    );
  }
  details.append(body);
  details.addEventListener('toggle', () => {
    if (!details.isConnected) return;
    if (details.open) sensorSourcesExpanded.add(d.id);
    else sensorSourcesExpanded.delete(d.id);
    updateHeight();
  });
  return details;
}

function renderDevice(d) {
  const nl = data.language === 'nl',
    box = el('div', 'stack'),
    head = heading(d);

  const read = id => cap(d, id),
    val = id => read(id)?.value;

  const mode = read('thermostat_mode');
  box.append(head);
  const on = val('onoff');
  box.append(
    el(
      'small',
      'sub',
      !d.available
        ? tr('offline')
        : on === false
          ? tr('off')
          : on === true && known(mode)
            ? fmt(mode)
            : on === true
              ? nl
                ? 'Aan'
                : 'On'
              : tr('unknown'),
    ),
  );
  if (d.available && val('alarm_defrost') === true)
    box.append(el('div', 'status warn', tr('defrost')));
  const enabled = d.available && val('onoff') === true;
  const colors = {
    heat: ['#f3a14c', '#498ff2'],
    cool: ['#498ff2', '#f3a14c'],
    dry: ['#36a9a2', '#36a9a2'],
  };
  const [warm, cold] = (enabled && colors[mode?.value]) || [
    '#8494a8',
    '#8494a8',
  ];
  const indoor = val('measure_fan_speed_indoor'),
    outdoor = val('measure_fan_speed_outdoor'),
    hz = val('measure_compressor_frequency');

  const positive = v => enabled && Number.isFinite(v) && v > 0;

  const ids = [
    'measure_coil_temperature_indoor',
    'measure_coil_temperature_outdoor',
    'measure_fan_speed_indoor',
    'measure_fan_speed_outdoor',
    'measure_temperature',
    'measure_temperature.outside',
  ];
  const shown = new Set();
  {
    const svg = instrument(
      nl ? 'Binnen- en buitenunit' : 'Indoor and outdoor unit',
      320,
      192,
    );
    svg.classList.add('unit-monitor');
    for (const x of [3, 181])
      draw(svg, 'rect', {
        x,
        y: 3,
        width: 136,
        height: 186,
        rx: 9,
        fill: 'var(--panel)',
        stroke: 'var(--line)',
      });
    instrumentText(svg, 71, 19, nl ? 'Binnenunit' : 'Indoor unit', 11);
    instrumentText(svg, 249, 19, nl ? 'Buitenunit' : 'Outdoor unit', 11);
    draw(svg, 'rect', {
      x: 20,
      y: 31,
      width: 102,
      height: 29,
      rx: 6,
      fill: '#e1e6eb',
    });
    draw(svg, 'path', {
      d: 'M26 52 H116',
      stroke: '#606b78',
      'stroke-width': 6,
      'stroke-linecap': 'round',
    });
    if (positive(indoor))
      for (const x of [36, 59, 82, 105])
        draw(svg, 'path', {
          d: 'M' + x + ' 63 q-5 8 0 17',
          stroke: warm,
          fill: 'none',
          'stroke-width': 2,
          'stroke-dasharray': '5 3',
          class: 'flow-motion',
        });
    draw(svg, 'rect', {
      x: 216,
      y: 27,
      width: 66,
      height: 57,
      rx: 5,
      fill: '#667480',
    });
    draw(svg, 'circle', {
      cx: 249,
      cy: 55,
      r: 24,
      fill: '#28323c',
      stroke: '#aab4bf',
    });
    const fan = draw(svg, 'g', {
      class: positive(outdoor) ? 'fan-motion' : '',
      style:
        '--fan-period:' +
        Math.max(0.45, Math.min(4, 600 / Math.max(1, outdoor || 1))) +
        's',
    });
    for (const a of [0, 90, 180, 270]) {
      const blade = draw(svg, 'path', {
        d: 'M249 55 Q230 36 248 37 Q265 40 249 55',
        fill: '#a2afbb',
        transform: 'rotate(' + a + ' 249 55)',
      });
      fan.append(blade);
    }
    draw(svg, 'circle', {cx: 249, cy: 55, r: 4, fill: '#687481'});
    for (const [y, color] of [
      [37, warm],
      [49, cold],
    ])
      draw(svg, 'path', {
        d: 'M122 ' + y + ' H216',
        stroke: positive(hz) ? color : 'var(--muted)',
        'stroke-width': 2.5,
        fill: 'none',
        class: positive(hz) ? 'pipe-motion' : '',
        'stroke-dasharray': positive(hz) ? '7 4' : 'none',
      });
    for (const [id, x, y, label, color] of [
      [ids[0], 71, 104, nl ? 'Wisselaar' : 'Coil', warm],
      [ids[1], 249, 104, nl ? 'Wisselaar' : 'Coil', cold],
      [ids[2], 71, 140, nl ? 'Ventilator' : 'Fan', 'var(--ink)'],
      [ids[3], 249, 140, nl ? 'Ventilator' : 'Fan', 'var(--ink)'],
      [ids[4], 71, 174, nl ? 'Binnen' : 'Inside', 'var(--ink)'],
      [ids[5], 249, 174, nl ? 'Buiten' : 'Outside', 'var(--ink)'],
    ]) {
      const available = d.available && known(read(id));
      instrumentText(
        svg,
        x,
        y,
        available ? fmt(read(id)) : '—',
        16,
        available ? color : 'var(--muted)',
      );
      instrumentText(svg, x, y + 12, label, 9, 'var(--muted)');
      shown.add(id);
    }
    box.append(svg);
  }
  const sensorSources = renderSensorSources(d, nl);
  if (sensorSources) box.append(sensorSources);
  const detailsBody = el('div', 'stack technical-details-body');
  if (!d.available)
    detailsBody.append(
      el(
        'small',
        'sub',
        nl
          ? 'Laatst bekende waarden; airco offline.'
          : 'Last known values; unit offline.',
      ),
    );
  const freq = read('measure_compressor_frequency');
  if (d.available && known(freq)) {
    const row = el('div', 'row compressor-row');
    const gauge = instrument('Compressor ' + fmt(freq), 140, 92);
    draw(gauge, 'path', {
      d: 'M15 70 A55 55 0 0 1 125 70',
      stroke: 'var(--line)',
      'stroke-width': 8,
      fill: 'none',
      pathLength: 100,
    });

    instrumentText(gauge, 70, 56, fmt(freq), 20);
    instrumentText(gauge, 70, 77, 'Compressor', 10, 'var(--muted)');
    row.append(gauge);
    const readings = el('div', 'stack grow');
    for (const id of [
      'measure_discharge_temperature',
      'measure_compressor_voltage',
      'measure_compressor_current',
    ]) {
      const c = read(id);
      if (known(c)) {
        readings.append(
          append(
            el('div', 'row spread'),
            el('small', 'grow', c.label),
            el('span', 'value', fmt(c)),
          ),
        );
        shown.add(id);
      }
    }
    row.append(readings);
    detailsBody.append(row);
    shown.add('measure_compressor_frequency');
  }
  const delta = el('div', 'row spread');
  for (const [coil, ambient, label] of [
    [
      'measure_coil_temperature_indoor',
      'measure_temperature',
      nl ? 'ΔT binnen' : 'Indoor ΔT',
    ],
    [
      'measure_coil_temperature_outdoor',
      'measure_temperature.outside',
      nl ? 'ΔT buiten' : 'Outdoor ΔT',
    ],
  ]) {
    const a = val(coil),
      b = val(ambient);
    if (
      d.available &&
      Number.isFinite(a) &&
      Number.isFinite(b) &&
      (ambient !== 'measure_temperature' ||
        d.sensorSources?.temperature?.source !== 'external') &&
      (ambient !== 'measure_temperature.outside' ||
        d.outdoorTemperatureFresh === true)
    )
      delta.append(
        append(
          el('div', 'stack grow'),
          el('small', 'sub', label),
          el('span', 'value', number(a - b, '°C', 1, true)),
        ),
      );
  }
  if (delta.children.length) detailsBody.append(delta);
  const groups = [
    [
      nl ? 'Elektriciteit' : 'Electricity',
      [
        'measure_compressor_current',
        'measure_compressor_voltage',
        ...(d.sensorSources?.energy?.source === 'external'
          ? ['midea_external_power', 'midea_external_energy']
          : ['measure_power', 'meter_power']),
        'measure_outdoor_unit_power',
      ],
    ],
    [
      nl ? 'Ventilatoren' : 'Fans',
      [
        'measure_fan_speed_indoor',
        'measure_fan_speed_outdoor',
        'measure_outdoor_fan_target_speed',
      ],
    ],
    [
      nl ? 'Temperaturen' : 'Temperatures',
      [
        'measure_coil_temperature_indoor',
        'measure_coil_temperature_outdoor',
        'measure_discharge_temperature',
      ],
    ],
    [
      nl ? 'Compressor' : 'Compressor',
      [
        'measure_compressor_frequency',
        'measure_compressor_runtime',
        'measure_compressor_total_hours',
        'midea_defrost_phase',
      ],
    ],
    [
      'BB',
      [
        'measure_bb_compressor_frequency',
        'measure_bb_indoor_temperature',
        'measure_bb_outdoor_temperature',
        'measure_bb_humidity',
      ],
    ],
    [
      nl ? 'Overige diagnose' : 'Other diagnostics',
      [
        'midea_water_pump_running',
        'midea_breeze_control_raw',
        'midea_airflow_direction_raw',
        'midea_cascade_raw',
      ],
    ],
  ];
  for (const [label, ids] of groups) {
    const grid = tiles(
      d,
      ids.filter(id => !shown.has(id)),
    );
    if (grid) detailsBody.append(el('div', 'section', label), grid);
  }
  if (detailsBody.children.length) {
    const details = el('details', 'technical-details');
    details.open = technicalDetailsExpanded.has(d.id);
    details.append(
      el('summary', 'sub', nl ? 'Technische details' : 'Technical details'),
      detailsBody,
    );
    details.addEventListener('toggle', () => {
      if (!details.isConnected) return;
      if (details.open) technicalDetailsExpanded.add(d.id);
      else technicalDetailsExpanded.delete(d.id);
      updateHeight();
    });
    box.append(details);
  }
  return box;
}
