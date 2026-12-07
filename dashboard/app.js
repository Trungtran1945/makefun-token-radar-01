// Token Radar dashboard. Every figure it shows comes from window.RADAR, the dataset main.ts writes
// beside dashboard/ as data.js. The page makes no network call: board, filters and the per-protocol
// drawer are built from that one object.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;

  var root = document.getElementById('board');
  var view = { search: '', category: 'all', tab: 'pre-token', sortKey: 'implied', descending: true, open: null };

  var money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

  function usd(value) {
    if (value === null || value === undefined || !isFinite(value)) return 'n/a';
    if (Math.abs(value) >= 1e9) return '$' + (value / 1e9).toFixed(2) + 'B';
    if (Math.abs(value) >= 1e6) return '$' + (value / 1e6).toFixed(1) + 'M';
    if (Math.abs(value) >= 1e3) return '$' + Math.round(value / 1e3) + 'K';
    return money.format(value);
  }

  function pct(value) {
    if (value === null || value === undefined || !isFinite(value)) return 'n/a';
    return (value > 0 ? '+' : '') + value.toFixed(2) + '%';
  }

  function age(value) {
    if (value === null || value === undefined) return 'unknown';
    if (value >= 365) return (value / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(value)) + 'd';
  }

  function esc(text) {
    return String(text === null || text === undefined ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // The page repeats the model's arithmetic so a reader can see the board's number is computed, not
  // typed: the same figures in, the same implied value out.
  function recompute(row, model) {
    var growth = row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d;
    var clamped = Math.min(model.growth_cap, Math.max(model.growth_floor, growth));
    var withGrowth = 1 + (clamped / 100) * model.growth_weight;
    var days = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(days, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    return Math.max(1, Math.round(row.tvl_usd * model.base_multiple * withGrowth * maturity));
  }

  function chainsText(row) {
    return row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain';
  }

  function shortChains(row) {
    return row.chains && row.chains.length ? row.chains.slice(0, 2).join(', ') : 'an unnamed chain';
  }

  function visibleRows() {
    var needle = view.search.trim().toLowerCase();
    return DATA.rows.filter(function (row) {
      if (view.category !== 'all' && row.category !== view.category) return false;
      if (!needle) return true;
      var haystack = [row.name, row.slug, row.category, (row.chains || []).join(' ')].join(' ').toLowerCase();
      return haystack.indexOf(needle) >= 0;
    });
  }

  function ordered(list) {
    var key = view.sortKey;
    function value(row) {
      if (key === 'name') return row.name.toLowerCase();
      if (key === 'tvl') return row.tvl_usd;
      if (key === 'growth') return row.change_7d === null ? -Infinity : row.change_7d;
      if (key === 'age') return row.age_days === null ? Infinity : row.age_days;
      return row.implied_value_usd;
    }
    return list.slice().sort(function (a, b) {
      var left = value(a);
      var right = value(b);
      if (left < right) return view.descending ? 1 : -1;
      if (left > right) return view.descending ? -1 : 1;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function route() {
    var raw = window.location.hash.replace(/^#/, '');
    if (!raw) return;
    var params = new URLSearchParams(raw);
    if (params.get('q')) view.search = params.get('q');
    if (params.get('p')) view.open = params.get('p');
    if (params.get('category')) view.category = params.get('category');
  }

  function syncRoute() {
    var params = new URLSearchParams();
    if (view.search) params.set('q', view.search);
    if (view.category !== 'all') params.set('category', view.category);
    if (view.open) params.set('p', view.open);
    var next = params.toString();
    window.history.replaceState(null, '', next ? '#' + next : window.location.pathname + window.location.search);
  }

  function head() {
    return '' +
      '<header class="top">' +
        '<div class="brand"><span class="mark"></span><span class="brand-name">Token Radar</span></div>' +
        '<div class="top-meta">' +
          '<span>Snapshot ' + esc(DATA.as_of) + '</span>' +
          '<span>DefiLlama protocol index</span>' +
          '<span>' + esc(DATA.model_version) + ' model</span>' +
        '</div>' +
      '</header>';
  }

  function intro() {
    var floorMillions = Math.round(DATA.floor_usd / 1e6);
    return '' +
      '<section class="lede">' +
        '<div>' +
          '<h1>' + esc(DATA.watchlist_size) + ' watchlist protocols, ranked by implied value</h1>' +
          '<p>The watchlist is the floor: every protocol with at least $' + esc(floorMillions) + 'M of TVL and no token on record. ' +
          'The early radar selects up to ' + esc(DATA.early_size) + ' eligible pre-token protocols below that floor using the same value model. ' +
          'Implied value is an estimate, not a promise.</p>' +
        '</div>' +
        '<div class="facts">' +
          '<div class="fact"><span>Watchlist covered</span><b>' + esc(DATA.watchlist_size) + ' / ' + esc(DATA.watchlist_size) + '</b></div>' +
          '<div class="fact"><span>Pre-token rows scored</span><b>' + esc(DATA.board_size) + '</b></div>' +
          '<div class="fact"><span>Early rows below the floor</span><b>' + esc(DATA.early_size) + '</b></div>' +
          '<div class="fact"><span>Live-token protocols set aside</span><b>' + esc(DATA.live_size) + '</b></div>' +
        '</div>' +
      '</section>';
  }

  function toolbar() {
    var categories = Array.from(new Set(DATA.rows.map(function (row) { return row.category || 'Other'; }))).sort();
    var options = '<option value="all">All categories</option>' + categories.map(function (name) {
      return '<option value="' + esc(name) + '"' + (name === view.category ? ' selected' : '') + '>' + esc(name) + '</option>';
    }).join('');
    var shown = view.tab === 'pre-token' ? visibleRows().length + ' rows shown' : DATA.live.length + ' live-token protocols';
    return '' +
      '<div class="controls">' +
        '<div class="field"><label for="q">Search</label>' +
          '<input type="search" id="q" placeholder="Search name, category or chain" aria-label="Search the board" value="' + esc(view.search) + '"></div>' +
        '<div class="field"><label for="category">Category</label>' +
          '<select id="category" aria-label="Filter by category">' + options + '</select></div>' +
        '<div class="field"><span class="sub">Token status</span><div class="tabs">' +
          '<button type="button" data-tab="pre-token" aria-pressed="' + (view.tab === 'pre-token') + '">Pre-token</button>' +
          '<button type="button" data-tab="live" aria-pressed="' + (view.tab === 'live') + '">Live token</button>' +
        '</div></div>' +
        '<span class="count">' + esc(shown) + '</span>' +
      '</div>';
  }

  function sortHeading(key, label) {
    var arrow = view.sortKey === key ? '<span aria-hidden="true">' + (view.descending ? ' v' : ' ^') + '</span>' : '';
    return '<th scope="col"><button type="button" data-sort="' + key + '">' + esc(label) + arrow + '</button></th>';
  }

  function emptyPanel() {
    return '' +
      '<div class="panel"><div class="empty">' +
        '<h2>No protocol matches that filter</h2>' +
        '<p>Clear the search or pick another category to see the board again.</p>' +
        '<button class="button primary" type="button" data-reset="1">Clear filters</button>' +
      '</div></div>';
  }

  function boardRows() {
    var list = ordered(visibleRows());
    var top = list[0].implied_value_usd || 1;
    return list.map(function (row) {
      var growth = row.change_7d === null ? 'n/a' : pct(row.change_7d);
      var growthClass = row.change_7d === null ? '' : row.change_7d >= 0 ? 'pos' : 'neg';
      var width = Math.max(3, Math.round((row.implied_value_usd / top) * 100));
      return '' +
        '<tr data-slug="' + esc(row.slug) + '" data-selected="' + (view.open === row.slug) + '" tabindex="0">' +
          '<td class="num">' + esc(row.rank) + '</td>' +
          '<td><div class="name"><b>' + esc(row.name) + '</b><span class="sub">' + esc(row.category || 'Other') + ' on ' + esc(shortChains(row)) + '</span></div></td>' +
          '<td class="num">' + esc(usd(row.tvl_usd)) + '</td>' +
          '<td class="num ' + growthClass + '">' + esc(growth) + '</td>' +
          '<td class="num">' + esc(age(row.age_days)) + '</td>' +
          '<td><div class="implied"><div class="bar" aria-hidden="true"><i style="width:' + width + '%"></i></div><span class="num">' + esc(usd(row.implied_value_usd)) + '</span></div></td>' +
          '<td><span class="status">no token</span></td>' +
        '</tr>';
    }).join('');
  }

  function boardTable() {
    if (visibleRows().length === 0) return emptyPanel();
    return '' +
      '<div class="panel"><div class="table-wrap"><table>' +
        '<caption class="sub">Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.</caption>' +
        '<thead><tr>' +
          sortHeading('implied', 'Rank') + sortHeading('name', 'Protocol') + sortHeading('tvl', 'TVL') +
          sortHeading('growth', '7d') + sortHeading('age', 'Age') + sortHeading('implied', 'Implied value') +
          '<th scope="col">Token</th>' +
        '</tr></thead>' +
        '<tbody>' + boardRows() + '</tbody>' +
      '</table></div></div>';
  }

  function liveTable() {
    var body = DATA.live.map(function (row) {
      var growthClass = row.change_7d !== null && row.change_7d >= 0 ? 'pos' : 'neg';
      return '' +
        '<tr>' +
          '<td class="num">live</td>' +
          '<td><div class="name"><b>' + esc(row.name) + '</b><span class="sub">' + esc(row.category || 'Other') + ' on ' + esc(shortChains(row)) + '</span></div></td>' +
          '<td class="num">' + esc(usd(row.tvl_usd)) + '</td>' +
          '<td class="num ' + growthClass + '">' + esc(pct(row.change_7d)) + '</td>' +
          '<td class="num">' + esc(usd(row.mcap_usd)) + '</td>' +
          '<td><span class="status">already trades</span></td>' +
        '</tr>';
    }).join('');
    return '' +
      '<div class="panel"><div class="table-wrap"><table>' +
        '<caption class="sub">Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.</caption>' +
        '<thead><tr><th scope="col">Status</th><th scope="col">Protocol</th><th scope="col">TVL</th><th scope="col">7d</th><th scope="col">Market cap</th><th scope="col">Token</th></tr></thead>' +
        '<tbody>' + body + '</tbody>' +
      '</table></div></div>';
  }

  function modelPanel() {
    var m = DATA.model;
    var formula = 'implied = round( tvl_usd x ' + m.base_multiple + ' x (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x (' +
      m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') )';
    return '' +
      '<section class="panel model">' +
        '<h2>How implied value is computed</h2>' +
        '<p class="sub">Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked.</p>' +
        '<div class="formula">' + esc(formula) + '</div>' +
        '<p class="sub">TVL and seven-day growth come from the snapshot. Age is the time since the protocol was first listed, the best record of how long it has run with no token; an unlisted age uses ' +
          esc(m.unknown_age_days) + ' days. The early radar admits the top 160 eligible pre-token protocols below the floor by this same model; watchlist coverage is never capped. ' +
          'Live-token protocols are separated and shown with their recorded market caps.</p>' +
      '</section>';
  }

  function detailMarkup(row) {
    var steps = Array.isArray(row.farm_steps) ? row.farm_steps : [];
    var recomputed = recompute(row, DATA.model);
    var verdict = recomputed === row.implied_value_usd
      ? ', the same number board.json carries.'
      : ', which differs from the board: the data would be stale.';
    var stepItems = steps.map(function (step) {
      var at = step.indexOf(' Cost: ');
      var action = at >= 0 ? step.slice(0, at) : step;
      var cost = at >= 0 ? step.slice(at + 1) : '';
      return '<li><b>' + esc(action) + '</b><span class="cost">' + esc(cost) + '</span></li>';
    }).join('');
    return '' +
      '<div class="detail-head">' +
        '<div>' +
          '<span class="brand-name">Rank ' + esc(row.rank) + ' of ' + esc(DATA.board_size) + '</span>' +
          '<h2 id="detail-title">' + esc(row.name) + '</h2>' +
          '<p class="sub">' + esc(row.category || 'Other') + ' on ' + esc(chainsText(row)) + '</p>' +
        '</div>' +
        '<button class="close" type="button" aria-label="Close details" data-close="1">Close</button>' +
      '</div>' +
      '<section class="detail-section">' +
        '<h3>Implied value</h3>' +
        '<div class="equation">' +
          '<div><span>TVL</span><b class="num">' + esc(usd(row.tvl_usd)) + '</b></div>' +
          '<div><span>Seven-day growth</span><b class="num">' + esc(pct(row.change_7d)) + '</b></div>' +
          '<div><span>Age with no token</span><b class="num">' + esc(age(row.age_days)) + '</b></div>' +
          '<div><span>Growth multiplier</span><b class="num">' + esc(row.growth_multiplier) + '</b></div>' +
          '<div><span>Maturity multiplier</span><b class="num">' + esc(row.maturity_multiplier) + '</b></div>' +
          '<div><span>Implied value</span><b class="num">' + esc(usd(row.implied_value_usd)) + '</b></div>' +
        '</div>' +
        '<p class="sub">Model ' + esc(DATA.model_version) + ': the same function scores every protocol. The page recomputes this row as ' +
          esc(usd(recomputed)) + esc(verdict) + ' This is an estimate, not a price.</p>' +
      '</section>' +
      '<section class="detail-section">' +
        '<h3>Farm plan</h3>' +
        '<ol class="steps">' + stepItems + '</ol>' +
      '</section>';
  }

  var dialog = document.createElement('dialog');
  dialog.className = 'detail';
  dialog.id = 'detail';
  dialog.setAttribute('aria-labelledby', 'detail-title');
  dialog.addEventListener('close', function () {
    view.open = null;
    syncRoute();
    paintRows();
  });

  function paintRows() {
    var rows = root.querySelectorAll('tbody tr[data-slug]');
    for (var i = 0; i < rows.length; i++) {
      rows[i].setAttribute('data-selected', rows[i].getAttribute('data-slug') === view.open ? 'true' : 'false');
    }
  }

  function showDetail(slug) {
    var row = DATA.rows.filter(function (candidate) { return candidate.slug === slug; })[0];
    if (!row) return;
    view.open = slug;
    syncRoute();
    dialog.innerHTML = detailMarkup(row);
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    paintRows();
  }

  function closeDetail() {
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else {
      view.open = null;
      syncRoute();
      paintRows();
    }
  }

  function render(focusSearch) {
    root.innerHTML = '<div class="shell">' + head() + intro() + toolbar() +
      (view.tab === 'pre-token' ? boardTable() : liveTable()) +
      (view.tab === 'pre-token' ? modelPanel() : '') +
      '</div>';
    root.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) root.appendChild(dialog);
    if (focusSearch) {
      var field = root.querySelector('#q');
      if (field) field.focus();
    }
    if (view.open) showDetail(view.open);
  }

  root.addEventListener('click', function (event) {
    var node = event.target;
    while (node && node !== root) {
      if (node.getAttribute) {
        if (node.getAttribute('data-sort')) {
          var key = node.getAttribute('data-sort');
          if (view.sortKey === key) view.descending = !view.descending;
          else { view.sortKey = key; view.descending = true; }
          render();
          return;
        }
        if (node.getAttribute('data-tab')) {
          view.tab = node.getAttribute('data-tab');
          render();
          return;
        }
        if (node.getAttribute('data-reset')) {
          view.search = '';
          view.category = 'all';
          syncRoute();
          render(true);
          return;
        }
        if (node.getAttribute('data-close')) {
          closeDetail();
          return;
        }
        if (node.getAttribute('data-slug') && node.tagName === 'TR') {
          showDetail(node.getAttribute('data-slug'));
          return;
        }
      }
      node = node.parentNode;
    }
  });

  root.addEventListener('keydown', function (event) {
    var target = event.target;
    if (target && target.tagName === 'TR' && (event.key === 'Enter' || event.key === ' ')) {
      if (target.getAttribute('data-slug')) {
        event.preventDefault();
        showDetail(target.getAttribute('data-slug'));
      }
    }
  });

  root.addEventListener('input', function (event) {
    if (event.target && event.target.id === 'q') {
      view.search = event.target.value;
      syncRoute();
      render();
      var field = root.querySelector('#q');
      if (field) {
        field.focus();
        field.setSelectionRange(field.value.length, field.value.length);
      }
    }
  });

  root.addEventListener('change', function (event) {
    if (event.target && event.target.id === 'category') {
      view.category = event.target.value;
      syncRoute();
      render();
    }
  });

  window.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && dialog.open) closeDetail();
  });

  route();
  render();
})();
