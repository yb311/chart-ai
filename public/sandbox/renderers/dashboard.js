/*
 * KPI dashboard renderer. The AI sends a JSON spec; cards, number formatting,
 * sparklines and small charts (ECharts) are laid out here:
 * {
 *   "title": "...", "subtitle"?: "...", "locale"?: "en",
 *   "cards": [{ "label", "value", "format"?: "number"|"currency"|"percent"|"compact",
 *               "currency"?: "USD", "decimals"?, "prefix"?, "unit"?,
 *               "change"?: 12.5, "changeLabel"?: "vs last month", "invert"?: false,
 *               "trend"?: [..], "trendLabels"?: [..], "target"?, "description"? }],
 *   "charts"?: [{ "title", "type": "line"|"area"|"bar"|"pie"|"donut",
 *                 "labels": [..], "series": [{ "name", "data": [..] }], "span"?: 1|2 }]
 * }
 */
(function () {
  'use strict';

  var spec = null;
  var wrap = null;
  var instances = [];
  var observer = null;

  var CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function toNumber(v) {
    if (typeof v === 'number') return v;
    if (v == null || v === '') return NaN;
    return Number(String(v).replace(/[,\s%$€£¥]/g, ''));
  }

  function parseSpec(code) {
    var s;
    try {
      s = JSON.parse(code);
    } catch (e) {
      throw new Error('Dashboard spec is not valid JSON: ' + e.message);
    }
    if (!s || typeof s !== 'object') throw new Error('Dashboard spec must be a JSON object.');
    s.cards = Array.isArray(s.cards) ? s.cards.filter(Boolean) : [];
    s.charts = Array.isArray(s.charts) ? s.charts.filter(Boolean) : [];
    if (!s.cards.length && !s.charts.length) throw new Error('Dashboard spec needs a non-empty "cards" (or "charts") array.');
    s.cards.forEach(function (c, i) {
      if (c.label == null) throw new Error('Card ' + (i + 1) + ' is missing "label".');
      if (c.value == null) throw new Error('Card ' + (i + 1) + ' ("' + c.label + '") is missing "value".');
    });
    s.charts.forEach(function (c, i) {
      if (!Array.isArray(c.series) || !c.series.length) throw new Error('Chart ' + (i + 1) + ' needs a non-empty "series" array.');
    });
    var sample = JSON.stringify([s.title, s.cards.slice(0, 4).map(function (c) { return c.label; })]);
    var loc = typeof s.locale === 'string' && s.locale ? s.locale : (CJK.test(sample) ? 'zh-CN' : 'en');
    try { new Intl.NumberFormat(loc); } catch (_) { loc = 'en'; }
    s.intl = loc;
    return s;
  }

  function formatValue(v, c) {
    var n = toNumber(v);
    if (isNaN(n)) return String(v);
    var fmt = String(c.format || 'auto').toLowerCase();
    var d = c.decimals;
    var opts = {};
    var big = Math.abs(n) >= 1e5;
    if (fmt === 'compact' || (fmt !== 'percent' && big && c.compact !== false)) {
      opts = { notation: 'compact', maximumFractionDigits: d != null ? d : 1 };
    } else {
      opts = { maximumFractionDigits: d != null ? d : (Math.abs(n) >= 100 ? 0 : 2) };
      if (d != null) opts.minimumFractionDigits = d;
    }
    if (fmt === 'currency') {
      var cur = String(c.currency || 'USD').toUpperCase();
      try {
        return new Intl.NumberFormat(spec.intl, Object.assign({ style: 'currency', currency: cur }, opts)).format(n);
      } catch (_) { /* fall through */ }
    }
    var s = new Intl.NumberFormat(spec.intl, opts).format(n);
    if (fmt === 'percent') s += '%';
    return (c.prefix || '') + s;
  }

  function changeColors(ctx) {
    return { up: ctx.isDark ? '#4ade80' : '#16a34a', down: ctx.isDark ? '#f87171' : '#dc2626' };
  }

  function track(chart, node) {
    instances.push(chart);
    if (observer) observer.observe(node);
  }

  function sparkline(node, card, color, ctx) {
    var data = card.trend.map(toNumber);
    var labels = Array.isArray(card.trendLabels) && card.trendLabels.length === data.length
      ? card.trendLabels.map(String)
      : data.map(function (_, i) { return String(i + 1); });
    var chart = echarts.init(node, null, { renderer: 'canvas' });
    chart.setOption({
      animation: false,
      grid: { left: 2, right: 2, top: 4, bottom: 2 },
      xAxis: { type: 'category', data: labels, show: false, boundaryGap: false },
      yAxis: { type: 'value', show: false, scale: true },
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: ctx.isDark ? ctx.mix(ctx.background, '#ffffff', 0.08) : '#ffffff',
        borderColor: ctx.borderColor,
        textStyle: { color: ctx.textColor, fontFamily: ctx.fontFamily, fontSize: 12 },
        axisPointer: { type: 'line', lineStyle: { color: ctx.axisColor } },
        valueFormatter: function (v) { return formatValue(v, card); }
      },
      series: [{
        type: 'line', data: data, smooth: true, symbol: 'none',
        lineStyle: { width: 2, color: color },
        areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: ctx.mix(color, ctx.background, 0.6) },
          { offset: 1, color: ctx.mix(color, ctx.background, 0.98) }
        ]) }
      }]
    });
    track(chart, node);
  }

  function smallChart(node, c, ctx) {
    var type = String(c.type || 'line').toLowerCase();
    var labels = Array.isArray(c.labels) ? c.labels.map(String) : [];
    var axisText = { color: ctx.mutedColor, fontFamily: ctx.fontFamily, fontSize: 11 };
    var base = {
      animation: false,
      color: ctx.colors,
      textStyle: { fontFamily: ctx.fontFamily, color: ctx.textColor },
      tooltip: {
        trigger: type === 'pie' || type === 'donut' ? 'item' : 'axis',
        confine: true,
        backgroundColor: ctx.isDark ? ctx.mix(ctx.background, '#ffffff', 0.08) : '#ffffff',
        borderColor: ctx.borderColor,
        textStyle: { color: ctx.textColor, fontFamily: ctx.fontFamily, fontSize: 12 }
      },
      legend: c.series.length > 1 || type === 'pie' || type === 'donut'
        ? { bottom: 0, textStyle: { color: ctx.mutedColor, fontSize: 11 }, itemWidth: 10, itemHeight: 10, type: 'scroll' }
        : { show: false }
    };
    var option;
    if (type === 'pie' || type === 'donut') {
      var s0 = c.series[0];
      var pieData = Array.isArray(s0.data) && s0.data.length && typeof s0.data[0] === 'object'
        ? s0.data
        : (s0.data || []).map(function (v, i) { return { name: labels[i] || String(i + 1), value: toNumber(v) }; });
      option = Object.assign(base, {
        series: [{
          type: 'pie', name: s0.name || c.title, data: pieData,
          radius: type === 'donut' ? ['45%', '70%'] : '68%', center: ['50%', '45%'],
          label: { color: ctx.textColor, fontSize: 11 }, labelLine: { lineStyle: { color: ctx.axisColor } },
          itemStyle: { borderColor: ctx.background, borderWidth: 2 }
        }]
      });
    } else {
      option = Object.assign(base, {
        grid: { left: 8, right: 12, top: 12, bottom: base.legend.show === false ? 8 : 30, containLabel: true },
        xAxis: { type: 'category', data: labels, boundaryGap: type === 'bar', axisLabel: axisText, axisLine: { lineStyle: { color: ctx.axisColor } }, axisTick: { show: false } },
        yAxis: { type: 'value', axisLabel: axisText, splitLine: { lineStyle: { color: ctx.gridColor } } },
        series: c.series.map(function (s) {
          return {
            type: type === 'bar' ? 'bar' : 'line',
            name: s.name, data: (s.data || []).map(toNumber), smooth: true, symbol: 'none',
            barMaxWidth: 28, itemStyle: { borderRadius: type === 'bar' ? [4, 4, 0, 0] : 0 },
            areaStyle: type === 'area' ? { opacity: 0.18 } : undefined
          };
        })
      });
    }
    var chart = echarts.init(node, null, { renderer: 'canvas' });
    chart.setOption(option);
    track(chart, node);
  }

  /** Even rows: 4 cards → 4 or 2×2, 5 → 3+2, 6 → 3×2 rather than leaving one card alone. */
  function balanceCards() {
    var grid = wrap && wrap.querySelector('.chartai-dash-cards');
    if (!grid) return;
    var n = grid.children.length;
    var width = grid.clientWidth || wrap.clientWidth;
    var minW = width < 600 ? 140 : 180;
    var max = Math.max(1, Math.min(n, Math.floor((width + 12) / (minW + 12))));
    var rows = Math.ceil(n / max);
    grid.style.setProperty('--dash-cols', String(Math.ceil(n / rows)));
  }

  function build(ctx) {
    instances.forEach(function (c) { c.dispose(); });
    instances = [];
    if (observer) observer.disconnect();
    observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(function () { balanceCards(); instances.forEach(function (c) { c.resize(); }); })
      : null;
    if (wrap) wrap.remove();

    var colors = changeColors(ctx);
    wrap = el('div', 'chartai-dash');
    if (spec.title) wrap.appendChild(el('div', 'chartai-dash-title', spec.title));
    if (spec.subtitle) wrap.appendChild(el('div', 'chartai-dash-subtitle', spec.subtitle));

    if (spec.cards.length) {
      var grid = el('div', 'chartai-dash-cards');
      spec.cards.forEach(function (c, i) {
        var color = ctx.colors[i % ctx.colors.length];
        var card = el('div', 'chartai-dash-card');
        if (c.description) card.title = String(c.description);
        card.appendChild(el('div', 'chartai-dash-label', String(c.label)));
        var valueRow = el('div', 'chartai-dash-value-row');
        valueRow.appendChild(el('span', 'chartai-dash-value', formatValue(c.value, c)));
        if (c.unit) valueRow.appendChild(el('span', 'chartai-dash-unit', String(c.unit)));
        card.appendChild(valueRow);

        var change = toNumber(c.change);
        if (!isNaN(change) || c.changeLabel) {
          var meta = el('div', 'chartai-dash-meta');
          if (!isNaN(change)) {
            var good = c.invert ? change < 0 : change > 0;
            var pill = el('span', 'chartai-dash-change', (change > 0 ? '▲ ' : change < 0 ? '▼ ' : '') +
              new Intl.NumberFormat(spec.intl, { maximumFractionDigits: 1 }).format(Math.abs(change)) + '%');
            var tone = change === 0 ? ctx.mutedColor : (good ? colors.up : colors.down);
            pill.style.color = tone;
            pill.style.background = ctx.mix(tone, ctx.background, ctx.isDark ? 0.82 : 0.9);
            meta.appendChild(pill);
          }
          if (c.changeLabel) meta.appendChild(el('span', 'chartai-dash-change-label', String(c.changeLabel)));
          card.appendChild(meta);
        }

        var target = toNumber(c.target);
        if (!isNaN(target) && target > 0) {
          var pct = Math.max(0, Math.min(100, (toNumber(c.value) / target) * 100));
          var bar = el('div', 'chartai-dash-progress');
          var fill = el('span');
          fill.style.width = pct + '%';
          fill.style.background = color;
          bar.appendChild(fill);
          bar.title = Math.round(pct) + '% of ' + formatValue(target, c);
          card.appendChild(bar);
          card.appendChild(el('div', 'chartai-dash-target', Math.round(pct) + '% · ' + formatValue(target, c)));
        }

        var spark = null;
        if (Array.isArray(c.trend) && c.trend.length > 1) {
          spark = el('div', 'chartai-dash-spark');
          card.appendChild(spark);
        }
        grid.appendChild(card);
        if (spark) card._spark = { node: spark, card: c, color: color };
      });
      wrap.appendChild(grid);
    }

    var chartNodes = [];
    if (spec.charts.length) {
      var chartsGrid = el('div', 'chartai-dash-charts');
      spec.charts.forEach(function (c) {
        var box = el('div', 'chartai-dash-chart' + (c.span === 2 ? ' chartai-dash-span2' : ''));
        if (c.title) box.appendChild(el('div', 'chartai-dash-chart-title', String(c.title)));
        var node = el('div', 'chartai-dash-chart-canvas');
        box.appendChild(node);
        chartsGrid.appendChild(box);
        chartNodes.push({ node: node, chart: c });
      });
      wrap.appendChild(chartsGrid);
    }
    ctx.root.appendChild(wrap);
    balanceCards();
    if (observer) observer.observe(wrap);

    // Charts are initialised after the nodes are in the document so they get a size.
    Array.prototype.forEach.call(wrap.querySelectorAll('.chartai-dash-card'), function (card) {
      if (card._spark) sparkline(card._spark.node, card._spark.card, card._spark.color, ctx);
    });
    chartNodes.forEach(function (n) { smallChart(n.node, n.chart, ctx); });
  }

  ChartAI.register('dashboard', {
    render: function (code, ctx) {
      spec = parseSpec(code);
      build(ctx);
    },
    update: function (ctx) {
      if (spec) build(ctx);
    },
    exportImage: function (bg) {
      if (!wrap) return null;
      return ChartAI.snapshotNode(wrap, bg).then(function (url) { return { dataUrl: url, title: spec && spec.title }; });
    },
    resize: function () {
      instances.forEach(function (c) { c.resize(); });
    }
  });
})();
