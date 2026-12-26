/* ==========================================================================
   MandoLab · marco y cajetín de la exportación
   Tamaño del marco según la hoja, zonas del margen y rótulo. También guarda las
   ayudas de texto y rejilla que comparte con export.js.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const io = CADE.io = CADE.io || {};

  const FRAME_PAD = 20;
  const TITLE_W = 250;
  const TITLE_H = 82;
  const MIN_W = 760;
  const MIN_H = 520;
  /* Proporción de hoja original que el marco puede adoptar (fase 55): fuera de
     este margen el dato se ignora y el marco sigue la forma del dibujo. */
  const MIN_RATIO = 0.35;
  const MAX_RATIO = 2.85;

  function esc(value) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return map[char];
    });
  }

  function fmt(value) {
    return Math.round((Number(value) || 0) * 100) / 100;
  }

  function snapDown(value) {
    return Math.floor(value / 20) * 20;
  }

  function snapUp(value) {
    return Math.ceil(value / 20) * 20;
  }

  function dateLabel(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';

    function pad(part) {
      return String(part).padStart(2, '0');
    }

    return pad(date.getDate()) + '/' + pad(date.getMonth() + 1) + '/' + date.getFullYear();
  }

  /* Cajetín original del .cad (fase 53, editable en la 54): si el proyecto lo
     trae, el título, la fecha y el tamaño de hoja del plano mandan en el
     cajetín de la exportación. */
  function originalSheet(project) {
    const sheet = project && project.meta && project.meta.sheet;
    if (!sheet || typeof sheet !== 'object') return null;

    const title = typeof sheet.title === 'string' ? sheet.title.trim() : '';
    const date = typeof sheet.date === 'string' ? sheet.date.trim() : '';
    const width = Number(sheet.width);
    const height = Number(sheet.height);
    const hasSize = Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0;
    const size = hasSize ? fmt(width) + ' × ' + fmt(height) : '';
    const rawRatio = hasSize ? width / height : 0;
    const ratio = rawRatio >= MIN_RATIO && rawRatio <= MAX_RATIO ? rawRatio : null;

    if (!title && !date && !size) return null;
    return { title: title, date: date, size: size, ratio: ratio };
  }

  /* Caja del marco: reserva la franja del cajetín y, si la hoja original trae
     proporción (fase 55), amplía la dimensión que falte para adoptarla
     centrando el dibujo en pasos de rejilla. */
  function frameBox(content, ratio) {
    const innerW = content.w + FRAME_PAD * 2 + TITLE_W;
    const innerH = content.h + FRAME_PAD * 2 + TITLE_H;
    let w = Math.max(MIN_W, innerW);
    let h = Math.max(MIN_H, innerH);

    if (ratio) {
      if (w / h < ratio) w = h * ratio;
      else if (w / h > ratio) h = w / ratio;
    }

    const slackX = Math.max(0, w - innerW);
    const slackY = Math.max(0, h - innerH);

    return {
      x: snapDown(content.x - FRAME_PAD - slackX / 2),
      y: snapDown(content.y - FRAME_PAD - slackY / 2),
      w: snapUp(w),
      h: snapUp(h)
    };
  }

  function frameArea(box) {
    return {
      x: box.x + FRAME_PAD, y: box.y + FRAME_PAD,
      w: box.w - FRAME_PAD * 2, h: box.h - FRAME_PAD * 2
    };
  }

  /* Números de columna y letras de fila en el margen, fuera del marco. */
  function zoneMarkup(area, zones) {
    let html = '';

    function label(x, y, text) {
      html += '<text class="zone" x="' + fmt(x) + '" y="' + fmt(y) + '">' + text + '</text>';
    }

    function tick(x1, y1, x2, y2) {
      html += '<line class="frame-soft" x1="' + fmt(x1) + '" y1="' + fmt(y1) +
        '" x2="' + fmt(x2) + '" y2="' + fmt(y2) + '"/>';
    }

    for (let col = 0; col < zones.cols; col += 1) {
      const left = area.x + area.w * col / zones.cols;
      label(left + area.w / zones.cols / 2, area.y - 6, col + 1);
      if (col) tick(left, area.y - 12, left, area.y);
    }

    for (let row = 0; row < zones.rows; row += 1) {
      const top = area.y + area.h * row / zones.rows;
      label(area.x - 10, top + area.h / zones.rows / 2 + 3, String.fromCharCode(65 + row));
      if (row) tick(area.x - 12, top, area.x, top);
    }

    return html;
  }

  /* Texto en el idioma de la interfaz. */
  function t(text) { return CADE.I18n ? CADE.I18n.translate(text) : text; }

  /* Solo el nombre de un ejemplo es nuestro: el que pone el usuario no se toca. */
  function exampleName(name) {
    const own = CADE.Examples && CADE.Examples.list().some(function (item) {
      return item.project && item.project.meta && item.project.meta.name === name;
    });
    return own ? t(name) : name;
  }

  /* Número de página en el cajetín, solo si hay varias. */
  function pageMarkup(project, x, y) {
    const total = CADE.Pages.count(project);
    if (total < 2) return '';
    return '<text class="tb-value" text-anchor="end" x="' + fmt(x) + '" y="' + fmt(y) + '">' +
      esc(t('Pág. ' + (CADE.Pages.current(project) + 1) + ' de ' + total)) + '</text>';
  }

  function frameMarkup(box, project) {
    const area = frameArea(box);
    const x = area.x;
    const y = area.y;
    const w = area.w;
    const h = area.h;
    const sheet = originalSheet(project);
    const name = (sheet && sheet.title) ||
      (project.meta && project.meta.name) || t('Sin título');
    const date = (sheet && sheet.date) || dateLabel(project.meta && project.meta.modified);
    const size = sheet && sheet.size;
    const formatLabel = t(size ? 'Hoja' : 'Esquema');
    const formatValue = size || 'MandoLab';

    const tx = x + w - TITLE_W;
    const ty = y + h - TITLE_H;
    const rows = [ty + 20, ty + 40, ty + 60];

    return '<rect class="frame" x="' + fmt(x) + '" y="' + fmt(y) +
      '" width="' + fmt(w) + '" height="' + fmt(h) + '"/>' +
      '<rect class="frame-soft" x="' + fmt(x + 6) + '" y="' + fmt(y + 6) +
      '" width="' + fmt(w - 12) + '" height="' + fmt(h - 12) + '"/>' +
      '<rect class="frame" x="' + fmt(tx) + '" y="' + fmt(ty) +
      '" width="' + TITLE_W + '" height="' + TITLE_H + '"/>' +
      '<line class="frame-soft" x1="' + fmt(tx) + '" y1="' + fmt(rows[0]) +
      '" x2="' + fmt(tx + TITLE_W) + '" y2="' + fmt(rows[0]) + '"/>' +
      '<line class="frame-soft" x1="' + fmt(tx) + '" y1="' + fmt(rows[1]) +
      '" x2="' + fmt(tx + TITLE_W) + '" y2="' + fmt(rows[1]) + '"/>' +
      '<line class="frame-soft" x1="' + fmt(tx) + '" y1="' + fmt(rows[2]) +
      '" x2="' + fmt(tx + TITLE_W) + '" y2="' + fmt(rows[2]) + '"/>' +
      '<text class="tb-name" x="' + fmt(tx + 10) + '" y="' + fmt(ty + 15) + '">' +
        esc(exampleName(name)) + '</text>' +
      '<text class="tb-label" x="' + fmt(tx + 10) + '" y="' + fmt(ty + 33) + '">' +
        formatLabel + '</text>' +
      '<text class="tb-value" x="' + fmt(tx + 66) + '" y="' + fmt(ty + 33) + '">' +
        esc(formatValue) + '</text>' +
      '<text class="tb-label" x="' + fmt(tx + 10) + '" y="' + fmt(ty + 53) + '">' + t('Fecha') + '</text>' +
      '<text class="tb-value" x="' + fmt(tx + 66) + '" y="' + fmt(ty + 53) + '">' +
        esc(date) + '</text>' +
      '<text class="tb-label" x="' + fmt(tx + 10) + '" y="' + fmt(ty + 73) + '">' + t('Norma') + '</text>' +
      '<text class="tb-value" x="' + fmt(tx + 66) + '" y="' + fmt(ty + 73) + '">' +
        'UNE-EN 60617</text>' + pageMarkup(project, tx + TITLE_W - 10, ty + 73);
  }

  io.exportFrame = {
    esc: esc,
    fmt: fmt,
    snapDown: snapDown,
    snapUp: snapUp,
    dateLabel: dateLabel,
    originalSheet: originalSheet,
    frameBox: frameBox,
    frameArea: frameArea,
    zoneMarkup: zoneMarkup,
    frameMarkup: frameMarkup,
    MIN_W: MIN_W,
    MIN_H: MIN_H
  };
})(window);
