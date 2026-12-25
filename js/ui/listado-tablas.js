/* ==========================================================================
   MandoLab · lista de piezas y cables: tablas
   Construye las dos tablas del diálogo con cabeceras que ordenan.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  /* Cabecera pulsable: el orden va del catálogo a ascendente, descendente y
     otra vez al orden natural. El indicador y aria-sort lo dicen. */
  function headerCell(label, scope, numeric, table, key, sort) {
    const cellEl = el('th', numeric ? 'is-num' : '');
    cellEl.scope = scope || 'col';

    const button = el('button', 'parts-sort', label);
    button.type = 'button';
    button.dataset.sortTable = table;
    button.dataset.sortKey = key;

    const state = sort[table] || {};
    const active = state.key === key && state.direction;

    if (active) {
      cellEl.classList.add('is-sorted');
      cellEl.setAttribute('aria-sort', state.direction === 'asc' ? 'ascending' : 'descending');
      const arrow = el('span', 'parts-sort-arrow', state.direction === 'asc' ? '▲' : '▼');
      arrow.setAttribute('aria-hidden', 'true');
      button.appendChild(arrow);
      button.title = 'Ordenado por ' + label + ' (' +
        (state.direction === 'asc' ? 'ascendente' : 'descendente') + '). Pulsa para ' +
        (state.direction === 'asc' ? 'ordenar al revés' : 'quitar el orden') + '.';
    } else {
      cellEl.setAttribute('aria-sort', 'none');
      button.title = 'Ordenar por ' + label;
    }

    cellEl.appendChild(button);
    return cellEl;
  }

  function locateButton(label, component, count) {
    const button = el('button', 'parts-ref', label);
    button.type = 'button';
    button.dataset.locate = component.id;
    button.title = 'Seleccionar y centrar ' + label + ' en el lienzo' +
      (count > 1 ? ' (1 de ' + count + ')' : '');
    return button;
  }

  /* El número de cada cable es un botón (fase 56): lo selecciona en el lienzo
     y lleva la vista a su punto medio sin cambiar el zoom. */
  function wireButton(wire) {
    const button = el('button', 'parts-ref parts-wire-ref', String(wire.number));
    button.type = 'button';
    button.dataset.locateWire = wire.id;
    button.title = 'Seleccionar y centrar el cable ' + wire.number + ' en el lienzo';
    button.setAttribute('aria-label', button.title);
    return button;
  }

  function componentsTable(data, sort) {
    const table = el('table', 'parts-table');
    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');

    headRow.appendChild(headerCell('Tipo', 'col', false, 'components', 'type', sort));
    headRow.appendChild(headerCell('Referencias', 'col', false, 'components', 'refs', sort));
    headRow.appendChild(headerCell('Cantidad', 'col', true, 'components', 'count', sort));
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');

    data.groups.forEach(function (group) {
      const catRow = document.createElement('tr');
      catRow.className = 'parts-cat';
      const catCell = el('th', '', group.name);
      catCell.colSpan = 3;
      catCell.scope = 'rowgroup';
      catRow.appendChild(catCell);
      tbody.appendChild(catRow);

      group.rows.forEach(function (row) {
        const tr = document.createElement('tr');
        tr.appendChild(el('td', 'parts-type', row.name));

        const refs = el('td', 'parts-refs');
        const seen = new Set();

        row.items.forEach(function (item) {
          const label = item.label || '?';
          if (seen.has(label)) return;
          seen.add(label);
          refs.appendChild(locateButton(label, item, row.count));
        });

        tr.appendChild(refs);
        tr.appendChild(el('td', 'is-num', String(row.count)));
        tbody.appendChild(tr);
      });
    });

    table.appendChild(tbody);
    return table;
  }

  function endpointCell(endpoint) {
    const cellEl = el('td', 'parts-endpoint');

    if (endpoint.component) {
      cellEl.appendChild(locateButton(endpoint.text, endpoint.component));
    } else {
      cellEl.textContent = endpoint.text;
      cellEl.classList.add('is-free');
    }

    return cellEl;
  }

  function wiresTable(data, sort) {
    const table = el('table', 'parts-table parts-table--wires');
    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');

    headRow.appendChild(headerCell('#', 'col', true, 'wires', 'number', sort));
    headRow.appendChild(headerCell('Desde', 'col', false, 'wires', 'from', sort));
    headRow.appendChild(headerCell('Hasta', 'col', false, 'wires', 'to', sort));
    headRow.appendChild(headerCell('Tramos', 'col', true, 'wires', 'segments', sort));
    headRow.appendChild(headerCell('Longitud', 'col', true, 'wires', 'length', sort));
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');

    data.wires.forEach(function (wire) {
      const tr = document.createElement('tr');
      const numberCell = el('td', 'is-num');
      numberCell.appendChild(wireButton(wire));
      tr.appendChild(numberCell);
      tr.appendChild(endpointCell(wire.from));
      tr.appendChild(endpointCell(wire.to));
      tr.appendChild(el('td', 'is-num', String(wire.segments)));
      tr.appendChild(el('td', 'is-num', Math.round(wire.length) + ' px'));
      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    return table;
  }

  CADE.PartsTables = { components: componentsTable, wires: wiresTable };
})(window);
