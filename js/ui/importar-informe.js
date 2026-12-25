/* ==========================================================================
   MandoLab · informe de la importación
   Pinta qué se reconoció, qué quedó fuera y qué conviene revisar.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  function clear(element) {
    while (element.firstChild) element.removeChild(element.firstChild);
  }

  function stat(label, value) {
    const item = document.createElement('div');
    item.className = 'import-stat';

    const name = document.createElement('span');
    name.className = 'import-stat-label';
    name.textContent = label;

    const number = document.createElement('strong');
    number.className = 'import-stat-value';
    number.textContent = String(value);

    item.appendChild(name);
    item.appendChild(number);
    return item;
  }

  /* Lista de clases ignoradas: piezas sin equivalencia o elementos de la hoja
     que no son aparatos. El nombre se omite si es el genérico «clase N». */
  function skippedBlock(entries, heading, unit, hintText, modifier) {
    if (!entries || !entries.length) return null;

    const section = document.createElement('section');
    section.className = 'import-section';

    const title = document.createElement('h3');
    title.className = 'import-subtitle';
    title.textContent = heading;
    section.appendChild(title);

    const list = document.createElement('ul');
    list.className = 'import-list' + (modifier ? ' ' + modifier : '');

    entries.forEach(function (entry) {
      const generic = !entry.klass || entry.name === 'clase ' + entry.klass;
      const label = entry.klass
        ? 'Clase ' + entry.klass + (generic ? '' : ' · ' + entry.name)
        : entry.name;
      const refs = entry.labels && entry.labels.length
        ? ' (' + entry.labels.join(', ') + ')'
        : '';
      const item = document.createElement('li');
      item.textContent = label + refs + ' · ' + entry.count + ' ' + unit;
      list.appendChild(item);
    });

    section.appendChild(list);

    if (hintText) {
      const hint = document.createElement('p');
      hint.className = 'import-issue-hint';
      hint.textContent = hintText;
      section.appendChild(hint);
    }

    return section;
  }

  function omittedBlock(report) {
    return skippedBlock(report.omitted, 'Piezas que se han quedado fuera', 'pieza(s)');
  }

  function annotationsBlock(report) {
    return skippedBlock(
      report.annotations,
      'Trazos y anotaciones de la hoja',
      'elemento(s)',
      'No son aparatos eléctricos: son trazos, textos o marcas del dibujo. ' +
        'No se importan y no cuentan como piezas.',
      'is-sheet'
    );
  }

  /* Cajetín del plano original: título, fecha y tamaño de hoja si el .cad lo
     trae. Es solo informativo; el nombre del proyecto ya lo usa el lector. */
  function sheetLine(report) {
    const sheet = report && report.sheet;
    if (!sheet) return null;

    const parts = [];
    if (sheet.title) parts.push('«' + sheet.title + '»');
    if (sheet.date) parts.push(sheet.date);
    if (sheet.width && sheet.height) parts.push('hoja de ' + sheet.width + ' × ' + sheet.height);
    if (!parts.length) return null;

    const line = document.createElement('p');
    line.className = 'import-sheet';
    line.textContent = 'Cajetín del original: ' + parts.join(' · ');
    return line;
  }

  function notesBlock(report) {
    if (!report.notes || !report.notes.length) return null;

    const section = document.createElement('section');
    section.className = 'import-section';

    const title = document.createElement('h3');
    title.className = 'import-subtitle';
    title.textContent = 'Antes de simular';
    section.appendChild(title);

    const list = document.createElement('ul');
    list.className = 'import-notes';

    report.notes.forEach(function (note) {
      const item = document.createElement('li');
      item.textContent = note;
      list.appendChild(item);
    });

    section.appendChild(list);
    return section;
  }

  function issuesBlock(report) {
    if (!report.issues || !report.issues.length) return null;

    const section = document.createElement('section');
    section.className = 'import-section';

    const title = document.createElement('h3');
    title.className = 'import-subtitle';
    title.textContent = 'Piezas con bornes que no se pudieron casar';
    section.appendChild(title);

    const list = document.createElement('ul');
    list.className = 'import-list is-issues';

    report.issues.forEach(function (issue) {
      const item = document.createElement('li');
      item.className = 'import-issue-row';

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'import-issue';
      button.setAttribute('data-component', issue.id);
      button.textContent = issue.label || issue.id;
      button.title = 'Selecciona la pieza en el lienzo';
      item.appendChild(button);

      const detail = document.createElement('span');
      detail.className = 'import-issue-terminals';
      detail.textContent = ' · ' + issue.terminals.join(', ');
      item.appendChild(detail);

      list.appendChild(item);
    });

    section.appendChild(list);

    const hint = document.createElement('p');
    hint.className = 'import-issue-hint';
    hint.textContent = 'Pulsa una referencia para centrarla. En el lienzo, sus bornes ' +
      'quedan en ámbar hasta que los cablees a mano.';
    section.appendChild(hint);

    return section;
  }

  function render(box, report) {
    if (!box) return;

    clear(box);
    if (!report) {
      box.hidden = true;
      return;
    }

    box.hidden = false;

    const stats = document.createElement('div');
    stats.className = 'import-stats';
    stats.appendChild(stat('Formato', report.format || '—'));
    stats.appendChild(stat('Piezas', report.components || 0));
    stats.appendChild(stat('Cables', report.wires || 0));

    if (report.texts) stats.appendChild(stat('Notas', report.texts));
    if (typeof report.nets === 'number') stats.appendChild(stat('Redes', report.nets));
    if (typeof report.unmatched === 'number' && report.unmatched) {
      stats.appendChild(stat('Bornes sueltos', report.unmatched));
    }
    if (typeof report.bound === 'number') {
      stats.appendChild(stat('Extremos enganchados', report.bound));
    }
    if (typeof report.free === 'number' && report.free) {
      stats.appendChild(stat('Extremos libres', report.free));
    }
    if (typeof report.junctions === 'number' && report.junctions) {
      stats.appendChild(stat('Uniones en T', report.junctions));
    }
    box.appendChild(stats);

    const sheet = sheetLine(report);
    if (sheet) box.appendChild(sheet);

    const omitted = omittedBlock(report);
    if (omitted) box.appendChild(omitted);

    const issues = issuesBlock(report);
    if (issues) box.appendChild(issues);

    const annotations = annotationsBlock(report);
    if (annotations) box.appendChild(annotations);

    const notes = notesBlock(report);
    if (notes) box.appendChild(notes);
  }

  CADE.ImportReport = { render: render };
})(window);
