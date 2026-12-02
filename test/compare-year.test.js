const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const root = path.join(__dirname, '..');

function load(files) {
  const context = {
    Intl, Date, JSON, Math, Number, String, Object, Array,
    encodeURIComponent, decodeURIComponent, isFinite, Promise
  };
  context.globalThis = context;
  vm.createContext(context);
  files.forEach(function (file) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  });
  return context;
}

const sandbox = load([
  'js/dashboard-model.js',
  'js/dashboard-data.js',
  'js/dashboard-directory.js',
  'js/dashboard-view.js',
  'js/ambassador-model.js',
  'js/ambassador-view.js'
]);
const dash = sandbox.ABADashboard;
const data = sandbox.ABADashboardData.placeholderSource();
const ambassadors = sandbox.ABAAmbassador;

function paint(state) {
  const view = dash.compute(data, state);
  return sandbox.ABADashboardView.render(Object.assign({}, view, {
    mobile: false,
    documents: { extras: [] },
    ui: {}
  }));
}

test('prior-year shift keeps the same window, including a leap day', () => {
  function same(actual, start, end) {
    assert.equal(actual.start, start);
    assert.equal(actual.end, end);
  }
  same(dash.priorYearRange('2026-07-01', '2026-11-24'), '2025-07-01', '2025-11-24');
  same(dash.priorYearRange('2026-03-01', '2026-03-31'), '2025-03-01', '2025-03-31');
  same(dash.priorYearRange('2024-02-29', '2024-03-15'), '2023-02-28', '2023-03-15');
});

test('the compare toggle stays on across dashboard pages and the hash', () => {
  const start = dash.defaultState(data);
  assert.equal(start.compareYear, false);
  assert.equal(dash.stateHash(start).includes('compare='), false);
  let state = dash.applyAction(data, start, { type: 'compareYear' });
  assert.equal(state.compareYear, true);
  state = dash.applyAction(data, state, { type: 'page', page: 'membership' });
  assert.equal(state.compareYear, true);
  assert.equal(state.page, 'membership');
  state = dash.applyAction(data, state, { type: 'page', page: 'events' });
  assert.equal(state.compareYear, true);
  assert.equal(state.rangeKind, 'fy');
  const hash = dash.stateHash(state);
  assert.match(hash, /compare=1/);
  assert.equal(dash.stateFromHash(hash, data).compareYear, true);
  assert.equal(dash.stateFromHash(hash, data).page, 'events');
  const cleared = dash.applyAction(data, state, { type: 'clearFilters' });
  assert.equal(cleared.compareYear, true);
  const off = dash.applyAction(data, cleared, { type: 'compareYear' });
  assert.equal(off.compareYear, false);
  assert.equal(dash.stateHash(off).includes('compare='), false);
  assert.equal(dash.applyAction(data, off, { type: 'reset' }).compareYear, false);
});

test('every dashboard graph stays single-series until compare is on', () => {
  const off = paint(dash.defaultState(data));
  assert.match(off, /Date range<\/span>[\s\S]*?data-compare-year/);
  assert.equal(off.split('</header>')[0].includes('data-compare-year'), false);
  assert.match(off, /aria-pressed="false"/);
  assert.equal(off.includes('data-prior="1"'), false);
  assert.equal(off.includes('No prior-year data'), false);
  assert.equal(off.includes('beside the previous year'), false);
  ['membership', 'events'].forEach(function (page) {
    const html = paint(dash.applyAction(data, dash.defaultState(data), { type: 'page', page: page }));
    assert.match(html, /aria-label="vs Previous Year">(?:<span class="tick" aria-hidden="true">✓<\/span> )?vs Previous Year</);
    assert.match(html, /aria-pressed="false"/);
    assert.equal(html.includes('data-prior="1"'), false);
  });
});

test('compare on adds a prior series to every dashboard graph that has last year', () => {
  const on = dash.applyAction(data, dash.defaultState(data), { type: 'compareYear' });
  const pages = {
    overview: paint(on),
    membership: paint(dash.applyAction(data, on, { type: 'page', page: 'membership' })),
    events: paint(dash.applyAction(data, on, { type: 'page', page: 'events' }))
  };
  Object.keys(pages).forEach(function (page) {
    assert.match(pages[page], /aria-pressed="true"/);
    assert.match(pages[page], /data-prior="1"/);
    assert.match(pages[page], /Previous year|FY2026/);
  });
  assert.match(pages.overview, /stroke-dasharray="4 3"/);
  assert.match(pages.overview, /beside the previous year/);
  assert.equal(pages.overview.includes('#C4841D'), false);
  assert.match(pages.overview, /#3F768B/);
  assert.match(pages.membership, /data-chart="combo"/);
  assert.match(pages.membership, /stroke-dasharray="4 3"/);
  assert.match(pages.events, /No prior-year data/);
  assert.match(pages.events, /Lapses by events attended/);
  const year = paint(Object.assign({}, on, { group: 'year' }));
  assert.match(year, /data-prior="1"/);
  assert.match(year, /Previous year/);
});

test('a range with no earlier facts keeps the graph and says so', () => {
  const thin = {
    asOf: '2026-11-24',
    events: [{ id: 'only', date: '2026-11-01', type: 'Happy Hour' }],
    attendance: [{ eventId: 'only', audience: 'Member', count: 4 }],
    openings: [],
    changes: [],
    signups: []
  };
  const state = Object.assign({}, dash.defaultState(thin), { compareYear: true });
  const view = dash.compute(thin, state);
  assert.equal(view.priorReady, false);
  assert.equal(view.events.value > 0, true);
  const html = sandbox.ABADashboardView.render(Object.assign({}, view, {
    mobile: false,
    documents: { extras: [] },
    ui: {}
  }));
  assert.match(html, /No prior-year data/);
  assert.match(html, /Events held by event type/);
  assert.equal(html.includes('data-prior="1"'), false);
});

test('ambassador charts follow the same toggle and skip a missing prior year', () => {
  const source = ambassadors.exampleSource();
  const off = ambassadors.defaultState();
  const quiet = sandbox.ABAAmbassadorView.render(source, off, ambassadors.metrics(source, off), '');
  assert.match(quiet, /Date range<\/span>[\s\S]*?data-compare-year/);
  assert.equal(quiet.split('</header>')[0].includes('data-compare-year'), false);
  assert.match(quiet, /aria-label="vs Previous Year">vs Previous Year</);
  assert.match(quiet, /aria-pressed="false"/);
  assert.equal(quiet.includes('data-prior="1"'), false);
  const on = Object.assign({}, off, { compareYear: true });
  const empty = ambassadors.priorActivity(source, on);
  assert.equal(empty.ready, false);
  const html = sandbox.ABAAmbassadorView.render(source, on, ambassadors.metrics(source, on), '');
  assert.match(html, /aria-label="vs Previous Year"/);
  assert.match(html, /vs Previous Year</);
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /No prior-year data/);
  assert.match(html, /Shifts by ambassador/);
  const covered = ambassadors.exampleSource();
  covered.signups.push({ id: 'old', name: 'Avery Sample', event: 'Lunch & Learn', eventType: 'Lunch & Learn', role: 'Set-Up', date: '2025-11-19', start: '11:00 AM', end: '11:25 AM', status: 'active' });
  const prior = ambassadors.priorActivity(covered, on);
  assert.equal(prior.ready, true);
  assert.equal(prior.byName['Avery Sample'], 1);
  assert.equal(prior.byPeriod['2026-11'].value, 1);
  const compared = sandbox.ABAAmbassadorView.render(covered, on, ambassadors.metrics(covered, on), '');
  assert.match(compared, /data-prior="1"/);
  assert.match(compared, /Previous year/);
  const kept = ambassadors.apply(covered, on, { type: 'page', page: 'companies' }).state;
  assert.equal(kept.compareYear, true);
  assert.equal(ambassadors.apply(covered, kept, { type: 'compareYear' }).state.compareYear, false);
});
