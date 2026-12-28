/* ==========================================================================
   MandoLab · unión en T desde el editor (fase 45)
   Al cablear, un clic en mitad de un cable coloca un borne de unión y parte
   el cable en dos: las tres ramas quedan unidas en el borne 1, igual que al
   importar un DXF. Este módulo resuelve el punto, el borne y la partición;
   el gesto y el cable en curso viven en editor.js.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const Render = CADE.EditorRender;
  const Editor = CADE.Editor = CADE.Editor || {};
  const state = Editor.state;

  const STEP = 20;   /* un paso de rejilla */
  const NEAR = 20;   /* un terminal real más cerca estorba */
  const SIZE = 40;   /* el borne mide 40 × 40 */

  /* Rectángulo del borne que deja su borne 1 justo en el punto. La rotación
     aparta el cuerpo del cable: 270 lo sube, 90 lo baja, 0 lo lleva a la
     derecha y 180 a la izquierda. */
  function boxAt(point, rotation) {
    if (rotation === 90) return { x: point.x - 20, y: point.y, w: SIZE, h: SIZE };
    if (rotation === 180) return { x: point.x - 40, y: point.y - 20, w: SIZE, h: SIZE };
    if (rotation === 270) return { x: point.x - 20, y: point.y - 40, w: SIZE, h: SIZE };
    return { x: point.x, y: point.y - 20, w: SIZE, h: SIZE };
  }

  function overlaps(box, components) {
    return components.some(function (component) {
      const other = Render.bounds(component);
      return box.x < other.x + other.w && box.x + box.w > other.x &&
        box.y < other.y + other.h && box.y + box.h > other.y;
    });
  }

  /* Lado libre del cable para el cuerpo del borne; si los dos están ocupados,
     se queda con el primero (arriba o a la derecha). */
  function placeSpot(point, horizontal, components) {
    const options = horizontal ? [270, 90] : [0, 180];
    const free = options.find(function (rotation) {
      return !overlaps(boxAt(point, rotation), components);
    });
    const rotation = free || options[0];

    return { rotation: rotation, origin: { x: boxAt(point, rotation).x, y: boxAt(point, rotation).y } };
  }

  /* Punto de la rejilla dentro de un tramo recto y a un paso de sus extremos:
     así las dos mitades del cable tienen recorrido. */
  function spotOnSegment(a, b, target) {
    const horizontal = a.y === b.y;
    const vertical = a.x === b.x;

    if (!horizontal && !vertical) return null;

    if (horizontal) {
      const min = Math.min(a.x, b.x);
      const max = Math.max(a.x, b.x);
      const x = Render.snap(target.x);
      if (x - min < STEP || max - x < STEP) return null;
      return { x: x, y: a.y, horizontal: true };
    }

    const min = Math.min(a.y, b.y);
    const max = Math.max(a.y, b.y);
    const y = Render.snap(target.y);
    if (y - min < STEP || max - y < STEP) return null;
    return { x: a.x, y: y, horizontal: false };
  }

  /* Tramo del cable más cercano al clic. Devuelve también si va horizontal,
     que es lo que decide hacia dónde se aparta el borne. */
  function locate(wire, world) {
    const points = wire.points || [];
    const target = Render.snapPoint(world);
    let best = null;

    for (let index = 0; index < points.length - 1; index += 1) {
      const a = { x: Number(points[index][0]) || 0, y: Number(points[index][1]) || 0 };
      const b = { x: Number(points[index + 1][0]) || 0, y: Number(points[index + 1][1]) || 0 };
      const spot = spotOnSegment(a, b, target);
      if (!spot) continue;

      const distance = Math.abs(spot.x - target.x) + Math.abs(spot.y - target.y);
      if (!best || distance < best.distance) {
        best = {
          index: index,
          point: { x: spot.x, y: spot.y },
          horizontal: spot.horizontal,
          distance: distance
        };
      }
    }

    return best;
  }

  /* Un terminal de verdad a un paso del punto: ahí manda el terminal, no un
     borne nuevo encima. */
  function terminalNear(point, components) {
    return components.some(function (component) {
      return Render.terminalPoints(component).some(function (terminal) {
        return Math.abs(terminal.x - point.x) <= NEAR && Math.abs(terminal.y - point.y) <= NEAR;
      });
    });
  }

  function junctionAt(point) {
    return state.project.components.find(function (component) {
      if (component.type !== 'borne') return false;
      const first = Render.terminalPoint(component, '1');
      return Boolean(first) && first.x === point.x && first.y === point.y;
    }) || null;
  }

  /* Prepara la unión sin tocar el proyecto: devuelve el tramo, el punto y el
     sitio del borne, o null si el clic no sirve. */
  function plan(wireId, world) {
    const wire = Editor.findWire(wireId);
    if (!wire) return null;

    const spot = locate(wire, world);
    if (!spot) return null;

    const components = state.project.components;
    const existing = junctionAt(spot.point);

    /* Un borne de unión que ya estaba en el punto se reutiliza; cualquier otro
       terminal a un paso estorba. */
    if (!existing && terminalNear(spot.point, components)) return null;

    const place = existing
      ? { rotation: existing.rotation, origin: { x: existing.x, y: existing.y } }
      : placeSpot(spot.point, spot.horizontal, components);

    return {
      wireId: wire.id,
      index: spot.index,
      point: spot.point,
      existing: existing ? existing.id : null,
      x: place.origin.x,
      y: place.origin.y,
      rotation: place.rotation
    };
  }

  function copyPoint(point) {
    return [Number(point[0]) || 0, Number(point[1]) || 0];
  }

  function copyRef(reference) {
    return reference ? { component: reference.component, terminal: reference.terminal } : null;
  }

  /* Parte el cable por el punto: la primera mitad conserva el origen y la
     segunda el destino, y las dos acaban en el borne 1. */
  function split(wire, index, point, junctionId) {
    const at = state.project.wires.indexOf(wire);
    if (at === -1) return;

    const points = wire.points || [];
    const first = {
      id: utils.uid('w'),
      points: points.slice(0, index + 1).map(copyPoint).concat([[point.x, point.y]]),
      from: copyRef(wire.from),
      to: { component: junctionId, terminal: '1' }
    };
    const second = {
      id: utils.uid('w'),
      points: [[point.x, point.y]].concat(points.slice(index + 1).map(copyPoint)),
      from: { component: junctionId, terminal: '1' },
      to: copyRef(wire.to)
    };

    CADE.ProjectExtra.splitCable(wire, first, second);
    state.project.wires.splice(at, 1, first, second);
  }

  /* Coloca el borne (o reutiliza el que ya estaba en el punto) y parte el
     cable. El historial y el aviso los pone editor.js, que también cierra el
     cable en curso. */
  function apply(info) {
    const wire = Editor.findWire(info.wireId);
    if (!wire) return null;

    let junction = info.existing ? Editor.findComponent(info.existing) : null;

    if (!junction) {
      junction = Editor.addComponent('borne', info.x, info.y);
      junction.rotation = info.rotation;
    }

    split(wire, info.index, info.point, junction.id);
    return junction;
  }

  Editor.junctionPlan = plan;
  Editor.junctionApply = apply;
})(window);
