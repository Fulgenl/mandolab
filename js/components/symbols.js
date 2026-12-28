/* ==========================================================================
   MandoLab · símbolos SVG
   Dibujos originales inspirados en UNE-EN 60617 sobre rejilla de 20 px.
   Cada símbolo declara su tamaño, sus terminales y cómo se dibuja en reposo
   y en activo. No depende del editor: solo devuelve marcado SVG.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  const defs = [];
  const byType = Object.create(null);

  /* Ayudas de dibujo ------------------------------------------------------ */
  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function l(x1, y1, x2, y2, extra) {
    return '<line class="sym-line' + (extra ? ' ' + extra : '') + '" x1="' + x1 +
      '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/>';
  }

  function box(x, y, w, h, rx, extra) {
    return '<rect class="sym-box' + (extra ? ' ' + extra : '') + '" x="' + x + '" y="' +
      y + '" width="' + w + '" height="' + h + '" rx="' + (rx || 0) + '"/>';
  }

  function circ(cx, cy, r, extra) {
    return '<circle class="sym-circle' + (extra ? ' ' + extra : '') + '" cx="' + cx +
      '" cy="' + cy + '" r="' + r + '"/>';
  }

  function ellipse(cx, cy, rx, ry, extra) {
    return '<ellipse class="sym-ellipse' + (extra ? ' ' + extra : '') + '" cx="' + cx +
      '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '"/>';
  }

  /* Arco superior: marca de contacto temporizado. */
  function arc(cx, cy, r, extra) {
    return '<path class="sym-line' + (extra ? ' ' + extra : '') + '" d="M' + (cx - r) +
      ' ' + cy + ' A' + r + ' ' + r + ' 0 0 1 ' + (cx + r) + ' ' + cy + '"/>';
  }

  function dot(cx, cy, r) {
    return '<circle class="sym-dot" cx="' + cx + '" cy="' + cy + '" r="' + (r || 2) + '"/>';
  }

  function txt(x, y, value, extra) {
    return '<text class="sym-text' + (extra ? ' ' + extra : '') + '" x="' + x +
      '" y="' + y + '">' + esc(value) + '</text>';
  }

  function group(active, content) {
    return '<g class="' + (active ? 'is-active' : 'is-rest') + '">' + content + '</g>';
  }

  function define(def) {
    byType[def.type] = def;
    defs.push(def);
  }

  /* Terminales superpuestos ----------------------------------------------- */
  function terminalOverlay(def) {
    return def.terminals.map(function (t) {
      let lx = t.x;
      let ly = t.y - 5;
      let anchor = 'middle';

      if (t.y <= 0) { lx = t.x + 7; ly = 12; anchor = 'start'; }
      else if (t.y >= def.h) { lx = t.x + 7; ly = def.h - 4; anchor = 'start'; }
      else if (t.x <= 0) { lx = 7; ly = t.y - 5; anchor = 'start'; }
      else if (t.x >= def.w) { lx = def.w - 7; ly = t.y - 5; anchor = 'end'; }

      return '<circle class="sym-term" cx="' + t.x + '" cy="' + t.y + '" r="2.6"/>' +
        '<text class="sym-term-label" x="' + lx + '" y="' + ly +
        '" text-anchor="' + anchor + '">' + esc(t.label || t.id) + '</text>';
    }).join('');
  }

  /* API ------------------------------------------------------------------- */
  function render(type, options) {
    const def = byType[type];
    if (!def) return '';

    const o = options || {};
    const catalog = CADE.Catalog && CADE.Catalog.find(type);
    const name = o.title || (catalog ? catalog.name : type);
    const label = esc(o.label || def.label || '');
    let body = def.body({ active: o.active || false, label: label, detail: o.detail || null });

    if (o.terminals) body += terminalOverlay(def);

    return '<svg class="sym' + (o.className ? ' ' + o.className : '') +
      '" viewBox="0 0 ' + def.w + ' ' + def.h + '" role="img" aria-label="' +
      esc(name) + '">' + body + '</svg>';
  }

  CADE.Symbols = {
    grid: 20,
    list: function () { return defs.slice(); },
    get: function (type) { return byType[type] || null; },
    has: function (type) { return Boolean(byType[type]); },
    states: function (type) { return Boolean(byType[type] && byType[type].states); },
    render: render,
    /* Ayudas de dibujo para los archivos symbols-*.js. */
    draw: {
      esc: esc, l: l, box: box, circ: circ, ellipse: ellipse, arc: arc,
      dot: dot, txt: txt, group: group, define: define
    }
  };
})(window);
