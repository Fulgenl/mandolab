/* ==========================================================================
   MandoLab · el dibujo del PDF, en vectores (fase 40)
   Recorre el SVG autónomo que genera la exportación y lo traduce a operadores
   de PDF: trazos, rellenos y texto real (Helvetica con WinAnsi), sin rasterizar.
   Los colores y los estilos viven en `pdf-estilo.js`; el texto queda buscable
   con Ctrl+F y se imprime nítido a cualquier tamaño.
   No toca el DOM: devuelve el flujo de contenido de una hoja A4.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const io = CADE.io = CADE.io || {};

  const A4 = { w: 595.28, h: 841.89 };
  const MARGIN = 28;

  const IDENTITY = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const SHAPES = { rect: 1, line: 1, circle: 1, ellipse: 1, path: 1, polyline: 1, polygon: 1 };
  const NUM = /[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g;

  function f(value) {
    return String(Math.round((Number(value) || 0) * 1000) / 1000);
  }

  function num(value) {
    return String(Math.round((Number(value) || 0) * 1000) / 1000);
  }

  /* Matrices afines. `multiply(A, B)` aplica B y después A, como SVG. */
  function multiply(a, b) {
    return {
      a: a.a * b.a + a.c * b.b,
      b: a.b * b.a + a.d * b.b,
      c: a.a * b.c + a.c * b.d,
      d: a.b * b.c + a.d * b.d,
      e: a.a * b.e + a.c * b.f + a.e,
      f: a.b * b.e + a.d * b.f + a.f
    };
  }

  function transformOf(value) {
    let matrix = IDENTITY;
    if (!value) return matrix;

    const re = /(translate|rotate|scale|matrix)\s*\(([^)]*)\)/g;
    let match;

    while ((match = re.exec(String(value)))) {
      const args = (match[2].match(NUM) || []).map(Number);
      const name = match[1];
      let one = IDENTITY;

      if (name === 'translate') {
        one = { a: 1, b: 0, c: 0, d: 1, e: args[0] || 0, f: args[1] || 0 };
      } else if (name === 'scale') {
        const sx = args.length ? args[0] : 1;
        const sy = args.length > 1 ? args[1] : sx;
        one = { a: sx, b: 0, c: 0, d: sy, e: 0, f: 0 };
      } else if (name === 'rotate') {
        const radians = ((args[0] || 0) * Math.PI) / 180;
        const cos = Math.cos(radians);
        const sin = Math.sin(radians);
        one = { a: cos, b: sin, c: -sin, d: cos, e: 0, f: 0 };
        if (args.length >= 3) {
          one = multiply(multiply(
            { a: 1, b: 0, c: 0, d: 1, e: args[1], f: args[2] }, one),
            { a: 1, b: 0, c: 0, d: 1, e: -args[1], f: -args[2] });
        }
      } else if (name === 'matrix' && args.length >= 6) {
        one = { a: args[0], b: args[1], c: args[2], d: args[3], e: args[4], f: args[5] };
      }

      matrix = multiply(matrix, one);
    }

    return matrix;
  }

  function attrMap(raw) {
    const attrs = {};
    const re = /([\w:.-]+)\s*=\s*"([^"]*)"/g;
    let match;
    while ((match = re.exec(String(raw || '')))) attrs[match[1]] = match[2];
    return attrs;
  }

  const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };

  function decode(text) {
    return String(text == null ? '' : text).replace(/&(#?\w+);/g, function (whole, name) {
      if (ENTITIES[name] != null) return ENTITIES[name];
      const code = /^#(\d+)$/.test(name) ? Number(name.slice(1)) : 0;
      return code ? String.fromCharCode(code) : whole;
    });
  }

  function viewBoxOf(attrs) {
    const raw = attrs.viewBox || attrs.viewbox || '';
    const parts = (raw.match(NUM) || []).map(Number);
    if (parts.length !== 4 || !parts[2] || !parts[3]) return null;
    return { x: parts[0], y: parts[1], w: parts[2], h: parts[3] };
  }

  function contextOf(parent, value) {
    const classes = String(value || '').split(/\s+/).filter(Boolean);
    return {
      classes: classes,
      active: parent.active || classes.indexOf('is-active') !== -1,
      lit: parent.lit || classes.indexOf('is-lit') !== -1,
      power: parent.power || classes.indexOf('sym-power') !== -1
    };
  }

  function polyOps(points, close) {
    const values = (String(points || '').match(NUM) || []).map(Number);
    if (values.length < 4) return '';
    const parts = [];
    for (let index = 0; index + 1 < values.length; index += 2) {
      parts.push(num(values[index]) + ' ' + num(values[index + 1]) +
        (index ? ' l' : ' m'));
    }
    if (close) parts.push('h');
    return parts.join('\n');
  }

  function geometry(tag, a) {
    const value = function (name) { return Number(a[name]) || 0; };

    if (tag === 'rect') {
      return [num(value('x')), num(value('y')), num(value('width')),
        num(value('height')), 're'].join(' ');
    }
    if (tag === 'line') {
      return num(value('x1')) + ' ' + num(value('y1')) + ' m ' +
        num(value('x2')) + ' ' + num(value('y2')) + ' l';
    }
    if (tag === 'circle') {
      return io.pdfPath.ellipse(value('cx'), value('cy'), value('r'), value('r'));
    }
    if (tag === 'ellipse') {
      return io.pdfPath.ellipse(value('cx'), value('cy'), value('rx'), value('ry'));
    }
    if (tag === 'path') return io.pdfPath.ops(a.d);
    if (tag === 'polyline' || tag === 'polygon') {
      return polyOps(a.points, tag === 'polygon');
    }
    return '';
  }

  /* Recorre el SVG y devuelve los trazos y los textos con su matriz. */
  function convert(svgText) {
    const source = String(svgText || '');
    const re = /<(\/?)([a-zA-Z][\w:-]*)([^>]*)>/g;
    const result = { paths: [], texts: [], viewBox: null };
    const stack = [{ ctm: IDENTITY, ctx: { active: false, lit: false, power: false, classes: [] } }];
    let match;

    while ((match = re.exec(source))) {
      const closing = match[1] === '/';
      const tag = match[2].toLowerCase();
      let raw = match[3] || '';
      const self = /\/\s*$/.test(raw);
      raw = raw.replace(/\/\s*$/, '');

      if ((tag === 'style' || tag === 'title') && !closing) {
        const end = source.toLowerCase().indexOf('</' + tag, re.lastIndex);
        if (end !== -1) re.lastIndex = end;
        continue;
      }

      if (closing) {
        /* `text`, `style` y `title` no se apilan: su contenido ya se ha leído. */
        if (tag === 'text' || tag === 'style' || tag === 'title') continue;
        if (stack.length > 1) stack.pop();
        continue;
      }

      const attrs = attrMap(raw);
      const parent = stack[stack.length - 1];
      const ctm = multiply(parent.ctm, transformOf(attrs.transform));
      const ctx = contextOf(parent.ctx, attrs.class);

      if (tag === 'svg' && !result.viewBox) result.viewBox = viewBoxOf(attrs);

      if (tag === 'text') {
        const end = source.toLowerCase().indexOf('</text', re.lastIndex);
        const body = end === -1 ? '' : source.slice(re.lastIndex, end);
        if (end !== -1) re.lastIndex = end;
        result.texts.push({ attrs: attrs, ctm: ctm, ctx: ctx, text: decode(body) });
        continue;
      }

      if (SHAPES[tag]) {
        const ops = geometry(tag, attrs);
        if (ops) result.paths.push({ ops: ops, attrs: attrs, ctm: ctm, ctx: ctx });
      }

      if (!self) stack.push({ ctm: ctm, ctx: ctx });
    }

    return result;
  }

  function matrixOp(matrix) {
    return [matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f].map(f).join(' ') + ' cm';
  }

  function textWidth(value, size, bold) {
    if (io.pdfLista && typeof io.pdfLista.width === 'function') {
      return io.pdfLista.width(value, size, bold);
    }
    return String(value).length * size * 0.5;
  }

  /* Orden de texto: la matriz deja el glifo derecho aunque el dibujo gire. */
  function textOp(item, page) {
    const text = io.pdfStyle.textOf(item.attrs, item.ctx);
    const value = text.upper ? item.text.toUpperCase() : item.text;
    if (!value.trim()) return '';

    const x = Number(item.attrs.x) || 0;
    const y = Number(item.attrs.y) || 0;
    const matrix = multiply(page, item.ctm);
    const width = textWidth(value, text.size, text.bold);

    let ex = matrix.a * x + matrix.c * y + matrix.e;
    let ey = matrix.b * x + matrix.d * y + matrix.f;

    if (text.anchor === 'middle') {
      ex -= matrix.a * (width / 2);
      ey -= matrix.b * (width / 2);
    } else if (text.anchor === 'end') {
      ex -= matrix.a * width;
      ey -= matrix.b * width;
    }

    const tm = [matrix.a, matrix.b, -matrix.c, -matrix.d, ex, ey].map(f).join(' ');

    const own = io.pdfFont && io.pdfFont.needed(value);
    const font = own ? (text.bold ? 'F4' : 'F3') : (text.bold ? 'F2' : 'F1');
    return 'BT\n' + io.pdfStyle.rgb(text.colour) + ' rg\n/' + font +
      ' ' + f(text.size) + ' Tf\n' +
      (text.spacing ? f(text.spacing) + ' Tc\n' : '') +
      tm + ' Tm\n' +
      (own ? io.pdfFont.encode(value, text.bold) : io.pdfStyle.literal(value)) + ' Tj\nET\n';
  }

  /* Hoja A4 del dibujo: fondo blanco, trazos y texto. Vectorial de verdad. */
  function page(svgText) {
    const parsed = convert(svgText);
    const box = parsed.viewBox || { x: 0, y: 0, w: 800, h: 600 };
    const size = box.w >= box.h ? { w: A4.h, h: A4.w } : { w: A4.w, h: A4.h };
    const fit = Math.min((size.w - MARGIN * 2) / box.w, (size.h - MARGIN * 2) / box.h);
    const drawW = box.w * fit;
    const drawH = box.h * fit;
    const left = (size.w - drawW) / 2;
    const top = (size.h - drawH) / 2;

    const start = {
      a: fit, b: 0, c: 0, d: -fit,
      e: left - box.x * fit,
      f: top + drawH + box.y * fit
    };

    const parts = [
      'q', '1 1 1 rg', '0 0 ' + f(size.w) + ' ' + f(size.h) + ' re f', 'Q',
      'q', matrixOp(start)
    ];

    parsed.paths.forEach(function (item) {
      const paint = io.pdfStyle.paintOf(item.attrs, item.ctx);
      if (!paint.fill && !paint.stroke) return;

      parts.push('q');
      if (item.ctm.a !== 1 || item.ctm.b !== 0 || item.ctm.c !== 0 ||
          item.ctm.d !== 1 || item.ctm.e !== 0 || item.ctm.f !== 0) {
        parts.push(matrixOp(item.ctm));
      }
      parts.push(io.pdfStyle.paintOp(paint));
      parts.push(item.ops);
      parts.push(io.pdfStyle.paintEnd(paint));
      parts.push('Q');
    });

    parts.push('Q');

    parsed.texts.forEach(function (item) {
      const op = textOp(item, start);
      if (op) parts.push(op);
    });

    return {
      width: size.w,
      height: size.h,
      content: parts.join('\n') + '\n'
    };
  }

  io.pdfSvg = {
    page: page,
    convert: convert,
    style: io.pdfStyle.paintOf
  };
})(window);
