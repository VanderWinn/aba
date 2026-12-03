/* Ambassador activity. Example names only. No emails or phone numbers. */
(function (root) {
  'use strict';

  var AS_OF = '2026-11-28';
  // Example preview only. Live role names stay on the server.
  // The folder team list is empty, so only the example committee lead can record a completion.
  var AMBASSADOR_ROLE_LISTS = {
    committeeLeads: ['Avery Sample'],
    folderTeam: []
  };

  function exampleSource() {
    return {
      example: true,
      asOf: AS_OF,
      attendanceVerified: false,
      roles: {
        committeeLeads: AMBASSADOR_ROLE_LISTS.committeeLeads.slice(),
        folderTeam: AMBASSADOR_ROLE_LISTS.folderTeam.slice()
      },
      signups: [
        { id: 's1', name: 'Avery Sample', event: 'Lunch & Learn', eventType: 'Lunch & Learn', role: 'Set-Up', date: '2026-11-19', start: '11:00 AM', end: '11:25 AM', status: 'active' },
        { id: 's2', name: 'Avery Sample', event: 'Lunch & Learn', eventType: 'Lunch & Learn', role: 'Clean-Up', date: '2026-11-19', start: '1:00 PM', end: '1:20 PM', status: 'active' },
        { id: 's3', name: 'Blake Placeholder', event: 'Happy Hour', eventType: 'Happy Hour', role: 'Networking Ambassador', date: '2026-12-09', start: '4:30 PM', end: '6:30 PM', status: 'active' },
        { id: 's4', name: 'Casey Demo', event: 'Lunch & Learn', eventType: 'Lunch & Learn', role: 'Set-Up', date: '2026-10-15', start: '11:00 AM', end: '11:25 AM', status: 'cancelled' },
        { id: 's5', name: 'Drew Fictitious', event: 'Ribbon Cutting', eventType: 'Ribbon Cutting', role: 'Photographer', date: '2026-11-17', start: '4:15 PM', end: '5:30 PM', status: 'active' }
      ],
      companies: [
        { company: 'Northwind Cafe' },
        { company: 'Harbor & Co.' },
        { company: 'Pine Street Books' },
        { company: 'Riverlight Dental' },
        { company: 'Elm Goods' }
      ],
      owners: [
        { company: 'Harbor & Co.', ambassador: 'Blake Placeholder', claimedAt: '2026-10-02' },
        { company: 'Riverlight Dental', ambassador: 'Avery Sample', claimedAt: '2026-09-14' }
      ],
      deliveries: [
        { id: 'd1', company: 'Harbor & Co.', status: 'Assigned', assignedTo: 'Casey Demo', completedOn: '', completedBy: '' },
        { id: 'd2', company: 'Pine Street Books', status: 'Delivered', assignedTo: 'Drew Fictitious', completedOn: '2026-11-02', completedBy: 'Drew Fictitious' },
        { id: 'd3', company: 'Northwind Cafe', status: 'Not started', assignedTo: '', completedOn: '', completedBy: '' }
      ],
      audit: []
    };
  }

  function defaultState() {
    return {
      page: 'overview',
      rangeKind: 'fy',
      group: 'month',
      ambassador: '',
      eventType: '',
      role: '',
      company: '',
      folderStatus: '',
      actor: 'Avery Sample',
      openMenu: '',
      period: '',
      compareYear: false
    };
  }

  function fiscalYear(iso) {
    var year = Number(String(iso).slice(0, 4));
    var month = Number(String(iso).slice(5, 7));
    return month >= 7 ? year + 1 : year;
  }

  function isIsoDate(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
  }

  function localToday() {
    var date = new Date();
    function pad(number) { return (number < 10 ? '0' : '') + number; }
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function coerceAsOf(value, fallback) {
    var primary = String(value || '').slice(0, 10);
    if (isIsoDate(primary)) return primary;
    var next = String(fallback || '').slice(0, 10);
    if (isIsoDate(next)) return next;
    return localToday();
  }

  function rangeFor(state, asOf) {
    asOf = coerceAsOf(asOf);
    var fy = fiscalYear(asOf);
    if (state.rangeKind === 'last12') {
      return { start: addDays(asOf, -365), end: asOf, label: 'Last 12 months' };
    }
    if (state.rangeKind === 'last3') {
      return { start: (fy - 3) + '-07-01', end: asOf, label: 'Last 3 fiscal years' };
    }
    if (state.rangeKind === 'custom' && state.from && state.to) {
      return { start: state.from, end: state.to, label: state.from + ' to ' + state.to };
    }
    return { start: (fy - 1) + '-07-01', end: fy + '-06-30', label: 'FY' + fy };
  }

  function addDays(iso, days) {
    var parts = String(iso).split('-').map(Number);
    var date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  function cancelled(row) {
    var status = String(row.status || '').toLowerCase();
    return status === 'cancelled' || status === 'canceled';
  }

  function eventKey(row) {
    return row.eventType + '|' + row.date;
  }

  function signupsIn(source, state) {
    var range = rangeFor(state, source.asOf);
    return (source.signups || []).filter(function (row) {
      if (cancelled(row)) return false;
      if (row.date < range.start || row.date > range.end) return false;
      if (state.ambassador && row.name !== state.ambassador) return false;
      if (state.eventType && row.eventType !== state.eventType) return false;
      if (state.role && row.role !== state.role) return false;
      if (state.period && periodKey(row.date, state.group || 'month') !== state.period) return false;
      return true;
    });
  }

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function periodKey(date, group) {
    var iso = String(date || '');
    if (group === 'year') return iso.slice(0, 4);
    if (group === 'quarter') {
      var month = Number(iso.slice(5, 7));
      return iso.slice(0, 4) + '-Q' + (Math.floor((month - 1) / 3) + 1);
    }
    return iso.slice(0, 7);
  }

  function periodLabel(date, group, multiYear) {
    var iso = String(date || '');
    if (group === 'year') return iso.slice(0, 4);
    if (group === 'quarter') {
      var quarter = 'Q' + (Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1);
      return multiYear ? quarter + ' ' + iso.slice(0, 4) : quarter;
    }
    var month = MONTHS[Number(iso.slice(5, 7)) - 1];
    return multiYear ? month + ' ' + iso.slice(0, 4) : month;
  }

  function shiftIsoYear(value) {
    var parts = String(value || '').split('-');
    if (parts.length < 3) return String(value || '');
    var year = Number(parts[0]) - 1;
    var month = Number(parts[1]);
    var day = Number(parts[2]);
    var dim = new Date(Date.UTC(year, month, 0)).getUTCDate();
    if (day > dim) day = dim;
    function pad(number) { return (number < 10 ? '0' : '') + number; }
    return year + '-' + pad(month) + '-' + pad(day);
  }

  function priorActivity(source, state) {
    state = state || defaultState();
    var range = rangeFor(state, source && source.asOf);
    var start = shiftIsoYear(range.start);
    var end = shiftIsoYear(range.end);
    var group = state.group || 'month';
    var period = state.period ? (Number(String(state.period).slice(0, 4)) - 1) + String(state.period).slice(4) : '';
    var earliest = '';
    var rows = (source.signups || []).filter(function (row) {
      if (cancelled(row) || !isIsoDate(row.date)) return false;
      if (!earliest || row.date < earliest) earliest = row.date;
      if (row.date < start || row.date > end) return false;
      if (state.ambassador && row.name !== state.ambassador) return false;
      if (state.eventType && row.eventType !== state.eventType) return false;
      if (state.role && row.role !== state.role) return false;
      if (period && periodKey(row.date, group) !== period) return false;
      return true;
    });
    (source.signups || []).forEach(function (row) {
      if (cancelled(row) || !isIsoDate(row.date)) return;
      if (!earliest || row.date < earliest) earliest = row.date;
    });
    var byName = {};
    var byPeriod = {};
    rows.forEach(function (row) {
      byName[row.name] = (byName[row.name] || 0) + 1;
      var key = periodKey(row.date, group);
      var aligned = (Number(String(key).slice(0, 4)) + 1) + String(key).slice(4);
      if (!byPeriod[aligned]) byPeriod[aligned] = { name: aligned, label: periodLabel(row.date, group, false), value: 0 };
      byPeriod[aligned].value += 1;
    });
    return {
      ready: !!(earliest && earliest <= end),
      start: start,
      end: end,
      count: rows.length,
      byName: byName,
      byPeriod: byPeriod
    };
  }

  function shiftPeriods(source, state) {
    var rows = signupsIn(source, state);
    var years = {};
    rows.forEach(function (row) { years[String(row.date).slice(0, 4)] = true; });
    var multiYear = Object.keys(years).length > 1;
    var buckets = {};
    rows.forEach(function (row) {
      var key = periodKey(row.date, state.group);
      if (!buckets[key]) buckets[key] = { name: key, label: periodLabel(row.date, state.group, multiYear), value: 0 };
      buckets[key].value += 1;
    });
    return Object.keys(buckets).sort().map(function (key) { return buckets[key]; });
  }

  function eventStacks(source, state) {
    state = state || defaultState();
    var open = Object.assign({}, state, { eventType: '', period: '' });
    var rows = signupsIn(source, open);
    var years = {};
    rows.forEach(function (row) { years[String(row.date).slice(0, 4)] = true; });
    var multiYear = Object.keys(years).length > 1;
    var group = state.group || 'month';
    var buckets = {};
    var typeSet = {};
    rows.forEach(function (row) {
      var key = periodKey(row.date, group);
      if (!buckets[key]) buckets[key] = { name: key, label: periodLabel(row.date, group, multiYear), seen: {}, types: {} };
      var id = eventKey(row);
      if (buckets[key].seen[id]) return;
      buckets[key].seen[id] = true;
      buckets[key].types[row.eventType] = (buckets[key].types[row.eventType] || 0) + 1;
      typeSet[row.eventType] = true;
    });
    var types = Object.keys(typeSet).sort();
    var periods = Object.keys(buckets).sort().map(function (key) {
      var bucket = buckets[key];
      var total = 0;
      var segments = types.map(function (type) {
        var value = bucket.types[type] || 0;
        total += value;
        return { type: type, value: value };
      });
      return { name: bucket.name, label: bucket.label, total: total, segments: segments };
    });
    return { types: types, periods: periods };
  }

  function labelForPeriod(key, group) {
    var iso = String(key || '');
    if (!iso) return '';
    if (group === 'year') return iso.slice(0, 4);
    if (group === 'quarter') return iso.replace(/^\d{4}-/, '');
    var month = Number(iso.slice(5, 7));
    return MONTHS[month - 1] || iso;
  }

  function shortDate(iso) {
    return MONTHS[Number(String(iso).slice(5, 7)) - 1] + ' ' + Number(String(iso).slice(8, 10));
  }

  function clockRange(start, end) {
    var startMer = ((String(start).match(/AM|PM/i) || [''])[0]).toUpperCase();
    var endMer = ((String(end).match(/AM|PM/i) || [''])[0]).toUpperCase();
    var startNum = String(start).replace(/\s*(AM|PM)\s*$/i, '').trim();
    var endNum = String(end).replace(/\s*(AM|PM)\s*$/i, '').trim();
    if (startMer && startMer === endMer) return startNum + '–' + endNum + ' ' + endMer;
    return String(start) + '–' + String(end);
  }

  function upcomingFields(row) {
    var parts = String(row.date).split('-').map(Number);
    var date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    return {
      date: WEEKDAYS[date.getUTCDay()] + ' ' + MONTHS[parts[1] - 1] + ' ' + parts[2],
      time: clockRange(row.start, row.end),
      name: row.name,
      role: row.role
    };
  }

  function formatUpcoming(row) {
    var fields = upcomingFields(row);
    return fields.date + ' · ' + fields.time + ' · ' + fields.name + ' · ' + fields.role;
  }

  function eventGroups(source, state) {
    var groups = {};
    var order = [];
    signupsIn(source, state).forEach(function (row) {
      var key = eventKey(row);
      if (!groups[key]) {
        groups[key] = { name: row.name, eventType: row.eventType, date: row.date, roles: [] };
        order.push(key);
      }
      groups[key].roles.push(row.role);
    });
    return order.map(function (key) { return groups[key]; });
  }

  function ownerOf(source, company) {
    var owner = (source.owners || []).filter(function (row) { return row.company === company; })[0];
    return owner ? owner.ambassador : '';
  }

  function upcomingIn(source, state) {
    var asOf = coerceAsOf(source.asOf);
    return signupsIn(source, state).filter(function (row) { return row.date >= asOf; });
  }

  function isLead(source, actor) {
    return ((source.roles && source.roles.committeeLeads) || []).indexOf(actor || '') !== -1;
  }

  function ownersIn(source, state) {
    return (source.companies || []).map(function (row) {
      var owner = (source.owners || []).filter(function (item) { return item.company === row.company; })[0] || null;
      return { company: row.company, ambassador: owner ? owner.ambassador : '', uncovered: !owner };
    }).filter(function (row) {
      if (state.company && row.company !== state.company) return false;
      if (state.ambassador && row.ambassador !== state.ambassador) return false;
      if (state.folderStatus === 'Uncovered' && !row.uncovered) return false;
      return true;
    });
  }

  function companiesFor(source, state) {
    if (state.page !== 'companies' || isLead(source, state.actor)) return ownersIn(source, state);
    var rows = ownersIn(source, Object.assign({}, state, { ambassador: '', folderStatus: '' })).filter(function (row) {
      return row.uncovered || row.ambassador === state.actor;
    });
    if (state.ambassador) rows = rows.filter(function (row) { return row.ambassador === state.ambassador; });
    if (state.folderStatus === 'Uncovered') rows = rows.filter(function (row) { return row.uncovered; });
    return rows.filter(function (row) { return !row.uncovered; }).concat(rows.filter(function (row) { return row.uncovered; }));
  }

  function deliveryView(source, row) {
    return {
      company: row.company,
      status: row.status,
      ambassador: ownerOf(source, row.company),
      assignedTo: row.assignedTo || '',
      completedOn: row.completedOn || '',
      completedBy: row.completedBy || ''
    };
  }

  function deliveriesIn(source, state) {
    var range = rangeFor(state, source.asOf);
    return (source.deliveries || []).map(function (row) { return deliveryView(source, row); }).filter(function (row) {
      if (state.company && row.company !== state.company) return false;
      if (state.folderStatus && state.folderStatus !== 'Uncovered' && row.status !== state.folderStatus) return false;
      if (state.ambassador && row.ambassador !== state.ambassador) return false;
      if (row.status === 'Delivered' && row.completedOn && (row.completedOn < range.start || row.completedOn > range.end)) return false;
      return true;
    });
  }

  function metrics(source, state) {
    var shifts = signupsIn(source, state);
    var events = {};
    shifts.forEach(function (row) { events[eventKey(row)] = true; });
    var upcoming = upcomingIn(source, state);
    var personal = state.page === 'companies' && !isLead(source, state.actor);
    var coverage = personal
      ? companiesFor(source, Object.assign({}, state, { folderStatus: '', ambassador: '' }))
      : ownersIn(source, Object.assign({}, state, { folderStatus: '' }));
    var uncovered = coverage.filter(function (row) { return row.uncovered; });
    var covered = coverage.filter(function (row) { return !row.uncovered; });
    var deliveries = deliveriesIn(source, Object.assign({}, state, { folderStatus: state.folderStatus === 'Uncovered' ? '' : state.folderStatus }));
    var byStatus = { 'Not started': 0, Assigned: 0, Delivered: 0 };
    deliveries.forEach(function (row) { if (byStatus[row.status] != null) byStatus[row.status] += 1; });
    var credited = deliveries.filter(function (row) { return row.status === 'Delivered' && row.completedBy; });
    return {
      events: Object.keys(events).length,
      shifts: shifts.length,
      upcoming: upcoming.length,
      eventsWorked: null,
      attendanceVerified: source.attendanceVerified === true,
      uncovered: uncovered.length,
      covered: covered.length,
      mine: personal ? covered.length : 0,
      folders: byStatus,
      credited: credited.length,
      teamTotal: deliveries.length
    };
  }

  function lists(source, state, kind) {
    if (kind === 'events' || kind === 'shifts') {
      var rows = signupsIn(source, state);
      if (kind === 'events') {
        var seen = {};
        rows = rows.filter(function (row) {
          var key = eventKey(row);
          if (seen[key]) return false;
          seen[key] = true;
          return true;
        });
      }
      if (kind === 'events') {
        return { title: 'Events', columns: ['Ambassador', 'Event', 'Roles', 'Date'], rows: eventGroups(source, state).map(function (row) {
          return [row.name, row.eventType, row.roles.join(' + '), shortDate(row.date)];
        }) };
      }
      return { title: 'Shifts', columns: ['Ambassador', 'Event', 'Role', 'Date', 'Time'], rows: rows.map(function (row) {
        return [row.name, row.eventType, row.role, shortDate(row.date), clockRange(row.start, row.end)];
      }) };
    }
    if (kind === 'upcoming') {
      return { title: 'Upcoming assignments', columns: ['Assignment'], rows: upcomingIn(source, state).map(function (row) {
        return [formatUpcoming(row)];
      }) };
    }
    if (kind === 'uncovered' || kind === 'companies' || kind === 'mine' || kind === 'covered') {
      var wanted;
      if (kind === 'mine') wanted = companiesFor(source, Object.assign({}, state, { page: 'companies', folderStatus: '', ambassador: '' })).filter(function (row) { return !row.uncovered && (!state.company || row.company === state.company); });
      else if (kind === 'covered') wanted = ownersIn(source, Object.assign({}, state, { folderStatus: '' })).filter(function (row) { return !row.uncovered; });
      else if (kind === 'uncovered' && state.page === 'companies' && !isLead(source, state.actor)) wanted = companiesFor(source, Object.assign({}, state, { folderStatus: 'Uncovered', ambassador: '' }));
      else if (kind === 'uncovered') wanted = ownersIn(source, Object.assign({}, state, { folderStatus: 'Uncovered' }));
      else wanted = state.page === 'companies' ? companiesFor(source, state) : ownersIn(source, state);
      var title = kind === 'mine' ? 'My companies' : (kind === 'covered' ? 'Covered companies' : (kind === 'uncovered' ? 'Uncovered companies' : 'Companies'));
      return { title: title, columns: ['Company', 'Owner'], rows: wanted.map(function (row) {
        return [row.company, row.ambassador || 'Uncovered'];
      }) };
    }
    if (kind === 'folders' || kind === 'credited' || kind === 'not-started' || kind === 'assigned' || kind === 'delivered') {
      var statusName = { 'not-started': 'Not started', assigned: 'Assigned', delivered: 'Delivered' }[kind];
      var deliveries = deliveriesIn(source, state).filter(function (row) {
        if (kind === 'credited') return row.status === 'Delivered' && row.completedBy;
        if (statusName) return row.status === statusName;
        return true;
      });
      return { title: statusName || (kind === 'credited' ? 'Completed by name' : 'Folder deliveries'), columns: ['Company', 'Ambassador', 'Assigned to', 'Status', 'Completed on', 'Completed by'], rows: deliveries.map(function (row) {
        return [row.company, row.ambassador || 'Uncovered', row.assignedTo || '', row.status, row.completedOn ? shortDate(row.completedOn) : '', row.completedBy || ''];
      }) };
    }
    return { title: 'Records', columns: [], rows: [] };
  }

  function roleOk(source, name, listName) {
    var list = (source.roles && source.roles[listName]) || [];
    if (!list.length) return false;
    return list.indexOf(name) !== -1;
  }

  function audit(source, actor, action, company, detail) {
    source.audit.push({ at: source.asOf, actor: actor, action: action, company: company, detail: detail || '' });
  }

  function claim(source, company, ambassador) {
    var existing = (source.owners || []).filter(function (row) { return row.company === company; })[0];
    if (existing) return { ok: false, error: 'That company already has an owner.' };
    source.owners.push({ company: company, ambassador: ambassador, claimedAt: source.asOf });
    audit(source, ambassador, 'claimCompany', company, ambassador);
    return { ok: true };
  }

  function withLock(lock, fn) {
    return lock.waitLock().then(function () {
      return Promise.resolve().then(fn).then(function (result) {
        lock.releaseLock();
        return result;
      }, function (err) {
        lock.releaseLock();
        throw err;
      });
    });
  }

  function makeLock() {
    var locked = false;
    var waiters = [];
    return {
      waitLock: function () {
        return new Promise(function (resolve) {
          if (!locked) { locked = true; resolve(); return; }
          waiters.push(resolve);
        });
      },
      releaseLock: function () {
        var next = waiters.shift();
        if (next) next();
        else locked = false;
      }
    };
  }

  function claimLocked(source, lock, company, ambassador) {
    return withLock(lock, function () {
      return claim(source, company, ambassador);
    });
  }

  function reassign(source, company, ambassador, actor) {
    if (!roleOk(source, actor, 'committeeLeads')) return { ok: false, error: 'Only a committee lead can reassign a company.' };
    var existing = (source.owners || []).filter(function (row) { return row.company === company; })[0];
    if (!existing) return { ok: false, error: 'That company is uncovered.' };
    var previous = existing.ambassador;
    existing.ambassador = ambassador;
    audit(source, actor, 'reassignCompany', company, previous + ' -> ' + ambassador);
    return { ok: true };
  }

  function recordDelivery(source, company, actor, completedOn) {
    var team = (source.roles && source.roles.folderTeam) || [];
    var allowed = team.length ? roleOk(source, actor, 'folderTeam') : roleOk(source, actor, 'committeeLeads');
    if (!allowed) return { ok: false, error: 'Only the committee lead can record a folder delivery until the folder team is named.' };
    var row = (source.deliveries || []).filter(function (item) { return item.company === company; })[0];
    if (!row) {
      row = { id: 'd' + ((source.deliveries || []).length + 1), company: company, status: 'Not started', assignedTo: '', completedOn: '', completedBy: '' };
      source.deliveries.push(row);
    }
    row.status = 'Delivered';
    row.completedOn = completedOn || source.asOf;
    row.completedBy = actor;
    if (!row.assignedTo) row.assignedTo = actor;
    audit(source, actor, 'recordFolderDelivery', company, row.completedOn);
    return { ok: true };
  }

  function sourceFromLive(payload, asOf) {
    function text(value) { return String(value == null ? '' : value); }
    function signup(row) {
      return {
        name: text(row.name),
        event: text(row.event || row.eventType),
        eventType: text(row.eventType || row.event),
        role: text(row.role || row.task),
        date: text(row.date).slice(0, 10),
        start: text(row.start || row.startTime),
        end: text(row.end || row.endTime),
        status: text(row.status)
      };
    }
    var roles = (payload && payload.roles) || {};
    return {
      example: false,
      asOf: coerceAsOf((payload && payload.asOf) || asOf),
      attendanceVerified: !!(payload && payload.attendanceVerified),
      roles: {
        committeeLeads: [].concat(roles.committeeLeads || []),
        folderTeam: [].concat(roles.folderTeam || [])
      },
      signups: ((payload && payload.signups) || []).map(signup).filter(function (row) { return row.name && row.date; }),
      companies: ((payload && payload.companies) || []).map(function (row) {
        return { company: text(row && row.company != null ? row.company : row) };
      }).filter(function (row) { return row.company; }),
      owners: ((payload && payload.owners) || []).map(function (row) {
        return { company: text(row.company), ambassador: text(row.ambassador), claimedAt: text(row.claimedAt) };
      }),
      deliveries: ((payload && payload.deliveries) || []).map(function (row) {
        return {
          company: text(row.company),
          status: text(row.status || 'Not started'),
          assignedTo: text(row.assignedTo),
          completedOn: text(row.completedOn).slice(0, 10),
          completedBy: text(row.completedBy)
        };
      }),
      audit: []
    };
  }

  function liveRequest(action, password, fields) {
    var body = { action: action, password: password };
    Object.keys(fields || {}).forEach(function (key) {
      if (key === 'email' || key === 'phone' || key === 'token') return;
      if (fields[key] != null && fields[key] !== '') body[key] = fields[key];
    });
    return body;
  }

  function apply(source, state, action) {
    var next = Object.assign({}, state);
    action = action || {};
    if (action.type === 'compareYear') {
      next.compareYear = action.on == null ? !next.compareYear : !!action.on;
      return { state: next, error: '' };
    }
    if (action.type === 'page') {
      next.page = action.page;
      next.openMenu = '';
      if (action.page === 'overview') { next.company = ''; next.folderStatus = ''; }
      if (action.page === 'companies') {
        next.eventType = '';
        next.role = '';
        if (next.folderStatus && next.folderStatus !== 'Uncovered') next.folderStatus = '';
      }
      if (action.page === 'folders') {
        next.eventType = '';
        next.role = '';
        if (next.folderStatus === 'Uncovered') next.folderStatus = '';
      }
    }
    if (action.type === 'menu') next.openMenu = next.openMenu === action.menu ? '' : action.menu;
    if (action.type === 'range') { next.rangeKind = action.rangeKind; next.openMenu = ''; }
    if (action.type === 'group') { next.group = action.group; next.period = ''; }
    if (action.type === 'period') next.period = action.assign ? (action.period || '') : (next.period === action.period ? '' : (action.period || ''));
    if (action.type === 'ambassador') next.ambassador = action.assign ? (action.ambassador || '') : (next.ambassador === action.ambassador ? '' : (action.ambassador || ''));
    if (action.type === 'eventType') next.eventType = action.assign ? (action.eventType || '') : (next.eventType === action.eventType ? '' : (action.eventType || ''));
    if (action.type === 'role') next.role = action.assign ? (action.role || '') : (next.role === action.role ? '' : (action.role || ''));
    if (action.type === 'company') next.company = action.assign ? (action.company || '') : (next.company === action.company ? '' : (action.company || ''));
    if (action.type === 'folderStatus') next.folderStatus = action.assign ? (action.folderStatus || '') : (next.folderStatus === action.folderStatus ? '' : (action.folderStatus || ''));
    if (action.type === 'actor') next.actor = action.actor || next.actor;
    if (action.type === 'clear') return { state: defaultState(), error: '' };
    var error = '';
    if (action.type === 'claim') {
      var claimed = claim(source, action.company, next.actor);
      if (!claimed.ok) error = claimed.error;
    }
    if (action.type === 'reassign') {
      var moved = reassign(source, action.company, action.ambassador, next.actor);
      if (!moved.ok) error = moved.error;
    }
    if (action.type === 'deliver') {
      var done = recordDelivery(source, action.company, next.actor, action.completedOn);
      if (!done.ok) error = done.error;
    }
    return { state: next, error: error };
  }

  root.ABAAmbassador = {
    AMBASSADOR_ROLE_LISTS: AMBASSADOR_ROLE_LISTS,
    exampleSource: exampleSource,
    defaultState: defaultState,
    metrics: metrics,
    lists: lists,
    signupsIn: signupsIn,
    upcomingIn: upcomingIn,
    shiftPeriods: shiftPeriods,
    eventStacks: eventStacks,
    priorActivity: priorActivity,
    shiftIsoYear: shiftIsoYear,
    formatUpcoming: formatUpcoming,
    upcomingFields: upcomingFields,
    eventGroups: eventGroups,
    ownerOf: ownerOf,
    shortDate: shortDate,
    labelForPeriod: labelForPeriod,
    sourceFromLive: sourceFromLive,
    liveRequest: liveRequest,
    ownersIn: ownersIn,
    companiesFor: companiesFor,
    isLead: isLead,
    deliveriesIn: deliveriesIn,
    apply: apply,
    claim: claim,
    claimLocked: claimLocked,
    makeLock: makeLock,
    reassign: reassign,
    recordDelivery: recordDelivery,
    eventKey: eventKey,
    rangeFor: rangeFor
  };
})(typeof window !== 'undefined' ? window : globalThis);
