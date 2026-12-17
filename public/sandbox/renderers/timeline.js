/*
 * Timeline / Gantt renderer (vis-timeline). The AI sends a JSON spec — layout,
 * colours, date axis and interaction are handled here:
 * {
 *   "kind": "timeline" | "gantt",
 *   "title": "...",
 *   "groups": [{ "id", "label" }],                       // rows (gantt tasks / phases, or parallel tracks)
 *   "items": [{
 *     "label": "...", "start": "2007-01-09" | 2007, "end"?: "...",
 *     "group"?: "id", "category"?: "Phone" , "description"?: "...",
 *     "type"?: "event" | "range" | "milestone" | "period", "progress"?: 0-100
 *   }]
 * }
 */
(function () {
  'use strict';

  var timeline = null;
  var spec = null;
  var wrap = null;
  var styleEl = null;
  var detailEl = null;

  var CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

  /** Parse a date and remember how precise it was (year / month / day / time). */
  function parseDate(v, where) {
    if (v == null || v === '') return null;
    var d, precision = 'day';
    if (typeof v === 'number' && Math.abs(v) < 100000) {
      d = new Date(2000, 0, 1);
      d.setFullYear(v);
      precision = 'year';
    } else {
      var s = String(v).trim();
      var m;
      if ((m = /^(-?\d{1,6})$/.exec(s))) {
        d = new Date(2000, 0, 1); d.setFullYear(+m[1]); precision = 'year';
      } else if ((m = /^(-?\d{1,6})[-/.](\d{1,2})$/.exec(s))) {
        d = new Date(2000, +m[2] - 1, 1); d.setFullYear(+m[1]); precision = 'month';
      } else if ((m = /^(-?\d{1,6})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s))) {
        d = new Date(2000, +m[2] - 1, +m[3]); d.setFullYear(+m[1]); precision = 'day';
      } else {
        d = new Date(s);
        precision = /\d{1,2}:\d{2}/.test(s) ? 'time' : 'day';
      }
    }
    if (!d || isNaN(d.getTime())) {
      throw new Error('Invalid date "' + v + '" in ' + where + '. Use ISO dates like "2024-03-15", "2024-03" or a year number.');
    }
    return { date: d, precision: precision };
  }

  function formatDate(p, cjk, intl) {
    if (!p) return '';
    var d = p.date, y = d.getFullYear(), mo = d.getMonth() + 1, day = d.getDate();
    var yStr = y < 0 ? (cjk ? '公元前' + (-y) : (-y) + ' BC') : String(y);
    if (p.precision === 'year') return cjk && y >= 0 ? yStr + '年' : yStr;
    if (p.precision === 'month') return cjk ? yStr + '年' + mo + '月' : d.toLocaleDateString(intl, { year: 'numeric', month: 'short' });
    if (cjk) {
      var s = yStr + '年' + mo + '月' + day + '日';
      if (p.precision === 'time') s += ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      return s;
    }
    return p.precision === 'time'
      ? d.toLocaleString(intl, { dateStyle: 'medium', timeStyle: 'short' })
      : d.toLocaleDateString(intl, { dateStyle: 'medium' });
  }

  /**
   * Pick the language for dates from the chart itself, never from the browser:
   * vis-timeline only bundles a few moment locales and silently falls back to the
   * last one loaded (Ukrainian) when the browser language is not among them.
   * Sets s.cjk (numeric 年/月 formats), s.momentLocale (axis) and s.intl (tooltips).
   */
  function resolveLocale(s) {
    var sample = JSON.stringify([s.title, s.groups.slice(0, 5), s.items.slice(0, 8)]);
    var requested = typeof s.locale === 'string' ? s.locale.trim().toLowerCase().replace('_', '-') : '';
    var base = requested.split('-')[0];
    var available = (window.vis && vis.moment && vis.moment.locales) ? vis.moment.locales() : ['en'];

    if (base === 'zh' || base === 'ja' || base === 'ko' || (!requested && CJK.test(sample))) {
      var kana = /[\u3040-\u30ff]/.test(sample);
      var lang = base || (kana ? 'ja' : /[\uac00-\ud7af]/.test(sample) ? 'ko' : 'zh');
      if (lang === 'ko') {
        // 年/月 formats are Chinese/Japanese; Korean keeps an English axis with Korean tooltips.
        s.cjk = false; s.momentLocale = 'en'; s.intl = 'ko';
        return;
      }
      s.cjk = true;
      // CJK axis formats are fully numeric, so the moment locale only affects week numbers.
      s.momentLocale = lang === 'ja' && available.indexOf('ja') >= 0 ? 'ja' : 'en';
      s.intl = lang === 'zh' ? 'zh-CN' : lang;
      return;
    }
    s.cjk = false;
    if (requested && available.indexOf(requested) >= 0) s.momentLocale = requested;
    else if (base && available.indexOf(base) >= 0) s.momentLocale = base;
    else s.momentLocale = 'en';
    s.intl = s.momentLocale === 'en' ? (requested && /^en(-|$)/.test(requested) ? requested : 'en') : s.momentLocale;
  }

  function parseSpec(code) {
    var s;
    try {
      s = JSON.parse(code);
    } catch (e) {
      throw new Error('Timeline spec is not valid JSON: ' + e.message);
    }
    if (!s || !Array.isArray(s.items) || s.items.length === 0) throw new Error('Timeline spec must contain a non-empty "items" array.');
    s.kind = String(s.kind || 'timeline').toLowerCase() === 'gantt' ? 'gantt' : 'timeline';
    s.groups = Array.isArray(s.groups) ? s.groups.filter(Boolean) : [];
    resolveLocale(s);
    return s;
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /** Build vis DataSets from the spec. Colours are assigned by category, else by group. */
  function buildData(s) {
    var groupIds = {};
    var groups = s.groups.map(function (g, i) {
      var id = String(g.id != null ? g.id : g.label);
      groupIds[id] = i;
      return { id: id, content: String(g.label != null ? g.label : id), order: i };
    });
    // Gantt without groups: one row per task.
    var rowPerItem = s.kind === 'gantt' && groups.length === 0;

    var catIndex = {};
    var nextCat = 0;
    function colorIndex(key) {
      if (!(key in catIndex)) catIndex[key] = nextCat++;
      return catIndex[key];
    }

    var items = s.items.map(function (it, i) {
      if (!it) throw new Error('Item ' + (i + 1) + ' is empty.');
      var label = String(it.label != null ? it.label : (it.content != null ? it.content : it.title || ''));
      var where = 'item ' + (i + 1) + (label ? ' ("' + label + '")' : '');
      var start = parseDate(it.start != null ? it.start : it.date, where);
      if (!start) throw new Error('Missing "start" date in ' + where + '.');
      var end = parseDate(it.end, where);
      if (end && end.date < start.date) { var t = start; start = end; end = t; }
      // A year-precision end date means "through the end of that year".
      if (end && end.precision === 'year' && start.precision === 'year' && +end.date === +start.date) end = null;

      var kind = String(it.type || '').toLowerCase();
      var visType;
      if (kind === 'period' || kind === 'background' || kind === 'era') visType = 'background';
      else if (kind === 'milestone') visType = 'point';
      else if (end) visType = 'range';
      else visType = s.kind === 'gantt' ? 'point' : 'box';
      if (visType === 'range' && !end) visType = s.kind === 'gantt' ? 'point' : 'box';

      var group = it.group != null ? String(it.group) : null;
      if (rowPerItem && visType !== 'background') {
        group = 'row' + i;
        groups.push({ id: group, content: label, order: i });
        groupIds[group] = groups.length - 1;
      } else if (group != null && !(group in groupIds)) {
        groupIds[group] = groups.length;
        groups.push({ id: group, content: group, order: groups.length });
      }

      var colorKey = it.category != null ? 'c:' + it.category
        : (s.kind === 'gantt' && group != null && !rowPerItem) ? 'g:' + group
        : s.kind === 'gantt' ? 'i:' + i
        : 'default';
      var ci = colorIndex(colorKey);
      var classes = ['c' + ci];
      if (kind === 'milestone' || (s.kind === 'gantt' && visType === 'point')) classes.push('chartai-milestone');

      var dateText = formatDate(start, s.cjk, s.intl) + (end ? ' – ' + formatDate(end, s.cjk, s.intl) : '');
      var progress = it.progress != null && !isNaN(+it.progress) ? Math.max(0, Math.min(100, +it.progress)) : null;

      var item = {
        id: i,
        type: visType,
        start: start.date,
        className: classes.join(' '),
        _label: label,
        _date: dateText,
        _desc: it.description != null ? String(it.description) : '',
        _progress: progress,
        _category: it.category != null ? String(it.category) : ''
      };
      if (end) item.end = end.date;
      // Progress is drawn as a gradient on the bar itself (see applyColors).
      if (progress != null && visType === 'range') item.style = '--p:' + progress + '%';
      if (group != null && groups.length) item.group = group;
      if (visType !== 'background') item.title = tooltipHtml(item);
      else item.content = label;
      return item;
    });

    // If some items have a group and others don't, put the stragglers in a shared row.
    if (groups.length) {
      var orphan = items.some(function (it) { return it.group == null && it.type !== 'background'; });
      if (orphan) {
        groups.push({ id: '__other', content: s.cjk ? '其他' : 'Other', order: groups.length });
        items.forEach(function (it) { if (it.group == null && it.type !== 'background') it.group = '__other'; });
      }
    }

    return { items: items, groups: groups, categoryCount: nextCat, categories: catIndex };
  }

  function escapeHtml(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function tooltipHtml(item) {
    var h = '<b>' + escapeHtml(item._label) + '</b><div class="chartai-tl-tipdate">' + escapeHtml(item._date) + '</div>';
    if (item._progress != null) h += '<div>' + Math.round(item._progress) + '%</div>';
    if (item._desc) h += '<div class="chartai-tl-tipdesc">' + escapeHtml(item._desc) + '</div>';
    return h;
  }

  /** Item content: label (+ date for timeline events, + progress fill for gantt bars). */
  function template(item) {
    if (!item) return '';
    // Cluster bubbles (vis-generated) carry their own content: the item count.
    if (item._label === undefined) {
      var n = item.uiItems ? item.uiItems.length : (item.items ? item.items.length : null);
      return n != null ? String(n) : (item.content || '');
    }
    if (item.type === 'background') return escapeHtml(item.content || '');
    var box = el('div', 'chartai-tl-content');
    var label = el('div', 'chartai-tl-label', item._label);
    box.appendChild(label);
    if (spec.kind === 'timeline' && item.type === 'box') box.appendChild(el('div', 'chartai-tl-date', item._date));
    if (item._progress != null && item.type === 'range') label.textContent = item._label + '  ' + Math.round(item._progress) + '%';
    return box;
  }

  function applyColors(ctx, count) {
    if (!styleEl) {
      styleEl = document.createElement('style');
      document.head.appendChild(styleEl);
    }
    var css = '';
    var n = Math.max(count, 1);
    for (var i = 0; i < n; i++) {
      var c = ctx.colors[i % ctx.colors.length];
      var tint = ctx.mix(c, ctx.background, ctx.isDark ? 0.78 : 0.86);
      css +=
        '.vis-item.vis-box.c' + i + '{background:' + tint + ';border-color:' + c + ';}' +
        '.vis-item.vis-line.c' + i + '{border-color:' + c + ';}' +
        '.vis-item.vis-dot.c' + i + '{border-color:' + c + ';background:' + c + ';}' +
        '.vis-item.vis-point.c' + i + ' .vis-dot{border-color:' + c + ';background:' + c + ';}' +
        '.vis-item.vis-range.c' + i + '{border-color:' + c + ';background:linear-gradient(90deg,' +
          ctx.mix(c, ctx.background, ctx.isDark ? 0.45 : 0.55) + ' var(--p,0%),' + tint + ' var(--p,0%));}' +
        '.vis-item.vis-background.c' + i + '{background:' + ctx.mix(c, ctx.background, ctx.isDark ? 0.86 : 0.92) + ';}';
    }
    styleEl.textContent = css;
  }

  function axisFormat(cjk) {
    if (!cjk) return undefined;
    // Every scale is numeric so no locale-specific month/day names can leak in.
    return {
      minorLabels: {
        millisecond: 'SSS', second: 's秒', minute: 'HH:mm', hour: 'HH:mm',
        weekday: 'D日', day: 'D日', week: 'D日', month: 'M月', year: 'YYYY年'
      },
      majorLabels: {
        millisecond: 'HH:mm:ss', second: 'M月D日 HH:mm', minute: 'YYYY年M月D日', hour: 'YYYY年M月D日',
        weekday: 'YYYY年M月', day: 'YYYY年M月', week: 'YYYY年M月', month: 'YYYY年', year: ''
      }
    };
  }


  /** Fit all items, with some breathing room so edge labels are not clipped. */
  function fitWithPadding() {
    if (!timeline) return;
    timeline.fit({ animation: false });
    var w = timeline.getWindow();
    var span = w.end - w.start;
    var pad = span * (window.innerWidth < 640 ? 0.06 : 0.04);
    // Point items (milestones) put their label to the right of the dot: leave more room there.
    var hasPoints = spec.items.some(function (it) { return String(it.type || '').toLowerCase() === 'milestone'; }) ||
      (spec.kind === 'gantt' && spec.items.some(function (it) { return it.end == null; }));
    timeline.setWindow(new Date(+w.start - pad), new Date(+w.end + pad * (hasPoints ? 4 : 2)), { animation: false });
  }

  function showDetail(item) {
    if (!detailEl) return;
    if (!item) { detailEl.style.display = 'none'; return; }
    detailEl.innerHTML = '';
    detailEl.appendChild(el('div', 'chartai-tl-detail-title', item._label));
    var meta = item._date + (item._category ? ' · ' + item._category : '') + (item._progress != null ? ' · ' + Math.round(item._progress) + '%' : '');
    detailEl.appendChild(el('div', 'chartai-tl-detail-meta', meta));
    if (item._desc) detailEl.appendChild(el('div', 'chartai-tl-detail-desc', item._desc));
    detailEl.style.display = 'block';
  }

  ChartAI.register('timeline', {
    render: function (code, ctx) {
      spec = parseSpec(code);
      var data = buildData(spec);
      applyColors(ctx, data.categoryCount);

      wrap = el('div', 'chartai-tl-wrap chartai-tl-' + spec.kind);
      if (spec.title) wrap.appendChild(el('div', 'chartai-tl-title', spec.title));

      // Legend for categories (only when there is more than one).
      var cats = Object.keys(data.categories).filter(function (k) { return k.indexOf('c:') === 0; });
      if (cats.length > 1) {
        var legend = el('div', 'chartai-tl-legend');
        cats.forEach(function (k) {
          var it = el('span', 'chartai-tl-legend-item');
          var sw = el('i');
          sw.style.background = ctx.colors[data.categories[k] % ctx.colors.length];
          it.appendChild(sw);
          it.appendChild(document.createTextNode(k.slice(2)));
          legend.appendChild(it);
        });
        wrap.appendChild(legend);
      }

      var host = el('div', 'chartai-tl-host');
      wrap.appendChild(host);
      detailEl = el('div', 'chartai-tl-detail');
      wrap.appendChild(detailEl);
      ctx.root.appendChild(wrap);

      var items = new vis.DataSet(data.items);
      var options = {
        // Gantt charts shrink to their rows; timelines use the full height for stacking cards.
        height: spec.kind === 'gantt' ? undefined : '100%',
        maxHeight: spec.kind === 'gantt' ? host.clientHeight || undefined : undefined,
        stack: true,
        orientation: { axis: spec.kind === 'gantt' ? 'top' : 'bottom', item: spec.kind === 'gantt' ? 'top' : 'bottom' },
        margin: { item: { horizontal: 6, vertical: spec.kind === 'gantt' ? 6 : 12 }, axis: 10 },
        showCurrentTime: false,
        selectable: true,
        zoomable: true,
        moveable: true,
        verticalScroll: true,
        zoomMin: 1000 * 60 * 60,
        groupOrder: 'order',
        template: template,
        tooltip: { followMouse: true, overflowMethod: 'cap', delay: 150 },
        locale: spec.momentLocale,
        format: axisFormat(spec.cjk),
        // Crowded timelines on small screens: merge nearby events into a counted bubble
        // that expands as you zoom in, instead of stacking cards out of view.
        cluster: spec.kind === 'timeline' && host.clientHeight < 420 && data.items.length > 6
          ? { maxItems: 1, titleTemplate: spec.cjk ? '{count} 个事件，放大查看' : '{count} events – zoom in', showStipes: true, fitOnDoubleClick: true }
          : false,
        xss: { disabled: false, filterOptions: { whiteList: { b: [], div: ['class'] } } }
      };
      if (data.groups.length) {
        timeline = new vis.Timeline(host, items, new vis.DataSet(data.groups), options);
      } else {
        timeline = new vis.Timeline(host, items, options);
      }
      timeline.on('select', function (props) {
        var id = props.items && props.items[0];
        var item = id != null ? items.get(id) : null;
        if (id != null && !item && props.event) {
          // Tapped a cluster bubble: zoom in around it so its events spread out.
          var at = timeline.getEventProperties(props.event).time;
          var w = timeline.getWindow();
          var half = (w.end - w.start) / 6;
          if (at) timeline.setWindow(new Date(+at - half), new Date(+at + half));
          timeline.setSelection([]);
          return;
        }
        showDetail(item);
      });
      return new Promise(function (resolve) { setTimeout(function () { fitWithPadding(); resolve(); }, 50); });
    },
    update: function (ctx) {
      if (!spec) return;
      applyColors(ctx, buildData(spec).categoryCount);
      var legendSwatches = wrap && wrap.querySelectorAll('.chartai-tl-legend-item i');
      if (legendSwatches) {
        Array.prototype.forEach.call(legendSwatches, function (sw, i) { sw.style.background = ctx.colors[i % ctx.colors.length]; });
      }
      if (timeline) timeline.redraw();
    },
    exportImage: function (bg) {
      if (!wrap) return null;
      return ChartAI.snapshotNode(wrap, bg).then(function (url) { return { dataUrl: url, title: spec && spec.title }; });
    },
    reset: function () {
      if (!timeline) return;
      timeline.setSelection([]);
      showDetail(null);
      fitWithPadding();
    },
    resize: function () {
      if (timeline) timeline.redraw();
    }
  });
})();
