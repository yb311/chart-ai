/*
 * Data table renderer (Tabulator). The AI sends a JSON spec:
 * {
 *   "title": "...",
 *   "columns": [{ "title", "field", "type"?: "text"|"number"|"integer"|"percent"|"currency"|"change"|"progress"|"badge"|"boolean"|"date",
 *                 "decimals"?, "currency"?: "USD", "suffix"?, "max"?, "align"?, "width"? }],
 *   "data": [{ ... }],
 *   "groupBy"?: "field", "sort"?: [{ "field", "dir": "asc"|"desc" }], "totals"?: true
 * }
 */
(function () {
  'use strict';

  var table = null;
  var spec = null;
  var ctxRef = null;
  var wrap = null;
  var badgeColors = {};

  var NUMERIC = { number: 1, integer: 1, percent: 1, currency: 1, change: 1, progress: 1 };

  function toNumber(v) {
    if (typeof v === 'number') return v;
    if (v == null || v === '') return NaN;
    var n = Number(String(v).replace(/[,\s%$€£¥]/g, ''));
    return n;
  }

  function fmtNumber(v, col) {
    var n = toNumber(v);
    if (isNaN(n)) return v == null ? '' : String(v);
    var d = col.decimals != null ? col.decimals : (col.type === 'integer' ? 0 : (Math.abs(n) >= 1000 ? 0 : 2));
    var opts = { minimumFractionDigits: col.type === 'integer' ? 0 : Math.min(d, 2), maximumFractionDigits: d };
    // Very large values (e.g. GDP) read better as 30.3T / 1.2B
    if (Math.abs(n) >= 1e9 && col.compact !== false) {
      opts = { notation: 'compact', maximumFractionDigits: 1 };
    }
    if (col.type === 'currency') {
      var cur = String(col.currency || 'USD');
      if (/^[A-Z]{3}$/.test(cur)) {
        try {
          return new Intl.NumberFormat(undefined, Object.assign({ style: 'currency', currency: cur }, opts)).format(n);
        } catch (_) { /* fall through */ }
      }
      return cur + new Intl.NumberFormat(undefined, opts).format(n);
    }
    var s = new Intl.NumberFormat(undefined, opts).format(n);
    if (col.type === 'percent') s += '%';
    if (col.suffix) s += col.suffix;
    return s;
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function formatter(col) {
    var type = String(col.type || 'text').toLowerCase();
    return function (cell) {
      var v = cell.getValue();
      var ctx = ctxRef;
      if (type === 'change') {
        var n = toNumber(v);
        if (isNaN(n)) return v == null ? '' : String(v);
        var span = el('span', n > 0 ? 'chartai-pos' : n < 0 ? 'chartai-neg' : '', (n > 0 ? '▲ ' : n < 0 ? '▼ ' : '') + fmtNumber(Math.abs(n), col));
        return span;
      }
      if (type === 'progress') {
        var p = toNumber(v);
        var max = col.max || 100;
        var box = el('div');
        box.appendChild(el('div', null, isNaN(p) ? '' : fmtNumber(p, Object.assign({}, col, { type: col.suffix ? 'number' : 'percent' }))));
        var bar = el('div', 'chartai-bar');
        var fill = el('span');
        fill.style.width = Math.max(0, Math.min(100, (p / max) * 100)) + '%';
        fill.style.background = ctx.accent;
        bar.appendChild(fill);
        box.appendChild(bar);
        return box;
      }
      if (type === 'badge') {
        if (v == null || v === '') return '';
        var key = String(v);
        if (!(key in badgeColors)) badgeColors[key] = Object.keys(badgeColors).length;
        var c = ctx.colors[badgeColors[key] % ctx.colors.length];
        var b = el('span', 'chartai-badge', key);
        b.style.background = ctx.mix(c, ctx.background, ctx.isDark ? 0.7 : 0.85);
        b.style.color = ctx.isDark ? ctx.mix(c, '#ffffff', 0.35) : ctx.mix(c, '#000000', 0.35);
        return b;
      }
      if (type === 'boolean') {
        var yes = v === true || v === 1 || /^(true|yes|y|1|✓)$/i.test(String(v));
        var s = el('span', yes ? 'chartai-pos' : '', yes ? '✓' : '—');
        if (!yes) s.style.color = ctx.mutedColor;
        return s;
      }
      if (NUMERIC[type]) return fmtNumber(v, col);
      return v == null ? '' : String(v);
    };
  }

  function sorterFor(type) {
    if (NUMERIC[type]) {
      return function (a, b) {
        var x = toNumber(a), y = toNumber(b);
        if (isNaN(x)) x = -Infinity;
        if (isNaN(y)) y = -Infinity;
        return x - y;
      };
    }
    if (type === 'date') return function (a, b) { return (Date.parse(a) || 0) - (Date.parse(b) || 0); };
    return 'alphanum';
  }

  function buildColumns(s) {
    var cols = Array.isArray(s.columns) && s.columns.length ? s.columns : Object.keys(s.data[0] || {}).map(function (k) {
      return { title: k, field: k, type: typeof s.data[0][k] === 'number' ? 'number' : 'text' };
    });
    return cols.map(function (c, i) {
      var type = String(c.type || 'text').toLowerCase();
      var numeric = !!NUMERIC[type];
      var def = {
        title: c.title != null ? String(c.title) : String(c.field),
        field: String(c.field),
        formatter: formatter(c),
        sorter: sorterFor(type),
        hozAlign: c.align || (numeric && type !== 'progress' ? 'right' : 'left'),
        headerHozAlign: c.align || (numeric && type !== 'progress' ? 'right' : 'left'),
        minWidth: type === 'progress' ? 120 : 80,
        headerSortTristate: true
      };
      if (c.width) def.width = c.width;
      if (i === 0 && s.frozenFirstColumn !== false && cols.length > 4) def.frozen = true;
      if (s.totals && numeric && type !== 'progress' && type !== 'change') {
        def.bottomCalc = type === 'percent' ? 'avg' : 'sum';
        def.bottomCalcFormatter = function (cell) { return fmtNumber(cell.getValue(), c); };
      }
      return def;
    });
  }

  function parseSpec(code) {
    var s;
    try {
      s = JSON.parse(code);
    } catch (e) {
      throw new Error('Table spec is not valid JSON: ' + e.message);
    }
    if (Array.isArray(s)) s = { data: s };
    if (!s || !Array.isArray(s.data)) throw new Error('Table spec must contain a "data" array of row objects.');
    // Accept rows given as arrays when columns are provided
    if (s.data.length && Array.isArray(s.data[0]) && Array.isArray(s.columns)) {
      s.data = s.data.map(function (row) {
        var o = {};
        s.columns.forEach(function (c, i) { o[c.field] = row[i]; });
        return o;
      });
    }
    return s;
  }

  ChartAI.register('table', {
    render: function (code, ctx) {
      ctxRef = ctx;
      spec = parseSpec(code);
      badgeColors = {};
      wrap = el('div', 'chartai-table-wrap');
      var head = el('div', 'chartai-table-head');
      head.appendChild(el('div', 'chartai-table-title', spec.title || ''));
      var search = el('input', 'chartai-table-search');
      search.type = 'search';
      search.placeholder = 'Search…';
      head.appendChild(search);
      wrap.appendChild(head);
      var tableEl = el('div', 'chartai-table');
      wrap.appendChild(tableEl);
      ctx.root.appendChild(wrap);

      var many = spec.data.length > 100;
      return new Promise(function (resolve, reject) {
        try {
          table = new Tabulator(tableEl, {
            data: spec.data,
            columns: buildColumns(spec),
            layout: 'fitDataStretch',
            maxHeight: '100%',
            placeholder: 'No data',
            initialSort: Array.isArray(spec.sort) ? spec.sort.map(function (x) { return { column: x.field, dir: x.dir === 'desc' ? 'desc' : 'asc' }; }) : undefined,
            groupBy: spec.groupBy || false,
            pagination: many,
            paginationSize: 50,
            paginationCounter: many ? 'rows' : undefined,
            columnDefaults: { headerTooltip: true }
          });
          table.on('tableBuilt', function () { resolve(); });
        } catch (e) {
          reject(e);
        }
      }).then(function () {
        search.addEventListener('input', function () {
          var q = search.value.trim().toLowerCase();
          if (!q) { table.clearFilter(); return; }
          table.setFilter(function (row) {
            return Object.keys(row).some(function (k) { return String(row[k]).toLowerCase().indexOf(q) !== -1; });
          });
        });
      });
    },
    update: function (ctx) {
      ctxRef = ctx;
      if (table) table.redraw(true);
    },
    exportImage: function (bg) {
      if (!wrap) return null;
      var holder = wrap.querySelector('.tabulator-tableholder');
      var prev = holder ? holder.style.height : null;
      return ChartAI.snapshotNode(wrap, bg).then(function (url) {
        if (holder) holder.style.height = prev;
        return { dataUrl: url, title: spec && spec.title };
      });
    },
    reset: function () {
      if (!table) return;
      table.clearFilter();
      table.clearSort();
      var s = wrap.querySelector('.chartai-table-search');
      if (s) s.value = '';
    },
    resize: function () {
      if (table) table.redraw();
    }
  });
})();
