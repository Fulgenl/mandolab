/* ==========================================================================
   MandoLab · lista de piezas y cables (fase 21)
   Modelo del inventario: agrupa las piezas por categoría y tipo, numera los
   cables con sus extremos, tramos y longitud, filtra por búsqueda (fase 36),
   ordena las tablas (fase 38) y compone el texto para copiar y el CSV para
   hoja de cálculo. No toca el DOM: el panel vive en listado-panel.js.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const list = CADE.PartsList = CADE.PartsList || {};

  /* Ordena KM1, KM2 y KM10 como espera cualquiera, no como ordena el texto. */
  const COLLATOR = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

  /* Lectura del proyecto ---------------------------------------------------- */

  function catalogItem(type) {
    return (CADE.Catalog && CADE.Catalog.find(type)) || null;
  }

  function typeName(type) {
    const item = catalogItem(type);
    return item ? item.name : type;
  }

  function sortItems(items) {
    return items.slice().sort(function (a, b) {
      const compared = COLLATOR.compare(String(a.label || ''), String(b.label || ''));
      return compared || COLLATOR.compare(String(a.id), String(b.id));
    });
  }

  /* Un extremo de cable puede no estar conectado: se dice «Libre» en vez de
     inventar una referencia. */
  function referenceOf(reference, components) {
    if (!reference) return { text: 'Libre', component: null, terminal: '' };

    const component = components.find(function (item) {
      return item.id === reference.component;
    });
    const label = component ? (component.label || '?') : '?';
    const terminal = reference.terminal || '';

    return {
      text: label + (terminal ? ' · ' + terminal : ''),
      component: component || null,
      terminal: terminal
    };
  }

  function wireLength(wire) {
    const points = (wire && wire.points) || [];
    let total = 0;

    for (let index = 1; index < points.length; index += 1) {
      total += Math.abs(points[index][0] - points[index - 1][0]);
      total += Math.abs(points[index][1] - points[index - 1][1]);
    }

    return total;
  }

  /* Punto medio del recorrido del cable (fase 56): la lista lo usa para
     centrarlo en el lienzo. Se mide como su longitud, tramo a tramo, no por
     la caja: en una L el centro de la caja caería fuera del trazo. */
  function wireCenter(wire) {
    const points = (wire && wire.points) || [];
    if (points.length < 2) return null;

    const legs = [];
    let total = 0;

    for (let index = 1; index < points.length; index += 1) {
      const a = points[index - 1];
      const b = points[index];
      const length = Math.abs((Number(b[0]) || 0) - (Number(a[0]) || 0)) +
        Math.abs((Number(b[1]) || 0) - (Number(a[1]) || 0));
      legs.push(length);
      total += length;
    }

    if (!(total > 0)) return null;

    let left = total / 2;
    for (let index = 0; index < legs.length; index += 1) {
      const length = legs[index];
      const a = points[index];
      const b = points[index + 1];

      if (left <= length || index === legs.length - 1) {
        const part = length > 0 ? Math.min(1, Math.max(0, left / length)) : 0;
        const ax = Number(a[0]) || 0;
        const ay = Number(a[1]) || 0;
        return {
          x: ax + ((Number(b[0]) || 0) - ax) * part,
          y: ay + ((Number(b[1]) || 0) - ay) * part
        };
      }

      left -= length;
    }

    return null;
  }

  /* Las «referencias» son los dispositivos distintos (KM1, F1…), igual que
     cuenta la ficha del proyecto; no el número de piezas. */
  function devicesOf(components) {
    const devices = new Set();
    components.forEach(function (component) {
      if (component.device) devices.add(component.device);
    });
    return devices;
  }

  /* Dos contactos auxiliares de KM1 comparten referencia: en la lista se
     escribe KM1 una sola vez y la cantidad dice que hay dos. */
  function labelsOf(row) {
    const seen = new Set();
    const labels = [];

    row.items.forEach(function (item) {
      const label = item.label || '?';
      if (seen.has(label)) return;
      seen.add(label);
      labels.push(label);
    });

    return labels;
  }

  function inventory(project) {
    const current = CADE.Pages.whole(project ||
      (CADE.Editor && typeof CADE.Editor.project === 'function' ? CADE.Editor.project() : null) || {});
    const components = current.components || [];
    const wires = current.wires || [];
    const byType = new Map();

    components.forEach(function (component) {
      if (!byType.has(component.type)) byType.set(component.type, []);
      byType.get(component.type).push(component);
    });

    const groups = [];
    const used = new Set();
    const categories = (CADE.Catalog && CADE.Catalog.categories) || [];

    /* El orden del catálogo manda: alimentación, protección, mando… */
    categories.forEach(function (category) {
      const rows = [];

      category.items.forEach(function (item) {
        if (!byType.has(item.type)) return;
        used.add(item.type);

        const items = sortItems(byType.get(item.type));
        const row = {
          type: item.type,
          name: item.name,
          keywords: item.keywords || '',
          count: items.length,
          items: items
        };
        row.labels = labelsOf(row);
        rows.push(row);
      });

      if (rows.length) groups.push({ name: category.name, rows: rows });
    });

    /* Un tipo desconocido (un JSON antiguo o raro) no se pierde. */
    const others = [];
    byType.forEach(function (items, type) {
      if (used.has(type)) return;
      const item = catalogItem(type);
      const row = {
        type: type,
        name: typeName(type),
        keywords: (item && item.keywords) || '',
        count: items.length,
        items: sortItems(items)
      };
      row.labels = labelsOf(row);
      others.push(row);
    });
    if (others.length) groups.push({ name: 'Otros', rows: others });

    const mapped = wires.map(function (wire, index) {
      const points = wire.points || [];
      return {
        id: wire.id,
        number: index + 1,
        from: referenceOf(wire.from, components),
        to: referenceOf(wire.to, components),
        segments: Math.max(0, points.length - 1),
        length: wireLength(wire)
      };
    });

    return {
      groups: groups,
      wires: mapped,
      summary: {
        components: components.length,
        wires: wires.length,
        references: devicesOf(components).size,
        types: byType.size
      }
    };
  }

  /* Búsqueda ---------------------------------------------------------------- */

  /* Sin acentos ni mayúsculas: «proteccion» encuentra «Protección» y «km1»
     encuentra «KM1». Cada palabra escrita debe aparecer en algún sitio. */
  function normalizeText(text) {
    return String(text == null ? '' : text)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function tokensOf(query) {
    return normalizeText(query).split(/\s+/).filter(Boolean);
  }

  function matchesQuery(haystack, tokens) {
    const text = normalizeText(haystack);
    return tokens.every(function (token) {
      return text.indexOf(token) !== -1;
    });
  }

  /* Devuelve el inventario recortado a lo que coincide. Si la consulta está
     vacía, devuelve el mismo inventario sin tocarlo. */
  function filter(data, query) {
    const tokens = tokensOf(query);
    if (!tokens.length) return data;

    const groups = [];
    let shownComponents = 0;

    data.groups.forEach(function (group) {
      const rows = [];

      group.rows.forEach(function (row) {
        const head = group.name + ' ' + row.name + ' ' + (row.keywords || '');
        let items;

        if (matchesQuery(head, tokens)) {
          /* Coincide el tipo o la categoría: se enseñan todas sus piezas. */
          items = row.items;
        } else {
          items = row.items.filter(function (item) {
            return matchesQuery(item.label || '', tokens);
          });
        }

        if (!items.length) return;
        shownComponents += items.length;
        rows.push({
          type: row.type,
          name: row.name,
          count: items.length,
          items: items
        });
      });

      if (rows.length) groups.push({ name: group.name, rows: rows });
    });

    /* «cable 3» busca ese cable por su número, no el 3 en los extremos. */
    const only = normalizeText(query).trim();
    const numbered = only.match(/^cables?\s+(\d+)$/);

    let wires;
    if (numbered) {
      wires = data.wires.filter(function (wire) {
        return String(wire.number) === numbered[1];
      });
    } else if (only === 'cable' || only === 'cables') {
      wires = data.wires.slice();
    } else {
      wires = data.wires.filter(function (wire) {
        return matchesQuery(wire.from.text + ' ' + wire.to.text, tokens);
      });
    }

    return {
      groups: groups,
      wires: wires,
      summary: data.summary,
      shown: { components: shownComponents, wires: wires.length }
    };
  }

  /* Orden de las tablas ----------------------------------------------------- */

  /* Cada columna declara cómo se compara. Las piezas se ordenan dentro de su
     categoría para no romper las cabeceras; los cables, todos juntos. */
  function compareComponents(a, b, key) {
    if (key === 'count') {
      return (a.count - b.count) || COLLATOR.compare(a.name, b.name);
    }

    if (key === 'refs') {
      const left = labelsOf(a).join(', ');
      const right = labelsOf(b).join(', ');
      return COLLATOR.compare(left, right) || COLLATOR.compare(a.name, b.name);
    }

    /* Por defecto, el nombre del tipo. */
    return COLLATOR.compare(a.name, b.name) || COLLATOR.compare(labelsOf(a).join(', '),
      labelsOf(b).join(', '));
  }

  function compareWires(a, b, key) {
    if (key === 'from' || key === 'to') {
      return COLLATOR.compare(a[key].text, b[key].text) || (a.number - b.number);
    }

    if (key === 'segments') return (a.segments - b.segments) || (a.number - b.number);
    if (key === 'length') return (a.length - b.length) || (a.number - b.number);

    /* Por defecto, el número del cable. */
    return a.number - b.number;
  }

  function sortRows(rows, state) {
    const factor = state.direction === 'desc' ? -1 : 1;
    return rows.slice().sort(function (a, b) {
      return compareComponents(a, b, state.key) * factor;
    });
  }

  /* Devuelve una copia ordenada del inventario. Sin columna o sin dirección,
     devuelve los mismos datos: el orden del catálogo y el número de cable se
     conservan. */
  function order(data, sort) {
    const state = sort || {};
    let groups = data.groups;
    let wires = data.wires;

    const byComponent = state.components;
    if (byComponent && byComponent.key && byComponent.direction) {
      groups = data.groups.map(function (group) {
        return { name: group.name, rows: sortRows(group.rows, byComponent) };
      });
    }

    const byWire = state.wires;
    if (byWire && byWire.key && byWire.direction) {
      const factor = byWire.direction === 'desc' ? -1 : 1;
      wires = data.wires.slice().sort(function (a, b) {
        return compareWires(a, b, byWire.key) * factor;
      });
    }

    if (groups === data.groups && wires === data.wires) return data;

    return {
      groups: groups,
      wires: wires,
      summary: data.summary,
      shown: data.shown
    };
  }

  list.inventory = inventory;
  list.filter = filter;
  list.order = order;
  list.wireCenter = wireCenter;
  list.labelsOf = labelsOf;
})(window);
