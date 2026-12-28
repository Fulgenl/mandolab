/* ==========================================================================
   MandoLab · autómata · vista de contactos
   Dibuja en SVG los escalones que saca plc-lang.js: lo que va con Y en serie,
   lo que va con O en paralelo. Con la simulación en marcha se ilumina el
   camino que conduce.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const esc = CADE.util.escapeHtml;
  const CELL = 64;
  const ROW = 46;
  const LEFT = 14;
  const OUT = 118;

  /* Un NO delante de un paréntesis se reparte entre sus contactos: NO (a O b)
     conduce igual que NO a Y NO b, y así todo se dibuja con contactos. */
  function contacts(node, negated) {
    if (node.op === 'not') return contacts(node.item, !negated);
    if (node.op === 'var') return { name: node.name, closed: negated };
    if (node.op === 'bit') return { bit: node.value !== negated };
    const series = (node.op === 'and') !== negated;
    return {
      series: series,
      items: node.items.map(function (item) { return contacts(item, negated); })
    };
  }

  function sizeOf(box) {
    if (!box.items) return { w: 1, h: 1 };
    return box.items.map(sizeOf).reduce(function (total, size) {
      return box.series
        ? { w: total.w + size.w, h: Math.max(total.h, size.h) }
        : { w: Math.max(total.w, size.w), h: total.h + size.h };
    }, { w: 0, h: 0 });
  }

  function line(x1, y1, x2, y2, live) {
    return '<path class="ld-wire' + (live ? ' is-live' : '') + '" d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + '"/>';
  }

  function leaf(box, x, y, live, bits) {
    if ('bit' in box) {
      const pass = live && box.bit;
      return {
        live: pass,
        svg: box.bit ? line(x, y, x + CELL, y, pass)
          : line(x, y, x + 24, y, live) + line(x + 40, y, x + CELL, y, false)
      };
    }
    const pass = live && Boolean(bits[box.name]) !== box.closed;
    const mark = 'M' + (x + 26) + ' ' + (y - 9) + 'v18M' + (x + 38) + ' ' + (y - 9) + 'v18' +
      (box.closed ? 'M' + (x + 23) + ' ' + (y + 9) + 'L' + (x + 41) + ' ' + (y - 9) : '');
    return {
      live: pass,
      svg: line(x, y, x + 26, y, live) + line(x + 38, y, x + CELL, y, pass) +
        '<path class="ld-mark' + (pass ? ' is-live' : '') + '" d="' + mark + '"/>' +
        '<text class="ld-name" x="' + (x + 32) + '" y="' + (y - 14) + '">' + esc(box.name) + '</text>'
    };
  }

  function series(box, x, y, live, bits) {
    let at = x;
    let on = live;
    const svg = box.items.map(function (item) {
      const drawn = paint(item, at, y, on, bits);
      at += sizeOf(item).w * CELL;
      on = drawn.live;
      return drawn.svg;
    }).join('');
    return { live: on, svg: svg };
  }

  function parallel(box, x, y, live, bits) {
    const width = sizeOf(box).w * CELL;
    let row = y;
    let last = y;
    let on = false;
    const parts = box.items.map(function (item) {
      const size = sizeOf(item);
      const drawn = paint(item, x, row, live, bits);
      const end = x + size.w * CELL;
      const svg = drawn.svg + (end < x + width ? line(end, row, x + width, row, drawn.live) : '');
      last = row;
      row += size.h * ROW;
      on = on || drawn.live;
      return svg;
    });
    return {
      live: on,
      svg: parts.join('') + line(x, y, x, last, live) + line(x + width, y, x + width, last, on)
    };
  }

  function paint(box, x, y, live, bits) {
    if (!box.items) return leaf(box, x, y, live, bits);
    return box.series ? series(box, x, y, live, bits) : parallel(box, x, y, live, bits);
  }

  /* La consigna del contador puede ser cualquier expresión: se escribe. */
  function wording(node) {
    if (node.op === 'var') return node.name;
    if (node.op === 'bit') return node.value ? '1' : '0';
    if (node.op === 'not') return '/' + wording(node.item);
    return '(' + node.items.map(wording).join(node.op === 'and' ? '·' : '+') + ')';
  }

  function detailOf(rung) {
    if (rung.kind === 'SET') return 'S';
    if (rung.kind === 'RESET') return 'R';
    if (rung.kind === 'CTU') return 'CTU ' + rung.preset + (rung.zero ? ' · R ' + wording(rung.zero) : '');
    if (rung.kind === 'COIL') return '';
    return rung.kind + ' ' + String(rung.preset / 1000).replace('.', ',') + ' s';
  }

  function output(rung, x, y, live, bits) {
    const on = Boolean(bits[rung.target]);
    const detail = detailOf(rung);
    const wide = detail.length > 1;
    const shape = wide
      ? '<rect x="' + (x + 6) + '" y="' + (y - 11) + '" width="' + (OUT - 24) + '" height="22" rx="3"/>'
      : '<circle cx="' + (x + 58) + '" cy="' + y + '" r="11"/>';
    const from = wide ? x + 6 : x + 47;
    const to = wide ? x + OUT - 18 : x + 69;
    return line(x, y, from, y, live) + line(to, y, x + OUT, y, live) +
      '<g class="ld-out' + (on ? ' is-live' : '') + '">' + shape + '</g>' +
      '<text class="ld-name" x="' + (x + 58) + '" y="' + (y - 15) + '">' + esc(rung.target) + '</text>' +
      (detail ? '<text class="ld-detail" x="' + (x + 58) + '" y="' + (y + 3.5) + '">' + esc(detail) + '</text>' : '');
  }

  /* SVG de todo el programa. `bits` son los valores del último ciclo; sin
     ellos se dibuja en reposo, sin iluminar nada. */
  function svg(rungs, bits) {
    const values = bits || {};
    const boxes = rungs.map(function (rung) { return contacts(rung.expr, false); });
    const cells = boxes.reduce(function (most, box) { return Math.max(most, sizeOf(box).w); }, 3);
    const right = LEFT + cells * CELL;
    let y = 34;
    const body = rungs.map(function (rung, i) {
      const drawn = paint(boxes[i], LEFT, y, Boolean(bits), values);
      const end = LEFT + sizeOf(boxes[i]).w * CELL;
      const out = drawn.svg + (end < right ? line(end, y, right, y, drawn.live) : '') +
        output(rung, right, y, drawn.live, values);
      y += sizeOf(boxes[i]).h * ROW + 8;
      return out;
    }).join('');
    const width = right + OUT + LEFT;
    return '<svg class="ladder" translate="no" role="img" aria-label="Programa en contactos" width="' + width +
      '" height="' + y + '" viewBox="0 0 ' + width + ' ' + y + '">' +
      '<path class="ld-rail" d="M' + LEFT + ' 6V' + (y - 8) + 'M' + (right + OUT) + ' 6V' + (y - 8) + '"/>' +
      body + '</svg>';
  }

  CADE.Ladder = { svg: svg };
})(window);
