/* ==========================================================================
   MandoLab · cables del editor (fase 71, antes en editor-model.js)
   Qué debe esquivar un cable y cómo sigue a sus bornes cuando se mueve una
   pieza. El trazado está en editor-route.js.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const Render = CADE.EditorRender;
  const Editor = CADE.Editor;
  const state = Editor.state;
  const referencePoint = Editor.referencePoint;

  /* Rectángulos que un cable debe esquivar: las demás piezas, con un poco de
     aire extra para que no roce el trazo ni la referencia de debajo. */
  function obstacleRects(exclude) {
    const skip = exclude || [];

    return state.project.components.filter(function (component) {
      return skip.indexOf(component.id) === -1;
    }).map(function (component) {
      const box = Render.bounds(component);
      return { x: box.x, y: box.y, w: box.w, h: box.h + 18 };
    });
  }

  /* Las piezas que une un cable: puede tocar su borne, pero no entrar en el
     símbolo ni pasar por encima de sus otros bornes. */
  function ownRects(ids) {
    const rects = [];

    state.project.components.forEach(function (component) {
      if (ids.indexOf(component.id) === -1) return;
      const box = Render.bounds(component);
      rects.push({ x: box.x, y: box.y, w: box.w, h: box.h, own: true });
      Render.terminalPoints(component).forEach(function (point) {
        rects.push({ x: point.x - 1, y: point.y - 1, w: 2, h: 2, own: true, pin: true });
      });
    });

    return rects;
  }

  /* Tramos de los demás cables como guías suaves: no obligan a desviarse,
     pero la ruta prefiere no montarse encima de otro conductor. */
  function wireRects(excludeId) {
    const rects = [];

    state.project.wires.forEach(function (wire) {
      if (wire.id === excludeId || !wire.points) return;

      for (let index = 1; index < wire.points.length; index += 1) {
        const a = wire.points[index - 1];
        const b = wire.points[index];

        if (a[0] === b[0]) {
          rects.push({
            x: a[0] - 3, y: Math.min(a[1], b[1]), w: 6,
            h: Math.abs(b[1] - a[1]), soft: true
          });
        } else if (a[1] === b[1]) {
          rects.push({
            x: Math.min(a[0], b[0]), y: a[1] - 3,
            w: Math.abs(b[0] - a[0]), h: 6, soft: true
          });
        }
      }
    });

    return rects;
  }

  /* Cables sin ruta limpia posible: no se reintentan hasta que cambie algo. */
  const stuck = new WeakMap();

  /* Los extremos de un cable siguen a su terminal. Cuando una pieza se mueve
     o se rota, el cable se redibuja con una ruta limpia: antes conservaba los
     codos viejos y el trazo se estiraba en escalera tras cada arrastre. */
  function syncWires() {
    const boxes = state.project.components.map(function (component) {
      const box = Render.bounds(component);
      return { id: component.id, x: box.x, y: box.y, w: box.w, h: box.h + 18 };
    });

    let layout = '';
    const keyOf = function (wire) {
      layout = layout || boxes.map(function (box) { return [box.id, box.x, box.y, box.w, box.h]; }).join();
      return wire.points.join() + '|' + layout;
    };

    state.project.wires.forEach(function (wire) {
      if (!wire.points || wire.points.length < 2) return;

      const start = referencePoint(wire.from);
      const end = referencePoint(wire.to);
      if (!start && !end) return;

      const first = wire.points[0];
      const last = wire.points[wire.points.length - 1];
      const startMoved = start && (first[0] !== start.x || first[1] !== start.y);
      const endMoved = end && (last[0] !== end.x || last[1] !== end.y);
      const own = [wire.from && wire.from.component, wire.to && wire.to.component];
      const pieces = boxes.filter(function (box) { return own.indexOf(box.id) === -1; });

      /* Sin movimiento no se toca: así se conservan los codos añadidos a
         mano. La excepción es un cable que se ha quedado debajo de una pieza
         colocada después: ese se redibuja para esquivarla. */
      if (!startMoved && !endMoved && (!Render.pathHitsObstacles(wire.points, pieces) ||
          stuck.get(wire) === keyOf(wire))) return;

      const kept = Render.trimPath(wire.points, start, end);
      if (kept && kept.length > 1) {
        const path = kept.map(function (point) { return [point.x, point.y]; });
        const ends = [path[0], path[path.length - 1]].map(String);
        const walls = pieces.concat(ownRects(own).filter(function (rect) {
          return !rect.pin || ends.indexOf(String([rect.x + 1, rect.y + 1])) === -1;
        }));
        if (!Render.pathHitsObstacles(path, walls)) {
          wire.points = path;
          return;
        }
      }

      const obstacles = pieces.concat(ownRects(own), wireRects(wire.id));
      let points;

      if (start && end) {
        points = [start].concat(Render.route(start, end, obstacles));
      } else if (start) {
        points = [start].concat(Render.route(start, { x: last[0], y: last[1] }, obstacles));
      } else {
        points = [{ x: first[0], y: first[1] }].concat(
          Render.route({ x: first[0], y: first[1] }, end, obstacles)
        );
      }

      const clean = Render.orthogonalize(points);
      /* Dos bornes en el mismo punto siguen unidos: el cable mide cero, pero
         no puede quedarse en un solo punto o se perdería al guardar. */
      if (clean.length === 1) clean.push(clean[0]);
      wire.points = clean.map(function (point) {
        return [point.x, point.y];
      });
      if (Render.pathHitsObstacles(wire.points, pieces)) stuck.set(wire, keyOf(wire));
    });
  }

  /* Longitud, sección y material de uno o varios cables. Sin datos el cable
     vuelve a ser ideal. */
  function setCable(ids, cable) {
    const wires = Editor.whole().wires.filter(function (wire) { return ids.indexOf(wire.id) !== -1; });
    if (!wires.length) return;
    Editor.pushHistory('cable:' + ids.join(','));
    wires.forEach(function (wire) {
      if (cable) wire.cable = Object.assign({}, cable);
      else delete wire.cable;
    });
    Editor.emitSelection();
    Editor.emitChange('edit');
  }

  Editor.setCable = setCable;
  Editor.obstacleRects = obstacleRects;
  Editor.ownRects = ownRects;
  Editor.wireRects = wireRects;
  Editor.syncWires = syncWires;
})(window);
