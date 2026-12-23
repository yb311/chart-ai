/*
 * Venn / Euler renderer (Chart.js + chartjs-chart-venn). The AI sends a JSON spec:
 * {
 *   "title": "...", "mode"?: "venn" | "euler",
 *   // either the members of each set ...
 *   "sets": [{ "label": "Soccer", "values": ["alex", "casey"] }, ...]
 *   // ... or sizes: "size" counts every item in the set(s), including items also in other sets
 *   "sets": [{ "label": "Soccer", "size": 40 }, ...],
 *   "intersections": [{ "sets": ["Soccer", "Tennis"], "size": 12 }, ...]
 * }
 * Inclusive sizes are converted to exclusive region sizes (inclusion–exclusion), which
 * is what the chart needs, so the AI never has to do that arithmetic.
 */
(function () {
  'use strict';

  var chart = null;
  var spec = null;
  var wrap = null;
  var canvas = null;
  var MAX_SETS = 5;

  function parseSpec(code) {
    var s;
    try {
      s = JSON.parse(code);
    } catch (e) {
      throw new Error('Venn spec is not valid JSON: ' + e.message);
    }
    if (!s || !Array.isArray(s.sets) || s.sets.length < 1) throw new Error('Venn spec needs a non-empty "sets" array.');
    if (s.sets.length > MAX_SETS) throw new Error('Venn diagrams support at most ' + MAX_SETS + ' sets (got ' + s.sets.length + ').');
    s.sets.forEach(function (set, i) {
      if (!set || set.label == null) throw new Error('Set ' + (i + 1) + ' is missing "label".');
      set.label = String(set.label);
    });
    s.mode = String(s.mode || 'venn').toLowerCase() === 'euler' ? 'euler' : 'venn';
    return s;
  }

  /** Every non-empty combination of set labels, smallest first. */
  function combinations(labels) {
    var out = [];
    var n = labels.length;
    for (var mask = 1; mask < (1 << n); mask++) {
      var combo = [];
      for (var i = 0; i < n; i++) if (mask & (1 << i)) combo.push(labels[i]);
      out.push(combo);
    }
    return out.sort(function (a, b) { return a.length - b.length; });
  }

  function keyOf(sets) { return sets.slice().sort().join('\u0000'); }

  /** Build chartjs-chart-venn data from the spec. */
  function buildData(s) {
    var labels = s.sets.map(function (x) { return x.label; });
    var hasMembers = s.sets.every(function (x) { return Array.isArray(x.values); });
    if (hasMembers) {
      return ChartVenn.extractSets(s.sets.map(function (x) { return { label: x.label, values: x.values.map(String) }; }), { label: s.title || 'Sets' });
    }

    // Inclusive sizes: |A|, |A∩B|, ... (missing intersections count as 0).
    var inclusive = {};
    s.sets.forEach(function (x, i) {
      var n = Number(x.size);
      if (!isFinite(n)) throw new Error('Set "' + x.label + '" needs "size" (a number) or "values" (its members).');
      inclusive[keyOf([x.label])] = n;
    });
    (Array.isArray(s.intersections) ? s.intersections : []).forEach(function (it, i) {
      if (!it || !Array.isArray(it.sets) || it.sets.length < 2) throw new Error('Intersection ' + (i + 1) + ' needs "sets" with at least two set labels.');
      it.sets.forEach(function (l) {
        if (labels.indexOf(String(l)) === -1) throw new Error('Intersection ' + (i + 1) + ' refers to unknown set "' + l + '".');
      });
      var n = Number(it.size);
      if (!isFinite(n)) throw new Error('Intersection ' + (i + 1) + ' needs a numeric "size".');
      inclusive[keyOf(it.sets.map(String))] = n;
    });

    var combos = combinations(labels);
    // Exclusive size of region S = Σ over supersets T of S of (-1)^(|T|-|S|) · inclusive(T)
    var data = combos.map(function (combo) {
      var total = 0;
      combos.forEach(function (t) {
        if (t.length < combo.length) return;
        for (var i = 0; i < combo.length; i++) if (t.indexOf(combo[i]) === -1) return;
        var v = inclusive[keyOf(t)] || 0;
        total += ((t.length - combo.length) % 2 === 0 ? 1 : -1) * v;
      });
      return { sets: combo, value: Math.max(0, Math.round(total * 1000) / 1000) };
    });
    return {
      labels: combos.map(function (c) { return c.join(' ∩ '); }),
      datasets: [{ label: s.title || 'Sets', data: data }]
    };
  }

  function regionColors(data, ctx) {
    var setLabels = [];
    data.datasets[0].data.forEach(function (d) {
      d.sets.forEach(function (l) { if (setLabels.indexOf(l) === -1) setLabels.push(l); });
    });
    function setColor(l) { return ctx.colors[setLabels.indexOf(l) % ctx.colors.length]; }
    var bg = [];
    var border = [];
    data.datasets[0].data.forEach(function (d) {
      var c = setColor(d.sets[0]);
      for (var i = 1; i < d.sets.length; i++) c = ctx.mix(c, setColor(d.sets[i]), 1 / (i + 1));
      var alpha = d.sets.length === 1 ? 0.55 : 0.7;
      bg.push(ctx.mix(c, ctx.background, 1 - alpha));
      border.push(c);
    });
    return { bg: bg, border: border };
  }

  function draw(ctx) {
    if (chart) chart.destroy();
    var data = buildData(spec);
    var colors = regionColors(data, ctx);
    data.datasets[0].backgroundColor = colors.bg;
    data.datasets[0].borderColor = colors.border;
    data.datasets[0].borderWidth = 1.5;
    var font = { family: ctx.fontFamily, size: 13 };
    chart = new Chart(canvas, {
      type: spec.mode,
      data: data,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        layout: { padding: 16 },
        plugins: {
          legend: { display: false },
          title: { display: !!spec.title, text: spec.title || '', color: ctx.textColor, font: { family: ctx.fontFamily, size: 16, weight: '700' }, padding: { bottom: 12 } },
          tooltip: {
            backgroundColor: ctx.isDark ? ctx.mix(ctx.background, '#ffffff', 0.08) : '#ffffff',
            titleColor: ctx.textColor,
            bodyColor: ctx.textColor,
            borderColor: ctx.borderColor,
            borderWidth: 1,
            titleFont: font,
            bodyFont: font,
            callbacks: {
              label: function (item) {
                var d = item.raw || {};
                var only = d.sets && d.sets.length === 1 ? ' (only)' : '';
                return ' ' + (d.sets ? d.sets.join(' ∩ ') : item.label) + only + ': ' + d.value;
              }
            }
          }
        },
        scales: {
          x: { ticks: { color: ctx.textColor, font: { family: ctx.fontFamily, size: 13, weight: '600' } } },
          y: { ticks: { color: ctx.textColor, font: { family: ctx.fontFamily, size: 14, weight: '700' } } }
        }
      }
    });
  }

  ChartAI.register('venn', {
    render: function (code, ctx) {
      spec = parseSpec(code);
      wrap = document.createElement('div');
      wrap.className = 'chartai-venn';
      canvas = document.createElement('canvas');
      wrap.appendChild(canvas);
      ctx.root.appendChild(wrap);
      draw(ctx);
    },
    update: function (ctx) {
      if (spec) draw(ctx);
    },
    exportImage: function (bg) {
      if (!chart) return null;
      var src = chart.canvas;
      var c = document.createElement('canvas');
      c.width = src.width;
      c.height = src.height;
      var g = c.getContext('2d');
      g.fillStyle = bg;
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(src, 0, 0);
      return { dataUrl: c.toDataURL('image/png'), title: spec && spec.title };
    },
    resize: function () {
      if (chart) chart.resize();
    }
  });
})();
