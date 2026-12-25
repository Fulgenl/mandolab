/* ==========================================================================
   MandoLab · dibujo de las notas (fase 67)
   Geometría y markup de los rótulos y notas libres. Completa
   `CADE.EditorRender`; lo usan el lienzo y la exportación, así que un texto
   ocupa lo mismo en pantalla, en el SVG y en el PDF. Sin estado.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const esc = CADE.util.escapeHtml;

  /* Las dos presentaciones: nota de texto normal y rótulo grande. */
  const KINDS = {
    nota: { size: 13, bold: false, line: 18 },
    rotulo: { size: 20, bold: true, line: 26 }
  };
  const PAD = 6;
  const MIN_W = 40;
  const PLACEHOLDER = 'Escribe la nota';

  function kindOf(note) {
    return note && note.kind === 'rotulo' ? 'rotulo' : 'nota';
  }

  /* Una línea por salto. Los espacios seguidos se juntan, como hace el SVG:
     así el PDF y el lienzo escriben lo mismo. */
  function noteLines(note) {
    return String(note && note.text != null ? note.text : '')
      .split(/\r\n|\r|\n/)
      .map(function (line) { return line.replace(/\s+/g, ' ').trim(); });
  }

  function isBlank(note) {
    return !noteLines(note).join('');
  }

  /* Ancho con la tabla de Helvetica del PDF; sin ella, una media razonable. */
  function widthOf(text, style) {
    const list = CADE.io && CADE.io.pdfLista;
    if (list && typeof list.width === 'function') return list.width(text, style.size, style.bold);
    return text.length * style.size * 0.55;
  }

  /* Rectángulo de la nota: `x`/`y` es su esquina superior izquierda. */
  function noteBox(note) {
    const style = KINDS[kindOf(note)];
    const lines = isBlank(note) ? [PLACEHOLDER] : noteLines(note);
    const width = lines.reduce(function (max, line) {
      return Math.max(max, widthOf(line, style));
    }, 0);

    return {
      x: Number(note.x) || 0,
      y: Number(note.y) || 0,
      w: Math.max(MIN_W, Math.ceil(width) + PAD * 2),
      h: lines.length * style.line + PAD * 2
    };
  }

  /* Un <text> por línea: el conversor del PDF no entiende <tspan>. */
  function textMarkup(note, lines) {
    const kind = kindOf(note);
    const style = KINDS[kind];
    const x = (Number(note.x) || 0) + PAD;
    const top = (Number(note.y) || 0) + PAD;

    return lines.map(function (line, index) {
      if (!line) return '';
      const y = Math.round((top + index * style.line + style.size) * 100) / 100;
      return '<text class="note-text note-text--' + kind + '" x="' + x + '" y="' + y + '">' +
        esc(line) + '</text>';
    }).join('');
  }

  /* Solo el texto, para exportar. Una nota vacía no deja rastro. */
  function noteTextMarkup(note) {
    return isBlank(note) ? '' : textMarkup(note, noteLines(note));
  }

  function noteMarkup(note, selected) {
    const box = noteBox(note);
    const blank = isBlank(note);

    return '<g class="note-node' + (selected ? ' is-selected' : '') +
        (blank ? ' is-blank' : '') + '" data-id="' + esc(note.id) + '">' +
      '<title>Nota · arrástrala para moverla, doble clic para escribir</title>' +
      '<rect class="note-box" x="' + box.x + '" y="' + box.y + '" width="' + box.w +
        '" height="' + box.h + '" rx="4"/>' +
      textMarkup(note, blank ? [PLACEHOLDER] : noteLines(note)) +
    '</g>';
  }

  Object.assign(CADE.EditorRender, {
    noteBox: noteBox,
    noteStyle: function (note) { return KINDS[kindOf(note)]; },
    noteLines: noteLines,
    noteIsBlank: isBlank,
    noteMarkup: noteMarkup,
    noteTextMarkup: noteTextMarkup
  });
})(window);
