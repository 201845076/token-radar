// Token Radar dashboard: renders window.RADAR (written by main.ts as data.js).
// No network, no fetch: everything on this page comes from that one script.
(function () {
  'use strict';
  var D = window.RADAR;
  if (!D) { document.body.textContent = 'Token Radar: no data loaded.'; return; }

  var $ = function (id) { return document.getElementById(id); };
  var rowsEl = $('rows'), countEl = $('count'), detailEl = $('detail');

  function money(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function pct(v) {
    if (v === null || v === undefined) return '—';
    var s = (v > 0 ? '+' : '') + v.toFixed(1) + '%';
    return '<span class="' + (v > 0 ? 'up' : v < 0 ? 'down' : '') + '">' + s + '</span>';
  }
  function age(v) {
    if (v === null || v === undefined) return '—';
    if (v < 365) return v + 'd';
    return (v / 365).toFixed(1) + 'y';
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ---- header stats
  $('stats').innerHTML =
    stat('Watchlist', D.watchlist_size) +
    stat('Board rows', D.board_size) +
    stat('Beyond the watchlist', D.early_size) +
    stat('Above the floor, not listed', D.above_floor_not_watchlist) +
    stat('Total implied value', money(D.total_implied_usd)) +
    stat('Global multiple', D.global_multiple.toFixed(3) + '×');
  function stat(label, value) {
    return '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>';
  }
  $('src').textContent = 'Source: ' + D.source + ' · Snapshot as of ' + D.as_of +
    ' · Watchlist floor $' + D.floor_usd.toLocaleString('en-US') + ' TVL.';
  $('asof').textContent = D.as_of;

  // ---- filter controls
  var cats = {}, chains = {};
  D.rows.forEach(function (r) {
    cats[r.category || 'Uncategorised'] = 1;
    r.chains.forEach(function (c) { chains[c] = 1; });
  });
  fillSelect($('cat'), Object.keys(cats).sort());
  fillSelect($('chain'), Object.keys(chains).sort());
  function fillSelect(sel, values) {
    values.forEach(function (v) {
      var o = document.createElement('option');
      o.value = v; o.textContent = v; sel.appendChild(o);
    });
  }

  var state = { q: '', cat: '', chain: '', wl: false, sort: 'rank', detail: null };

  function filtered() {
    var q = state.q.toLowerCase();
    var list = D.rows.filter(function (r) {
      if (state.wl && !r.on_watchlist) return false;
      if (state.cat && (r.category || 'Uncategorised') !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (q && (r.name + ' ' + r.slug).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    list.sort(function (a, b) {
      if (key === 'tvl') return b.tvl_usd - a.tvl_usd;
      if (key === 'growth') return (b.change_7d || 0) - (a.change_7d || 0);
      if (key === 'age') return (b.age_days || 0) - (a.age_days || 0);
      return a.rank - b.rank;
    });
    return list;
  }

  function renderBoard() {
    var list = filtered();
    countEl.textContent = list.length + ' of ' + D.rows.length + ' rows';
    rowsEl.innerHTML = list.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '"' + (state.detail === r.slug ? ' class="sel"' : '') + '>' +
        '<td>' + r.rank + '</td>' +
        '<td><b>' + esc(r.name) + '</b> <span class="sub inline">' + esc(r.slug) + '</span>' +
        (r.on_watchlist ? '<span class="badge">WATCHLIST</span>' : '') + '</td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td>' + esc(r.chains.slice(0, 1).join(', ')) + (r.chains.length > 1 ? ' +' + (r.chains.length - 1) : '') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + age(r.age_days) + '</td>' +
        '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td></tr>';
    }).join('');
  }

  function showDetail(slug) {
    var r = null;
    for (var i = 0; i < D.rows.length; i++) if (D.rows[i].slug === slug) r = D.rows[i];
    if (!r) { detailEl.hidden = true; state.detail = null; return; }
    state.detail = slug;
    var base = r.tvl_usd * r.category_multiple;
    var multNote;
    if (r.multiple_source === 'category') {
      multNote = 'The multiple is the median market-cap-per-dollar-of-TVL among the ' +
        r.multiple_n + ' launched tokens in the ' + esc(r.category || 'Uncategorised') + ' category.';
    } else if (!r.multiple_n) {
      multNote = 'The multiple is the global median across all launched tokens: no ' +
        esc(r.category || 'Uncategorised') + ' token has launched in the snapshot, so the category sets no multiple of its own.';
    } else {
      multNote = 'The multiple is the global median across all launched tokens: only ' +
        r.multiple_n + ' launched ' + esc(r.category || 'Uncategorised') + ' token' +
        (r.multiple_n === 1 ? '' : 's') + ' in the snapshot' +
        (r.multiple_category_median !== null && r.multiple_category_median !== undefined ? ' (median ' + r.multiple_category_median.toFixed(3) + '×)' : '') +
        ', too few for the category to set its own multiple.';
    }
    var plan = (r.farm_plan && r.farm_plan.length ? r.farm_plan :
      r.farm_steps.map(function (s) { return { text: s, cost: '', time: '' }; }));
    detailEl.innerHTML =
      '<h2>' + esc(r.name) + ' <span class="steps-meta">rank #' + r.rank + ' · ' + esc(r.slug) + '</span></h2>' +
      '<p>' + esc(r.category || 'Uncategorised') + ' · ' + esc(r.chains.join(', ')) +
      (r.on_watchlist ? ' · on the watchlist' : ' · below the watchlist') +
      ' · listed ' + (r.listed_at || 'unknown') + '</p>' +
      '<dl class="grid">' +
      grid('TVL', money(r.tvl_usd)) +
      grid('7-day change', (r.change_7d === null ? '—' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%')) +
      grid('Age', age(r.age_days)) +
      grid('Category multiple', r.category_multiple.toFixed(3) + '×') +
      grid('Growth mult.', r.growth_multiplier.toFixed(2) + '×') +
      grid('Maturity mult.', r.maturity_multiplier.toFixed(2) + '×') +
      grid('Implied value', money(r.implied_value_usd)) +
      '</dl>' +
      '<p class="steps-meta">Model: ' + money(r.tvl_usd) + ' TVL × ' + r.category_multiple.toFixed(3) +
      ' category multiple = ' + money(base) + ' base; × ' + r.growth_multiplier.toFixed(2) +
      ' growth × ' + r.maturity_multiplier.toFixed(2) + ' maturity = ' + money(r.implied_value_usd) +
      '. ' + multNote + '</p>' +
      '<h3>Farm plan</h3><ol class="plan">' +
      plan.map(function (s) {
        return '<li><span class="step-text">' + esc(s.text) + '</span>' +
          (s.cost ? '<span class="chip">Cost: ' + esc(s.cost) + '</span>' : '') +
          (s.time ? '<span class="chip">Time: ' + esc(s.time) + '</span>' : '') + '</li>';
      }).join('') +
      '</ol>';
    detailEl.hidden = false;
    renderBoard();
  }
  function grid(label, value) {
    return '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>';
  }

  // ---- live view
  $('live-rows').innerHTML = D.live.map(function (p, i) {
    return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(p.name) + '</b><span class="sub">' + esc(p.slug) + '</span></td>' +
      '<td>' + esc(p.category || '—') + '</td>' +
      '<td class="num">' + money(p.tvl_usd) + '</td>' +
      '<td class="num"><b>' + money(p.mcap_usd || 0) + '</b></td>' +
      '<td class="num">' + pct(p.change_7d) + '</td></tr>';
  }).join('');

  // ---- set aside view
  $('reasons').innerHTML = D.set_aside.map(function (x) {
    return '<div><dt>' + esc(x.reason) + '</dt><dd>' + x.count + '</dd></div>';
  }).join('');
  var asideNote = document.createElement('p');
  asideNote.textContent = D.set_aside_total + ' protocols in the snapshot record no token but are set aside for the reasons above.';
  $('reasons').after(asideNote);

  // ---- model view
  $('comp-rows').innerHTML = D.comparables.map(function (c) {
    return '<tr><td>' + esc(c.category) + '</td><td class="num">' + c.n + '</td>' +
      '<td class="num">' + c.median.toFixed(3) + '×</td><td class="num">' + c.used.toFixed(3) + '×</td></tr>';
  }).join('');

  // ---- tabs
  var tabs = document.querySelectorAll('#tabs button');
  function showTab(name) {
    tabs.forEach(function (b) { b.classList.toggle('on', b.dataset.tab === name); });
    document.querySelectorAll('.view').forEach(function (v) { v.classList.toggle('on', v.id === 'view-' + name); });
  }
  tabs.forEach(function (b) {
    b.addEventListener('click', function () { showTab(b.dataset.tab); writeHash(); });
  });

  // ---- events
  $('q').addEventListener('input', function () { state.q = this.value; renderBoard(); writeHash(); });
  $('cat').addEventListener('change', function () { state.cat = this.value; renderBoard(); writeHash(); });
  $('chain').addEventListener('change', function () { state.chain = this.value; renderBoard(); writeHash(); });
  $('wl').addEventListener('change', function () { state.wl = this.checked; renderBoard(); writeHash(); });
  $('sort').addEventListener('change', function () { state.sort = this.value; renderBoard(); writeHash(); });
  rowsEl.addEventListener('click', function (e) {
    var tr = e.target.closest('tr');
    if (tr) { showDetail(tr.dataset.slug); writeHash(); }
  });
  document.querySelectorAll('#board th').forEach(function (th) {
    th.addEventListener('click', function () {
      var map = { rank: 'rank', tvl: 'tvl', growth: 'growth', age: 'age' };
      if (map[th.dataset.k]) { state.sort = map[th.dataset.k]; $('sort').value = state.sort; renderBoard(); }
    });
  });

  // ---- hash: #detail=<slug>, #cat=<category>, #watchlist=1, #tab=<name>
  function writeHash() {
    var parts = [];
    if (state.detail) parts.push('detail=' + encodeURIComponent(state.detail));
    if (state.cat) parts.push('cat=' + encodeURIComponent(state.cat));
    if (state.wl) parts.push('watchlist=1');
    var tab = document.querySelector('#tabs button.on');
    if (tab && tab.dataset.tab !== 'board') parts.push('tab=' + tab.dataset.tab);
    history.replaceState(null, '', parts.length ? '#' + parts.join('&') : '#');
  }
  function readHash() {
    var h = location.hash.replace(/^#/, '');
    if (!h) return;
    h.split('&').forEach(function (pair) {
      var kv = pair.split('=');
      var k = decodeURIComponent(kv[0] || ''), v = decodeURIComponent(kv[1] || '');
      if (k === 'detail') state.detail = v;
      if (k === 'cat') { state.cat = v; $('cat').value = v; }
      if (k === 'watchlist' && v === '1') { state.wl = true; $('wl').checked = true; }
      if (k === 'tab') showTab(v);
      if (k === 'q') { state.q = v; $('q').value = v; }
    });
  }

  readHash();
  renderBoard();
  if (state.detail) showDetail(state.detail);
})();
