/* ==========================================================================
   MandoLab · lista de piezas y cables: texto y CSV
   Compone el inventario para copiarlo o abrirlo en una hoja de cálculo.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const list = CADE.PartsList;
  const labelsOf = list.labelsOf;

  /* Texto para copiar ------------------------------------------------------ */

  function plural(count, one, many) {
    return count + ' ' + (count === 1 ? one : many);
  }

  function summaryText(summary) {
    return plural(summary.components, 'pieza', 'piezas') + ' · ' +
      plural(summary.wires, 'cable', 'cables') + ' · ' +
      plural(summary.references, 'referencia', 'referencias');
  }

  function projectName(project) {
    return (project && project.meta && project.meta.name) || 'Sin título';
  }

  function textOf(project) {
    const current = project || (CADE.Editor ? CADE.Editor.project() : null) || {};
    const data = list.inventory(current);
    const lines = ['LISTA DE PIEZAS Y CABLES', projectName(current),
      summaryText(data.summary), ''];

    if (!data.groups.length) {
      lines.push('Sin piezas.', '');
    } else {
      data.groups.forEach(function (group) {
        lines.push('[' + group.name + ']');
        group.rows.forEach(function (row) {
          lines.push('  ' + row.name + ' ×' + row.count + ' — ' +
            labelsOf(row).join(', '));
        });
        lines.push('');
      });
    }

    lines.push('CABLES (' + data.wires.length + ')');
    data.wires.forEach(function (wire) {
      lines.push('  ' + wire.number + '. ' + wire.from.text + ' → ' + wire.to.text +
        ' — ' + plural(wire.segments, 'tramo', 'tramos') + ' · ' +
        Math.round(wire.length) + ' px');
    });

    return lines.join('\n');
  }

  /* CSV para hoja de cálculo. Se usa «;» porque el Excel en español lo espera;
     los campos de texto van entre comillas para admitir comas y acentos. */
  function cell(value) {
    const text = String(value == null ? '' : value);
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function csvOf(project) {
    const current = project || (CADE.Editor ? CADE.Editor.project() : null) || {};
    const data = list.inventory(current);
    const rows = [];

    rows.push(cell('Proyecto') + ';' + cell(projectName(current)));
    rows.push(cell('Piezas') + ';' + data.summary.components);
    rows.push(cell('Cables') + ';' + data.summary.wires);
    rows.push(cell('Referencias') + ';' + data.summary.references);
    rows.push('');

    rows.push([cell('Categoría'), cell('Tipo'), cell('Cantidad'), cell('Referencias')].join(';'));
    data.groups.forEach(function (group) {
      group.rows.forEach(function (row) {
        rows.push([cell(group.name), cell(row.name), row.count,
          cell(labelsOf(row).join(', '))].join(';'));
      });
    });
    rows.push('');

    rows.push([cell('Cable'), cell('Desde'), cell('Hasta'),
      cell('Tramos'), cell('Longitud (px)')].join(';'));
    data.wires.forEach(function (wire) {
      rows.push([
        wire.number,
        cell(wire.from.text),
        cell(wire.to.text),
        wire.segments,
        Math.round(wire.length)
      ].join(';'));
    });

    return rows.join('\r\n') + '\r\n';
  }

  list.text = textOf;
  list.csv = csvOf;
  list.summary = function (project) {
    return summaryText(list.inventory(project).summary);
  };
})(window);
