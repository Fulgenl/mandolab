/* ==========================================================================
   MandoLab · estilos del dibujo en el PDF (fase 40)
   Decide cómo se pinta cada trazo y cada texto del SVG de impresión: colores
   de tinta, símbolo, lámpara, cable y conductor, grosores y guiones, y el
   tamaño y el ancla de cada rótulo. Trabaja con atributos ya leídos, sin DOM.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const io = CADE.io = CADE.io || {};

  const INK = '#1f2d34';
  const INK_SOFT = '#43565e';
  const WIRE = '#33474f';
  const PAPER = '#ffffff';
  const HOT = '#d4483b';
  const LIT = '#e8a01f';
  const PE_DASH = '#e2b93b';
  const TEAL = '#00afaa';
  const TEAL_DARK = '#008b87';

  const CONDUCTOR = {
    'cond-l1': '#a2582a',
    'cond-l2': '#3c4a50',
    'cond-l3': '#7b8b91',
    'cond-n': '#2f6bbd',
    'cond-pe': '#2f8f4e',
    'cond-aire': '#1583a8',
    'cond-mixed': '#d4483b'
  };

  const NUM = /[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g;

  function f(value) {
    return String(Math.round((Number(value) || 0) * 1000) / 1000);
  }

  function rgb(hex) {
    const value = String(hex || '').replace('#', '');
    if (value.length !== 6) return '0 0 0';
    return [0, 2, 4].map(function (index) {
      return f(parseInt(value.slice(index, index + 2), 16) / 255);
    }).join(' ');
  }

  function colour(value) {
    const text = String(value == null ? '' : value).trim();
    if (!text || text === 'none' || text === 'transparent') return null;
    if (text === 'white') return PAPER;
    if (text === 'black') return INK;
    return text;
  }

  /* Pintura de un trazo, con las reglas de css/simbolos.css que copia el SVG. */
  function paintOf(attrs, ctx) {
    const classes = ctx.classes;
    const has = function (name) { return classes.indexOf(name) !== -1; };
    const paint = {
      fill: colour(attrs.fill),
      stroke: colour(attrs.stroke),
      width: attrs['stroke-width'] != null ? Number(attrs['stroke-width']) : 1,
      dash: null,
      cap: attrs['stroke-linecap'] || null,
      join: attrs['stroke-linejoin'] || null
    };

    if (attrs['stroke-dasharray']) {
      paint.dash = (String(attrs['stroke-dasharray']).match(NUM) || []).map(Number);
    }

    const isLine = has('sym-line') || has('sym-box') || has('sym-circle') || has('sym-ellipse');
    if (isLine) {
      paint.stroke = ctx.active ? HOT : ctx.lit ? LIT : INK;
      paint.width = 2;
      paint.cap = 'round';
      paint.join = 'round';
    }
    if (has('sym-box')) paint.width = 1.8;
    if (has('sym-ellipse')) paint.width = 1.3;
    if (has('sym-dash')) { paint.width = 1.4; paint.dash = [4, 3]; }
    if (has('sym-dot')) { paint.fill = INK; paint.stroke = null; }
    if (has('sym-source')) {
      paint.fill = PAPER;
      paint.stroke = ctx.active ? HOT : INK;
      paint.width = 2;
    }
    if (has('sym-lamp')) paint.fill = ctx.lit ? LIT : null;
    if (has('sym-term')) { paint.fill = TEAL; paint.stroke = PAPER; paint.width = 1.4; }
    if (ctx.power && has('sym-line')) paint.width = 2.6;

    if (has('frame')) { paint.stroke = INK; paint.width = 1.6; }
    if (has('frame-soft')) { paint.stroke = INK; paint.width = 0.9; }

    let conductor = null;
    Object.keys(CONDUCTOR).forEach(function (name) {
      if (has(name)) conductor = CONDUCTOR[name];
    });

    if (has('wire')) {
      paint.fill = null;
      paint.stroke = conductor || WIRE;
      paint.width = has('cond-mixed') ? 3 : 2.5;
      paint.cap = 'round';
      paint.join = 'round';
    }
    if (has('wire-pe-dash')) {
      paint.fill = null;
      paint.stroke = PE_DASH;
      paint.width = 1.2;
      paint.dash = [4, 3];
    }
    if (has('junction')) {
      paint.fill = conductor || WIRE;
      paint.stroke = null;
    }

    return paint;
  }

  function paintOp(paint) {
    const parts = [];
    if (paint.fill) parts.push(rgb(paint.fill) + ' rg');
    if (paint.stroke) {
      parts.push(rgb(paint.stroke) + ' RG');
      parts.push(f(paint.width) + ' w');
      if (paint.cap === 'round') parts.push('1 J');
      else if (paint.cap === 'square') parts.push('2 J');
      if (paint.join === 'round') parts.push('1 j');
      if (paint.dash && paint.dash.length) {
        parts.push('[' + paint.dash.map(f).join(' ') + '] 0 d');
      }
    }
    return parts.join('\n');
  }

  function paintEnd(paint) {
    if (paint.fill && paint.stroke) return 'B';
    if (paint.fill) return 'f';
    if (paint.stroke) return 'S';
    return 'n';
  }

  /* Tipografía y colocación de un texto, con su ancla y su color. */
  function textOf(attrs, ctx) {
    const classes = ctx.classes;
    const has = function (name) { return classes.indexOf(name) !== -1; };
    const text = {
      size: 10,
      bold: false,
      anchor: attrs['text-anchor'] || 'start',
      colour: INK,
      spacing: 0,
      upper: false
    };

    if (has('sym-text')) {
      text.size = 9;
      text.bold = true;
      text.anchor = 'middle';
      text.colour = ctx.active ? HOT : INK;
    }
    if (has('sym-device')) text.size = 13;
    if (has('sym-motor')) text.size = 15;
    if (has('sym-motor-small')) text.size = 9.5;
    if (has('sym-micro')) text.size = 8;
    if (has('sym-tag')) {
      text.size = 8.5;
      text.bold = true;
      text.anchor = 'start';
      text.colour = INK_SOFT;
    }
    if (has('sym-term-label')) {
      text.size = 8.5;
      text.bold = true;
      text.colour = TEAL_DARK;
    }
    if (has('tag')) {
      text.size = 11;
      text.bold = true;
      text.anchor = 'middle';
      text.colour = has('tag--active') ? HOT : INK_SOFT;
    }
    if (has('wire-number')) {
      text.size = 10;
      text.bold = true;
      text.anchor = attrs['text-anchor'] || 'middle';
      text.colour = INK_SOFT;
    }
    if (has('xref')) {
      text.size = 10;
      text.colour = INK_SOFT;
    }
    if (has('zone')) {
      text.size = 9;
      text.bold = true;
      text.anchor = 'middle';
      text.colour = INK_SOFT;
    }
    if (has('note-text')) {
      text.size = has('note-text--rotulo') ? 20 : 13;
      text.bold = has('note-text--rotulo');
    }
    if (has('tb-label')) {
      text.size = 8;
      text.bold = true;
      text.colour = INK_SOFT;
      text.upper = true;
      text.spacing = 0.48;
    }
    if (has('tb-value')) { text.size = 11; text.bold = true; text.colour = INK; }
    if (has('tb-name')) { text.size = 13; text.bold = true; text.colour = INK; }

    return text;
  }

  /* Cadena PDF con WinAnsi; se apoya en la lista, que ya tiene la tabla. */
  function literal(value) {
    if (io.pdfLista && typeof io.pdfLista.encode === 'function') {
      return io.pdfLista.encode(value);
    }
    const text = String(value == null ? '' : value);
    let out = '';
    for (let index = 0; index < text.length; index += 1) {
      const ch = text[index];
      out += ch === '(' || ch === ')' || ch === '\\' ? '\\' + ch : ch;
    }
    return '(' + out + ')';
  }

  io.pdfStyle = {
    paintOf: paintOf,
    paintOp: paintOp,
    paintEnd: paintEnd,
    textOf: textOf,
    literal: literal,
    rgb: rgb,
    colour: colour
  };
})(window);
