/*
 * Sequence diagram renderer. Laid out here with plain DOM (no SVG): the AI sends a
 * JSON spec and gets consistent lifelines, arrows, notes and loop/alt frames.
 * {
 *   "title": "...", "autonumber"?: true,
 *   "participants": [{ "id": "web", "label": "Web App", "kind"?: "actor"|"service"|"database"|"queue"|"external", "description"? }],
 *   "steps": [
 *     { "from": "user", "to": "web", "text": "Login", "type"?: "sync"|"async"|"reply" },
 *     { "note": "Token valid for 1h", "over": ["web", "api"] },
 *     { "group": "alt"|"opt"|"loop"|"par"|"critical"|"break", "label": "valid password",
 *       "steps": [...], "else"?: [{ "label": "invalid", "steps": [...] }] }
 *   ]
 * }
 */
(function () {
  'use strict';

  var spec = null;
  var scroller = null;
  var inner = null;
  var focusId = null;

  var PAD = 28;
  var HEADER_H = 56;
  var LINE_H = 17;
  var LABEL_MAX = 240;
  var NOTE_MAX = 200;
  var GROUP_KINDS = ['alt', 'opt', 'loop', 'par', 'critical', 'break', 'group'];
  var KIND_CAPTION = { actor: 'actor', database: 'database', queue: 'queue', external: 'external' };

  var measureCtx = document.createElement('canvas').getContext('2d');
  var CJK_CHAR = /[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function textWidth(t) { return measureCtx.measureText(t).width; }

  /** Greedy wrap; latin text breaks at spaces, CJK text between any characters. */
  function wrap(text, max) {
    var tokens = String(text).match(/[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]|[^\s\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]+|\s+/g) || [''];
    var lines = [];
    var cur = '';
    tokens.forEach(function (tok) {
      if (tok === '\n') { lines.push(cur); cur = ''; return; }
      var next = cur + tok;
      if (cur && textWidth(next.trim()) > max) {
        lines.push(cur.trim());
        cur = /^\s+$/.test(tok) ? '' : tok;
      } else {
        cur = next;
      }
    });
    if (cur.trim() || !lines.length) lines.push(cur.trim());
    return lines;
  }

  // ---------- spec ----------

  function parseSpec(code) {
    var s;
    try {
      s = JSON.parse(code);
    } catch (e) {
      throw new Error('Sequence spec is not valid JSON: ' + e.message);
    }
    if (!s || typeof s !== 'object') throw new Error('Sequence spec must be a JSON object.');
    if (!Array.isArray(s.steps) || !s.steps.length) throw new Error('Sequence spec needs a non-empty "steps" array.');
    var parts = Array.isArray(s.participants) ? s.participants.filter(Boolean) : [];
    var byId = {};
    parts = parts.map(function (p, i) {
      if (typeof p === 'string') p = { id: p };
      var id = String(p.id != null ? p.id : p.label != null ? p.label : 'p' + i);
      var out = { id: id, label: String(p.label != null ? p.label : id), kind: String(p.kind || 'service').toLowerCase(), description: p.description };
      byId[id] = out;
      return out;
    });
    // Participants used in steps but not declared are added in order of first use.
    function ensure(id, where) {
      if (id == null || id === '') throw new Error(where + ' is missing "from" or "to".');
      id = String(id);
      if (!byId[id]) {
        byId[id] = { id: id, label: id, kind: 'service' };
        parts.push(byId[id]);
      }
      return id;
    }
    var count = 0;
    function walk(steps, path) {
      if (!Array.isArray(steps)) throw new Error(path + ' "steps" must be an array.');
      return steps.filter(Boolean).map(function (st, i) {
        var where = path + 'step ' + (i + 1);
        if (st.group != null || Array.isArray(st.steps)) {
          var kind = String(st.group || 'group').toLowerCase();
          if (GROUP_KINDS.indexOf(kind) === -1) kind = 'group';
          var branches = Array.isArray(st['else']) ? st['else'] : [];
          return {
            t: 'group', kind: kind, label: st.label != null ? String(st.label) : '',
            steps: walk(st.steps || [], where + ' > '),
            branches: branches.map(function (b, k) {
              return { label: b && b.label != null ? String(b.label) : '', steps: walk((b && b.steps) || [], where + ' else ' + (k + 1) + ' > ') };
            })
          };
        }
        if (st.note != null) {
          var over = st.over == null ? [] : (Array.isArray(st.over) ? st.over : [st.over]);
          if (!over.length && st.from != null) over = [st.from];
          if (!over.length) throw new Error(where + ' (note) needs "over": a participant id or a list of two.');
          return { t: 'note', text: String(st.note), over: over.map(function (o) { return ensure(o, where); }) };
        }
        var from = ensure(st.from, where);
        var to = ensure(st.to, where);
        var type = String(st.type || 'sync').toLowerCase();
        if (type === 'return' || type === 'response') type = 'reply';
        if (['sync', 'async', 'reply'].indexOf(type) === -1) type = 'sync';
        count++;
        return { t: 'msg', from: from, to: to, text: st.text != null ? String(st.text) : (st.label != null ? String(st.label) : ''), type: type, n: count };
      });
    }
    s.steps = walk(s.steps, '');
    if (!parts.length) throw new Error('Sequence spec needs at least one participant.');
    s.participants = parts;
    s.index = {};
    parts.forEach(function (p, i) { s.index[p.id] = i; });
    s.autonumber = s.autonumber !== false;
    return s;
  }

  function forEachStep(steps, fn) {
    steps.forEach(function (st) {
      fn(st);
      if (st.t === 'group') {
        forEachStep(st.steps, fn);
        st.branches.forEach(function (b) { forEachStep(b.steps, fn); });
      }
    });
  }

  // ---------- layout ----------

  function msgLabel(m) { return (spec.autonumber ? m.n + '. ' : '') + m.text; }

  function computeColumns() {
    var parts = spec.participants;
    var n = parts.length;
    var widths = parts.map(function (p) { return Math.max(96, Math.min(200, textWidth(p.label) + 36)); });
    var gaps = [];
    for (var k = 0; k < n - 1; k++) gaps.push(Math.max(130, widths[k] / 2 + widths[k + 1] / 2 + 28));
    var rightExtra = 0;

    var needs = [];
    forEachStep(spec.steps, function (st) {
      if (st.t === 'msg') {
        var a = spec.index[st.from], b = spec.index[st.to];
        var w = Math.min(LABEL_MAX, textWidth(msgLabel(st))) + 28;
        if (a === b) {
          if (a < n - 1) needs.push({ i: a, j: a + 1, need: w + 20 });
          else rightExtra = Math.max(rightExtra, w + 10);
        } else {
          needs.push({ i: Math.min(a, b), j: Math.max(a, b), need: w });
        }
      } else if (st.t === 'note' && st.over.length > 1) {
        var idx = st.over.map(function (o) { return spec.index[o]; });
        var lo = Math.min.apply(null, idx), hi = Math.max.apply(null, idx);
        if (hi > lo) needs.push({ i: lo, j: hi, need: Math.min(NOTE_MAX * 1.6, textWidth(st.text) + 24) - 40 });
      }
    });
    needs.sort(function (x, y) { return (x.j - x.i) - (y.j - y.i); });
    needs.forEach(function (c) {
      var cur = 0;
      for (var q = c.i; q < c.j; q++) cur += gaps[q];
      if (cur < c.need) {
        var add = (c.need - cur) / (c.j - c.i);
        for (var r = c.i; r < c.j; r++) gaps[r] += add;
      }
    });

    var xs = [PAD + widths[0] / 2];
    for (var g = 0; g < gaps.length; g++) xs.push(xs[g] + gaps[g]);
    var width = xs[n - 1] + Math.max(widths[n - 1] / 2, rightExtra) + PAD;
    return { xs: xs, widths: widths, width: width };
  }

  /** Nesting depth of groups inside a group (for frame insets). */
  function innerDepth(st) {
    var d = 0;
    function walk(steps) {
      steps.forEach(function (c) { if (c.t === 'group') d = Math.max(d, 1 + innerDepth(c)); });
    }
    walk(st.steps);
    st.branches.forEach(function (b) { walk(b.steps); });
    return d;
  }

  function involved(st, out) {
    forEachStep([st], function (c) {
      if (c.t === 'msg') { out.push(spec.index[c.from]); out.push(spec.index[c.to]); }
      if (c.t === 'note') c.over.forEach(function (o) { out.push(spec.index[o]); });
    });
    return out;
  }

  // ---------- drawing ----------

  function arrowHead(color, dir, open) {
    var h = el('span', 'chartai-seq-head' + (open ? ' open' : '') + (dir < 0 ? ' left' : ''));
    if (open) h.style.borderColor = color;
    else if (dir < 0) h.style.borderRightColor = color;
    else h.style.borderLeftColor = color;
    return h;
  }

  function build(ctx) {
    if (scroller) scroller.remove();
    measureCtx.font = '13px ' + ctx.fontFamily;

    var cols = computeColumns();
    var xs = cols.xs;
    var parts = spec.participants;
    var colorOf = {};
    parts.forEach(function (p, i) { colorOf[p.id] = ctx.colors[i % ctx.colors.length]; });
    var lineColor = ctx.isDark ? '#cbd5e1' : '#475569';
    var replyColor = ctx.mutedColor;

    scroller = el('div', 'chartai-seq');
    inner = el('div', 'chartai-seq-inner');
    inner.style.width = cols.width + 'px';
    if (spec.title) inner.appendChild(el('div', 'chartai-seq-title', spec.title));

    var header = el('div', 'chartai-seq-header');
    header.style.height = HEADER_H + 'px';
    var body = el('div', 'chartai-seq-body');
    inner.appendChild(header);
    inner.appendChild(body);
    scroller.appendChild(inner);

    parts.forEach(function (p, i) {
      var box = el('button', 'chartai-seq-actor kind-' + p.kind);
      box.type = 'button';
      box.dataset.pid = p.id;
      box.style.left = (xs[i] - cols.widths[i] / 2) + 'px';
      box.style.width = cols.widths[i] + 'px';
      box.style.borderTopColor = colorOf[p.id];
      if (KIND_CAPTION[p.kind]) box.appendChild(el('span', 'chartai-seq-kind', KIND_CAPTION[p.kind]));
      box.appendChild(el('span', 'chartai-seq-actor-label', p.label));
      box.title = p.description ? p.label + ' — ' + p.description : p.label;
      box.addEventListener('click', function () {
        focusId = focusId === p.id ? null : p.id;
        applyFocus();
      });
      header.appendChild(box);
    });

    var y = 18;
    var items = []; // message/note nodes with the participants they involve

    function place(node, left, top, width, height) {
      node.style.left = left + 'px';
      node.style.top = top + 'px';
      if (width != null) node.style.width = width + 'px';
      if (height != null) node.style.height = height + 'px';
      body.appendChild(node);
      return node;
    }

    function drawMsg(m) {
      var a = spec.index[m.from], b = spec.index[m.to];
      var color = m.type === 'reply' ? replyColor : lineColor;
      var lines = wrap(msgLabel(m), LABEL_MAX);
      var textH = lines.length * LINE_H;
      var node = el('div', 'chartai-seq-msg type-' + m.type);
      node.dataset.from = m.from;
      node.dataset.to = m.to;
      var label = el('div', 'chartai-seq-msg-label');
      lines.forEach(function (l, k) { if (k) label.appendChild(document.createElement('br')); label.appendChild(document.createTextNode(l)); });
      if (a === b) {
        var x = xs[a];
        var loopW = 34;
        var loopH = 22;
        place(node, x, y, Math.min(LABEL_MAX, textWidth(lines.reduce(function (p, c) { return textWidth(c) > textWidth(p) ? c : p; }, ''))) + loopW + 16, textH + loopH + 8);
        label.style.left = (loopW + 8) + 'px';
        label.style.top = '0px';
        label.style.textAlign = 'left';
        node.appendChild(label);
        var loop = el('div', 'chartai-seq-self');
        loop.style.top = (textH - LINE_H / 2 + 6) + 'px';
        loop.style.width = loopW + 'px';
        loop.style.height = loopH + 'px';
        loop.style.borderColor = color;
        loop.appendChild(arrowHead(color, -1, m.type !== 'sync'));
        node.appendChild(loop);
        y += textH + loopH + 18;
      } else {
        var left = Math.min(xs[a], xs[b]);
        var w = Math.abs(xs[b] - xs[a]);
        place(node, left, y, w, textH + 14);
        label.style.left = '0px';
        label.style.width = w + 'px';
        node.appendChild(label);
        var line = el('div', 'chartai-seq-line');
        line.style.top = (textH + 5) + 'px';
        line.style.borderTopColor = color;
        line.appendChild(arrowHead(color, b > a ? 1 : -1, m.type !== 'sync'));
        node.appendChild(line);
        y += textH + 26;
      }
      items.push({ node: node, ids: [m.from, m.to] });
    }

    function drawNote(nt) {
      var idx = nt.over.map(function (o) { return spec.index[o]; });
      var lo = Math.min.apply(null, idx), hi = Math.max.apply(null, idx);
      var width = lo === hi
        ? Math.min(NOTE_MAX, textWidth(nt.text) + 24)
        : Math.max(xs[hi] - xs[lo] + 40, Math.min(NOTE_MAX, textWidth(nt.text) + 24));
      var lines = wrap(nt.text, width - 20);
      var h = lines.length * LINE_H + 14;
      var center = (xs[lo] + xs[hi]) / 2;
      var node = el('div', 'chartai-seq-note');
      lines.forEach(function (l, k) { if (k) node.appendChild(document.createElement('br')); node.appendChild(document.createTextNode(l)); });
      node.style.background = ctx.mix('#fde68a', ctx.background, ctx.isDark ? 0.7 : 0.35);
      node.style.borderColor = ctx.mix('#d97706', ctx.background, ctx.isDark ? 0.3 : 0.4);
      place(node, center - width / 2, y, width, h);
      items.push({ node: node, ids: nt.over });
      y += h + 14;
    }

    function drawGroup(g) {
      var cols2 = involved(g, []);
      var lo = cols2.length ? Math.min.apply(null, cols2) : 0;
      var hi = cols2.length ? Math.max.apply(null, cols2) : parts.length - 1;
      var inset = 16 + 10 * innerDepth(g);
      var hasSelf = false;
      forEachStep([g], function (c) { if (c.t === 'msg' && c.from === c.to && spec.index[c.from] === hi) hasSelf = true; });
      var left = xs[lo] - Math.max(inset, lo === hi ? 70 : inset);
      var right = xs[hi] + Math.max(inset, lo === hi || hasSelf ? (hasSelf ? 150 : 70) : inset);
      left = Math.max(4, left);
      right = Math.min(cols.width - 4, right);
      var top = y;
      var frame = el('div', 'chartai-seq-frame');
      var tag = el('span', 'chartai-seq-frame-tag', g.kind === 'group' ? '' : g.kind);
      if (g.kind === 'group') tag.style.display = 'none';
      frame.appendChild(tag);
      if (g.label) frame.appendChild(el('span', 'chartai-seq-frame-label', '[' + g.label + ']'));
      y += 34;
      layout(g.steps);
      var dividers = [];
      g.branches.forEach(function (br) {
        y += 2;
        dividers.push({ y: y - top, label: br.label });
        y += 28;
        layout(br.steps);
      });
      y += 4;
      frame.style.borderColor = ctx.axisColor;
      tag.style.background = ctx.isDark ? ctx.mix(ctx.background, '#ffffff', 0.1) : ctx.mix(ctx.background, '#000000', 0.06);
      tag.style.borderColor = ctx.axisColor;
      dividers.forEach(function (d) {
        var div = el('div', 'chartai-seq-divider');
        div.style.top = d.y + 'px';
        div.style.borderTopColor = ctx.axisColor;
        if (d.label) div.appendChild(el('span', 'chartai-seq-frame-label', '[' + d.label + ']'));
        frame.appendChild(div);
      });
      place(frame, left, top, right - left, y - top);
      y += 12;
    }

    function layout(steps) {
      steps.forEach(function (st) {
        if (st.t === 'msg') drawMsg(st);
        else if (st.t === 'note') drawNote(st);
        else drawGroup(st);
      });
    }

    layout(spec.steps);
    var bodyH = y + 16;
    body.style.height = bodyH + 'px';

    // Lifelines first in paint order, behind messages.
    parts.forEach(function (p, i) {
      var life = el('div', 'chartai-seq-lifeline');
      life.dataset.pid = p.id;
      life.style.left = (xs[i] - 1) + 'px';
      life.style.height = bodyH + 'px';
      life.style.borderLeftColor = ctx.mix(colorOf[p.id], ctx.background, 0.35);
      body.insertBefore(life, body.firstChild);
    });

    ctx.root.appendChild(scroller);
    fit(cols.width);
    build.items = items;
    applyFocus();
  }

  /** Shrink a diagram that is somewhat wider than the frame (phones); scroll beyond that. */
  function fit(width) {
    var avail = scroller.clientWidth;
    var z = avail && width > avail ? Math.max(0.6, avail / width) : 1;
    inner.style.zoom = z === 1 ? '' : String(z);
  }

  function applyFocus() {
    if (!inner) return;
    inner.classList.toggle('has-focus', !!focusId);
    Array.prototype.forEach.call(inner.querySelectorAll('.chartai-seq-actor, .chartai-seq-lifeline'), function (n) {
      n.classList.toggle('is-focus', n.dataset.pid === focusId);
    });
    (build.items || []).forEach(function (it) {
      it.node.classList.toggle('is-dim', !!focusId && it.ids.indexOf(focusId) === -1);
    });
  }

  ChartAI.register('sequence', {
    render: function (code, ctx) {
      spec = parseSpec(code);
      focusId = null;
      build(ctx);
    },
    update: function (ctx) {
      if (spec) build(ctx);
    },
    reset: function () {
      focusId = null;
      applyFocus();
    },
    resize: function () {
      if (inner) fit(parseFloat(inner.style.width));
    },
    exportImage: function (bg) {
      if (!inner) return null;
      var z = inner.style.zoom;
      inner.style.zoom = '';
      var job = ChartAI.snapshotNode(inner, bg);
      job.then(restore, restore);
      function restore() { inner.style.zoom = z; }
      return job.then(function (url) { return { dataUrl: url, title: spec && spec.title }; });
    }
  });
})();
