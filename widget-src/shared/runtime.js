let H,
  settings = {},
  data = null,
  busy = false,
  stopped = false,
  timer,
  lastHeight = 0,
  pickerOpen = false,
  instance;
const root = document.getElementById('root'),
  notice = document.getElementById('notice');

let pointerActive = false;
let refreshing = false,
  refreshAgain = false,
  snapshotFailed = false;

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
    notice.textContent =
      tr('writeFailed') +
      (error?.message ? ' (' + String(error.message).slice(0, 160) + ')' : '');
  } finally {
    busy = false;
    await refresh(true);
  }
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

  for (const d of data.devices) root.append(renderDevice(d));
  updateHeight();
}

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
      H.api(
        'POST',
        '/snapshot',
        KIND === 'control'
          ? {instance, weather: settings.weather_background !== false}
          : {instance},
      ),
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
  if (
    !force &&
    (pointerActive ||
      pickerOpen ||
      (KIND === 'maintenance' && confirmCleaning.size) ||
      document.activeElement?.tagName === 'SELECT' ||
      (KIND === 'maintenance' && document.activeElement?.tagName === 'INPUT'))
  )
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
  document.addEventListener(
    'pointerdown',
    () => {
      pointerActive = true;
    },
    true,
  );
  for (const event of ['pointerup', 'pointercancel'])
    document.addEventListener(
      event,
      () => {
        pointerActive = false;
      },
      true,
    );
  window.addEventListener('blur', () => {
    pointerActive = false;
  });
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

window.onHomeyReady = onHomeyReady;
