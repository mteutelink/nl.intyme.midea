const maintenanceExpanded = new Set();

function renderDevice(d) {
  const box = append(el('div', 'stack'), heading(d));
  const local = localFilterPanel(d);
  if (local) box.append(local);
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
  if (known(message)) {
    const code = cap(d, 'midea_error_code')?.value;
    box.append(
      el('div', code === 0 ? 'sub fault-clear' : 'status warn', fmt(message)),
    );
  }
  const details = el('details', 'maintenance-details');
  details.open = maintenanceExpanded.has(d.id);
  details.append(
    el(
      'summary',
      'sub',
      data.language === 'nl' ? 'Diagnose & details' : 'Diagnostics & details',
    ),
  );
  const g = tiles(d, [
    'midea_error_code',
    'measure_operating_hours',
    'measure_powered_hours',
    'measure_cycle_hours',
    'midea_bb_detected',
  ]);
  if (g) details.append(g);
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
    details.append(list);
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
    details.append(list);
  }
  details.append(
    btn(tr('rescan'), () => runAction('/rescan', {id: d.id}), !d.available),
  );
  details.addEventListener('toggle', () => {
    if (!details.isConnected) return;
    if (details.open) maintenanceExpanded.add(d.id);
    else maintenanceExpanded.delete(d.id);
    updateHeight();
  });
  box.append(details);
  return box;
}
