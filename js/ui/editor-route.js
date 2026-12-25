/* ==========================================================================
   MandoLab · rejilla y enrutado de cables (fase 66)
   Rejilla de 20 px, codos ortogonales y ruta de un cable esquivando las
   piezas. Completa `CADE.EditorRender`, que se define en editor-render.js;
   se carga justo después. Sin estado: todo son funciones puras.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  /* Rejilla --------------------------------------------------------------- */
  function snap(value) {
    return Math.round((Number(value) || 0) / 20) * 20;
  }

  function snapPoint(point) {
    return { x: snap(point.x), y: snap(point.y) };
  }

  /* Codo ortogonal entre dos puntos. */
  function elbow(from, to) {
    if (from.x === to.x || from.y === to.y) return { x: to.x, y: to.y };
    return Math.abs(to.x - from.x) >= Math.abs(to.y - from.y)
      ? { x: to.x, y: from.y }
      : { x: from.x, y: to.y };
  }

  /* Canales por los que puede pasar una ruta en Z: cuartos de la distancia
     y un par de calles por fuera, siempre sobre la rejilla. */
  function channels(a, b) {
    const min = Math.min(a, b);
    const max = Math.max(a, b);
    const span = max - min;

    if (span <= 0) return [];

    const values = [
      snap(min + span * 0.25),
      snap(min + span * 0.5),
      snap(min + span * 0.75),
      snap(min - 40),
      snap(max + 40),
      snap(min - 80),
      snap(max + 80),
      snap(min - 120),
      snap(max + 120)
    ];

    return values.filter(function (value, index) {
      return value !== a && value !== b && values.indexOf(value) === index;
    });
  }

  /* ¿Un tramo recto cruza el rectángulo? Se usa para puntuar rutas. */
  function segmentHitsRect(a, b, rect, margin) {
    const x1 = Math.min(a.x, b.x);
    const x2 = Math.max(a.x, b.x);
    const y1 = Math.min(a.y, b.y);
    const y2 = Math.max(a.y, b.y);

    return x1 < rect.x + rect.w + margin && x2 > rect.x - margin &&
      y1 < rect.y + rect.h + margin && y2 > rect.y - margin;
  }

  function cleanPath(from, path) {
    const points = [from].concat(path || []);
    const result = [];

    points.forEach(function (point) {
      const last = result[result.length - 1];
      if (!last || last.x !== point.x || last.y !== point.y) result.push(point);
    });

    return result.slice(1);
  }

  /* ¿La ruta guardada cruza alguna pieza? Sirve para redibujar un cable que
     se quedó debajo de un componente colocado después. Las guías suaves
     (otros cables) no cuentan: solo se usan para preferir otra ruta. */
  function pathHitsObstacles(points, obstacles) {
    for (let index = 1; index < (points || []).length; index += 1) {
      const a = { x: points[index - 1][0], y: points[index - 1][1] };
      const b = { x: points[index][0], y: points[index][1] };

      const hit = (obstacles || []).some(function (rect) {
        if (rect.soft) return false;
        return segmentHitsRect(a, b, rect, rect.own ? 0 : 6);
      });

      if (hit) return true;
    }

    return false;
  }

  /* Las piezas que une el cable (`own`) se tocan en su borne, así que solo
     cuenta entrar en ellas. Ir pegado a su borde se permite, pero penaliza. */
  const OWN_COST = 5000;

  function ownCost(a, b, rect) {
    if (segmentHitsRect(a, b, rect, 0)) return OWN_COST;
    if (rect.pin || !segmentHitsRect(a, b, rect, 1)) return 0;

    const along = a.x === b.x
      ? Math.min(Math.max(a.y, b.y), rect.y + rect.h) - Math.max(Math.min(a.y, b.y), rect.y)
      : Math.min(Math.max(a.x, b.x), rect.x + rect.w) - Math.max(Math.min(a.x, b.x), rect.x);
    return along > 0 ? 60 : 0;
  }

  /* Las rutas que se comparan repiten las mismas calles: los obstáculos que
     toca cada una se buscan una sola vez y después solo se miran esos. */
  function byLane(obstacles) {
    const lanes = {};

    return function (a, b) {
      const vertical = a.x === b.x;
      const at = vertical ? a.x : a.y;
      const key = (vertical ? 'x' : 'y') + at;

      if (!lanes[key]) {
        lanes[key] = (obstacles || []).filter(function (rect) {
          const low = vertical ? rect.x : rect.y;
          return at > low - 6 && at < low + (vertical ? rect.w : rect.h) + 6;
        });
      }
      return lanes[key];
    };
  }

  /* `near` da los obstáculos de cada tramo. Con `limit` se deja de sumar en cuanto la ruta ya no puede ganar. */
  function pathCost(from, path, near, limit) {
    const points = [from].concat(path);
    let cost = (points.length - 2) * 10;

    for (let index = 1; index < points.length; index += 1) {
      if (cost >= limit) return cost;
      const a = points[index - 1];
      const b = points[index];
      cost += Math.abs(b.x - a.x) + Math.abs(b.y - a.y);

      const obstacles = near(a, b);
      for (let r = 0; r < obstacles.length; r += 1) {
        const rect = obstacles[r];
        if (rect.own) {
          cost += ownCost(a, b, rect);
        } else if (segmentHitsRect(a, b, rect, rect.soft ? 3 : 6)) {
          cost += rect.soft ? 240 : 10000;
          if (cost >= limit) return cost;
        }
      }
    }

    return cost;
  }

  /* Canales a un lado y a otro de una línea recta, para rodear una pieza
     cuando el cable va en horizontal o en vertical. */
  function detourChannels(value) {
    const values = [-40, 40, -80, 80, -120, 120, -160, 160].map(function (offset) {
      return snap(value + offset);
    });

    return values.filter(function (item, index) {
      return values.indexOf(item) === index;
    });
  }

  /* Calles para rodear las piezas propias: a uno y dos pasos de cada borde
     (la referencia va debajo) y la mitad del camino. */
  function lanes(a, b, own, axis, size) {
    const values = [snap((a + b) / 2)];

    own.forEach(function (rect) {
      if (rect.pin) return;
      const low = rect[axis];
      const high = low + rect[size];
      values.push(snap(low - 20), snap(low - 40), snap(high + 20), snap(high + 40));
    });

    return values.filter(function (value, index) {
      return value !== a && value !== b && values.indexOf(value) === index;
    });
  }

  /* Rutas por esas calles: de tres y cuatro tramos o, con `long`, de cinco. */
  function detours(start, end, own, long) {
    const xs = lanes(start.x, end.x, own, 'x', 'w');
    const ys = lanes(start.y, end.y, own, 'y', 'h');
    const list = [];

    if (!long) {
      xs.forEach(function (x) {
        list.push([{ x: x, y: start.y }, { x: x, y: end.y }, end]);
      });
      ys.forEach(function (y) {
        list.push([{ x: start.x, y: y }, { x: end.x, y: y }, end]);
      });
    }

    xs.forEach(function (x) {
      ys.forEach(function (y) {
        if (!long) {
          list.push([{ x: x, y: start.y }, { x: x, y: y }, { x: end.x, y: y }, end]);
          list.push([{ x: start.x, y: y }, { x: x, y: y }, { x: x, y: end.y }, end]);
          return;
        }

        xs.forEach(function (other) {
          if (other === x) return;
          list.push([{ x: x, y: start.y }, { x: x, y: y }, { x: other, y: y },
            { x: other, y: end.y }, end]);
        });
        ys.forEach(function (other) {
          if (other === y) return;
          list.push([{ x: start.x, y: y }, { x: x, y: y }, { x: x, y: other },
            { x: end.x, y: other }, end]);
        });
      });
    });

    return list;
  }

  /* Busca un rodeo mejor que `found` ({ path, cost }) y lo devuelve. Se
     empieza por los más cortos y se para en cuanto la longitud sola ya
     supera al mejor encontrado. */
  function bestDetour(start, end, near, own, found, long) {
    const nearOwn = byLane(own);
    const options = detours(start, end, own, long).map(function (option) {
      const path = cleanPath(start, option);
      return { path: path, base: pathCost(start, path, nearOwn) };
    }).sort(function (a, b) { return a.base - b.base; });

    let best = found.path;
    let bestCost = found.cost;

    for (let index = 0; index < options.length; index += 1) {
      if (options[index].base >= bestCost) break;
      const total = pathCost(start, options[index].path, near, bestCost);
      if (total < bestCost) {
        best = options[index].path;
        bestCost = total;
      }
    }

    return { path: best, cost: bestCost };
  }

  /* Puntos que faltan para llegar de `from` a `to` en ángulo recto.
     Con `obstacles` (rectángulos de otros componentes) prueba varias rutas
     en L y en Z y elige la que menos cruza, para que el cable no se meta
     por debajo de las piezas. Los marcados con `own` son las piezas que une
     el propio cable: si las rutas simples las atraviesan, se busca un rodeo. */
  function route(from, to, rects) {
    const start = { x: Number(from.x) || 0, y: Number(from.y) || 0 };
    const end = { x: Number(to.x) || 0, y: Number(to.y) || 0 };

    if (start.x === end.x && start.y === end.y) return [];

    /* Los bornes donde empieza y acaba el cable no estorban. */
    const obstacles = (rects || []).filter(function (rect) {
      return !rect.pin || ![start, end].some(function (point) {
        return point.x === rect.x + rect.w / 2 && point.y === rect.y + rect.h / 2;
      });
    });

    const straight = start.x === end.x || start.y === end.y;
    if (straight && !pathHitsObstacles(
      [[start.x, start.y], [end.x, end.y]], obstacles
    )) {
      return [end];
    }

    const options = [];

    if (start.x !== end.x && start.y !== end.y) {
      options.push([{ x: end.x, y: start.y }, end]);
      options.push([{ x: start.x, y: end.y }, end]);

      channels(start.x, end.x).forEach(function (x) {
        options.push([{ x: x, y: start.y }, { x: x, y: end.y }, end]);
      });

      channels(start.y, end.y).forEach(function (y) {
        options.push([{ x: start.x, y: y }, { x: end.x, y: y }, end]);
      });
    } else if (start.y === end.y) {
      detourChannels(start.y).forEach(function (y) {
        options.push([{ x: start.x, y: y }, { x: end.x, y: y }, end]);
      });
    } else {
      detourChannels(start.x).forEach(function (x) {
        options.push([{ x: x, y: start.y }, { x: x, y: end.y }, end]);
      });
    }

    const near = byLane(obstacles);
    let best = cleanPath(start, options[0]);
    let bestCost = pathCost(start, best, near);

    options.slice(1).forEach(function (option) {
      const path = cleanPath(start, option);
      const cost = pathCost(start, path, near, bestCost);
      if (cost < bestCost) {
        best = path;
        bestCost = cost;
      }
    });

    if (bestCost >= OWN_COST) {
      const own = obstacles.filter(function (rect) { return rect.own; });
      if (own.length) {
        let found = { path: best, cost: bestCost };
        found = bestDetour(start, end, near, own, found, false);
        if (found.cost >= OWN_COST) found = bestDetour(start, end, near, own, found, true);
        best = found.path;
      }
    }

    return best;
  }

  /* Si un extremo se ha movido a lo largo de su último tramo, basta con
     recortarlo: así se conservan los codos hechos a mano. Devuelve null si
     el extremo nuevo queda fuera de ese tramo. */
  function trimPath(points, start, end) {
    let list = points.map(function (point) { return { x: point[0], y: point[1] }; });

    /* Dos vueltas: primero mira el final y luego el principio, y al dar la
       vuelta dos veces la lista queda en su orden. */
    [end, start].forEach(function (target) {
      if (!list) return;
      list.reverse();
      if (!target) return;

      const tip = list[0].x === target.x && list[0].y === target.y ? null : list[0];
      if (!tip) return;
      const next = list[1];
      const inside = segmentHitsRect(tip, next, { x: target.x, y: target.y, w: 0, h: 0 }, 0.5) &&
        (tip.x === next.x || tip.y === next.y);
      list = inside && list.length > 1 ? [target].concat(list.slice(1)) : null;
      if (list && list.length > 2 && list[0].x === list[1].x && list[0].y === list[1].y) list.shift();
    });

    return list;
  }

  /* Inserta codos donde haya tramos diagonales. Es idempotente. */
  function orthogonalize(points) {
    const result = [];

    (points || []).forEach(function (point) {
      const current = { x: Number(point.x) || 0, y: Number(point.y) || 0 };
      const last = result[result.length - 1];

      if (last) {
        if (last.x === current.x && last.y === current.y) return;
        if (last.x !== current.x && last.y !== current.y) result.push(elbow(last, current));
      }

      result.push(current);
    });

    return result;
  }

  function rectsIntersect(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  Object.assign(CADE.EditorRender, {
    snap: snap,
    snapPoint: snapPoint,
    elbow: elbow,
    route: route,
    trimPath: trimPath,
    orthogonalize: orthogonalize,
    rectsIntersect: rectsIntersect,
    pathHitsObstacles: pathHitsObstacles
  });
})(window);
