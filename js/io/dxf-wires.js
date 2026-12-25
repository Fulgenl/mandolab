/* ==========================================================================
   MandoLab · cables de un DXF (fases 23, 28, 30 y 44)
   Un DXF no dice qué borne toca cada cable: solo hay líneas y polilíneas.
   Aquí se unen los tramos que comparten un extremo (un cable dibujado a
   trozos vuelve a ser un solo cable), cada extremo se engancha al terminal
   más cercano y, si la separación de piezas mueve una, el trazo se rehace
   desde su borne actual para que el cable no se quede colgando del borne
   equivocado de la vecina.
   Desde la fase 44 un tramo que muere en mitad de otro se parte por ese
   punto, para que las tres ramas acaben en el mismo sitio y un borne de
   unión las conecte (el punto lo resuelve `dxf-junctions.js`).
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  const BIND = 26;

  function snap(value) {
    return Math.round((Number(value) || 0) / 20) * 20;
  }

  function terminalList(components) {
    const render = CADE.EditorRender;
    const list = [];
    if (!render) return list;

    components.forEach(function (component) {
      const def = CADE.Symbols.get(component.type);
      if (!def) return;

      def.terminals.forEach(function (terminal) {
        const point = render.terminalPoint(component, terminal.id);
        if (!point) return;
        list.push({
          component: component.id,
          terminal: terminal.id,
          x: point.x,
          y: point.y
        });
      });
    });

    return list;
  }

  function nearestTerminal(terminals, point) {
    let best = null;
    let distance = BIND;

    terminals.forEach(function (terminal) {
      const gap = Math.hypot(terminal.x - point[0], terminal.y - point[1]);
      if (gap <= distance) {
        distance = gap;
        best = terminal;
      }
    });

    return best;
  }

  function samePoint(a, b) {
    return a[0] === b[0] && a[1] === b[1];
  }

  /* Lleva una línea del plano a puntos de la rejilla, quitando los repetidos. */
  function toPoints(line, frame) {
    const points = [];

    (line || []).forEach(function (point) {
      const x = snap(frame.x(point[0]));
      const y = snap(frame.y(point[1]));
      const last = points[points.length - 1];
      if (last && last[0] === x && last[1] === y) return;
      points.push([x, y]);
    });

    return points.length > 1 ? points : null;
  }

  function indexPoint(index, point, slot, start) {
    const key = point[0] + ',' + point[1];
    if (!index.has(key)) index.set(key, []);
    index.get(key).push({ slot: slot, start: start });
  }

  /* Une los tramos que comparten un extremo. Un cable dibujado como varias
     LINE seguidas vuelve a ser un solo cable, así que puede conectar sus dos
     bornes. En una bifurcación (tres tramos en el mismo punto) no se adivina
     por dónde seguir: cada rama se queda como cable aparte. */
  function chain(paths) {
    const index = new Map();
    paths.forEach(function (path, slot) {
      /* Un cable cerrado empieza y acaba en el mismo punto: no se encadena ni
         se ofrece como pareja, o una rama abierta se lo tragaría entero. */
      if (samePoint(path[0], path[path.length - 1])) return;
      indexPoint(index, path[0], slot, true);
      indexPoint(index, path[path.length - 1], slot, false);
    });

    const used = new Array(paths.length).fill(false);
    const out = [];

    function match(point) {
      const list = index.get(point[0] + ',' + point[1]) || [];
      let found = null;
      let count = 0;

      list.forEach(function (entry) {
        if (used[entry.slot]) return;
        count += 1;
        found = entry;
      });

      return count === 1 ? found : null;
    }

    function extendTail(points) {
      let grown = points;
      let entry = match(grown[grown.length - 1]);

      while (entry) {
        used[entry.slot] = true;
        const other = paths[entry.slot];
        const tail = entry.start
          ? other.slice(1)
          : other.slice(0, other.length - 1).reverse();
        grown = grown.concat(tail);
        entry = match(grown[grown.length - 1]);
      }

      return grown;
    }

    function extendHead(points) {
      let grown = points;
      let entry = match(grown[0]);

      while (entry) {
        used[entry.slot] = true;
        const other = paths[entry.slot];
        const head = entry.start
          ? other.slice(1).reverse()
          : other.slice(0, other.length - 1);
        grown = head.concat(grown);
        entry = match(grown[0]);
      }

      return grown;
    }

    for (let slot = 0; slot < paths.length; slot += 1) {
      if (used[slot]) continue;
      used[slot] = true;

      const points = paths[slot];

      /* Una polilínea ya cerrada no se encadena: empieza y acaba en el mismo
         punto y repetir el tramo la rompería. */
      if (samePoint(points[0], points[points.length - 1])) {
        out.push(points.slice());
        continue;
      }

      out.push(extendHead(extendTail(points.slice())));
    }

    return out;
  }

  /* Pasa cada línea del plano a puntos de la rejilla y deja el cable listo
     para enganchar: tramos encadenados y, desde la fase 44, partidos por los
     puntos donde muere otro cable (una T). */
  function prepare(lines, frame) {
    const paths = [];

    (lines || []).forEach(function (line) {
      const points = toPoints(line, frame);
      if (points) paths.push(points);
    });

    const joined = chain(paths);

    return CADE.DxfJunctions ? CADE.DxfJunctions.split(joined) : joined;
  }

  /* Puntos donde un cable muere en mitad de otro y hace falta un borne de
     unión. Se miran antes de colocar ese borne, así que el punto todavía no
     tiene terminal. */
  function junctions(lines, components, frame) {
    if (!CADE.DxfJunctions) return [];
    return CADE.DxfJunctions.points(prepare(lines, frame), terminalList(components), BIND);
  }

  /* Pasa cada línea del plano a un cable ortogonal, con los extremos en la
     rejilla. Se llama antes de separar las piezas para que cada extremo vea
     los bornes donde estaban dibujados. */
  function bind(lines, components, frame) {
    const terminals = terminalList(components);
    const wires = [];
    let bound = 0;

    prepare(lines, frame).forEach(function (points) {
      const wire = {
        id: 'w-imp-' + (wires.length + 1),
        points: points,
        from: null,
        to: null
      };

      const first = nearestTerminal(terminals, points[0]);
      let last = nearestTerminal(terminals, points[points.length - 1]);

      /* Un trozo muy corto junto a un borne de unión puede acabar con sus dos
         extremos en el mismo terminal: se queda con uno, que ya conduce. */
      if (first && last && first.component === last.component &&
          first.terminal === last.terminal) {
        last = null;
      }

      if (first) {
        wire.from = { component: first.component, terminal: first.terminal };
        points[0] = [first.x, first.y];
        bound += 1;
      }

      if (last) {
        wire.to = { component: last.component, terminal: last.terminal };
        points[points.length - 1] = [last.x, last.y];
        bound += 1;
      }

      wires.push(wire);
    });

    return { wires: wires, bound: bound };
  }

  function obstacleBoxes(components, skip) {
    const render = CADE.EditorRender;
    const boxes = [];
    if (!render) return boxes;

    components.forEach(function (component) {
      if (skip.has(component.id)) return;
      const box = render.bounds(component);
      /* Mismo aire que el editor: debajo de la pieza vive su referencia. */
      boxes.push({ x: box.x, y: box.y, w: box.w, h: box.h + 18 });
    });

    return boxes;
  }

  /* Un cable con un extremo enganchado a una pieza que la separación movió se
     rehace desde el borne actual. Los cables que no se movieron conservan el
     trazado original del plano. Devuelve cuántos se han reajustado. */
  function follow(wires, components, before) {
    const render = CADE.EditorRender;
    if (!render) return 0;

    const byId = new Map();
    components.forEach(function (component) { byId.set(component.id, component); });

    const moved = new Set();
    components.forEach(function (component) {
      const previous = before.get(component.id);
      if (previous && (previous.x !== component.x || previous.y !== component.y)) {
        moved.add(component.id);
      }
    });

    let followed = 0;

    (wires || []).forEach(function (wire) {
      const fromMoved = wire.from ? moved.has(wire.from.component) : false;
      const toMoved = wire.to ? moved.has(wire.to.component) : false;
      if (!fromMoved && !toMoved) return;

      const first = wire.points[0];
      const last = wire.points[wire.points.length - 1];

      const start = wire.from
        ? render.terminalPoint(byId.get(wire.from.component), wire.from.terminal)
        : { x: first[0], y: first[1] };
      const end = wire.to
        ? render.terminalPoint(byId.get(wire.to.component), wire.to.terminal)
        : { x: last[0], y: last[1] };
      if (!start || !end) return;
      if (start.x === end.x && start.y === end.y) return;

      /* La pieza de cada extremo no es un obstáculo: el cable nace en su borde. */
      const skip = new Set();
      if (wire.from) skip.add(wire.from.component);
      if (wire.to) skip.add(wire.to.component);

      let path = render.route ? render.route(start, end, obstacleBoxes(components, skip)) : null;
      if (!path || !path.length) {
        path = render.orthogonalize ? render.orthogonalize([start, end]) : [end];
      }

      wire.points = [[start.x, start.y]].concat(path.map(function (point) {
        return [point.x, point.y];
      }));
      followed += 1;
    });

    return followed;
  }

  CADE.DxfWires = {
    bind: bind,
    follow: follow,
    junctions: junctions
  };
})(window);
