/* ==========================================================================
   MandoLab · colocación y cables de un esquema importado (fases 23 a 32)
   Los símbolos de MandoLab no miden lo mismo que los de CADe SIMU. Aquí se
   pasan las posiciones a la rejilla de 20 px, se separan las piezas que se
   pisan y se tiende un cable entre los bornes de cada red, esquivando las
   demás piezas con la misma ruta que usa el editor.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  const SCALE = 20 / 3;      /* una casilla de CADe (3 unidades) = 20 px */
  const MARGIN = 120;

  function round(value) {
    return Math.round(Number(value) * 10) / 10;
  }

  function snap(value) {
    return Math.round((Number(value) || 0) / 20) * 20;
  }

  /* Coloca los símbolos leídos: primero en el orden de lectura y luego con la
     misma escala relativa, para que el esquema se reconozca de un vistazo. */
  function place(symbols, texts) {
    if (!symbols.length) return symbols;

    const xs = symbols.map(function (item) { return item.record.nums[8]; });
    const ys = symbols.map(function (item) { return item.record.nums[9]; });
    const minX = Math.min.apply(null, xs);
    const minY = Math.min.apply(null, ys);

    symbols.forEach(function (item) {
      item.x = Math.max(40, snap(MARGIN + (item.record.nums[8] - minX) * SCALE));
      item.y = Math.max(40, snap(MARGIN + (item.record.nums[9] - minY) * SCALE));
    });

    /* Los rótulos sueltos usan la misma escala, pero no la fijan. */
    (texts || []).forEach(function (item) {
      item.x = MARGIN + (item.record.nums[8] - minX) * SCALE;
      item.y = MARGIN + (item.record.nums[9] - minY) * SCALE;
    });

    return symbols;
  }

  /* Los símbolos de MandoLab son más altos y anchos que los de CADe, así que
     apilar por columnas respeta el dibujo original (CADe ya coloca los
     aparatos en columnas) y evita el efecto dominó de empujar una pieza alta
     hacia abajo hasta el final del esquema. */
  function separate(components) {
    const render = CADE.EditorRender;
    if (!render || !components.length) return;

    const metrics = components.map(function (component) {
      const box = render.bounds(component);
      return { w: box.w, h: box.h };
    });

    const columns = new Map();
    components.forEach(function (component, index) {
      const key = Math.round(component.x);
      if (!columns.has(key)) columns.set(key, []);
      columns.get(key).push(index);
    });

    const placed = [];
    Array.from(columns.keys()).sort(function (a, b) { return a - b; })
      .forEach(function (key) {
        const indices = columns.get(key).slice().sort(function (a, b) {
          return components[a].y - components[b].y;
        });

        let cursor = Math.min.apply(null, indices.map(function (index) {
          return components[index].y;
        }));
        let width = 0;

        /* La separación también va en pasos de rejilla: con 24 px las piezas
           quedaban 4 px fuera y sus bornes no se alineaban con los vecinos. */
        const PITCH = 40;

        indices.forEach(function (index) {
          components[index].y = cursor;
          cursor += metrics[index].h + PITCH;
          if (metrics[index].w > width) width = metrics[index].w;
        });

        placed.push({ x: key, width: width, indices: indices });
      });

    /* Las columnas se separan lo justo y no dejan huecos muertos: si el
       original las tenía muy lejos, se acercan hasta MAX_GAP sin cambiar el
       orden ni el aspecto de columnas del dibujo. */
    const MIN_GAP = 40;
    const MAX_GAP = 120;
    let right = null;
    placed.forEach(function (column) {
      let target = column.x;
      if (right !== null) {
        target = Math.max(column.x, right + MIN_GAP);
        target = Math.min(target, right + MAX_GAP);
      }
      const dx = target - column.x;
      if (dx) {
        column.indices.forEach(function (index) { components[index].x += dx; });
      }
      column.x = target;
      right = target + column.width;
    });
  }

  function terminalPoint(component, terminal) {
    const render = CADE.EditorRender;
    if (!render) return null;
    return render.terminalPoint(component, terminal);
  }

  function distance(a, b) {
    if (!a || !b) return 1e6;
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }

  /* Árbol de mínima longitud (Prim) sobre los bornes de una red. Todos los
     bornes de una red están al mismo potencial, así que cualquier árbol vale
     como cableado; este elige el de menos recorrido total. Con dos bornes es
     un solo cable, como antes. */
  function treeByDistance(members) {
    if (members.length < 2) return [];

    const points = members.map(function (member) {
      return terminalPoint(member.component, member.terminal);
    });
    const inside = [0];
    const outside = members.map(function (_, index) { return index; }).slice(1);
    const edges = [];

    while (outside.length) {
      let best = { from: -1, to: -1, slot: 0, cost: Infinity };

      inside.forEach(function (a) {
        outside.forEach(function (b, slot) {
          const cost = distance(points[a], points[b]);
          if (cost < best.cost) best = { from: a, to: b, slot: slot, cost: cost };
        });
      });

      /* Sin coordenadas no se puede elegir: se enlaza en el orden leído. */
      if (best.from === -1) {
        best = { from: 0, to: outside[0], slot: 0, cost: 0 };
      }

      edges.push([members[best.from], members[best.to]]);
      inside.push(best.to);
      outside.splice(best.slot, 1);
    }

    return edges;
  }

  /* Rectángulo fino sobre un tramo ya trazado: no obliga a desviarse, pero el
     enrutado prefiere no montar un cable encima de otro. */
  function segmentGuide(from, to) {
    const x = Math.min(from.x, to.x);
    const y = Math.min(from.y, to.y);
    return {
      x: x,
      y: y,
      w: Math.max(2, Math.abs(to.x - from.x)),
      h: Math.max(2, Math.abs(to.y - from.y)),
      soft: true
    };
  }

  function pointList(from, path) {
    return [[from.x, from.y]].concat((path || []).map(function (point) {
      return [point.x, point.y];
    }));
  }

  /* Un cable por cada pareja de bornes consecutivos de la misma red.
     El trazado lo busca CADE.CadRoute (A* sobre la rejilla): esquiva las
     piezas y evita montarse sobre cables de otra red. */
  function buildWires(components, members) {
    const render = CADE.EditorRender;
    const byId = new Map();
    components.forEach(function (component) { byId.set(component.id, component); });

    const wires = [];
    const guides = [];
    const segments = [];
    let used = 0;
    let net = 0;

    members.forEach(function (list) {
      net += 1;
      const unique = [];
      const seen = new Set();

      list.forEach(function (reference) {
        const id = reference.component + ':' + reference.terminal;
        if (seen.has(id)) return;
        seen.add(id);
        const component = byId.get(reference.component);
        if (component) unique.push({ component: component, terminal: reference.terminal });
      });

      if (unique.length < 2) return;
      used += unique.length;

      const edges = treeByDistance(unique);

      edges.forEach(function (edge) {
        const from = edge[0];
        const to = edge[1];
        const start = terminalPoint(from.component, from.terminal);
        const end = terminalPoint(to.component, to.terminal);
        if (!start || !end) return;
        const touching = round(start.x) === round(end.x) && round(start.y) === round(end.y);

        const obstacles = components.filter(function (component) {
          return component !== from.component && component !== to.component;
        }).map(function (component) {
          /* Mismo aire que el editor: la referencia vive bajo la pieza. */
          const box = render.bounds(component);
          return { x: box.x, y: box.y, w: box.w, h: box.h + 18 };
        }).concat(guides);

        let path = touching ? [end] : CADE.CadRoute && CADE.CadRoute.route
          ? CADE.CadRoute.route(start, end, obstacles, segments, net, [from, to])
          : (render.route ? render.route(start, end, obstacles) : null);
        if (!path || !path.length) {
          path = render.orthogonalize
            ? render.orthogonalize([start, end]).slice(1)
            : [end];
        }

        wires.push({
          id: 'w-imp-' + (wires.length + 1),
          points: pointList(start, path),
          from: { component: from.component.id, terminal: from.terminal },
          to: { component: to.component.id, terminal: to.terminal }
        });

        if (CADE.CadRoute && CADE.CadRoute.segmentsOf) {
          CADE.CadRoute.segmentsOf(start, path, net).forEach(function (segment) {
            segments.push(segment);
          });
        }

        /* Las siguientes redes ya saben por dónde pasa este cable. */
        let previous = start;
        path.forEach(function (point) {
          guides.push(segmentGuide(previous, point));
          previous = point;
        });
      });
    });

    return { wires: wires, used: used };
  }

  CADE.CadLayout = {
    place: place,
    separate: separate,
    buildWires: buildWires
  };
})(window);

