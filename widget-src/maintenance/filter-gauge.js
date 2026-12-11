const confirmCleaning = new Set();
const filterSettingsExpanded = new Set();

function localFilterPanel(d) {
  const view = d.localFilter;
  const nl = data.language === 'nl';
  const initialized = view?.initialized === true;
  const percent =
    initialized && Number.isFinite(view.percent)
      ? Math.min(100, Math.max(0, view.percent))
      : null;
  const due = initialized && view.status === 'due',
    soon = initialized && view.status === 'soon';
  const color =
    percent === null
      ? 'var(--muted)'
      : due
        ? '#dc6262'
        : soon
          ? '#d97706'
          : 'var(--green)';
  const panel = el('div', 'stack filter-panel');
  const stats = el('div', 'row filter-compact');
  const gauge = instrument(
    tr('filterRemaining') + ' ' + number(percent, '%', 0),
    150,
    150,
  );
  ring(gauge, 75, 75, 61, 1, 'var(--line)');
  if (percent > 0) ring(gauge, 75, 75, 61, percent / 100, color);
  draw(gauge, 'rect', {
    x: 58,
    y: 34,
    width: 34,
    height: 21,
    rx: 3,
    fill: 'none',
    stroke: 'var(--muted)',
    'stroke-width': 1.4,
  });
  for (let x = 64; x <= 86; x += 5.5)
    draw(gauge, 'path', {
      d: 'M' + x + ' 37 V52',
      stroke: 'var(--muted)',
      'stroke-width': 1,
    });
  draw(gauge, 'path', {
    d: 'M61 41 H89 M61 48 H89',
    stroke: 'var(--muted)',
    'stroke-width': 1,
  });
  instrumentText(gauge, 75, 87, number(percent, '%', 0), 32, color);
  instrumentText(gauge, 75, 105, 'Filter', 11, 'var(--muted)');
  const readings = el('div', 'stack grow filter-readings');
  if (initialized) {
    const remaining = el(
      'strong',
      'filter-hours',
      number(view.remainingHours, 'h', 1),
    );
    remaining.style.color = color;
    readings.append(
      el('small', '', tr('filterRemaining')),
      remaining,
      el(
        'small',
        due || soon ? 'warn' : 'sub',
        tr(due ? 'filter' : soon ? 'filterSoon' : 'filterLocalOK'),
      ),
      append(
        el('div', 'row spread'),
        el('small', '', tr('filterUsed')),
        el('span', 'value', number(view.usedHours, 'h', 1)),
      ),
      append(
        el('div', 'row spread'),
        el('small', '', tr('filterInterval')),
        el('span', 'value', number(view.interval, 'h', 0)),
      ),
    );
    if (view.cleanedAt && Number.isFinite(new Date(view.cleanedAt).getTime()))
      readings.append(
        append(
          el('div', 'row spread'),
          el('small', '', tr('filterLastCleaned')),
          el(
            'span',
            'value',
            new Date(view.cleanedAt).toLocaleDateString(data.language),
          ),
        ),
      );
  } else {
    readings.append(
      el(
        'strong',
        '',
        view
          ? nl
            ? 'Teller niet gestart'
            : 'Not started'
          : nl
            ? 'Niet beschikbaar'
            : 'Unavailable',
      ),
    );
    readings.append(
      el(
        'small',
        'sub',
        view
          ? nl
            ? 'Reinig het filter en bevestig dit.'
            : 'Clean the filter and confirm.'
          : nl
            ? 'Geen filtergegevens ontvangen.'
            : 'No filter data received.',
      ),
    );
    if (view && Number.isFinite(view.interval))
      readings.append(
        append(
          el('div', 'row spread'),
          el('small', '', tr('filterInterval')),
          el('span', 'value', number(view.interval, 'h', 0)),
        ),
      );
  }
  stats.append(gauge, readings);
  panel.append(stats);
  if (!view) return panel;
  const interval = el('input');
  interval.type = 'number';
  interval.min = 200;
  interval.max = 2000;
  interval.step = 1;
  interval.value = String(view.interval);
  interval.setAttribute('aria-label', tr('filterInterval'));
  interval.disabled = busy;
  const settingsDetails = el('details', 'filter-settings');
  settingsDetails.open = filterSettingsExpanded.has(d.id);
  settingsDetails.append(
    el(
      'summary',
      'sub',
      data.language === 'nl' ? 'Filterinstellingen' : 'Filter settings',
    ),
    el('small', 'sub', tr('filterEstimate')),
    el('small', '', tr('filterInterval')),
    append(
      el('div', 'row spread'),
      interval,
      btn(tr('filterSaveInterval'), () =>
        runAction('/filter-interval', {
          id: d.id,
          hours: Number(interval.value),
        }),
      ),
    ),
  );
  settingsDetails.addEventListener('toggle', () => {
    if (!settingsDetails.isConnected) return;
    if (settingsDetails.open) filterSettingsExpanded.add(d.id);
    else filterSettingsExpanded.delete(d.id);
    updateHeight();
  });
  if (confirmCleaning.has(d.id)) {
    panel.append(
      el('div', 'status warn', tr('filterConfirm')),
      append(
        el('div', 'row spread'),
        btn(tr('cancel'), () => {
          confirmCleaning.delete(d.id);
          render();
        }),
        btn(tr('filterConfirmButton'), () => {
          confirmCleaning.delete(d.id);
          runAction('/filter-cleaned', {id: d.id, confirmed: true});
        }),
      ),
    );
  } else {
    panel.append(
      btn(tr('filterCleaned'), () => {
        confirmCleaning.add(d.id);
        render();
      }),
    );
  }
  panel.append(settingsDetails);
  return panel;
}
