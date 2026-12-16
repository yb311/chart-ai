/*
 * Diagram renderer (Cytoscape.js + ELK auto-layout).
 * The AI sends a JSON spec — it never positions anything itself:
 * {
 *   "kind": "flowchart" | "mindmap" | "tree" | "orgchart" | "network" | "state" | "architecture" | "sequence-free",
 *   "direction": "TB" | "LR" | "BT" | "RL",
 *   "title": "...",
 *   "groups": [{ "id", "label", "parent"? }],
 *   "nodes":  [{ "id", "label", "shape"?, "group"?, "color"?, "description"? }],
 *   "edges":  [{ "source", "target", "label"?, "style"?: "solid"|"dashed"|"dotted", "directed"?: true }]
 * }
 */
(function () {
  'use strict';

  try {
    if (typeof cytoscapeElk !== 'undefined') cytoscape.use(cytoscapeElk);
  } catch (_) { /* already registered */ }

  var SHAPES = {
    rect: 'round-rectangle', rectangle: 'rectangle', box: 'round-rectangle', process: 'round-rectangle', 'round-rectangle': 'round-rectangle',
    diamond: 'diamond', decision: 'diamond', rhombus: 'diamond',
    ellipse: 'ellipse', oval: 'ellipse', circle: 'ellipse',
    stadium: 'round-rectangle', terminal: 'round-rectangle', start: 'round-rectangle', end: 'round-rectangle', pill: 'round-rectangle',
    hexagon: 'hexagon', preparation: 'hexagon',
    parallelogram: 'rhomboid', io: 'rhomboid', input: 'rhomboid', output: 'rhomboid', data: 'rhomboid',
    database: 'barrel', cylinder: 'barrel', storage: 'barrel', db: 'barrel',
    triangle: 'triangle', star: 'star', octagon: 'octagon', tag: 'round-tag', document: 'round-rectangle',
    note: 'cut-rectangle', 'cut-rectangle': 'cut-rectangle', person: 'ellipse', actor: 'ellipse', cloud: 'round-octagon'
  };
  var PILL = { stadium: 1, terminal: 1, start: 1, end: 1, pill: 1 };

  var cy = null;
  var spec = null;
  var titleEl = null;
  var tipEl = null;
  var measureCtx = document.createElement('canvas').getContext('2d');

  function measure(text, ctx, fontSize, bold) {
    measureCtx.font = (bold ? '600 ' : '') + fontSize + 'px ' + ctx.fontFamily;
    var maxW = 200;
    var lines = [];
    String(text).split('\n').forEach(function (para) {
      var line = '';
      // CJK text has no spaces: break by characters when a "word" is too long.
      para.split(/(\s+)/).forEach(function (w) {
        var test = line + w;
        if (measureCtx.measureText(test).width <= maxW || !line.trim()) {
          line = test;
        } else {
          lines.push(line.trim());
          line = w.trim();
        }
        while (measureCtx.measureText(line).width > maxW) {
          var cut = line.length;
          while (cut > 1 && measureCtx.measureText(line.slice(0, cut)).width > maxW) cut--;
          lines.push(line.slice(0, cut));
          line = line.slice(cut);
        }
      });
      lines.push(line.trim());
    });
    var width = 0;
    lines.forEach(function (l) { width = Math.max(width, measureCtx.measureText(l).width); });
    return { width: Math.ceil(width), lines: Math.max(1, lines.length) };
  }

  function parseSpec(code) {
    var s;
    try {
      s = JSON.parse(code);
    } catch (e) {
      throw new Error('Diagram spec is not valid JSON: ' + e.message);
    }
    if (!s || !Array.isArray(s.nodes) || s.nodes.length === 0) throw new Error('Diagram spec must contain a non-empty "nodes" array.');
    s.edges = Array.isArray(s.edges) ? s.edges : [];
    s.groups = Array.isArray(s.groups) ? s.groups : [];
    s.kind = String(s.kind || 'flowchart').toLowerCase();
    s.direction = String(s.direction || (s.kind === 'mindmap' ? 'LR' : 'TB')).toUpperCase();
    return s;
  }

  /** Assign a colour to each node: by group, by top-level branch (trees), or by role (flowcharts). */
  function nodeColors(s, ctx) {
    var colors = ctx.colors;
    var result = {};
    var groupIndex = {};
    var gi = 0;
    function groupColor(g) {
      if (!(g in groupIndex)) groupIndex[g] = gi++;
      return colors[groupIndex[g] % colors.length];
    }
    var branchy = s.kind === 'mindmap' || s.kind === 'tree' || s.kind === 'orgchart';
    var branchColor = {};
    if (branchy) {
      var incoming = {};
      var children = {};
      s.edges.forEach(function (e) {
        incoming[e.target] = true;
        (children[e.source] = children[e.source] || []).push(e.target);
      });
      var roots = s.nodes.filter(function (n) { return !incoming[n.id]; });
      var idx = 0;
      roots.forEach(function (r) {
        branchColor[r.id] = colors[0];
        (children[r.id] || []).forEach(function (c) {
          var color = colors[(++idx) % colors.length];
          var queue = [c];
          while (queue.length) {
            var id = queue.shift();
            if (branchColor[id]) continue;
            branchColor[id] = color;
            (children[id] || []).forEach(function (k) { queue.push(k); });
          }
        });
      });
    }
    s.nodes.forEach(function (n) {
      var shape = String(n.shape || '').toLowerCase();
      var c;
      if (n.color && !ctx.palette) c = n.color;
      else if (n.group != null && !branchy) c = groupColor(n.group);
      else if (branchy && branchColor[n.id]) c = branchColor[n.id];
      else if (SHAPES[shape] === 'diamond') c = colors[2 % colors.length];
      else if (PILL[shape] || shape === 'ellipse' || shape === 'circle') c = colors[1 % colors.length];
      else if (SHAPES[shape] === 'barrel' || SHAPES[shape] === 'rhomboid') c = colors[3 % colors.length];
      else c = colors[0];
      result[n.id] = c;
    });
    return result;
  }

  function buildElements(s, ctx) {
    var colors = nodeColors(s, ctx);
    var known = {};
    var els = [];
    var fill = ctx.isDark ? 0.78 : 0.88;

    s.groups.forEach(function (g, i) {
      var id = String(g.id);
      known[id] = true;
      var c = ctx.colors[(i + 1) % ctx.colors.length];
      els.push({
        group: 'nodes',
        data: {
          id: id,
          label: g.label || '',
          parent: g.parent != null ? String(g.parent) : undefined,
          isGroup: 1,
          fill: ctx.mix(c, ctx.background, ctx.isDark ? 0.88 : 0.94),
          stroke: ctx.mix(c, ctx.background, 0.45)
        }
      });
    });

    var rootIds = {};
    if (s.kind === 'mindmap' || s.kind === 'tree' || s.kind === 'orgchart') {
      var incoming = {};
      s.edges.forEach(function (e) { incoming[String(e.target)] = true; });
      s.nodes.forEach(function (n) { if (!incoming[String(n.id)]) rootIds[String(n.id)] = true; });
    }

    s.nodes.forEach(function (n) {
      var id = String(n.id);
      if (known[id]) return;
      known[id] = true;
      var label = n.label != null ? String(n.label) : id;
      var rawShape = String(n.shape || 'rect').toLowerCase();
      var shape = SHAPES[rawShape] || 'round-rectangle';
      var isRoot = !!rootIds[id];
      var fontSize = isRoot ? 15 : 13;
      var m = measure(label, ctx, fontSize, isRoot);
      var padX = 28, padY = 18;
      var w = m.width + padX;
      var h = m.lines * Math.round(fontSize * 1.35) + padY;
      if (shape === 'diamond') { w = w * 1.5 + 10; h = h * 1.6 + 10; }
      else if (shape === 'ellipse') { w *= 1.25; h *= 1.3; }
      else if (shape === 'hexagon' || shape === 'rhomboid') { w += 30; }
      else if (shape === 'barrel') { h += 14; }
      if (rawShape === 'circle') { w = h = Math.max(w, h); }
      var c = colors[id] || ctx.colors[0];
      var strong = isRoot && s.kind === 'mindmap';
      els.push({
        group: 'nodes',
        data: {
          id: id,
          label: label,
          description: n.description || '',
          parent: n.group != null && known[String(n.group)] ? String(n.group) : (n.parent != null ? String(n.parent) : undefined),
          shape: shape,
          radius: PILL[rawShape] ? Math.round(h / 2) : 10,
          w: Math.max(w, 60),
          h: Math.max(h, 36),
          textW: Math.max(m.width + 4, 40),
          fontSize: fontSize,
          fontWeight: isRoot ? 700 : 500,
          color: c,
          fill: strong ? c : ctx.mix(c, ctx.background, fill),
          stroke: c,
          text: strong ? (ctx.isLight(c) ? '#111827' : '#ffffff') : ctx.textColor
        }
      });
    });

    s.edges.forEach(function (e, i) {
      var src = String(e.source), tgt = String(e.target);
      if (!known[src] || !known[tgt]) {
        console.warn('Diagram: skipping edge with unknown node', e);
        return;
      }
      var c = colors[tgt] || ctx.colors[0];
      els.push({
        group: 'edges',
        data: {
          id: 'e' + i,
          source: src,
          target: tgt,
          label: e.label || '',
          lineStyle: e.style === 'dashed' || e.style === 'dotted' ? e.style : 'solid',
          arrow: e.directed === false || s.kind === 'mindmap' ? 'none' : 'triangle',
          color: s.kind === 'mindmap' || s.kind === 'tree' ? ctx.mix(c, ctx.background, 0.25) : ctx.axisColor
        }
      });
    });
    return els;
  }

  function taxiDirection(dir) {
    return { TB: 'downward', BT: 'upward', LR: 'rightward', RL: 'leftward' }[dir] || 'downward';
  }

  function buildStyle(s, ctx) {
    var curved = s.kind === 'mindmap' || s.kind === 'network';
    return [
      {
        selector: 'node',
        style: {
          'label': 'data(label)',
          'shape': 'data(shape)',
          'width': 'data(w)',
          'height': 'data(h)',
          'corner-radius': 'data(radius)',
          'background-color': 'data(fill)',
          'border-color': 'data(stroke)',
          'border-width': 1.5,
          'color': 'data(text)',
          'font-family': ctx.fontFamily,
          'font-size': 'data(fontSize)',
          'font-weight': 'data(fontWeight)',
          'text-wrap': 'wrap',
          'text-max-width': 'data(textW)',
          'text-valign': 'center',
          'text-halign': 'center',
          'line-height': 1.35,
          'transition-property': 'opacity, border-width',
          'transition-duration': '150ms'
        }
      },
      {
        selector: 'node[?isGroup]',
        style: {
          'shape': 'round-rectangle',
          'corner-radius': 14,
          'background-color': 'data(fill)',
          'background-opacity': 1,
          'border-color': 'data(stroke)',
          'border-width': 1,
          'border-style': 'dashed',
          'color': ctx.mutedColor,
          'font-weight': 600,
          'font-size': 13,
          'text-valign': 'top',
          'text-halign': 'center',
          'text-margin-y': 24,
          'padding': '22px'
        }
      },
      {
        selector: 'edge',
        style: {
          'curve-style': curved ? 'unbundled-bezier' : 'taxi',
          'taxi-direction': taxiDirection(s.direction),
          'taxi-turn': '50%',
          'taxi-radius': 10,
          'control-point-distances': curved ? [20] : undefined,
          'control-point-weights': curved ? [0.5] : undefined,
          'width': s.kind === 'mindmap' ? 2.5 : 1.6,
          'line-color': 'data(color)',
          'line-style': 'data(lineStyle)',
          'target-arrow-shape': 'data(arrow)',
          'target-arrow-color': 'data(color)',
          'arrow-scale': 1,
          'label': 'data(label)',
          'font-family': ctx.fontFamily,
          'font-size': 12,
          'color': ctx.mutedColor,
          'text-background-color': ctx.background,
          'text-background-opacity': 1,
          'text-background-padding': '3px',
          'text-background-shape': 'round-rectangle',
          'text-wrap': 'wrap',
          'text-max-width': 140
        }
      },
      { selector: '.faded', style: { 'opacity': 0.18 } },
      { selector: 'node.focused', style: { 'border-width': 3 } }
    ];
  }

  function layoutOptions(s) {
    var dir = { TB: 'DOWN', BT: 'UP', LR: 'RIGHT', RL: 'LEFT' }[s.direction] || 'DOWN';
    if (s.kind === 'network') {
      return { name: 'cose', animate: false, fit: true, padding: 40, nodeRepulsion: function () { return 9000; }, idealEdgeLength: function () { return 110; }, nodeOverlap: 20 };
    }
    var algorithm = s.kind === 'mindmap' || s.kind === 'tree' ? 'mrtree' : 'layered';
    return {
      name: 'elk',
      fit: true,
      padding: 40,
      nodeDimensionsIncludeLabels: false,
      elk: {
        'algorithm': algorithm,
        'elk.direction': dir,
        'elk.spacing.nodeNode': s.kind === 'mindmap' ? 22 : 40,
        'elk.layered.spacing.nodeNodeBetweenLayers': 56,
        'elk.layered.spacing.edgeNodeBetweenLayers': 24,
        'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
        'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
        'elk.edgeRouting': 'ORTHOGONAL',
        'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
        'elk.padding': '[top=44,left=20,bottom=20,right=20]',
        'elk.mrtree.weighting': 'CONSTRAINT'
      }
    };
  }

  function runLayout() {
    return new Promise(function (resolve, reject) {
      var layout = cy.layout(layoutOptions(spec));
      var done = false;
      layout.one('layoutstop', function () { done = true; resolve(); });
      try {
        layout.run();
      } catch (e) {
        reject(e);
      }
      setTimeout(function () { if (!done) resolve(); }, 8000);
    });
  }

  function setupInteractions(ctx) {
    tipEl = document.createElement('div');
    tipEl.className = 'chartai-diagram-tip';
    ctx.root.appendChild(tipEl);

    cy.on('tap', 'node', function (evt) {
      var n = evt.target;
      if (n.data('isGroup')) return;
      var hood = n.closedNeighborhood();
      cy.elements().addClass('faded');
      hood.removeClass('faded');
      n.ancestors().removeClass('faded');
      hood.nodes().ancestors().removeClass('faded');
      cy.nodes().removeClass('focused');
      n.addClass('focused');
    });
    cy.on('tap', function (evt) {
      if (evt.target === cy) {
        cy.elements().removeClass('faded');
        cy.nodes().removeClass('focused');
      }
    });
    cy.on('mouseover', 'node', function (evt) {
      var d = evt.target.data();
      if (!d.description) return;
      tipEl.innerHTML = '';
      var b = document.createElement('b');
      b.textContent = d.label;
      var p = document.createElement('div');
      p.textContent = d.description;
      tipEl.appendChild(b);
      tipEl.appendChild(p);
      tipEl.style.display = 'block';
    });
    cy.on('mousemove', function (evt) {
      if (tipEl.style.display !== 'block') return;
      var pos = evt.renderedPosition || { x: 0, y: 0 };
      var x = Math.min(pos.x + 14, window.innerWidth - tipEl.offsetWidth - 8);
      var y = Math.min(pos.y + 14, window.innerHeight - tipEl.offsetHeight - 8);
      tipEl.style.left = x + 'px';
      tipEl.style.top = y + 'px';
    });
    cy.on('mouseout', 'node', function () { tipEl.style.display = 'none'; });
  }

  function fit() {
    if (!cy) return;
    var top = titleEl && titleEl.textContent ? 36 : 0;
    cy.fit(undefined, 36);
    if (top) cy.panBy({ x: 0, y: top / 2 });
    if (cy.zoom() > 1.6) cy.zoom({ level: 1.6, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
  }

  ChartAI.register('diagram', {
    render: function (code, ctx) {
      spec = parseSpec(code);
      var wrap = document.createElement('div');
      wrap.className = 'chartai-diagram';
      ctx.root.appendChild(wrap);
      titleEl = document.createElement('div');
      titleEl.className = 'chartai-diagram-title';
      titleEl.textContent = spec.title || '';
      ctx.root.appendChild(titleEl);

      cy = cytoscape({
        container: wrap,
        elements: buildElements(spec, ctx),
        style: buildStyle(spec, ctx),
        wheelSensitivity: 0.25,
        minZoom: 0.1,
        maxZoom: 4,
        boxSelectionEnabled: false
      });
      setupInteractions(ctx);
      return runLayout().then(fit);
    },
    update: function (ctx) {
      if (!cy || !spec) return;
      var els = buildElements(spec, ctx);
      cy.batch(function () {
        els.forEach(function (el) {
          var node = cy.getElementById(el.data.id);
          if (node && node.length) node.data(el.data);
        });
      });
      cy.style(buildStyle(spec, ctx));
    },
    exportImage: function (bg) {
      if (!cy) return null;
      return { dataUrl: cy.png({ output: 'base64uri', full: true, scale: 2, bg: bg, maxWidth: 6000, maxHeight: 6000 }), title: spec && spec.title };
    },
    reset: function () {
      if (!cy) return;
      cy.elements().removeClass('faded');
      cy.nodes().removeClass('focused');
      fit();
    },
    resize: function () {
      if (cy) { cy.resize(); fit(); }
    }
  });
})();
