const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const root = path.join(__dirname, '..');

function load() {
  const context = {
    Intl, Date, JSON, Math, Number, String, Object, Array,
    encodeURIComponent, decodeURIComponent, isFinite, Promise
  };
  context.window = context;
  context.self = context;
  context.global = context;
  context.globalThis = context;
  context.navigator = {};
  vm.createContext(context);
  ['js/dashboard-model.js', 'js/dashboard-data.js', 'js/dashboard-directory.js', 'js/dashboard-view.js', 'js/vendor/xlsx.min.js'].forEach(function (file) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  });
  return context;
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

const sandbox = load();
const dash = sandbox.ABADashboard;
const directoryApi = sandbox.ABADirectory;
const source = sandbox.ABADashboardData.placeholderSource();

function liveDirectory() {
  return directoryApi.fromLive({
    roster: [
      { company: 'New Co', email: 'new@example.com', status: 'Active', joinDate: '2024-08-01', categories: 'Contractors' },
      { company: 'Old Co', email: 'old@example.com', status: 'Active', joinDate: '2018-01-01', categories: 'Restaurants' },
      { company: 'Mystery Co', status: 'Active', categories: '' },
      { company: 'This Year Co', email: 'year@example.com', status: 'Active', joinDate: '2026-08-01', categories: 'Marketing' },
      { company: 'Later Co', email: 'later@example.com', status: 'Active', joinDate: '2026-11-26', categories: 'Contractors' },
      { company: 'Gone Co', email: 'gone@example.com', status: 'Deactivated', joinDate: '2019-01-01', lostDate: '2026-06-30', categories: 'Contractors' }
    ],
    attendanceRecords: [
      { name: 'New Person', company: 'New Co', email: 'new@example.com', audience: 'Member', eventType: 'Lunch & Learn', event: 'Lunch', eventId: 'l', date: '2026-10-08', status: 'attended' },
      { name: 'Old Person', company: 'Old Co', email: 'old@example.com', audience: 'Member', eventType: 'Lunch & Learn', event: 'Lunch', eventId: 'o', date: '2025-11-01', status: 'attended' },
      { name: 'Guest Person', company: 'New Co', audience: 'Guest', eventType: 'Happy Hour', event: 'Hour', eventId: 'h', date: '2026-09-12', status: 'attended' },
      { name: 'Miss Person', company: 'Old Co', audience: 'Member', eventType: 'Lunch & Learn', event: 'Lunch', eventId: 'm', date: '2026-10-08', status: 'no_show', registration_status: 'registered' }
    ]
  });
}

test('a visit counts only when attended is explicit', () => {
  const directory = directoryApi.fromLive({
    roster: [{ company: 'Blank Co', status: 'Active', joinDate: '2020-01-01' }],
    attendanceRecords: [
      { name: 'Ada Example', company: 'Blank Co', audience: 'Member', eventType: 'Lunch & Learn', event: 'Lunch', eventId: 'blank', date: '2026-10-08', status: '' },
      { name: 'Bea Example', company: 'Blank Co', audience: 'Member', eventType: 'Lunch & Learn', event: 'Lunch', eventId: 'marked', date: '2026-10-08', status: ' Attended ' },
      { name: 'Cy Example', company: 'Blank Co', audience: 'Guest', eventType: 'Happy Hour', event: 'Hour', eventId: 'reg', date: '2026-09-01', registration_status: 'Attended' },
      { name: 'Dee Example', company: 'Blank Co', audience: 'Member', eventType: 'Ribbon Cutting', event: 'Cut', eventId: 'none', date: '2026-11-01' }
    ]
  });
  const view = dash.compute(source, null, directory);
  assert.equal(view.attendance.value, 2);
  assert.equal(view.events.value, 2);
  assert.equal(view.noShows.noShows, 0);
  assert.equal(directoryApi.drill(directory, 'attendance', view).rows.length, 2);
  const built = directoryApi.build(source);
  built.attendance.forEach(function (row) {
    const mark = String(row.status || '').trim().toLowerCase();
    assert.ok(mark === 'attended' || mark === 'no_show');
  });
});

test('unfiltered renewal matches the live feed formula', () => {
  const directory = liveDirectory();
  const view = dash.compute(source, null, directory);
  const risk = view.renewalRisk;
  assert.equal(risk.cohort, 4);
  assert.equal(risk.zeroAttendance, 3);
  assert.equal(risk.pct, 75);
  assert.equal(risk.byTenure.newer, 0);
  assert.equal(risk.byTenure.longer, 1);
  assert.equal(risk.byTenure.unknown, 1);
  assert.equal(risk.byTenure.thisYear, 1);
  assert.equal(risk.byTenure.newer + risk.byTenure.longer + risk.byTenure.unknown + risk.byTenure.thisYear, risk.zeroAttendance);
  assert.equal(risk.newerLabel, 'Joined 2022–2025');
  assert.equal(risk.longerLabel, 'Joined 2021 or earlier');
  assert.equal(risk.lapseByBand.reduce(function (sum, band) { return sum + band.members; }, 0), risk.cohort);
  assert.equal(risk.lapseByBand[0].members, risk.zeroAttendance);
  assert.equal(directoryApi.drill(directory, 'renewal', view).rows.length, risk.zeroAttendance);
  assert.ok(risk.zeroAttendance <= risk.cohort);
  assert.ok(risk.pct >= 0 && risk.pct <= 100);
});

test('filtered renewal and no-shows use one population', () => {
  const directory = liveDirectory();
  const view = dash.compute(source, Object.assign({}, dash.defaultState(source), {
    selectedBusinessTypes: ['Contractors']
  }), directory);
  const risk = view.renewalRisk;
  assert.equal(risk.cohort, 1);
  assert.equal(risk.zeroAttendance, 0);
  assert.equal(risk.pct, 0);
  assert.ok(risk.zeroAttendance <= risk.cohort);
  assert.equal(directoryApi.drill(directory, 'renewal', view).rows.length, 0);
  assert.equal(view.events.value, 2);
  assert.equal(directoryApi.drill(directory, 'events', view).rows.length, 2);
  assert.equal(view.attendance.value, 2);
  const visits = directoryApi.drill(directory, 'attendance', view).rows;
  assert.equal(visits.length, 2);
  assert.ok(visits.some(function (row) { return row.audience === 'Guest'; }));
  const noshow = view.noShows;
  assert.ok(noshow.noShows <= noshow.signups);
  assert.ok(noshow.pct >= 0 && noshow.pct <= 100);
  assert.equal(directoryApi.drill(directory, 'noshows', view).rows.length, noshow.noShows);
  const restaurants = dash.compute(source, Object.assign({}, dash.defaultState(source), {
    selectedBusinessTypes: ['Restaurants']
  }), directory);
  assert.equal(restaurants.events.value, 0);
  assert.equal(restaurants.noShows.noShows, 1);
  assert.ok(restaurants.noShows.noShows <= restaurants.noShows.signups);
});

test('the active-member line reconciles with the net card', () => {
  const built = directoryApi.build(source);
  const ranges = ['fy', 'last12', 'last3', 'custom'];
  const groups = ['month', 'quarter', 'year'];
  const filters = [
    {},
    { eventTypes: ['Lunch & Learn'] },
    { selectedBusinessTypes: ['Contractors'] },
    { audience: 'Member' },
    { renewalTenure: 'longer' }
  ];
  let checks = 0;
  ranges.forEach(function (rangeKind) {
    groups.forEach(function (group) {
      filters.forEach(function (filter) {
        const state = Object.assign({}, dash.defaultState(source), filter, {
          rangeKind: rangeKind,
          group: group,
          from: rangeKind === 'custom' ? '2026-08-01' : '',
          to: rangeKind === 'custom' ? '2026-10-31' : ''
        });
        const view = dash.compute(source, state, built);
        const gains = view.gains || [];
        const joins = gains.reduce(function (sum, bar) { return sum + (bar.joins || 0); }, 0);
        const losses = gains.reduce(function (sum, bar) { return sum + (bar.losses || 0); }, 0);
        const last = gains.length ? gains[gains.length - 1].active : 0;
        assert.equal(last - view.openingActive, view.net.value, rangeKind + ' ' + group);
        assert.equal(joins - losses, view.net.value, rangeKind + ' ' + group);
        assert.equal(last, view.members.value, rangeKind + ' ' + group);
        const endsToday = view.range.end === view.asOf;
        if (endsToday) assert.equal(last, view.members.value);
        checks += 1;
      });
    });
  });
  const home = dash.compute(source, null, built);
  const lunch = dash.compute(source, Object.assign({}, dash.defaultState(source), { eventTypes: ['Happy Hour'] }), built);
  assert.ok(lunch.members.value > 0 && lunch.members.value < home.members.value);
  assert.equal(lunch.members.value - lunch.openingActive, lunch.net.value);
  assert.ok(checks >= 60);
  fs.writeFileSync('/tmp/line-identity.json', JSON.stringify({ checks: checks }, null, 2));
});

function dayBefore(iso) {
  const parts = iso.split('-').map(Number);
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

test('a cohort net equals active stock minus the day before the window', () => {
  const built = directoryApi.build(source);
  ['month', 'quarter', 'year'].forEach(function (group) {
    const ranges = group === 'year' ? ['last12', 'custom'] : ['fy', 'last12'];
    ranges.forEach(function (rangeKind) {
      const base = Object.assign({}, dash.defaultState(source), {
        group: group,
        rangeKind: rangeKind,
        years: rangeKind === 'custom' ? [2026, 2027] : []
      });
      const open = dash.compute(source, base, built);
      (open.gains || []).forEach(function (bar) {
        if (!bar.id || String(bar.id).indexOf(':') === -1) return;
        ['new', 'lost'].forEach(function (flow) {
          const view = dash.compute(source, Object.assign({}, base, { bucket: bar.id, flow: flow }), built);
          const before = directoryApi.memberRecords(built, view, {
            start: dayBefore(bar.start || bar.id.split(':')[0]),
            end: dayBefore(bar.start || bar.id.split(':')[0]),
            useFlow: true
          }, 'active').length;
          assert.equal(view.members.value - before, view.net.value, group + ' ' + rangeKind + ' ' + flow + ' ' + bar.id);
        });
      });
    });
  });
});

test('a business type with a comma survives the hash and a reload', async () => {
  const label = 'Medical, Dental & Nursing Care';
  const state = Object.assign({}, dash.defaultState(source), { selectedBusinessTypes: [label, 'Contractors'] });
  const hash = dash.stateHash(state);
  function typesOf(value) {
    return JSON.parse(JSON.stringify(dash.stateFromHash(value, source).selectedBusinessTypes));
  }
  assert.deepEqual(typesOf(hash), [label, 'Contractors']);
  assert.deepEqual(typesOf(decodeURIComponent(hash)), [label, 'Contractors']);
  const { chromium } = require('/tmp/pw/node_modules/playwright-core');
  const portal = JSON.parse(fs.readFileSync(path.join(root, 'portal.json'), 'utf8'));
  const browser = await chromium.launch({ executablePath: '/usr/local/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    await page.addInitScript(function (expected) {
      const orig = crypto.subtle.digest.bind(crypto.subtle);
      crypto.subtle.digest = function (algo, data) {
        const text = new TextDecoder().decode(data);
        if (text === 'example-signin') {
          const bytes = new Uint8Array(expected.match(/../g).map(function (hex) { return parseInt(hex, 16); }));
          return Promise.resolve(bytes.buffer);
        }
        return orig(algo, data);
      };
    }, portal.passwordSha256);
    await page.route('**/*script.google.com/**', function (route) { route.fulfill({ status: 500, body: '' }); });
    await page.goto('http://127.0.0.1:8766/', { waitUntil: 'domcontentloaded' });
    await page.fill('#portal-password', 'example-signin');
    await page.click('#portal-form button[type="submit"]');
    await page.waitForSelector('#dash:not([hidden])');
    await page.evaluate(function (next) { history.replaceState(null, '', '#' + next); }, hash);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.filter-chip');
    const chips = await page.locator('.filter-chip').allInnerTexts();
    assert.ok(chips.some(function (text) { return text.indexOf(label) !== -1; }));
    assert.equal((await page.locator('.filter-chip', { hasText: 'Medical' }).count()) > 0, true);
    const broken = await page.locator('.filter-chip').allInnerTexts();
    assert.equal(broken.some(function (text) { return text.indexOf('Dental & Nursing Care') !== -1 && text.indexOf(label) === -1; }), false);
  } finally {
    await browser.close();
  }
});

test('every chart mark is a shared filter', () => {
  const built = directoryApi.build(source);
  const pages = ['overview', 'membership', 'events'];
  const groups = ['month', 'quarter', 'year'];
  const found = {};
  function add(kind, count) {
    found[kind] = (found[kind] || 0) + count;
  }
  pages.forEach(function (page) {
    groups.forEach(function (group) {
      const view = dash.compute(source, Object.assign({}, dash.defaultState(source), { page: page, group: group }), built);
      const html = sandbox.ABADashboardView.render(Object.assign({}, view, {
        mobile: false,
        documents: { extras: [] },
        ui: {}
      }));
      add('period', (html.match(/data-period="/g) || []).length);
      add('flow', (html.match(/data-flow="/g) || []).length);
      add('type', (html.match(/data-type="/g) || []).length);
      add('business', (html.match(/data-business-type="/g) || []).length);
      add('audience', (html.match(/data-audience="/g) || []).length);
      add('tenure', (html.match(/data-renewal-tenure="/g) || []).length);
      add('band', (html.match(/data-renewal-band="/g) || []).length);
      add('noshow-segment', (html.match(/data-audience="No-show"/g) || []).length);
    });
  });
  assert.ok(found.period > 0);
  assert.ok(found.flow > 0);
  assert.ok(found.type > 0);
  assert.ok(found.business > 0);
  assert.ok(found.audience > 0);
  assert.ok(found.tenure > 0);
  assert.ok(found.band > 0);
  assert.ok(found['noshow-segment'] > 0);
  const base = dash.defaultState(source);
  const period = dash.applyAction(source, base, { type: 'bucket', period: '2026-10-01:2026-10-31', flow: 'new' });
  assert.equal(period.bucket, '2026-10-01:2026-10-31');
  assert.equal(period.flow, 'new');
  const tenure = dash.applyAction(source, base, { type: 'renewalTenure', tenure: 'longer' });
  assert.equal(tenure.renewalTenure, 'longer');
  const band = dash.applyAction(source, base, { type: 'renewalBand', band: '0' });
  assert.equal(band.renewalBand, '0');
  const cleared = dash.applyAction(source, period, { type: 'clearFilters' });
  assert.equal(cleared.bucket, '');
  assert.equal(cleared.flow, '');
  const narrowed = dash.compute(source, period, built);
  assert.equal(directoryApi.drill(built, 'members', narrowed).rows.length, narrowed.members.value);
  assert.equal(directoryApi.drill(built, 'newMembers', narrowed).rows.length, narrowed.newMembers.value);
  const pack = directoryApi.drill(built, 'renewal', dash.compute(source, band, liveDirectory()));
  const csv = directoryApi.exportCsv({ columns: pack.columns, shown: pack.rows });
  assert.equal(csv.replace(/^\uFEFF/, '').split('\r\n').length, pack.rows.length + 1);
  fs.writeFileSync('/tmp/chart-marks.json', JSON.stringify(found, null, 2));
  console.log(JSON.stringify(found));
});

test('every card list matches after each period mark', () => {
  const built = directoryApi.build(source);
  const bases = [
    { rangeKind: 'fy', group: 'month' },
    { rangeKind: 'last12', group: 'month' },
    { rangeKind: 'fy', group: 'year' },
    { rangeKind: 'fy', group: 'month', selectedBusinessTypes: ['Contractors'] },
    { rangeKind: 'fy', group: 'month', eventTypes: ['Lunch & Learn'] }
  ];
  let checks = 0;
  bases.forEach(function (base) {
    const home = dash.compute(source, Object.assign({}, dash.defaultState(source), base), built);
    const marks = [];
    (home.gains || []).forEach(function (bar) {
      assert.match(String(bar.start || ''), /^\d{4}-\d{2}-\d{2}$/);
      assert.match(String(bar.end || ''), /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(bar.id, bar.start + ':' + bar.end);
      marks.push({ period: bar.id, flow: '' });
      marks.push({ period: bar.id, flow: 'new' });
      marks.push({ period: bar.id, flow: 'lost' });
      if (bar.priorId) {
        assert.match(String(bar.priorStart || ''), /^\d{4}-\d{2}-\d{2}$/);
        assert.equal(bar.priorId, bar.priorStart + ':' + bar.priorEnd);
        marks.push({ period: bar.priorId, flow: 'new' });
        marks.push({ period: bar.priorId, flow: '' });
      }
    });
    (home.monthBuckets || []).forEach(function (bucket) {
      if (bucket && bucket.id) marks.push({ period: bucket.id, flow: '' });
    });
    marks.forEach(function (mark) {
      const state = Object.assign({}, dash.defaultState(source), base, { bucket: mark.period, flow: mark.flow });
      const view = dash.compute(source, state, built);
      assert.equal(view.measure.start, mark.period.split(':')[0]);
      assert.equal(view.measure.end, mark.period.split(':')[1]);
      function rows(kind) { return directoryApi.drill(built, kind, view).rows.length; }
      assert.equal(rows('members'), view.members.value);
      assert.equal(rows('newMembers'), view.newMembers.value);
      var typeSum = ['Lunch & Learn', 'Ribbon Cutting', 'Happy Hour'].reduce(function (sum, name) {
        return sum + ((view.eventCounts && view.eventCounts[name]) || 0);
      }, 0);
      assert.equal(typeSum, view.events.value);
      if (view.audience !== 'No-show') assert.equal((view.pie.members || 0) + (view.pie.guests || 0), view.attendance.value);
      assert.equal(view.pie.noShows, view.noShows.noShows);
      var bizSum = (view.businessTypes || []).reduce(function (sum, row) { return sum + (row.count || 0); }, 0);
      if (mark.flow !== 'lost') assert.equal(bizSum, view.members.value);
      if (!mark.flow && view.renewalRisk) {
        var bandSum = view.renewalRisk.lapseByBand.reduce(function (sum, band) { return sum + band.members; }, 0);
        assert.equal(bandSum, view.renewalRisk.cohort);
      }
      assert.equal(rows('events'), view.events.value);
      assert.equal(rows('attendance'), view.attendance.value);
      assert.equal(rows('noshows'), view.noShows.noShows);
      if (view.renewalRisk) assert.equal(rows('renewal'), view.renewalRisk.zeroAttendance);
      const businessRows = rows('businesses');
      if (mark.flow === 'new') assert.equal(businessRows, view.newMembers.value);
      else if (mark.flow === 'lost') assert.equal(businessRows, bizSum);
      else assert.equal(businessRows, view.members.value);
      view.measure = { start: undefined, end: undefined };
      assert.equal(directoryApi.drill(built, 'members', view).rows.length, view.members.value);
      assert.equal(directoryApi.drill(built, 'events', view).rows.length, view.events.value);
      checks += 1;
    });
  });
  assert.ok(checks > 20);
  const aug = dash.compute(source, Object.assign({}, dash.defaultState(source), { bucket: '2026-08-01:2026-08-31' }), built);
  const zeroBand = aug.renewalRisk.lapseByBand[0];
  assert.ok(zeroBand.members > 0);
  assert.equal(aug.renewalRisk.lapseByBand.reduce(function (sum, band) { return sum + band.members; }, 0), aug.renewalRisk.cohort);
  const chosen = dash.compute(source, Object.assign({}, dash.defaultState(source), {
    bucket: '2026-08-01:2026-08-31',
    renewalBand: '0'
  }), built);
  assert.equal(chosen.members.value, zeroBand.members);
  assert.equal(directoryApi.drill(built, 'members', chosen).rows.length, zeroBand.members);
  const newer = dash.compute(source, Object.assign({}, dash.defaultState(source), { renewalTenure: 'newer' }), built);
  const newerBands = newer.renewalRisk.lapseByBand.reduce(function (sum, band) { return sum + band.members; }, 0);
  const newerButtons = newer.renewalRisk.byTenure.newer + newer.renewalRisk.byTenure.longer + newer.renewalRisk.byTenure.unknown + newer.renewalRisk.byTenure.thisYear;
  assert.equal(newerBands, newer.renewalRisk.cohort);
  assert.equal(newer.renewalRisk.byTenure.newer, newer.renewalRisk.zeroAttendance);
  assert.equal(newerButtons, newer.renewalRisk.zeroAttendance);
  const bandPick = dash.compute(source, Object.assign({}, dash.defaultState(source), { renewalBand: '0' }), built);
  const buttonSum = bandPick.renewalRisk.byTenure.newer + bandPick.renewalRisk.byTenure.longer + bandPick.renewalRisk.byTenure.unknown + bandPick.renewalRisk.byTenure.thisYear;
  assert.equal(buttonSum, bandPick.renewalRisk.zeroAttendance);
  assert.equal(bandPick.members.value, bandPick.renewalRisk.zeroAttendance);
  const both = dash.compute(source, Object.assign({}, dash.defaultState(source), { renewalTenure: 'newer', renewalBand: '1–2' }), built);
  const bothButtons = both.renewalRisk.byTenure.newer + both.renewalRisk.byTenure.longer + both.renewalRisk.byTenure.unknown + both.renewalRisk.byTenure.thisYear;
  const bothBands = both.renewalRisk.lapseByBand.reduce(function (sum, band) { return sum + band.members; }, 0);
  const bothPicked = both.renewalRisk.lapseByBand.filter(function (band) { return band.band === '1–2'; })[0];
  assert.equal(bothButtons, both.renewalRisk.zeroAttendance);
  assert.equal(both.members.value, both.renewalRisk.zeroAttendance);
  assert.equal(bothBands, both.renewalRisk.cohort);
  assert.equal(bothPicked.members, both.renewalRisk.zeroAttendance);
  const quiet = dash.compute(source, Object.assign({}, dash.defaultState(source), { audience: 'No-show' }), built);
  assert.equal((quiet.pie.members || 0) + (quiet.pie.guests || 0), quiet.attendance.value);
  assert.equal(quiet.attendance.value, 0);
  assert.equal(directoryApi.drill(built, 'attendance', quiet).rows.length, 0);
  assert.equal(directoryApi.drill(built, 'noshows', quiet).rows.length, quiet.noShows.noShows);
  assert.equal(quiet.pie.noShows, quiet.noShows.noShows);
  const july = '2026-07-01:2026-07-31';
  ['new', 'lost'].forEach(function (flow) {
    const flowed = dash.compute(source, Object.assign({}, dash.defaultState(source), { bucket: july, flow: flow }), built);
    const point = (flowed.gains || []).filter(function (bar) { return bar.id === july; })[0];
    const dayBefore = directoryApi.memberRecords(built, flowed, { start: '2026-06-30', end: '2026-06-30', useFlow: true }, 'active').length;
    assert.equal(point.active, flowed.members.value);
    assert.equal(flowed.members.value - dayBefore, flowed.net.value);
    assert.equal((point.joins || 0) - (point.losses || 0), flowed.net.value);
  });
  const typed = dash.compute(source, dash.defaultState(source), built);
  const names = (typed.businessTypes || []).map(function (row) { return row.label || row.category; }).filter(Boolean);
  const lowType = names[names.length - 1];
  typed.selectedBusinessTypes = [lowType];
  const full = sandbox.ABADashboardView.businessTypeBars(typed, 280, 400);
  const fitted = sandbox.ABADashboardView.businessTypeBars(typed, 280, 400);
  names.forEach(function (name) {
    const needle = 'data-business-type="' + name.replace(/&/g, '&amp;') + '"';
    assert.ok(full.indexOf(needle) !== -1, name);
    assert.ok(fitted.indexOf(needle) !== -1, name);
  });
  const short = sandbox.ABADashboardView.businessTypeBars(typed, 280, 90);
  function mark(svg, name) {
    return svg.indexOf('data-business-type="' + String(name).replace(/&/g, '&amp;') + '"') !== -1;
  }
  assert.ok(mark(short, lowType));
  assert.ok(mark(short, names[0]));
  typed.page = 'membership';
  assert.ok(sandbox.ABADashboardView.render(typed).indexOf('A business in more than one category is counted in each bar.') !== -1);
  const person = (built.attendance || []).filter(function (row) {
    return row.date >= '2026-07-01' && row.status === 'attended';
  })[0].name;
  const started = Date.now();
  const picked = dash.compute(source, Object.assign({}, dash.defaultState(source), { people: [person] }), built);
  const listed = directoryApi.drill(built, 'attendance', picked).rows.length;
  assert.ok(listed > 0);
  assert.equal(listed, picked.attendance.value);
  assert.ok(Date.now() - started < 1500);
  console.log(JSON.stringify({ periodChecks: checks, personRows: listed, personMs: Date.now() - started }));
});

test('cancelled members keep the business type card and group by their categories', () => {
  const period = '2026-10-01:2026-10-31';
  const directory = directoryApi.fromLive({
    roster: [
      { company: 'Still Open', status: 'Active', joinDate: '2020-01-01', categories: 'Fitness' },
      { company: 'Left Contractors', status: 'Deactivated', joinDate: '2019-03-01', lostDate: '2026-10-12', categories: 'Contractors' },
      { company: 'Left Dual', status: 'Deactivated', joinDate: '2018-06-01', lostDate: '2026-10-20', categories: 'Restaurants;Marketing' },
      { company: 'Left Earlier', status: 'Deactivated', joinDate: '2017-01-01', lostDate: '2026-09-02', categories: 'Legal Services' },
      { company: 'Left Untyped', status: 'Deactivated', joinDate: '2016-04-04', lostDate: '2026-10-05', categories: '' }
    ],
    attendanceRecords: []
  });
  const base = Object.assign({}, dash.defaultState(source), { page: 'membership' });
  const canceled = dash.applyAction(source, base, { type: 'bucket', period: period, flow: 'lost' });
  assert.equal(canceled.flow, 'lost');
  assert.equal(canceled.bucket, period);
  const view = dash.compute(source, canceled, directory);
  assert.equal(view.members.value, 0);
  function countOf(rows, label) {
    const found = (rows || []).filter(function (row) { return (row.label || row.category) === label; })[0];
    return found ? found.count : 0;
  }
  assert.equal(countOf(view.businessTypes, 'Contractors'), 1);
  assert.equal(countOf(view.businessTypes, 'Restaurants'), 1);
  assert.equal(countOf(view.businessTypes, 'Marketing'), 1);
  assert.equal(countOf(view.businessTypes, 'Other / not listed'), 1);
  assert.equal(countOf(view.businessTypes, 'Fitness'), 0);
  assert.equal(countOf(view.businessTypes, 'Legal Services'), 0);
  const html = sandbox.ABADashboardView.render(Object.assign({}, view, {
    mobile: false,
    documents: { extras: [] },
    ui: {}
  }));
  const cardAt = html.indexOf('class="card card-types"');
  assert.ok(cardAt !== -1);
  const card = html.slice(cardAt, html.indexOf('</section>', cardAt));
  assert.match(card, /<h2 class="ttl">Members by business type/);
  assert.equal((card.match(/<h2 /g) || []).length, 1);
  assert.match(card, /data-chart="types"/);
  assert.match(card, /Cancelled members in this period/);
  function barCount(name) {
    const needle = 'data-business-type="' + name + '"';
    const at = card.indexOf(needle);
    assert.ok(at !== -1, name);
    const slice = card.slice(at, card.indexOf('</g>', at));
    const match = slice.match(/font-weight="700"[^>]*>(\d+)</);
    assert.ok(match, name);
    return Number(match[1]);
  }
  assert.equal(barCount('Contractors'), 1);
  assert.equal(barCount('Restaurants'), 1);
  assert.equal(barCount('Marketing'), 1);
  assert.equal(barCount('Other / not listed'), 1);
  assert.equal(card.includes('data-business-type="Fitness"'), false);
  assert.equal(card.includes('data-business-type="Legal Services"'), false);
  const listed = directoryApi.drill(directory, 'businesses', view);
  const listedRows = plain(listed.rows);
  assert.equal(listed.title, 'Cancelled members');
  assert.deepEqual(listedRows.map(function (row) { return row.company; }), ['Left Contractors', 'Left Dual', 'Left Untyped']);
  assert.equal(listedRows[0].category, 'Contractors');
  assert.equal(listedRows[0].joined, '2019-03-01');
  assert.equal(listedRows[1].category, 'Restaurants | Marketing');
  assert.equal(listedRows[2].category, 'Other / not listed');
  const open = dash.compute(source, Object.assign({}, base, { bucket: period }), directory);
  assert.equal(countOf(open.businessTypes, 'Fitness'), 1);
  assert.equal(countOf(open.businessTypes, 'Contractors'), 0);
  const openHtml = sandbox.ABADashboardView.render(Object.assign({}, open, {
    mobile: false,
    documents: { extras: [] },
    ui: {}
  }));
  const openAt = openHtml.indexOf('class="card card-types"');
  assert.ok(openAt !== -1);
  const openCard = openHtml.slice(openAt, openHtml.indexOf('</section>', openAt));
  assert.equal(openCard.includes('data-business-type="Fitness"'), true);
  assert.equal(openCard.includes('data-business-type="Contractors"'), false);
  assert.equal(openCard.includes('Cancelled members in this period'), false);
});

test('June 2026 period-end cancellations keep business types for live roster rows', () => {
  const cats = ['Restaurants', 'Contractors', 'Marketing', 'Legal Services', 'Fitness'];
  const roster = [];
  for (let i = 0; i < 112; i++) {
    const joined = i === 0 ? '2026-01-15' : (i === 1 ? '2026-03-12' : '2018-04-01');
    const row = {
      company_name: 'Member ' + String(i + 1).padStart(3, '0'),
      status: 'Deactivated',
      join_date: joined + 'T00:00:00.000Z',
      category: cats[i % cats.length]
    };
    if (i % 4 === 0) row.lost_date = '2026-06-30T04:00:00.000Z';
    else if (i % 4 === 1) row.deactivation_date = '2026-06-30';
    else if (i % 4 === 2) {
      row.status = 'Cancelled';
      row.endDate = '06/30/2026';
    } else {
      row.status = 'Lapsed';
      row.paidThrough = '2026-06-30';
    }
    roster.push(row);
  }
  roster.push(
    { company_name: 'Prior Restaurant', status: 'Deactivated', join_date: '2016-02-01', lost_date: '2025-06-30', category: 'Restaurants' },
    { company_name: 'Prior Contractor', status: 'Deactivated', join_date: '2015-05-01', lostDate: '2025-06-30T00:00:00.000Z', category: 'Contractors' },
    { company: 'Prior Marketing', status: 'Deactivated', joinDate: '2014-08-01', deactivation_date: '2025-06-30', category: 'Marketing' }
  );
  const directory = directoryApi.fromLive({ roster: roster });
  assert.equal(directory.membership.length, 115);
  assert.equal(directory.membership.filter(function (row) { return row.lost === '2026-06-30'; }).length, 112);
  const dashboard = sandbox.ABADashboardData.normalize({
    example: false,
    asOf: '2026-12-02',
    openings: [{ date: '2024-12-31', audience: 'Member', eventType: 'Lunch & Learn', count: 110 }],
    changes: [
      { date: '2026-01-15', audience: 'Member', eventType: 'Lunch & Learn', joins: 1, losses: 0 },
      { date: '2026-03-12', audience: 'Member', eventType: 'Lunch & Learn', joins: 1, losses: 0 },
      { date: '2026-06-30', audience: 'Member', eventType: 'Lunch & Learn', joins: 0, losses: 112 }
    ],
    events: [{ id: 'old', date: '2025-06-10', type: 'Lunch & Learn' }],
    businessTypes: []
  });
  const june = '2026-06-01:2026-06-30';
  const state = Object.assign({}, dash.defaultState(dashboard), {
    page: 'membership',
    rangeKind: 'last12',
    group: 'month',
    bucket: june,
    flow: 'lost',
    compareYear: true
  });
  const view = dash.compute(dashboard, state, directory);
  assert.equal(view.members.value, 0);
  assert.equal(view.members.tag, 'as of Jun 30, 2026');
  assert.equal(view.newMembers.value, 0);
  assert.equal(view.net.value, -112);
  function gain(start) {
    return (view.gains || []).filter(function (bar) { return bar.start === start; })[0];
  }
  assert.equal(view.openingActive, 110);
  assert.equal(gain('2026-01-01').active, 111);
  assert.equal(gain('2026-01-01').joins, 1);
  assert.equal(gain('2026-02-01').active, 111);
  assert.equal(gain('2026-03-01').active, 112);
  assert.equal(gain('2026-03-01').joins, 1);
  assert.equal(gain('2026-05-01').active, 112);
  assert.equal(gain('2026-05-01').losses, 0);
  assert.equal(gain('2026-06-01').active, 0);
  assert.equal(gain('2026-06-01').losses, 112);
  assert.equal(gain('2026-06-01').joins, 0);
  assert.equal(gain('2026-12-01').active, 0);
  function countOf(rows, label) {
    const found = (rows || []).filter(function (row) { return (row.label || row.category) === label; })[0];
    return found ? found.count : 0;
  }
  assert.equal(countOf(view.businessTypes, 'Restaurants'), 23);
  assert.equal(countOf(view.businessTypes, 'Contractors'), 23);
  assert.equal(countOf(view.businessTypes, 'Marketing'), 22);
  assert.equal(countOf(view.businessTypes, 'Legal Services'), 22);
  assert.equal(countOf(view.businessTypes, 'Fitness'), 22);
  assert.equal(view.businessTypes.reduce(function (sum, row) { return sum + row.count; }, 0), 112);
  assert.equal(countOf(view.businessTypesPrior, 'Restaurants'), 1);
  assert.equal(countOf(view.businessTypesPrior, 'Contractors'), 1);
  assert.equal(countOf(view.businessTypesPrior, 'Marketing'), 1);
  assert.equal(countOf(view.businessTypesPrior, 'Legal Services'), 0);
  assert.equal(countOf(view.businessTypesPrior, 'Fitness'), 0);
  const html = sandbox.ABADashboardView.render(Object.assign({}, view, {
    mobile: false,
    documents: { extras: [] },
    ui: {}
  }));
  const cardAt = html.indexOf('class="card card-types"');
  assert.ok(cardAt !== -1);
  const card = html.slice(cardAt, html.indexOf('</section>', cardAt));
  assert.match(card, /<h2 class="ttl">Members by business type/);
  assert.match(card, /Cancelled members in this period/);
  assert.match(card, /aria-label="Cancelled members by business type"/);
  assert.match(card, /data-chart="types"/);
  ['Restaurants', 'Contractors', 'Marketing', 'Legal Services', 'Fitness'].forEach(function (name) {
    assert.ok(card.indexOf('data-business-type="' + name + '"') !== -1, name);
  });
  const listed = directoryApi.drill(directory, 'businesses', view);
  assert.equal(listed.title, 'Cancelled members');
  assert.equal(listed.rows.length, 112);
  const listedNames = {};
  listed.rows.forEach(function (row) { listedNames[row.category] = (listedNames[row.category] || 0) + 1; });
  assert.equal(listedNames.Restaurants, 23);
  assert.equal(listedNames.Contractors, 23);
  assert.equal(listedNames.Marketing, 22);
  assert.equal(listedNames['Legal Services'], 22);
  assert.equal(listedNames.Fitness, 22);
  const changes = directoryApi.drill(directory, 'changes', view);
  const lostRows = changes.rows.filter(function (row) { return row.status === 'lost'; });
  assert.equal(lostRows.length, 112);
  assert.equal(view.net.value, -lostRows.length);

  const undated = [];
  for (let i = 0; i < 112; i++) {
    undated.push({
      company_name: 'Ledger ' + String(i + 1).padStart(3, '0'),
      status: 'Deactivated',
      join_date: i === 0 ? '2026-01-15' : (i === 1 ? '2026-03-12' : '2018-04-01'),
      category: cats[i % cats.length]
    });
  }
  const ledgerDirectory = directoryApi.fromLive({ roster: undated });
  assert.equal(ledgerDirectory.membership.every(function (row) { return !row.lost; }), true);
  const ledgerView = dash.compute(dashboard, state, ledgerDirectory);
  assert.equal(ledgerDirectory.membership.every(function (row) { return row.lost === '2026-06-30'; }), true);
  assert.equal(ledgerView.members.value, 0);
  assert.equal(ledgerView.net.value, -112);
  assert.equal(ledgerView.businessTypes.reduce(function (sum, row) { return sum + row.count; }, 0), 112);
  assert.equal(countOf(ledgerView.businessTypes, 'Restaurants'), 23);
  const ledgerHtml = sandbox.ABADashboardView.render(Object.assign({}, ledgerView, {
    mobile: false,
    documents: { extras: [] },
    ui: {}
  }));
  assert.ok(ledgerHtml.indexOf('class="card card-types"') !== -1);
  assert.equal(directoryApi.drill(ledgerDirectory, 'businesses', ledgerView).rows.length, 112);
});
