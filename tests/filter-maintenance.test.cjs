const {test} = require('node:test');
const assert = require('node:assert/strict');
const {
  FilterTracker,
  filterView,
  cleanFilterRecord,
  assertFilterInterval,
  filterStatusText,
} = require('../.homeybuild/drivers/airco/filter-maintenance');
const now = Date.parse('2026-12-09T12:00:00Z');

test('existing devices do not assume a clean filter', () => {
  const t = new FilterTracker();
  t.load(undefined);
  t.observe(true, now, 15);
  t.observe(true, now + 15000, 15);
  assert.equal(t.view(240).initialized, false);
  assert.equal(t.view(240).percent, null);
  assert.equal(t.checkpoint(true), undefined);
  assert.equal(
    filterView({version: 1, cleanedAt: now, usedMs: -1}, 240).initialized,
    false,
  );
});

test('filter usage counts only bounded consecutive successful powered-on samples', () => {
  const t = new FilterTracker();
  t.replace(cleanFilterRecord(now));
  t.observe(true, now, 15);
  t.observe(true, now + 15000, 15);
  t.observe(false, now + 30000, 15);
  t.observe(true, now + 45000, 15);
  t.observe(true, now + 60000, 15);
  t.breakContinuity();
  t.observe(true, now + 75000, 15);
  t.observe(true, now + 120000, 15);
  t.observe(true, now + 135000, 15);
  assert.equal(t.checkpoint(), undefined);
  assert.equal(t.checkpoint(true).usedMs, 45000);
});

test('checkpoint preserves confirmed usage across restarts without counting downtime', () => {
  const t = new FilterTracker();
  t.replace(cleanFilterRecord(now));
  for (let i = 0; i <= 4; i++) t.observe(true, now + i * 15000, 15);
  const saved = t.checkpoint();
  assert.equal(saved.usedMs, 60000);
  t.markSaved(saved);
  assert.equal(t.checkpoint(), undefined);
  const restarted = new FilterTracker();
  restarted.load(saved);
  restarted.observe(true, now + 3600000, 15);
  assert.equal(restarted.checkpoint(true), undefined);
  restarted.observe(true, now + 3615000, 15);
  assert.equal(restarted.checkpoint(true).usedMs, 75000);
});

test('filter interval, warning, due and reset are distinct from native alarm', () => {
  assert.equal(assertFilterInterval(240), 240);
  for (const invalid of [0, 199, 2001, 200.1, '240', NaN])
    assert.throws(() => assertFilterInterval(invalid), /interval/);
  const r = cleanFilterRecord(now);
  assert.equal(filterView(r, 240).percent, 100);
  r.usedMs = 192 * 3600000;
  assert.equal(filterView(r, 240).status, 'soon');
  assert.equal(filterView(r, 240).due, false);
  r.usedMs = 240 * 3600000;
  assert.equal(filterView(r, 240).due, true);
  assert.equal(filterView(r, 240).remainingHours, 0);
  assert.equal(filterView(r, 500).due, false);
  assert.equal(filterView(cleanFilterRecord(now + 1), 240).usedHours, 0);
  assert.equal(filterStatusText('due', 'nl'), 'Reinig het luchtfilter');
  assert.equal(filterStatusText('due', 'en'), 'Please clean the filter');
});
