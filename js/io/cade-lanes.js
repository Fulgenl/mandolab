/* ==========================================================================
   MandoLab · carriles de respaldo del enrutado importado (fase 50)
   Se aparta un tramo del trazado del editor a un carril paralelo y se unen
   sus extremos con patas. Solo se usa si el A* de CADE.CadRoute no encuentra
   camino en la rejilla (bornes fuera de rejilla o corredores cerrados).
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  const LANES = [20, -20, 40, -40, 60, -60, 80, -80, 100, -100, 120, -120, 160, -160, 200, -200];

  function cleanPath(points) {
    return CADE.CadRoute ? CADE.CadRoute.cleanPath(points) : points;
  }

  function pathCrosses(from, path, segments, net) {
    return CADE.CadRoute ? CADE.CadRoute.pathCrosses(from, path, segments, net) : false;
  }

  function pathLength(from, path) {
    return CADE.CadRoute ? CADE.CadRoute.pathLength(from, path) : 0;
  }

  function laneOptions(from, path, offset) {
    const full = cleanPath([from].concat(path || []));
    const options = [];

    for (let i = 1; i < full.length; i++) {
      const a = full[i - 1];
      const b = full[i];
      const horizontal = a.y === b.y;
      const vertical = a.x === b.x;
      if (horizontal === vertical) continue;

      const a2 = horizontal ? { x: a.x, y: a.y + offset } : { x: a.x + offset, y: a.y };
      const b2 = horizontal ? { x: b.x, y: b.y + offset } : { x: b.x + offset, y: b.y };
      const before = full[i - 2];
      const after = full[i + 1];
      const isLast = i === full.length - 1;

      if (before && before.x !== a2.x && before.y !== a2.y) continue;
      if (!isLast && after && after.x !== b2.x && after.y !== b2.y) continue;

      let shifted = full.slice(0, i).concat([a2, b2]);
      if (isLast) shifted.push(b);
      else shifted = shifted.concat(full.slice(i + 1));

      const clean = cleanPath(shifted).slice(1);
      if (clean.length > 1) options.push(clean);
    }

    return options;
  }

  function obstacleHits(from, path, obstacles) {
    const render = CADE.EditorRender;
    let hits = 0;
    let previous = from;

    (path || []).forEach(function (point) {
      if (render.pathHitsObstacles([[previous.x, previous.y], [point.x, point.y]], obstacles)) {
        hits += 1;
      }
      previous = point;
    });

    return hits;
  }

  function laneRoute(from, to, obstacles, segments, path, net) {
    const baseHits = obstacleHits(from, path || [], obstacles);
    let best = null;

    function search(current, depth) {
      const options = [];

      LANES.forEach(function (offset) {
        laneOptions(from, current, offset).forEach(function (candidate) {
          const hits = obstacleHits(from, candidate, obstacles);
          if (hits > baseHits) return;
          const length = pathLength(from, candidate);
          if (best && hits >= best.hits && length >= best.cost) return;
          options.push({ path: candidate, hits: hits, cost: length });
        });
      });

      options.forEach(function (option) {
        if (!pathCrosses(from, option.path, segments, net)) {
          if (!best || option.hits < best.hits ||
              (option.hits === best.hits && option.cost < best.cost)) {
            best = option;
          }
        } else if (depth > 1) {
          search(option.path, depth - 1);
        }
      });
    }

    search(path || [], 2);
    return best ? best.path : null;
  }

  CADE.CadLanes = {
    laneRoute: laneRoute,
    laneOptions: laneOptions
  };
})(window);
