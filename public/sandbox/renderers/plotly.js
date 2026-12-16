/* Plotly renderer: runs AI-written JavaScript that declares `data` and `layout` (and optionally `config`). */
(function () {
  'use strict';

  var gd = null;
  var baseData = null;
  var baseLayout = null;
  var baseConfig = null;

  function clone(v) {
    if (Array.isArray(v)) return v.map(clone);
    if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
      var o = {};
      Object.keys(v).forEach(function (k) { o[k] = clone(v[k]); });
      return o;
    }
    return v;
  }

  function styleAxis(ax, ctx) {
    ax = Object.assign({}, ax || {});
    if (ax.gridcolor == null) ax.gridcolor = ctx.gridColor;
    if (ax.zerolinecolor == null) ax.zerolinecolor = ctx.axisColor;
    if (ax.linecolor == null) ax.linecolor = ctx.axisColor;
    ax.tickfont = Object.assign({ color: ctx.mutedColor }, ax.tickfont || {});
    return ax;
  }

  function buildLayout(ctx) {
    var layout = clone(baseLayout) || {};
    layout.paper_bgcolor = ctx.background;
    if (layout.plot_bgcolor == null || ctx.rawBackground !== 'transparent') layout.plot_bgcolor = ctx.background;
    layout.font = Object.assign({}, layout.font || {}, { family: ctx.fontFamily, color: ctx.textColor });
    if (ctx.palette) layout.colorway = ctx.palette;
    else if (!layout.colorway) layout.colorway = ctx.colors;
    if (layout.autosize == null) layout.autosize = true;
    delete layout.width;
    delete layout.height;
    if (!layout.margin) layout.margin = { t: layout.title ? 60 : 30, r: 30, b: 50, l: 60 };
    if (layout.legend) layout.legend = Object.assign({ bgcolor: 'rgba(0,0,0,0)' }, layout.legend);
    if (layout.hoverlabel == null) {
      layout.hoverlabel = { bgcolor: ctx.isDark ? '#111827' : '#ffffff', bordercolor: ctx.borderColor, font: { color: ctx.textColor, family: ctx.fontFamily } };
    }

    // 2D axes: xaxis, xaxis2, yaxis, ... — style existing ones, and the default pair.
    var axisKeys = Object.keys(layout).filter(function (k) { return /^[xy]axis\d*$/.test(k); });
    if (axisKeys.indexOf('xaxis') === -1) axisKeys.push('xaxis');
    if (axisKeys.indexOf('yaxis') === -1) axisKeys.push('yaxis');
    axisKeys.forEach(function (k) { layout[k] = styleAxis(layout[k], ctx); });

    // 3D scenes
    Object.keys(layout).filter(function (k) { return /^scene\d*$/.test(k); }).forEach(function (k) {
      var scene = Object.assign({}, layout[k]);
      ['xaxis', 'yaxis', 'zaxis'].forEach(function (a) {
        scene[a] = styleAxis(scene[a], ctx);
        if (scene[a].backgroundcolor == null) scene[a].backgroundcolor = ctx.background;
      });
      layout[k] = scene;
    });
    // Polar / ternary / geo backgrounds
    Object.keys(layout).filter(function (k) { return /^(polar|ternary)\d*$/.test(k); }).forEach(function (k) {
      layout[k] = Object.assign({ bgcolor: ctx.background }, layout[k]);
    });
    Object.keys(layout).filter(function (k) { return /^geo\d*$/.test(k); }).forEach(function (k) {
      layout[k] = Object.assign({ bgcolor: ctx.background }, layout[k]);
    });
    return layout;
  }

  function buildConfig() {
    return Object.assign({
      responsive: true,
      displaylogo: false,
      modeBarButtonsToRemove: ['toImage', 'sendDataToCloud', 'lasso2d', 'select2d']
    }, baseConfig || {});
  }

  function draw(ctx) {
    return Plotly.react(gd, clone(baseData), buildLayout(ctx), buildConfig());
  }

  ChartAI.register('plotly', {
    render: function (code, ctx) {
      gd = document.createElement('div');
      gd.style.cssText = 'position:absolute;inset:0;';
      ctx.root.appendChild(gd);
      return ChartAI.runCode(code, ['Plotly', 'theme', 'palette'], [Plotly, ctx.theme, ctx.colors],
        'return { data: typeof data !== "undefined" ? data : undefined, layout: typeof layout !== "undefined" ? layout : undefined, config: typeof config !== "undefined" ? config : undefined };'
      ).then(function (res) {
        if (!res || !Array.isArray(res.data)) throw new Error('The chart code must declare a `data` array (and optionally `layout`).');
        baseData = res.data;
        baseLayout = res.layout || {};
        baseConfig = res.config || null;
        return draw(ctx);
      });
    },
    update: function (ctx) {
      if (gd && baseData) return draw(ctx);
    },
    exportImage: function () {
      if (!gd) return null;
      var t = baseLayout && baseLayout.title;
      var title = typeof t === 'string' ? t : (t && t.text) || null;
      return Plotly.toImage(gd, { format: 'png', scale: 2 }).then(function (url) {
        return { dataUrl: url, title: title };
      });
    },
    reset: function () {
      if (!gd || !gd.layout) return;
      var upd = {};
      Object.keys(gd.layout).forEach(function (k) {
        if (/^[xy]axis\d*$/.test(k)) upd[k + '.autorange'] = true;
        if (/^scene\d*$/.test(k)) upd[k + '.camera'] = (baseLayout[k] && baseLayout[k].camera) || null;
      });
      Plotly.relayout(gd, upd);
    },
    resize: function () {
      if (gd) Plotly.Plots.resize(gd);
    }
  });
})();
