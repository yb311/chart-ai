/*
 * Free-form renderer — the escape hatch for anything the other renderers cannot draw.
 * The AI sends an HTML fragment (markup, <style>, <script src="https://cdn..."> and inline
 * <script>). Scripts run in order. `window.chartai` exposes theme/colours/fonts.
 */
(function () {
  'use strict';

  var container = null;
  var title = null;

  function runScripts(scripts) {
    var chain = Promise.resolve();
    scripts.forEach(function (old) {
      chain = chain.then(function () {
        return new Promise(function (resolve, reject) {
          var s = document.createElement('script');
          Array.prototype.forEach.call(old.attributes, function (a) { s.setAttribute(a.name, a.value); });
          if (old.src) {
            s.onload = function () { resolve(); };
            s.onerror = function () { reject(new Error('Failed to load script: ' + old.src)); };
            document.body.appendChild(s);
          } else {
            s.textContent = old.textContent;
            document.body.appendChild(s); // inline scripts execute synchronously
            resolve();
          }
        });
      });
    });
    return chain;
  }

  ChartAI.register('html', {
    render: function (code, ctx) {
      window.chartai = {
        theme: ctx.theme,
        isDark: ctx.isDark,
        colors: ctx.colors.slice(),
        background: ctx.background,
        textColor: ctx.textColor,
        mutedColor: ctx.mutedColor,
        borderColor: ctx.borderColor,
        gridColor: ctx.gridColor,
        fontFamily: ctx.fontFamily
      };
      container = document.createElement('div');
      container.className = 'chartai-html';
      container.id = 'app';
      ctx.root.appendChild(container);

      var tpl = document.createElement('template');
      tpl.innerHTML = code;
      var titleEl = tpl.content.querySelector('title, h1, h2, h3');
      title = titleEl ? titleEl.textContent.trim() : null;
      var scripts = Array.prototype.slice.call(tpl.content.querySelectorAll('script'));
      scripts.forEach(function (s) { s.parentNode.removeChild(s); });
      container.appendChild(tpl.content);
      return runScripts(scripts).then(function () {
        // Let charts that render on load/rAF finish before reporting success.
        return new Promise(function (r) { setTimeout(r, 300); });
      });
    },
    // Customizations re-create the whole sandbox for this renderer (see ChartSandbox).
    exportImage: function (bg) {
      if (!container) return null;
      var canvases = container.querySelectorAll('canvas');
      var only = canvases.length === 1 && container.children.length <= 2 ? canvases[0] : null;
      if (only) {
        try {
          var c = document.createElement('canvas');
          c.width = only.width;
          c.height = only.height;
          var g = c.getContext('2d');
          g.fillStyle = bg;
          g.fillRect(0, 0, c.width, c.height);
          g.drawImage(only, 0, 0);
          return { dataUrl: c.toDataURL('image/png'), title: title };
        } catch (_) { /* fall back to DOM snapshot */ }
      }
      return ChartAI.snapshotNode(container, bg).then(function (url) { return { dataUrl: url, title: title }; });
    },
    resize: function () {
      window.dispatchEvent(new Event('chartai-resize'));
    }
  });
})();
