/* Ambassador activity. Example data is only for preview mode. Live data comes from a password-checked POST. */
(function () {
  'use strict';
  var model = window.ABAAmbassador;
  var viewApi = window.ABAAmbassadorView;
  var SESSION_KEY = 'aba-board-portal-password';
  var LOGIN = '../index.html?next=ambassadors';
  var source = null;
  var state = null;
  var message = '';
  var openDrill = '';
  var session = { backendUrl: '', password: '' };
  var loadError = '';
  var COMPARE_KEY = 'aba-compare-year';

  document.addEventListener('DOMContentLoaded', boot);

  function boot() {
    var password = readPassword();
    if (!password) {
      window.location.replace(LOGIN);
      return;
    }
    sha256(password).then(function (digest) {
      return fetch('../portal.json', { cache: 'no-store' }).then(function (response) {
        if (!response.ok) throw new Error('portal');
        return response.json().then(function (config) {
          return String(config.passwordSha256 || '').toLowerCase() === digest;
        });
      });
    }).then(function (ok) {
      if (!ok) {
        window.location.replace(LOGIN);
        return;
      }
      var config = window.ABA_CONFIG || {};
      session.password = password;
      session.backendUrl = String(config.backendUrl || '').trim();
      if (previewMode()) {
        source = model.exampleSource();
        state = model.defaultState();
        state.compareYear = storedCompare();
        paint();
        return;
      }
      return post('ambassadorActivity').then(applyLoad);
    }).catch(function () {
      loadError = 'The ambassador service did not respond.';
      paintError();
    });
  }

  function previewMode() {
    var params = new URLSearchParams(window.location.search);
    if (params.get('example') === '1') return true;
    return !session.backendUrl;
  }

  function applyLoad(body) {
    if (!body || body.ok !== true || !body.signups) {
      loadError = missingAction(body);
      paintError();
      return;
    }
    source = model.sourceFromLive(body, todayInDetroit());
    state = model.defaultState();
    var leads = (source.roles && source.roles.committeeLeads) || [];
    if (leads.length) state.actor = leads[0];
    else if (source.signups[0]) state.actor = source.signups[0].name;
    state.compareYear = storedCompare();
    loadError = '';
    paint();
  }

  function missingAction(body) {
    var error = body && body.error ? String(body.error) : '';
    if (!body || error === 'Invalid request.' || error === 'Could not lock the record. Try again.') {
      return 'This deployment does not include ambassador activity yet. The page needs a published Apps Script version that accepts ambassadorActivity.';
    }
    return error || 'Ambassador activity could not be loaded.';
  }

  function paint() {
    if (!source || !state) return;
    var root = document.getElementById('amb');
    var numbers = model.metrics(source, state);
    var pack = openDrill ? model.lists(source, state, openDrill) : null;
    if (pack) pack.example = source.example === true;
    var gate = document.getElementById('gate-status');
    if (gate) gate.hidden = true;
    root.innerHTML = viewApi.render(source, state, numbers, message) + viewApi.drill(pack);
    writeStoredCompare(!!state.compareYear);
  }

  function paintError() {
    var root = document.getElementById('amb');
    var gate = document.getElementById('gate-status');
    if (gate) gate.hidden = true;
    root.innerHTML = '<header class="docbar"><div class="brand-wrap"><a class="brand" href="../">Board &amp; Committee Portal</a></div></header>' +
      '<div class="shell"><p class="no-matches" role="alert">' + escapeText(loadError) + '</p></div>';
  }

  function escapeText(value) {
    return String(value || '').replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function setFilter(action) {
    var result = model.apply(source, state, action);
    state = result.state;
    message = result.error || '';
    paint();
  }

  function writeAction(kind, fields) {
    if (!source || source.example || !session.backendUrl) {
      if (kind === 'claimCompany') setFilter({ type: 'claim', company: fields.company });
      else if (kind === 'reassignCompany') setFilter({ type: 'reassign', company: fields.company, ambassador: fields.ambassador });
      else if (kind === 'recordFolderDelivery') setFilter({ type: 'deliver', company: fields.company });
      return;
    }
    post(kind, fields).then(function (body) {
      if (!body || body.ok !== true) {
        message = missingAction(body);
        paint();
        return;
      }
      return post('ambassadorActivity').then(function (loaded) {
        if (!loaded || loaded.ok !== true) {
          message = missingAction(loaded);
          paint();
          return;
        }
        var actor = state.actor;
        var page = state.page;
        source = model.sourceFromLive(loaded, source.asOf);
        state.actor = actor;
        state.page = page;
        message = '';
        paint();
      });
    }).catch(function () {
      message = 'The ambassador service did not respond.';
      paint();
    });
  }

  function post(action, fields) {
    var body = model.liveRequest(action, session.password, Object.assign({ actor: state && state.actor || '' }, fields || {}));
    return fetch(session.backendUrl, {
      method: 'POST',
      redirect: 'follow',
      cache: 'no-store',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    }).then(function (response) {
      return response.text();
    }).then(function (text) {
      return JSON.parse(text);
    });
  }

  document.addEventListener('click', function (event) {
    if (!source) return;
    var target = event.target.closest('[data-compare-year], [data-amb-page], [data-clear], [data-drill], [data-drill-close], [data-claim], [data-deliver], [data-ambassador-bar], [data-company-bar], [data-folder-bar], [data-event-bar], [data-event-type], [data-role-bar], [data-period], [data-group], [data-menu-toggle], [data-reassign-name]');
    if (!target) return;
    if (target.hasAttribute('data-compare-year')) { setFilter({ type: 'compareYear' }); return; }
    if (target.hasAttribute('data-drill-close')) { openDrill = ''; paint(); return; }
    if (target.hasAttribute('data-drill')) { openDrill = target.getAttribute('data-drill'); paint(); return; }
    if (target.hasAttribute('data-menu-toggle')) {
      setFilter({ type: 'menu', menu: target.getAttribute('data-menu-toggle') });
      return;
    }
    if (target.hasAttribute('data-group')) {
      setFilter({ type: 'group', group: target.getAttribute('data-group') });
      return;
    }
    if (target.hasAttribute('data-event-type')) {
      setFilter({ type: 'eventType', eventType: target.getAttribute('data-event-type') });
      return;
    }
    if (target.hasAttribute('data-role-bar')) {
      setFilter({ type: 'role', role: target.getAttribute('data-role-bar') });
      return;
    }
    if (target.hasAttribute('data-period')) {
      setFilter({ type: 'period', period: target.getAttribute('data-period') });
      return;
    }
    if (target.hasAttribute('data-reassign-name')) {
      writeAction('reassignCompany', { company: target.getAttribute('data-reassign-company'), ambassador: target.getAttribute('data-reassign-name') });
      return;
    }
    if (target.hasAttribute('data-amb-page')) {
      setFilter({ type: 'page', page: target.getAttribute('data-amb-page') });
      return;
    }
    if (target.hasAttribute('data-clear')) {
      var key = target.getAttribute('data-clear');
      if (key === 'all') {
        var actor = state.actor;
        var compareYear = state.compareYear;
        state = model.defaultState();
        state.actor = actor;
        state.compareYear = compareYear;
        message = '';
        paint();
        return;
      }
      if (key === 'range') { setFilter({ type: 'range', rangeKind: 'fy' }); return; }
      if (key === 'period') { setFilter({ type: 'period', period: '', assign: true }); return; }
      var blank = { type: key, assign: true };
      setFilter(blank);
      return;
    }
    if (target.hasAttribute('data-ambassador-bar')) {
      setFilter({ type: 'ambassador', ambassador: target.getAttribute('data-ambassador-bar') });
      return;
    }
    if (target.hasAttribute('data-event-bar')) {
      setFilter({ type: 'eventType', eventType: target.getAttribute('data-event-bar') });
      return;
    }
    if (target.hasAttribute('data-company-bar')) {
      setFilter({ type: 'company', company: target.getAttribute('data-company-bar') });
      return;
    }
    if (target.hasAttribute('data-folder-bar')) {
      setFilter({ type: 'folderStatus', folderStatus: target.getAttribute('data-folder-bar') });
      return;
    }
    if (target.hasAttribute('data-claim')) {
      writeAction('claimCompany', { company: target.getAttribute('data-claim'), ambassador: state.actor });
      return;
    }
    if (target.hasAttribute('data-deliver')) writeAction('recordFolderDelivery', { company: target.getAttribute('data-deliver'), completedOn: source.asOf });
  });

  document.addEventListener('change', function (event) {
    if (!source) return;
    var node = event.target;
    var action = null;
    if (node.hasAttribute('data-range')) action = { type: 'range', rangeKind: node.getAttribute('data-range') };
    if (node.hasAttribute('data-ambassador-select')) action = { type: 'ambassador', ambassador: node.value, assign: true };
    if (node.hasAttribute('data-ambassador-option')) action = { type: 'ambassador', ambassador: node.checked ? node.getAttribute('data-ambassador-option') : '', assign: true };
    if (node.hasAttribute('data-event-option')) action = { type: 'eventType', eventType: node.checked ? node.getAttribute('data-event-option') : '', assign: true };
    if (node.hasAttribute('data-role-option')) action = { type: 'role', role: node.checked ? node.getAttribute('data-role-option') : '', assign: true };
    if (node.hasAttribute('data-company-option')) action = { type: 'company', company: node.checked ? node.getAttribute('data-company-option') : '', assign: true };
    if (node.hasAttribute('data-folder-option')) action = { type: 'folderStatus', folderStatus: node.checked ? node.getAttribute('data-folder-option') : '', assign: true };
    if (node.hasAttribute('data-actor')) action = { type: 'actor', actor: node.getAttribute('data-actor') };
    if (!action) return;
    setFilter(action);
  });

  function readPassword() {
    try { return sessionStorage.getItem(SESSION_KEY) || ''; } catch (err) { return ''; }
  }

  function storedCompare() {
    var hash = String(window.location.hash || '');
    if (hash.indexOf('compare=1') !== -1) return true;
    if (hash.indexOf('compare=0') !== -1) return false;
    try { return localStorage.getItem(COMPARE_KEY) === '1'; } catch (err) { return false; }
  }

  function writeStoredCompare(on) {
    try { localStorage.setItem(COMPARE_KEY, on ? '1' : '0'); } catch (err) {}
    var next = on ? '#compare=1' : '#compare=0';
    try {
      if (String(window.location.hash || '') !== next) history.replaceState(null, '', next);
    } catch (err) {}
  }

  function sha256(text) {
    var data = new TextEncoder().encode(String(text));
    return crypto.subtle.digest('SHA-256', data).then(function (buffer) {
      return Array.from(new Uint8Array(buffer)).map(function (byte) {
        return byte.toString(16).padStart(2, '0');
      }).join('');
    });
  }

  function todayInDetroit() {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Detroit',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  }
})();
