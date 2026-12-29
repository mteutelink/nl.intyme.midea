function bindWeatherLink(link, homey) {
  link.addEventListener('click', async event => {
    if (typeof homey.popup !== 'function') return;
    event.preventDefault();
    try {
      await homey.popup(link.href);
    } catch {
      window.open(link.href, '_blank', 'noopener,noreferrer');
    }
  });
}

const controlAirflowExpanded = new Set();

function renderDevice(d, compact = false) {
  const wrap = el('div', 'stack device' + (!d.available ? ' offline' : ''));
  const power = cap(d, 'onoff'),
    mode = cap(d, 'thermostat_mode'),
    target = cap(d, 'target_temperature'),
    inside = cap(d, 'measure_temperature');
  const isOn = power?.value === true;

  const powerButton = className => {
    const label =
      data.language === 'nl'
        ? isOn
          ? 'Uitschakelen'
          : 'Inschakelen'
        : isOn
          ? 'Turn off'
          : 'Turn on';
    const button = btn(
      '',
      async event => {
        event?.preventDefault?.();
        event?.stopPropagation?.();
        await command(d, power, !isOn);
      },
      !d.available || !power?.writable || typeof power?.value !== 'boolean',
      isOn,
    );
    button.className = className;
    button.setAttribute('aria-label', label);
    button.title = label;
    return button;
  };

  const head = heading(d);
  if (power) {
    const button = powerButton('power-shortcut');
    const glyph = el('span', 'power-shortcut-icon', '⏻');
    glyph.setAttribute('aria-hidden', 'true');
    button.append(glyph);
    head.append(button);
  }
  wrap.append(head);
  if (!d.available || typeof power?.value !== 'boolean')
    wrap.append(
      el('small', 'sub control-state', tr(d.available ? 'unknown' : 'offline')),
    );
  const readings = el('div', 'row compact-readings');
  const weather = settings.weather_background !== false ? data.weather : null;
  const outside = Number.isFinite(weather?.temperature)
    ? {value: weather.temperature, unit: '°C'}
    : cap(d, 'measure_temperature.outside');
  const middle = el('div', 'stack grow');
  if (
    !compact &&
    d.available &&
    Number.isFinite(target?.value) &&
    Number.isFinite(target.min) &&
    Number.isFinite(target.max) &&
    target.max > target.min
  ) {
    const gauge = instrument(
      tr('inside') +
        ' ' +
        fmt(inside) +
        '; ' +
        tr('target') +
        ' ' +
        fmt(target) +
        '; ' +
        tr(isOn ? 'on' : power?.value === false ? 'off' : 'unknown'),
      340,
      172,
    );
    gauge.classList.add('weather-dial');
    const weatherActive = weather && Number.isFinite(weather.code);
    const colors = {
      heat: '#f3a14c',
      cool: '#83baff',
      dry: '#70d4cb',
      auto: '#7ac5a2',
      fan: '#aab6c6',
      fan_only: '#aab6c6',
    };
    const color = isOn ? colors[mode?.value] || '#b7c8dd' : '#aab6c6';
    const ink = weatherActive ? '#fff' : 'var(--ink)';
    if (weatherActive) paintWeather(gauge, weather);

    // The indoor unit is a second power shortcut, just like the stove widget.
    const unitButton = powerButton('unit-shortcut');
    const unit = instrument('', 102, 57);
    unit.setAttribute('class', 'unit-shortcut-icon');
    unit.setAttribute('aria-hidden', 'true');
    unitButton.append(unit);
    draw(unit, 'rect', {
      x: 2,
      y: 3,
      width: 98,
      height: 29,
      rx: 6,
      fill: isOn ? '#e1e6eb' : '#9daab9',
    });
    draw(unit, 'path', {
      d: 'M8 24 H94',
      stroke: '#606b78',
      'stroke-width': 6,
      'stroke-linecap': 'round',
    });
    draw(unit, 'circle', {
      cx: 88,
      cy: 12,
      r: 3,
      fill: isOn ? 'var(--green)' : '#737e8b',
    });
    const fan = cap(d, 'measure_fan_speed_indoor');
    if (isOn && Number.isFinite(fan?.value) && fan.value > 0) {
      for (const x of [18, 40, 62, 84])
        draw(unit, 'path', {
          d: 'M' + x + ' 35 q-5 8 0 17',
          stroke: color,
          fill: 'none',
          'stroke-width': 2.5,
          'stroke-linecap': 'round',
          'stroke-dasharray': '5 3',
          class: 'flow-motion',
        });
    }
    const min = target.min,
      max = target.max;

    const point = v => {
      const a =
        Math.PI +
        ((Math.max(min, Math.min(max, v)) - min) / (max - min)) * Math.PI;
      return [170 + 88 * Math.cos(a), 140 + 88 * Math.sin(a)];
    };

    draw(gauge, 'path', {
      d: 'M82 140 A88 88 0 0 1 258 140',
      fill: 'none',
      stroke: weatherActive ? 'rgba(255,255,255,.25)' : 'var(--line)',
      'stroke-width': 8,
      'stroke-linecap': 'round',
    });
    if (Number.isFinite(inside?.value))
      draw(gauge, 'path', {
        d: 'M82 140 A88 88 0 0 1 258 140',
        fill: 'none',
        stroke: color,
        'stroke-width': 8,
        'stroke-linecap': 'round',
        pathLength: 100,
        'stroke-dasharray':
          Math.max(
            0,
            Math.min(100, ((inside.value - min) / (max - min)) * 100),
          ) + ' 100',
      });
    const [tx, ty] = point(target.value);
    if (Number.isFinite(inside?.value)) {
      const [ix, iy] = point(inside.value);
      draw(gauge, 'circle', {cx: ix, cy: iy, r: 5, fill: ink});
    }
    draw(gauge, 'circle', {
      cx: tx,
      cy: ty,
      r: 7,
      fill: 'none',
      stroke: color,
      'stroke-width': 3,
    });
    instrumentText(gauge, 170, 106, fmt(inside), 35, ink);
    instrumentText(gauge, 170, 137, fmt(target), 22, color);
    instrumentText(
      gauge,
      170,
      151,
      data.language === 'nl' ? 'Gewenst' : 'Target',
      10,
      weatherActive ? '#e1e6eb' : 'var(--muted)',
    );
    if (known(outside))
      draw(
        gauge,
        'text',
        {
          x: 326,
          y: 33,
          fill: ink,
          'font-size': fmt(outside).length > 7 ? 17 : 20,
          'font-weight': 600,
          'text-anchor': 'end',
        },
        fmt(outside),
      );
    const step =
      Number.isFinite(target.step) && target.step > 0 ? target.step : 1;

    const change = delta => Math.round((target.value + delta) * 1000) / 1000;

    const minus = btn(
      '−',
      () => command(d, target, change(-step)),
      !target.writable || change(-step) < target.min,
    );
    const plus = btn(
      '+',
      () => command(d, target, change(step)),
      !target.writable || change(step) > target.max,
    );
    minus.setAttribute('aria-label', tr('target') + ' −');
    plus.setAttribute('aria-label', tr('target') + ' +');
    const scene = append(
      el('div', 'weather-scene' + (weatherActive ? ' weather-active' : '')),
      gauge,
      minus,
      plus,
      unitButton,
    );
    minus.classList.add('weather-minus');
    plus.classList.add('weather-plus');
    if (weatherActive) {
      const international = weather.provider === 'open-meteo';
      const credit = el(
        'a',
        'weather-credit',
        international ? 'Open-Meteo' : 'Buienradar.nl',
      );
      credit.href = international
        ? 'https://open-meteo.com/'
        : 'https://www.buienradar.nl/';
      credit.target = '_blank';
      credit.rel = 'noopener noreferrer';
      bindWeatherLink(credit, H);
      scene.append(credit);
    }
    middle.append(scene);
  } else {
    middle.append(
      append(
        el('div', 'row spread'),
        el('strong', 'large', fmt(inside)),
        ...(known(cap(d, 'measure_temperature.outside'))
          ? [
              el(
                'strong',
                'outside-reading',
                fmt(cap(d, 'measure_temperature.outside')),
              ),
            ]
          : []),
      ),
    );
    if (target)
      middle.append(
        append(
          el('div', 'row spread'),
          el('small', '', tr('target')),
          adjustment(d, target),
        ),
      );
  }
  readings.append(middle);
  wrap.append(readings);
  const ctr = el('div', 'controls');
  const airflow = el('div', 'controls');
  for (const id of compact
    ? ['thermostat_mode']
    : ['thermostat_mode', 'thermostat_swing_mode']) {
    const c = cap(d, id);
    if (c && id === 'thermostat_mode' && c.choices?.length && d.available) {
      const modes = el('div', 'mode-buttons');
      for (const choice of c.choices) {
        const icons = {
          auto: '↻',
          heat: '☀',
          cool: '❄',
          dry: '◈',
          fan: '✣',
          fan_only: '✣',
          off: '⏻',
        };
        if (choice.id === 'off' && power?.writable) continue;
        const b = btn(
          icons[choice.id] || choice.label,
          () => command(d, c, choice.id),
          !d.available || !c.writable,
          c.value === choice.id,
        );
        b.title = choice.label;
        b.setAttribute('aria-label', choice.label);
        b.style.setProperty(
          '--mode-color',
          {
            heat: '#f3a14c',
            cool: '#83baff',
            dry: '#70d4cb',
            fan: '#aab6c6',
            fan_only: '#aab6c6',
          }[choice.id] || '#a5bfe5',
        );
        modes.append(b);
      }
      ctr.append(modes);
    } else if (c)
      (id === 'thermostat_mode' ? ctr : airflow).append(selector(d, c));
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
        [0, nl ? 'Automatisch' : 'Auto'],
        [20, nl ? 'Stil (20%)' : 'Silent (20%)'],
        [40, nl ? 'Laag (40%)' : 'Low (40%)'],
        [60, nl ? 'Gemiddeld (60%)' : 'Medium (60%)'],
        [80, nl ? 'Hoog (80%)' : 'High (80%)'],
        [100, nl ? 'Turbo (100%)' : 'Turbo (100%)'],
      ].filter(([value]) => value >= percentage.min && value <= percentage.max);
      const select = el('select');
      const label = nl ? 'Ventilatorsnelheid' : 'Fan speed';
      select.setAttribute('aria-label', label);
      const current = percentage.value;
      const exact = choices.some(([value]) => value === current);
      if (!exact) {
        const option = el(
          'option',
          '',
          Number.isFinite(current) ? String(current) + '%' : tr('unknown'),
        );
        option.value = '';
        option.disabled = true;
        select.append(option);
      }
      for (const [value, name] of choices) {
        const option = el('option', '', name);
        option.value = String(value);
        select.append(option);
      }
      select.value = exact ? String(current) : '';
      select.disabled = busy || !d.available || !choices.length;
      select.addEventListener('change', () => {
        if (
          select.value !== '' &&
          choices.some(([value]) => String(value) === select.value)
        )
          command(d, percentage, Number(select.value));
      });
      airflow.prepend(append(el('label'), el('span', 'sub', label), select));
    } else if (preset) {
      airflow.prepend(selector(d, preset));
    }
  }
  if (ctr.children.length || airflow.children.length) {
    const details = el('details', 'airflow-details');
    details.open = controlAirflowExpanded.has(d.id);
    const summary = el(
      'summary',
      'sub',
      data.language === 'nl' ? 'Bediening' : 'Controls',
    );
    const modeIcons = {
      auto: '↻',
      heat: '☀',
      cool: '❄',
      dry: '◈',
      fan: '✣',
      fan_only: '✣',
    };
    if (power?.value === true && modeIcons[mode?.value]) {
      const symbol = el('span', 'controls-mode', modeIcons[mode.value]);
      symbol.title = fmt(mode);
      symbol.style.color =
        {heat: '#f3a14c', cool: '#83baff', dry: '#70d4cb', auto: '#7ac5a2'}[
          mode.value
        ] || 'var(--muted)';
      summary.append(symbol);
    }
    details.append(summary, ctr, airflow);
    details.addEventListener('toggle', () => {
      if (!details.isConnected) return;
      if (details.open) controlAirflowExpanded.add(d.id);
      else controlAirflowExpanded.delete(d.id);
      updateHeight();
    });
    wrap.append(details);
  }
  if (!compact) {
    const comfort = comfortControls(d, false);
    if (comfort.className === 'controls') {
      const details = wrap.querySelector('.airflow-details');
      if (details) details.append(comfort);
      else wrap.append(comfort);
    }
  }
  return wrap;
}
