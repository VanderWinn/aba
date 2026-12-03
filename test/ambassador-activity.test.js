const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const root = path.join(__dirname, '..');

function load() {
  const context = { Intl, Date, JSON, Math, Number, String, Object, Array, encodeURIComponent, decodeURIComponent, isFinite, Promise };
  context.window = context;
  context.globalThis = context;
  vm.createContext(context);
  ['js/ambassador-model.js', 'js/ambassador-view.js'].forEach(function (file) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  });
  return context;
}

const sandbox = load();
const api = sandbox.ABAAmbassador;
const viewApi = sandbox.ABAAmbassadorView;

function fresh() {
  return api.exampleSource();
}

test('two shifts at one event count as one event and two shifts', () => {
  const source = fresh();
  const state = Object.assign(api.defaultState(), { ambassador: 'Avery Sample' });
  const numbers = api.metrics(source, state);
  assert.equal(numbers.events, 1);
  assert.equal(numbers.shifts, 2);
  assert.equal(numbers.eventsWorked, null);
  assert.equal(numbers.attendanceVerified, false);
  const upcoming = api.lists(source, Object.assign(api.defaultState(), { ambassador: 'Blake Placeholder' }), 'upcoming');
  assert.equal(upcoming.rows.length, 1);
  assert.equal(upcoming.rows[0][0], 'Wed Dec 9 · 4:30–6:30 PM · Blake Placeholder · Networking Ambassador');
  const periods = api.shiftPeriods(source, api.defaultState()).map(function (row) { return row.label; });
  assert.deepEqual(periods, ['Nov', 'Dec']);
  assert.deepEqual(api.shiftPeriods(source, Object.assign(api.defaultState(), { group: 'quarter' })).map(function (row) { return row.label; }), ['Q4']);
  const html = viewApi.render(source, api.defaultState(), api.metrics(source, api.defaultState()), '');
  assert.match(html, /Events Worked is omitted/);
  assert.equal(html.includes('scope-note'), false);
  assert.match(html, /<select[^>]*data-ambassador-select/);
  assert.match(html, />All ambassadors</);
  assert.match(html, /value="Avery Sample"/);
  assert.match(html, /value="Blake Placeholder"/);
  assert.match(html, /value="Drew Fictitious"/);
  assert.equal(html.includes('value="Casey Demo"'), false);
  assert.equal(html.includes('data-ambassador-option'), false);
  assert.equal(html.includes('class="h">Ambassador'), false);
  assert.equal(html.includes('data-event-bar'), false);
  assert.equal(html.includes('Set-Up + Clean-Up'), false);
  assert.match(html, /class="pseg"/);
  assert.equal(html.includes('class="side"'), false);
  assert.equal(html.includes('data-event-option'), false);
  assert.equal(html.includes('data-role-option'), false);
  assert.equal(html.includes('Shifts by month'), false);
  assert.match(html, /Events by month/);
  assert.match(html, /Shifts by role/);
  assert.match(html, /data-event-type="Lunch &amp; Learn"/);
  assert.match(html, /data-event-type="Happy Hour"/);
  assert.match(html, /data-event-type="Ribbon Cutting"/);
  assert.match(html, /data-role-bar="Set-Up"/);
  assert.match(html, /class="chart-key"/);
  assert.match(html, /class="amb-board"/);
  assert.match(html, /class="agenda"/);
  assert.match(html, /class="agenda-date">Wed Dec 9</);
  assert.match(html, /class="agenda-time">4:30–6:30 PM</);
  assert.match(html, /class="agenda-name">Blake Placeholder</);
  assert.match(html, /class="agenda-role">Networking Ambassador</);
  assert.equal((html.match(/<section class="card/g) || []).length, 8);
  assert.equal(html.includes('My Companies'), false);
  assert.equal(html.includes('data-amb-page="companies"'), false);
  assert.equal(html.includes('Acting as'), false);
  assert.match(html, /class="company-list"/);
  ['Northwind Cafe', 'Harbor &amp; Co.', 'Pine Street Books', 'Riverlight Dental', 'Elm Goods'].forEach(function (company) {
    assert.match(html, new RegExp('company-name">' + company.replace(/[.]/g, '\\$&')));
  });
  assert.match(html, /data-period="2026-11"/);
  assert.equal(html.replace(/data-period="[^"]*"/g, '').includes('2026-11'), false);
  assert.equal(html.includes('Folder status'), false);
  assert.equal(html.includes('class="share"'), false);
  const folders = viewApi.render(source, Object.assign(api.defaultState(), { page: 'folders' }), api.metrics(source, Object.assign(api.defaultState(), { page: 'folders' })), '');
  assert.match(folders, /Blake Placeholder/);
  assert.match(folders, /Assigned to/);
  assert.match(folders, /Casey Demo/);
  assert.match(folders, /class="side"/);
  assert.match(folders, /Acting as/);
  assert.equal(folders.includes('>Role<'), false);
  assert.match(folders, /data-ambassador-select/);
  assert.equal(folders.includes('class="h">Ambassador'), false);
  const picked = viewApi.render(source, Object.assign(api.defaultState(), { ambassador: 'Blake Placeholder' }), api.metrics(source, Object.assign(api.defaultState(), { ambassador: 'Blake Placeholder' })), '');
  assert.match(picked, /value="Blake Placeholder" selected/);
  assert.match(picked, /agenda-row is-on/);
  assert.match(picked, /agenda-name">Blake Placeholder/);
  assert.equal(picked.includes('agenda-name">Avery Sample'), false);
  assert.match(picked, /company-name">Harbor &amp; Co\./);
  assert.equal(picked.includes('company-name">Riverlight Dental'), false);
  assert.equal(picked.includes('company-name">Northwind Cafe'), false);
  const quiet = viewApi.render(source, Object.assign(api.defaultState(), { ambassador: 'Avery Sample' }), api.metrics(source, Object.assign(api.defaultState(), { ambassador: 'Avery Sample' })), '');
  assert.match(quiet, /None in this range/);
  assert.equal(quiet.includes('agenda-row'), false);
  assert.match(quiet, /company-name">Riverlight Dental/);
  assert.equal(quiet.includes('company-name">Harbor'), false);
  const drew = viewApi.render(source, Object.assign(api.defaultState(), { ambassador: 'Drew Fictitious' }), api.metrics(source, Object.assign(api.defaultState(), { ambassador: 'Drew Fictitious' })), '');
  assert.match(drew, /No companies/);
  const typed = viewApi.render(source, Object.assign(api.defaultState(), { eventType: 'Lunch & Learn' }), api.metrics(source, Object.assign(api.defaultState(), { eventType: 'Lunch & Learn' })), '');
  assert.match(typed, /company-name">Harbor &amp; Co\./);
  assert.match(typed, /company-name">Elm Goods/);
  assert.match(typed, /stack-seg is-on" data-event-type="Lunch &amp; Learn"/);
  assert.match(typed, /key-item is-on" data-event-type="Lunch &amp; Learn"/);
  const roleOn = viewApi.render(source, Object.assign(api.defaultState(), { role: 'Set-Up' }), api.metrics(source, Object.assign(api.defaultState(), { role: 'Set-Up' })), '');
  assert.match(roleOn, /tenure-hit is-on" data-role-bar="Set-Up"/);
  const periodOn = viewApi.render(source, Object.assign(api.defaultState(), { period: '2026-11' }), api.metrics(source, Object.assign(api.defaultState(), { period: '2026-11' })), '');
  assert.match(periodOn, /stack-label is-on" data-period="2026-11"/);
  const retired = viewApi.render(source, Object.assign(api.defaultState(), { page: 'companies' }), api.metrics(source, api.defaultState()), '');
  assert.equal(retired.includes('My Companies'), false);
  assert.equal(retired.includes('data-amb-page="companies"'), false);
  assert.match(retired, /data-amb-page="overview"/);
  assert.match(retired, /class="company-list"/);
  const noteAt = folders.indexOf('The folder delivery team is not named yet');
  assert.ok(noteAt > folders.lastIndexOf('class="tip"', noteAt));
  assert.equal(folders.slice(0, noteAt).lastIndexOf('<p') < folders.lastIndexOf('class="tip"', noteAt), true);
});

test('a bad asOf falls back to a real date instead of throwing', () => {
  const live = api.sourceFromLive({ asOf: 'function (', signups: [], roles: { committeeLeads: [], folderTeam: [] } });
  assert.match(live.asOf, /^\d{4}-\d{2}-\d{2}$/);
  assert.notEqual(live.asOf.slice(0, 8), 'function');
  const range = api.rangeFor({ rangeKind: 'last12' }, 'function (');
  assert.match(range.start, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(range.end, /^\d{4}-\d{2}-\d{2}$/);
  const source = fresh();
  source.asOf = 'function (';
  assert.doesNotThrow(function () {
    api.metrics(source, Object.assign(api.defaultState(), { rangeKind: 'last12' }));
  });
});

test('two ambassadors cannot claim the same company, including at the same time', async () => {
  const source = fresh();
  const lock = api.makeLock();
  const first = api.claimLocked(source, lock, 'Northwind Cafe', 'Avery Sample');
  const second = api.claimLocked(source, lock, 'Northwind Cafe', 'Blake Placeholder');
  const results = await Promise.all([first, second]);
  const wins = results.filter(function (result) { return result.ok; });
  assert.equal(wins.length, 1);
  assert.equal(results.filter(function (result) { return !result.ok; }).length, 1);
  assert.equal(source.owners.filter(function (row) { return row.company === 'Northwind Cafe'; }).length, 1);
  const again = api.claim(source, 'Northwind Cafe', 'Casey Demo');
  assert.equal(again.ok, false);
});

test('folder completion does not change ownership', () => {
  const source = fresh();
  const before = source.owners.map(function (row) { return row.company + ':' + row.ambassador; }).join('|');
  const recorded = api.recordDelivery(source, 'Northwind Cafe', 'Avery Sample', '2026-11-20');
  assert.equal(recorded.ok, true);
  const after = source.owners.map(function (row) { return row.company + ':' + row.ambassador; }).join('|');
  assert.equal(after, before);
  const row = source.deliveries.filter(function (item) { return item.company === 'Northwind Cafe'; })[0];
  assert.equal(row.status, 'Delivered');
  assert.equal(row.completedBy, 'Avery Sample');
  const unnamed = api.recordDelivery(source, 'Elm Goods', 'Casey Demo', '2026-11-21');
  assert.equal(unnamed.ok, false);
  const outsider = api.recordDelivery(source, 'Elm Goods', 'Blake Placeholder', '2026-11-21');
  assert.equal(outsider.ok, false);
  const lead = api.reassign(source, 'Harbor & Co.', 'Avery Sample', 'Blake Placeholder');
  assert.equal(lead.ok, false);
  const allowed = api.reassign(source, 'Harbor & Co.', 'Avery Sample', 'Avery Sample');
  assert.equal(allowed.ok, true);
  assert.equal(source.owners.filter(function (row) { return row.company === 'Harbor & Co.'; })[0].ambassador, 'Avery Sample');
  const shown = api.deliveriesIn(source, api.defaultState()).filter(function (row) { return row.company === 'Harbor & Co.'; })[0];
  assert.equal(shown.ambassador, 'Avery Sample');
  assert.equal(shown.assignedTo, 'Casey Demo');
  assert.equal(source.deliveries.filter(function (row) { return row.company === 'Northwind Cafe'; })[0].assignedTo, 'Avery Sample');
});

test('the folder ambassador is the current owner after a claim and a reassign', () => {
  const source = fresh();
  const before = api.deliveriesIn(source, api.defaultState()).filter(function (row) { return row.company === 'Harbor & Co.'; })[0];
  assert.equal(before.ambassador, 'Blake Placeholder');
  assert.equal(before.assignedTo, 'Casey Demo');
  assert.equal(api.claim(source, 'Northwind Cafe', 'Avery Sample').ok, true);
  const claimed = api.deliveriesIn(source, api.defaultState()).filter(function (row) { return row.company === 'Northwind Cafe'; })[0];
  assert.equal(claimed.ambassador, 'Avery Sample');
  assert.equal(api.reassign(source, 'Harbor & Co.', 'Drew Fictitious', 'Avery Sample').ok, true);
  const moved = api.deliveriesIn(source, api.defaultState()).filter(function (row) { return row.company === 'Harbor & Co.'; })[0];
  assert.equal(moved.ambassador, 'Drew Fictitious');
  assert.equal(moved.assignedTo, 'Casey Demo');
  assert.equal(moved.completedBy, '');
});

test('event stacks count distinct events by type and keep every period clickable', () => {
  const source = fresh();
  const stacks = api.eventStacks(source, api.defaultState());
  assert.equal(stacks.types.join('|'), ['Happy Hour', 'Lunch & Learn', 'Ribbon Cutting'].join('|'));
  assert.equal(stacks.periods.map(function (row) { return row.name + ':' + row.total; }).join('|'), '2026-11:2|2026-12:1');
  const nov = stacks.periods[0].segments.filter(function (segment) { return segment.value; }).map(function (segment) { return segment.type + ':' + segment.value; });
  assert.equal(nov.join('|'), 'Lunch & Learn:1|Ribbon Cutting:1');
  const narrowed = api.eventStacks(source, Object.assign(api.defaultState(), { eventType: 'Happy Hour', period: '2026-11' }));
  assert.equal(narrowed.periods.map(function (row) { return row.name; }).join('|'), '2026-11|2026-12');
  assert.equal(narrowed.types.join('|'), stacks.types.join('|'));
  const quarter = api.eventStacks(source, Object.assign(api.defaultState(), { group: 'quarter' }));
  assert.equal(quarter.periods.length, 1);
  assert.equal(quarter.periods[0].label, 'Q4');
  assert.equal(quarter.periods[0].total, 3);
});

test('overview companies follow the ambassador filter and there is no My Companies tab', () => {
  const source = fresh();
  const base = api.defaultState();
  const all = api.ownersIn(source, base).map(function (row) { return row.company; });
  assert.equal(all.join('|'), ['Northwind Cafe', 'Harbor & Co.', 'Pine Street Books', 'Riverlight Dental', 'Elm Goods'].join('|'));
  const blake = api.apply(source, base, { type: 'ambassador', ambassador: 'Blake Placeholder', assign: true }).state;
  const blakeRows = api.ownersIn(source, blake);
  assert.equal(blakeRows.map(function (row) { return row.company; }).join('|'), 'Harbor & Co.');
  const html = viewApi.render(source, blake, api.metrics(source, blake), '');
  assert.match(html, /company-name">Harbor &amp; Co\./);
  assert.equal(html.includes('company-name">Riverlight Dental'), false);
  assert.equal(html.includes('My Companies'), false);
  assert.equal(html.includes('Reassign'), false);
  assert.equal(html.includes('data-claim='), false);
  assert.equal(html.includes('Acting as'), false);
  const typed = api.apply(source, base, { type: 'eventType', eventType: 'Happy Hour' }).state;
  assert.equal(api.ownersIn(source, typed).length, all.length);
  const typedHtml = viewApi.render(source, typed, api.metrics(source, typed), '');
  assert.equal((typedHtml.match(/class="company-row"/g) || []).length, all.length);
  const folders = viewApi.render(source, Object.assign(api.defaultState(), { page: 'folders' }), api.metrics(source, api.defaultState()), '');
  assert.match(folders, /Nov 2/);
  assert.equal(folders.includes('2026-11-02'), false);
  assert.match(folders, /Acting as/);
  assert.equal(folders.includes('data-amb-page="companies"'), false);
  const overview = viewApi.render(source, api.defaultState(), api.metrics(source, api.defaultState()), '');
  assert.match(overview, /This fiscal year \(YTD\)/);
  assert.equal(overview.includes('Grouped by'), false);
  assert.equal(overview.includes('>My companies<'), false);
});

test('a month bar filters shifts and a live payload drops contact fields', () => {
  const source = fresh();
  const base = api.defaultState();
  const next = api.apply(source, base, { type: 'period', period: '2026-11' }).state;
  const numbers = api.metrics(source, next);
  assert.equal(numbers.shifts, 3);
  assert.equal(numbers.events, 2);
  assert.equal(numbers.upcoming, 0);
  assert.equal(api.lists(source, next, 'shifts').rows.length, numbers.shifts);
  assert.equal(api.lists(source, next, 'events').rows.length, numbers.events);
  const html = viewApi.render(source, next, numbers, '');
  assert.match(html, /data-period="2026-11"/);
  assert.match(html, /Period: Nov/);
  const cleared = api.apply(source, next, { type: 'period', period: '', assign: true }).state;
  assert.equal(api.metrics(source, cleared).shifts, api.metrics(source, base).shifts);
  const live = api.sourceFromLive({
    ok: true,
    asOf: '2026-11-28',
    signups: [{ name: 'Avery Sample', email: 'hidden@example.com', phone: '555-0100', token: 'secret', eventType: 'Lunch & Learn', role: 'Set-Up', date: '2026-11-19', status: 'active', start: '11:00 AM', end: '11:25 AM' }],
    companies: [{ company: 'Northwind Cafe' }],
    owners: [],
    deliveries: [],
    roles: { committeeLeads: ['Avery Sample'], folderTeam: [] }
  });
  const packed = JSON.stringify(live);
  assert.equal(live.example, false);
  assert.equal(packed.includes('@'), false);
  assert.equal(packed.includes('555-0100'), false);
  assert.equal(packed.includes('secret'), false);
  assert.equal(packed.toLowerCase().includes('email'), false);
  assert.equal(live.signups[0].role, 'Set-Up');
  const request = api.liveRequest('claimCompany', 'preview-pass', { company: 'Northwind Cafe', actor: 'Avery Sample', email: 'hidden@example.com' });
  assert.equal(request.action, 'claimCompany');
  assert.equal(request.password, 'preview-pass');
  assert.equal(request.company, 'Northwind Cafe');
  assert.equal(request.email, undefined);
});

test('every clickable mark keeps the list equal to the card', () => {
  const source = fresh();
  const base = api.defaultState();
  const home = api.metrics(source, base);
  function check(state) {
    const numbers = api.metrics(source, state);
    assert.equal(api.lists(source, state, 'events').rows.length, numbers.events);
    assert.equal(api.lists(source, state, 'shifts').rows.length, numbers.shifts);
    assert.equal(api.lists(source, state, 'upcoming').rows.length, numbers.upcoming);
    assert.equal(api.lists(source, state, 'uncovered').rows.length, numbers.uncovered);
    const named = api.lists(source, state, 'credited').rows.length;
    assert.equal(named, numbers.credited);
    const folders = api.lists(source, state, 'folders').rows;
    assert.equal(folders.length, numbers.teamTotal);
    assert.equal(api.lists(source, state, 'not-started').rows.length, numbers.folders['Not started']);
    assert.equal(api.lists(source, state, 'assigned').rows.length, numbers.folders.Assigned);
    assert.equal(api.lists(source, state, 'delivered').rows.length, numbers.folders.Delivered);
  }
  check(base);
  const marks = [
    { type: 'ambassador', ambassador: 'Avery Sample' },
    { type: 'ambassador', ambassador: 'Blake Placeholder' },
    { type: 'eventType', eventType: 'Lunch & Learn' },
    { type: 'eventType', eventType: 'Happy Hour' },
    { type: 'role', role: 'Set-Up' },
    { type: 'role', role: 'Clean-Up' },
    { type: 'company', company: 'Northwind Cafe' },
    { type: 'folderStatus', folderStatus: 'Delivered' },
    { type: 'folderStatus', folderStatus: 'Uncovered' },
    { type: 'range', rangeKind: 'last12' },
    { type: 'period', period: '2026-11' }
  ];
  marks.forEach(function (action) {
    const next = api.apply(source, base, action).state;
    check(next);
    if (action.folderStatus === 'Uncovered') {
      const shown = api.lists(source, next, 'companies').rows;
      assert.ok(shown.length > 0);
      shown.forEach(function (row) { assert.equal(row[1], 'Uncovered'); });
      return;
    }
    const numbers = api.metrics(source, next);
    const changed = numbers.events !== home.events || numbers.shifts !== home.shifts || numbers.upcoming !== home.upcoming || numbers.teamTotal !== home.teamTotal || numbers.uncovered !== home.uncovered || numbers.covered !== home.covered;
    assert.equal(changed, true, JSON.stringify(action));
  });
  const html = viewApi.render(source, base, home, '');
  assert.match(html, /data-drill="events"/);
  assert.match(html, /data-drill="shifts"/);
  assert.match(html, /data-drill="upcoming"/);
  assert.match(html, /Example data/);
  assert.equal(JSON.stringify(source).includes('@'), false);
});

test('clicking every mark keeps the record list equal to the card', async () => {
  const { chromium } = require('/tmp/pw/node_modules/playwright-core');
  const browser = await chromium.launch({ executablePath: '/usr/local/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    const portal = JSON.parse(fs.readFileSync(path.join(root, 'portal.json'), 'utf8'));
    await page.addInitScript(function (expected) {
      sessionStorage.setItem('aba-board-portal-password', 'example-signin');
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
    await page.goto('http://127.0.0.1:8766/ambassadors/?example=1', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.example-badge');
    const fitted = await page.evaluate(function () {
      const amb = document.getElementById('amb');
      const style = getComputedStyle(amb);
      const offenders = [];
      document.querySelectorAll('.card, .agenda-row, .amb-select, .card-foot, .side .check').forEach(function (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        if (rect.bottom > window.innerHeight + 1 || rect.right > window.innerWidth + 1 || rect.top < -1) {
          offenders.push(el.className + ' bottom=' + Math.round(rect.bottom));
        }
      });
      return { overflow: style.overflowY, offenders: offenders };
    });
    assert.notEqual(fitted.overflow, 'hidden');
    assert.deepEqual(fitted.offenders, []);
    const optionText = await page.locator('[data-ambassador-select] option').allTextContents();
    assert.deepEqual(optionText, ['All ambassadors', 'Avery Sample', 'Blake Placeholder', 'Drew Fictitious']);
    assert.equal(await page.locator('[data-event-bar]').count(), 0);
    assert.equal(await page.locator('.agenda-row').count(), 1);
    assert.equal(await page.locator('[data-amb-page="companies"]').count(), 0);
    assert.equal(await page.locator('text=Acting as').count(), 0);
    assert.deepEqual(await page.locator('.company-name').allTextContents(), ['Northwind Cafe', 'Harbor & Co.', 'Pine Street Books', 'Riverlight Dental', 'Elm Goods']);
    await page.selectOption('[data-ambassador-select]', 'Blake Placeholder');
    await page.waitForSelector('.filter-chip');
    assert.equal(await page.locator('[data-ambassador-select]').inputValue(), 'Blake Placeholder');
    assert.equal(await page.locator('.agenda-row').count(), 1);
    assert.deepEqual(await page.locator('.company-name').allTextContents(), ['Harbor & Co.']);
    await page.selectOption('[data-ambassador-select]', '');
    await page.waitForSelector('.filter-chip', { state: 'detached' });
    assert.equal(await page.locator('.company-row').count(), 5);
    async function listMatches(label) {
      const card = page.locator('.card-kpi', { hasText: label }).first();
      const num = Number((await card.locator('.kpi-num').innerText()).trim());
      await card.locator('[data-drill]').last().click();
      await page.waitForSelector('.drill');
      const count = Number((await page.locator('.record-count').innerText()).replace(/[^0-9]/g, ''));
      assert.equal(count, num, label);
      await page.locator('.drill-back-btn').click();
      await page.waitForSelector('.drill', { state: 'detached' });
    }
    await listMatches('Events');
    await listMatches('Shifts');
    await listMatches('Upcoming');
    const names = await page.locator('[data-ambassador-bar]').evaluateAll(function (nodes) {
      return nodes.map(function (node) { return node.getAttribute('data-ambassador-bar'); }).filter(function (name, index, all) { return name && all.indexOf(name) === index; });
    });
    for (const name of names) {
      await page.locator('[data-ambassador-bar="' + name.replace(/"/g, '\\"') + '"]').first().click();
      await page.waitForSelector('.filter-chip');
      await listMatches('Shifts');
      await page.locator('.filter-chip').click();
    }
    const overviewScroll = await page.evaluate(function () { return document.documentElement.scrollHeight - window.innerHeight; });
    assert.ok(overviewScroll <= 0, 'overview scrolls by ' + overviewScroll);
    assert.equal(await page.locator('.side').count(), 0);
    await page.locator('.chart-key [data-event-type="Happy Hour"]').click();
    await page.waitForSelector('.filter-chip');
    await listMatches('Events');
    await page.locator('.chart-key [data-event-type="Happy Hour"]').click();
    await page.locator('[data-period="2026-11"]').first().click();
    await page.waitForSelector('.filter-chip');
    await listMatches('Shifts');
    await page.locator('[data-period="2026-11"]').first().click();
    await page.locator('[data-event-type="Lunch & Learn"]').first().click();
    await page.waitForSelector('.filter-chip');
    await listMatches('Events');
    await page.locator('[data-role-bar="Set-Up"]').click();
    await listMatches('Shifts');
    await page.locator('[data-menu-toggle="range"]').click();
    await page.locator('[data-range="last12"]').check();
    await listMatches('Upcoming');
    assert.equal(await page.locator('.company-row').count(), 5);
    await page.click('[data-amb-page="folders"]');
    await page.locator('[data-folder-option="Delivered"]').check();
    await listMatches('Delivered');
    await listMatches('Named credit');
    const overflow = await page.evaluate(function () { return document.documentElement.scrollHeight - window.innerHeight; });
    assert.ok(overflow <= 0, 'page scrolls by ' + overflow);
    for (const size of [{ width: 1280, height: 800 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(size);
      for (const tab of ['overview', 'folders']) {
        await page.click('[data-amb-page="' + tab + '"]');
        const extra = await page.evaluate(function () { return document.documentElement.scrollHeight - window.innerHeight; });
        assert.ok(extra <= 0, size.width + 'x' + size.height + ' ' + tab + ' scrolls by ' + extra);
        const cut = await page.evaluate(function () {
          return Array.from(document.querySelectorAll('.card, .amb-select, .card-foot')).filter(function (el) {
            const rect = el.getBoundingClientRect();
            return rect.height > 0 && (rect.bottom > window.innerHeight + 1 || rect.top < -1);
          }).map(function (el) { return el.className; });
        });
        assert.deepEqual(cut, [], size.width + 'x' + size.height + ' ' + tab);
      }
    }
  } finally {
    await browser.close();
  }
});

test('live mode posts the checked actions and renders no email', async () => {
  const { chromium } = require('/tmp/pw/node_modules/playwright-core');
  const portal = JSON.parse(fs.readFileSync(path.join(root, 'portal.json'), 'utf8'));
  const posts = [];
  const live = {
    ok: true,
    asOf: '2026-11-28',
    attendanceVerified: false,
    roles: { committeeLeads: ['Avery Sample'], folderTeam: [] },
    signups: [{ name: 'Avery Sample', eventType: 'Lunch & Learn', role: 'Set-Up', date: '2026-11-19', start: '11:00 AM', end: '11:25 AM', status: 'active' }],
    companies: [{ company: 'Northwind Cafe' }, { company: 'Harbor & Co.' }],
    owners: [{ company: 'Harbor & Co.', ambassador: 'Blake Placeholder' }],
    deliveries: [{ company: 'Northwind Cafe', status: 'Not started', assignedTo: '', completedOn: '', completedBy: '' }]
  };
  const browser = await chromium.launch({ executablePath: '/usr/local/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    await page.addInitScript(function (expected) {
      sessionStorage.setItem('aba-board-portal-password', 'example-signin');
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
    await page.route('**/*script.google.com/**', function (route) {
      const raw = route.request().postData() || '';
      if (route.request().method() === 'POST') posts.push(raw);
      let request = {};
      try { request = JSON.parse(raw); } catch (err) { request = {}; }
      const payload = request.action === 'ambassadorActivity' ? live : { ok: true };
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) });
    });
    await page.goto('http://127.0.0.1:8766/ambassadors/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-ambassador-select]');
    await page.locator('.pl', { hasText: 'Avery Sample' }).waitFor();
    const text = await page.locator('body').innerText();
    assert.equal(text.includes('@'), false);
    assert.equal(await page.locator('.example-badge').count(), 0);
    const first = JSON.parse(posts[0]);
    assert.equal(first.action, 'ambassadorActivity');
    assert.equal(first.password, 'example-signin');
    assert.equal(await page.locator('[data-amb-page="companies"]').count(), 0);
    assert.deepEqual(await page.locator('.company-name').allTextContents(), ['Northwind Cafe', 'Harbor & Co.']);
    await page.click('[data-amb-page="folders"]');
    const deliverRequest = page.waitForRequest(function (request) {
      return request.method() === 'POST' && String(request.postData() || '').indexOf('recordFolderDelivery') !== -1;
    });
    await page.click('[data-deliver="Northwind Cafe"]');
    const deliverBody = JSON.parse((await deliverRequest).postData());
    assert.equal(deliverBody.action, 'recordFolderDelivery');
    assert.equal(deliverBody.password, 'example-signin');
    assert.equal(deliverBody.company, 'Northwind Cafe');
    assert.equal(JSON.stringify(deliverBody).includes('@'), false);
  } finally {
    await browser.close();
  }
});

test('a missing ambassador action shows an error instead of example data', async () => {
  const { chromium } = require('/tmp/pw/node_modules/playwright-core');
  const portal = JSON.parse(fs.readFileSync(path.join(root, 'portal.json'), 'utf8'));
  const browser = await chromium.launch({ executablePath: '/usr/local/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage();
  try {
    await page.addInitScript(function (expected) {
      sessionStorage.setItem('aba-board-portal-password', 'example-signin');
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
    await page.route('**/*script.google.com/**', function (route) {
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'Invalid request.' }) });
    });
    await page.goto('http://127.0.0.1:8766/ambassadors/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('text=does not include ambassador activity');
    assert.equal(await page.locator('.example-badge').count(), 0);
  } finally {
    await browser.close();
  }
});
