/* ==========================================================================
   MandoLab · trazados SVG a PDF (fase 40)
   Traduce el atributo `d` de un <path> a operadores de camino PDF (m, l, c,
   h). Cubre todas las órdenes de SVG —M, L, H, V, C, S, Q, T, A y Z, en
   absoluto y relativo— y convierte las curvas cuadráticas y los arcos en
   cúbicas, que son lo único que entiende PDF.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const io = CADE.io = CADE.io || {};

  const NUM = /[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g;
  const COMMAND = /[MmLlHhVvCcSsQqTtAaZz]/;

  function n(value) {
    return String(Math.round((Number(value) || 0) * 1000) / 1000);
  }

  /* Órdenes y sus números, en orden. */
  function tokenize(d) {
    const text = String(d == null ? '' : d);
    const tokens = [];
    const re = new RegExp(COMMAND.source + '|' + NUM.source, 'g');
    let match;

    while ((match = re.exec(text))) {
      const value = match[0];
      if (COMMAND.test(value)) tokens.push({ command: value });
      else tokens.push({ number: Number(value) });
    }

    return tokens;
  }

  /* Una cúbica falta: se añade a la lista en coordenadas de usuario. */
  function cubic(out, x1, y1, x2, y2, x, y) {
    out.push({ t: 'C', x1: x1, y1: y1, x2: x2, y2: y2, x: x, y: y });
  }

  /* Ángulo entre dos vectores, en radianes. */
  function angle(ux, uy, vx, vy) {
    const dot = ux * vx + uy * vy;
    const len = Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy));
    if (!len) return 0;

    const value = Math.acos(Math.max(-1, Math.min(1, dot / len)));
    return ux * vy - uy * vx < 0 ? -value : value;
  }

  /* Arco elíptico (A) a cúbicas, según la conversión de punto final. */
  function arc(out, x1, y1, rx, ry, rotation, large, sweep, x2, y2) {
    if (!rx || !ry || (x1 === x2 && y1 === y2)) {
      out.push({ t: 'L', x: x2, y: y2 });
      return;
    }

    const rx0 = Math.abs(rx);
    const ry0 = Math.abs(ry);
    const phi = (rotation * Math.PI) / 180;
    const cos = Math.cos(phi);
    const sin = Math.sin(phi);
    const dx = (x1 - x2) / 2;
    const dy = (y1 - y2) / 2;
    const x1p = cos * dx + sin * dy;
    const y1p = -sin * dx + cos * dy;

    /* Radios demasiado pequeños: SVG los agranda hasta que el arco cabe. */
    const lambda = (x1p * x1p) / (rx0 * rx0) + (y1p * y1p) / (ry0 * ry0);
    let rx1 = rx0;
    let ry1 = ry0;
    if (lambda > 1) {
      const grow = Math.sqrt(lambda);
      rx1 = rx0 * grow;
      ry1 = ry0 * grow;
    }

    const denominator = rx1 * rx1 * y1p * y1p + ry1 * ry1 * x1p * x1p;
    const numerator = rx1 * rx1 * ry1 * ry1 - denominator;
    const factor = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, numerator / denominator));
    const cxp = (factor * rx1 * y1p) / ry1;
    const cyp = (-factor * ry1 * x1p) / rx1;
    const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
    const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;

    const start = angle(1, 0, (x1p - cxp) / rx1, (y1p - cyp) / ry1);
    let delta = angle(
      (x1p - cxp) / rx1, (y1p - cyp) / ry1,
      (-x1p - cxp) / rx1, (-y1p - cyp) / ry1
    );

    if (!sweep && delta > 0) delta -= 2 * Math.PI;
    if (sweep && delta < 0) delta += 2 * Math.PI;

    const steps = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2)));
    const step = delta / steps;

    function point(t) {
      const x = rx1 * Math.cos(t);
      const y = ry1 * Math.sin(t);
      return { x: cos * x - sin * y + cx, y: sin * x + cos * y + cy };
    }

    function derivative(t) {
      const x = -rx1 * Math.sin(t);
      const y = ry1 * Math.cos(t);
      return { x: cos * x - sin * y, y: sin * x + cos * y };
    }

    let current = start;
    let from = { x: x1, y: y1 };

    for (let index = 0; index < steps; index += 1) {
      const next = current + step;
      const k = (4 / 3) * Math.tan(step / 4);
      const to = point(next);
      const d1 = derivative(current);
      const d2 = derivative(next);

      cubic(out, from.x + d1.x * k, from.y + d1.y * k, to.x - d2.x * k, to.y - d2.y * k, to.x, to.y);
      current = next;
      from = to;
    }
  }

  /* Convierte el `d` en una lista de operaciones con coordenadas absolutas. */
  function commands(d) {
    const tokens = tokenize(d);
    const out = [];
    let index = 0;
    let cx = 0;
    let cy = 0;
    let sx = 0;
    let sy = 0;
    let lastC = null;
    let lastQ = null;
    let command = '';
    let previous = '';

    function number() {
      while (index < tokens.length && tokens[index].number === undefined) index += 1;
      const value = index < tokens.length ? tokens[index].number : 0;
      index += 1;
      return value;
    }

    function hasNumber() {
      return index < tokens.length && tokens[index].number !== undefined;
    }

    while (index < tokens.length) {
      if (tokens[index].command) {
        command = tokens[index].command;
        index += 1;
      } else if (!command) {
        break;
      }

      const upper = command.toUpperCase();
      const relative = command !== upper;
      const ox = relative ? cx : 0;
      const oy = relative ? cy : 0;

      if (upper === 'Z') {
        out.push({ t: 'Z' });
        cx = sx;
        cy = sy;
        lastC = null;
        lastQ = null;
        previous = upper;
        continue;
      }

      if (upper === 'M') {
        cx = number() + ox;
        cy = number() + oy;
        sx = cx;
        sy = cy;
        out.push({ t: 'M', x: cx, y: cy });
        command = relative ? 'l' : 'L';
        lastC = null;
        lastQ = null;
        previous = upper;
        continue;
      }

      if (upper === 'L') {
        cx = number() + ox;
        cy = number() + oy;
        out.push({ t: 'L', x: cx, y: cy });
      } else if (upper === 'H') {
        cx = number() + ox;
        out.push({ t: 'L', x: cx, y: cy });
      } else if (upper === 'V') {
        cy = number() + oy;
        out.push({ t: 'L', x: cx, y: cy });
      } else if (upper === 'C') {
        const x1 = number() + ox;
        const y1 = number() + oy;
        const x2 = number() + ox;
        const y2 = number() + oy;
        cx = number() + ox;
        cy = number() + oy;
        out.push({ t: 'C', x1: x1, y1: y1, x2: x2, y2: y2, x: cx, y: cy });
        lastC = { x: x2, y: y2 };
        lastQ = null;
      } else if (upper === 'S') {
        const reflect = lastC && previous === 'C' ? { x: 2 * cx - lastC.x, y: 2 * cy - lastC.y } : { x: cx, y: cy };
        const x2 = number() + ox;
        const y2 = number() + oy;
        cx = number() + ox;
        cy = number() + oy;
        out.push({ t: 'C', x1: reflect.x, y1: reflect.y, x2: x2, y2: y2, x: cx, y: cy });
        lastC = { x: x2, y: y2 };
        lastQ = null;
      } else if (upper === 'Q') {
        const qx = number() + ox;
        const qy = number() + oy;
        const x = number() + ox;
        const y = number() + oy;
        cubic(out, cx + (2 / 3) * (qx - cx), cy + (2 / 3) * (qy - cy),
          x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), x, y);
        lastQ = { x: qx, y: qy };
        lastC = null;
        cx = x;
        cy = y;
      } else if (upper === 'T') {
        const reflect = lastQ && previous === 'Q' ? { x: 2 * cx - lastQ.x, y: 2 * cy - lastQ.y } : { x: cx, y: cy };
        const x = number() + ox;
        const y = number() + oy;
        cubic(out, cx + (2 / 3) * (reflect.x - cx), cy + (2 / 3) * (reflect.y - cy),
          x + (2 / 3) * (reflect.x - x), y + (2 / 3) * (reflect.y - y), x, y);
        lastQ = reflect;
        lastC = null;
        cx = x;
        cy = y;
      } else if (upper === 'A') {
        const rx = number();
        const ry = number();
        const rotation = number();
        const large = number() ? 1 : 0;
        const sweep = number() ? 1 : 0;
        const x = number() + ox;
        const y = number() + oy;
        arc(out, cx, cy, rx, ry, rotation, large, sweep, x, y);
        cx = x;
        cy = y;
        lastC = null;
        lastQ = null;
      }

      previous = upper;
      if (upper !== 'A' && upper !== 'H' && upper !== 'V' && !hasNumber()) {
        /* La orden se repite con los números siguientes (implícita). */
      }
    }

    return out;
  }

  /* Camino PDF listo para la operación de pintado. */
  function ops(d) {
    const list = commands(d);
    const parts = [];

    list.forEach(function (item) {
      if (item.t === 'M') parts.push(n(item.x) + ' ' + n(item.y) + ' m');
      else if (item.t === 'L') parts.push(n(item.x) + ' ' + n(item.y) + ' l');
      else if (item.t === 'C') {
        parts.push(n(item.x1) + ' ' + n(item.y1) + ' ' + n(item.x2) + ' ' + n(item.y2) + ' ' +
          n(item.x) + ' ' + n(item.y) + ' c');
      } else if (item.t === 'Z') parts.push('h');
    });

    return parts.join('\n');
  }

  /* Círculo o elipse con cuatro cúbicas: se usa en <circle> y <ellipse>. */
  function ellipseOps(cx, cy, rx, ry) {
    const kx = rx * 0.5522847498;
    const ky = ry * 0.5522847498;
    const parts = [
      n(cx + rx) + ' ' + n(cy) + ' m',
      n(cx + rx) + ' ' + n(cy + ky) + ' ' + n(cx + kx) + ' ' + n(cy + ry) + ' ' +
        n(cx) + ' ' + n(cy + ry) + ' c',
      n(cx - kx) + ' ' + n(cy + ry) + ' ' + n(cx - rx) + ' ' + n(cy + ky) + ' ' +
        n(cx - rx) + ' ' + n(cy) + ' c',
      n(cx - rx) + ' ' + n(cy - ky) + ' ' + n(cx - kx) + ' ' + n(cy - ry) + ' ' +
        n(cx) + ' ' + n(cy - ry) + ' c',
      n(cx + kx) + ' ' + n(cy - ry) + ' ' + n(cx + rx) + ' ' + n(cy - ky) + ' ' +
        n(cx + rx) + ' ' + n(cy) + ' c',
      'h'
    ];

    return parts.join('\n');
  }

  io.pdfPath = {
    ops: ops,
    commands: commands,
    ellipse: ellipseOps
  };
})(window);
