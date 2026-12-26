/* ==========================================================================
   MandoLab · hoja de la lista del PDF (fase 39)
   Compone las hojas de texto que acompañan al esquema: el inventario de
   piezas y cables como texto seleccionable y buscable. Usa Helvetica con
   codificación WinAnsi y se reparte sola en varias hojas A4 verticales.
   No toca el DOM: devuelve el flujo de contenido de cada hoja.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const io = CADE.io = CADE.io || {};

  const PAGE = { w: 595.28, h: 841.89 };
  const M = { left: 48, right: 48, top: 56, bottom: 54 };

  const INK = [0.12, 0.18, 0.2];
  const SOFT = [0.38, 0.44, 0.47];
  const TEAL = [0, 0.686, 0.667];
  const RULE = [0.82, 0.86, 0.87];

  /* Anchos de Helvetica y Helvetica-Bold en milésimas de em (ASCII 32-126). */
  const REGULAR = [
    278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
    1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
    333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
    556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584
  ];
  const BOLD = [
    278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
    975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
    333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
    611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584
  ];

  /* Caracteres de WinAnsi que no están en Latin-1 (0x80-0x9F). */
  const CP1252 = {
    '\u20ac': 0x80, '\u201a': 0x82, '\u0192': 0x83, '\u201e': 0x84,
    '\u2026': 0x85, '\u2020': 0x86, '\u2021': 0x87, '\u02c6': 0x88,
    '\u2030': 0x89, '\u0160': 0x8a, '\u2039': 0x8b, '\u0152': 0x8c,
    '\u017d': 0x8e, '\u2018': 0x91, '\u2019': 0x92, '\u201c': 0x93,
    '\u201d': 0x94, '\u2022': 0x95, '\u2013': 0x96, '\u2014': 0x97,
    '\u02dc': 0x98, '\u2122': 0x99, '\u0161': 0x9a, '\u203a': 0x9b,
    '\u0153': 0x9c, '\u017e': 0x9e, '\u0178': 0x9f
  };

  /* Lo que la fuente no puede escribir se sustituye por algo legible. */
  const SUBSTITUTE = {
    '\u2192': '->', '\u2190': '<-', '\u2194': '<->',
    '\u21bb': '(horario)', '\u21ba': '(antihorario)',
    '\u2713': 'v', '\u2714': 'v', '\u2717': 'x', '\u2718': 'x',
    '\u25cf': '\u00b7', '\u25aa': '\u00b7'
  };

  /* Texto en el idioma de la interfaz. */
  function t(text) { return CADE.I18n ? CADE.I18n.translate(text) : text; }

  /* Solo el nombre de un ejemplo es nuestro: el que pone el usuario no se toca. */
  function exampleName(name) {
    const own = CADE.Examples && CADE.Examples.list().some(function (item) {
      return item.project && item.project.meta && item.project.meta.name === name;
    });
    return own ? t(name) : name;
  }

  function num(value) {
    return String(Math.round((Number(value) || 0) * 100) / 100);
  }

  function triple(color) {
    return num(color[0]) + ' ' + num(color[1]) + ' ' + num(color[2]);
  }

  /* Texto a bytes de WinAnsi, que es lo que entiende /WinAnsiEncoding. */
  function bytesOf(value) {
    const text = String(value == null ? '' : value);
    let out = '';

    for (const ch of text) {
      const code = ch.codePointAt(0);

      if (code === 0x0a || code === 0x0d || code === 0x09) {
        out += ' ';
        continue;
      }

      const swapped = SUBSTITUTE[ch] && t(SUBSTITUTE[ch]);
      if (swapped) {
        out += bytesOf(swapped);
        continue;
      }

      if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) {
        out += ch;
        continue;
      }

      const mapped = CP1252[ch];
      out += mapped == null ? '?' : String.fromCharCode(mapped);
    }

    return out;
  }

  /* Cadena literal del PDF: paréntesis y barra invertida escapados. */
  function pdfString(value) {
    const raw = bytesOf(value);
    let out = '';

    for (let index = 0; index < raw.length; index += 1) {
      const ch = raw[index];
      out += ch === '(' || ch === ')' || ch === '\\' ? '\\' + ch : ch;
    }

    return '(' + out + ')';
  }

  function charWidth(ch, table) {
    const code = ch.codePointAt(0);
    if (code >= 32 && code <= 126) return table[code - 32];

    const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (base.length === 1) {
      const lower = base.charCodeAt(0);
      if (lower >= 97 && lower <= 122) return table[lower - 32];
    }

    if (ch === '\u00b7') return 278;
    if (ch === '\u00ab' || ch === '\u00bb' || ch === '\u2013') return 556;
    if (ch === '\u2014' || ch === '\u2026') return 1000;
    if (ch === '\u201c' || ch === '\u201d') return 333;
    if (ch === '\u2018' || ch === '\u2019') return 191;
    return 556;
  }

  function widthOf(text, size, bold) {
    const table = bold ? BOLD : REGULAR;
    let total = 0;

    if (io.pdfFont && io.pdfFont.needed(text)) return io.pdfFont.width(text, size, bold);
    for (const ch of String(text == null ? '' : text)) total += charWidth(ch, table);
    return (total / 1000) * (Number(size) || 10);
  }

  /* Recorta con puntos suspensivos cuando el texto no cabe en la columna. */
  function fit(text, size, bold, maxWidth) {
    const value = String(text == null ? '' : text);
    if (widthOf(value, size, bold) <= maxWidth) return value;

    let cut = value;
    while (cut.length > 1 && widthOf(cut + '\u2026', size, bold) > maxWidth) {
      cut = cut.slice(0, -1);
    }

    return cut + '\u2026';
  }

  /* Líneas ----------------------------------------------------------------- */

  function cell(x, text, options) {
    const opts = options || {};
    return {
      x: x,
      text: String(text == null ? '' : text),
      size: opts.size || 9.5,
      bold: Boolean(opts.bold),
      color: opts.color || INK
    };
  }

  function rightCell(edge, text, options) {
    const opts = options || {};
    const size = opts.size || 9.5;
    const width = widthOf(text, size, Boolean(opts.bold));
    return cell(edge - width, text, opts);
  }

  function line(height, base, cells) {
    return { h: height, base: base, cells: cells || [] };
  }

  function ruleLine(height) {
    return { h: height, base: 0, cells: [], rule: true };
  }

  function summaryOf(data) {
    const summary = data.summary;
    return [
      t(summary.components + (summary.components === 1 ? ' pieza' : ' piezas')),
      t(summary.wires + (summary.wires === 1 ? ' cable' : ' cables')),
      t(summary.references + (summary.references === 1 ? ' referencia' : ' referencias'))
    ].join(' · ');
  }

  /* Contenido de la hoja, como una lista de líneas con su alto y su base. */
  function bodyLines(project, name) {
    const data = CADE.PartsList.inventory(project);
    const x = M.left;
    const right = PAGE.w - M.right;
    const lines = [];

    lines.push(line(30, 8, [
      cell(x, fit(exampleName(name), 17, true, right - x), { size: 17, bold: true })
    ]));
    lines.push(line(14, 4, [
      cell(x, t('Lista de piezas y cables'), { size: 9, color: SOFT })
    ]));
    lines.push(ruleLine(10));
    lines.push(line(22, 7, [cell(x, summaryOf(data), { size: 9.5, color: SOFT })]));

    /* Piezas */
    lines.push(line(24, 9, [cell(x, t('Piezas'), { size: 11, bold: true, color: TEAL })]));
    lines.push(ruleLine(8));

    if (!data.groups.length) {
      lines.push(line(16, 4, [cell(x, t('Sin piezas.'), { size: 9.5, color: SOFT })]));
    } else {
      /* La cabecera se repite al empezar una hoja de continuación. */
      const pieceCols = [
        cell(x + 8, t('Tipo'), { size: 8, bold: true, color: SOFT }),
        rightCell(340, t('Cant.'), { size: 8, bold: true, color: SOFT }),
        cell(352, t('Referencias'), { size: 8, bold: true, color: SOFT })
      ];
      lines.push(line(15, 4, pieceCols));

      data.groups.forEach(function (group) {
        lines.push(line(19, 6, [
          cell(x, t(group.name).toUpperCase(), { size: 9, bold: true })
        ]));

        group.rows.forEach(function (row) {
          const item = line(14, 4, [
            cell(x + 8, fit(t(row.name), 9.5, false, 236), { size: 9.5 }),
            rightCell(340, '\u00d7' + row.count, { size: 9.5 }),
            cell(352, fit((row.labels || []).join(', '), 9.5, false, right - 352),
              { size: 9.5, color: SOFT })
          ]);
          item.cols = pieceCols;
          lines.push(item);
        });
      });
    }

    lines.push(line(12, 0, []));

    /* Cables */
    lines.push(line(24, 9, [
      cell(x, t('Cables (' + data.wires.length + ')'), { size: 11, bold: true, color: TEAL })
    ]));
    lines.push(ruleLine(8));

    if (!data.wires.length) {
      lines.push(line(16, 4, [cell(x, t('Sin cables.'), { size: 9.5, color: SOFT })]));
    } else {
      const wireCols = [
        rightCell(70, '#', { size: 8, bold: true, color: SOFT }),
        cell(84, t('Desde'), { size: 8, bold: true, color: SOFT }),
        cell(236, t('Hasta'), { size: 8, bold: true, color: SOFT }),
        rightCell(430, t('Tramos'), { size: 8, bold: true, color: SOFT }),
        rightCell(right, t('Longitud'), { size: 8, bold: true, color: SOFT })
      ];
      lines.push(line(15, 4, wireCols));

      data.wires.forEach(function (wire) {
        const item = line(14, 4, [
          rightCell(70, String(wire.number), { size: 9 }),
          cell(84, fit(t(wire.from.text), 9.5, false, 142), { size: 9.5 }),
          cell(236, fit(t(wire.to.text), 9.5, false, 142), { size: 9.5 }),
          rightCell(430, String(wire.segments), { size: 9 }),
          rightCell(right, Math.round(wire.length) + ' px', { size: 9 })
        ]);
        item.cols = wireCols;
        lines.push(item);
      });
    }

    return lines;
  }

  function continuation(name) {
    const right = PAGE.w - M.right;
    return [
      line(30, 9, [
        cell(M.left, fit(exampleName(name), 10, true, 300), { size: 10, bold: true }),
        rightCell(right, t('Lista de piezas y cables · continuación'),
          { size: 8.5, color: SOFT })
      ]),
      ruleLine(10)
    ];
  }

  /* Reparte las líneas en hojas sin partir una fila. */
  function paginate(lines, name) {
    const limit = PAGE.h - M.top - M.bottom;
    const pages = [];
    let current = [];
    let used = 0;

    lines.forEach(function (item) {
      if (used + item.h > limit && current.length) {
        pages.push(current);
        current = continuation(name);
        used = current.reduce(function (sum, part) { return sum + part.h; }, 0);

        /* La hoja nueva repite los títulos de columna de la tabla en curso. */
        if (item.cols && used + 15 + item.h <= limit) {
          current.push(line(15, 4, item.cols));
          used += 15;
        }
      }
      current.push(item);
      used += item.h;
    });

    if (current.length) pages.push(current);
    return pages;
  }

  function textOp(item, baseline) {
    const own = io.pdfFont && io.pdfFont.needed(item.text);
    const font = own ? (item.bold ? 'F4' : 'F3') : (item.bold ? 'F2' : 'F1');
    return 'BT\n' + triple(item.color) + ' rg\n/' + font + ' ' + num(item.size) + ' Tf\n' +
      '1 0 0 1 ' + num(item.x) + ' ' + num(baseline) + ' Tm\n' +
      (own ? io.pdfFont.encode(item.text, item.bold) : pdfString(item.text)) + ' Tj\nET\n';
  }

  function ruleOp(y) {
    return 'q\n' + triple(RULE) + ' RG\n0.6 w\n' + num(M.left) + ' ' + num(y) +
      ' m ' + num(PAGE.w - M.right) + ' ' + num(y) + ' l S\nQ\n';
  }

  function renderPage(items, index, total) {
    const ops = [];
    let y = PAGE.h - M.top;

    items.forEach(function (item) {
      y -= item.h;
      if (item.rule) ops.push(ruleOp(y));

      (item.cells || []).forEach(function (itemCell) {
        ops.push(textOp(itemCell, y + item.base));
      });
    });

    ops.push(ruleOp(46));
    ops.push(textOp(cell(M.left, 'MandoLab · UNE-EN 60617', { size: 8, color: SOFT }), 32));
    ops.push(textOp(rightCell(PAGE.w - M.right, t('Página ' + (index + 1) + ' de ' + total),
      { size: 8, color: SOFT }), 32));

    return ops.join('');
  }

  function pages(project) {
    const current = project ||
      (CADE.Editor && typeof CADE.Editor.project === 'function' ? CADE.Editor.project() : null) || {};
    const name = (current.meta && current.meta.name) || t('Sin título');

    if (!CADE.PartsList || typeof CADE.PartsList.inventory !== 'function') {
      return [{
        width: PAGE.w,
        height: PAGE.h,
        content: textOp(cell(M.left, t('La lista no está disponible.'), { size: 10 }), 400)
      }];
    }

    const chunks = paginate(bodyLines(current, name), name);

    return chunks.map(function (chunk, index) {
      return {
        width: PAGE.w,
        height: PAGE.h,
        content: renderPage(chunk, index, chunks.length)
      };
    });
  }

  io.pdfLista = {
    pages: pages,
    encode: pdfString,
    width: widthOf,
    fit: fit,
    PAGE: PAGE
  };
})(window);
