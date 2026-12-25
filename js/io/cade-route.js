/* ==========================================================================
   MandoLab · enrutado de los cables importados (fase 50)
   Busca el trazado de cada cable sobre la rejilla de 20 px esquivando las
   cajas de las piezas y, a ser posible, sin montarse sobre otro cable. Si la
   rejilla no da camino, cae al enrutado del editor y a los carriles
   (CADE.CadLanes, en cade-lanes.js).
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const STEP = 20;
  const MARGIN = 6;          /* el mismo aire que usa el editor con las piezas */
  const TURN = 40;           /* coste de un codo */
  const OVERLAP = 100000;    /* montarse sobre otro cable se evita casi siempre */
  const BODY = 4000;         /* atravesar el cuerpo de la pieza propia */
  const TERMINAL = 3000;     /* pisar otro borne de la pieza propia */

  /* Tramos de un cable con su red: dos cables de la misma red pueden
     montarse uno sobre otro sin problema; los de otra red, no. */
  function segmentsOf(from, path, net) {
    const segments = [];
    let previous = { x: from.x, y: from.y };

    (path || []).forEach(function (point) {
      if (previous.x !== point.x || previous.y !== point.y) {
        segments.push({ a: previous, b: point, net: net });
      }
      previous = point;
    });

    return segments;
  }

  function segmentOverlap(s, t) {
    const sFlat = s.a.y === s.b.y;
    const tFlat = t.a.y === t.b.y;
    if (sFlat !== tFlat) return false;

    if (sFlat) {
      if (Math.abs(s.a.y - t.a.y) > 1) return false;
      const lo = Math.max(Math.min(s.a.x, s.b.x), Math.min(t.a.x, t.b.x));
      const hi = Math.min(Math.max(s.a.x, s.b.x), Math.max(t.a.x, t.b.x));
      return hi - lo > 4;
    }

    if (Math.abs(s.a.x - t.a.x) > 1) return false;
    const lo = Math.max(Math.min(s.a.y, s.b.y), Math.min(t.a.y, t.b.y));
    const hi = Math.min(Math.max(s.a.y, s.b.y), Math.max(t.a.y, t.b.y));
    return hi - lo > 4;
  }

  function sameNet(segment, net) {
    return net !== undefined && segment.net === net;
  }

  function pathCrosses(from, path, segments, net) {
    const own = segmentsOf(from, path, net);
    return own.some(function (segment) {
      return segments.some(function (other) {
        return !sameNet(other, net) && segmentOverlap(segment, other);
      });
    });
  }

  function pathLength(from, path) {
    let total = 0;
    let previous = from;

    (path || []).forEach(function (point) {
      total += Math.abs(point.x - previous.x) + Math.abs(point.y - previous.y);
      previous = point;
    });

    return total;
  }

  function pointList(from, path) {
    return [[from.x, from.y]].concat((path || []).map(function (point) {
      return [point.x, point.y];
    }));
  }

  function cleanPath(points) {
    const out = [];
    points.forEach(function (point) {
      const last = out[out.length - 1];
      if (last && last.x === point.x && last.y === point.y) return;
      if (out.length >= 2) {
        const previous = out[out.length - 2];
        if ((previous.x === last.x && last.x === point.x) ||
            (previous.y === last.y && last.y === point.y)) {
          out[out.length - 1] = point;
          return;
        }
      }
      out.push(point);
    });
    return out;
  }

  /* ¿El tramo entre dos puntos de la rejilla cruza una pieza? */
  function edgeBlocked(a, b, obstacles) {
    const x1 = Math.min(a.x, b.x);
    const x2 = Math.max(a.x, b.x);
    const y1 = Math.min(a.y, b.y);
    const y2 = Math.max(a.y, b.y);

    for (let index = 0; index < obstacles.length; index += 1) {
      const rect = obstacles[index];
      if (rect.soft) continue;
      if (x1 < rect.x + rect.w + MARGIN && x2 > rect.x - MARGIN &&
          y1 < rect.y + rect.h + MARGIN && y2 > rect.y - MARGIN) {
        return true;
      }
    }

    return false;
  }

  /* Cuántos cables de otra red se montarían sobre este tramo. */
  function overlapCount(a, b, segments, net) {
    let count = 0;
    const flat = a.y === b.y;

    for (let index = 0; index < segments.length; index += 1) {
      const other = segments[index];
      if (sameNet(other, net)) continue;
      if ((other.a.y === other.b.y) !== flat) continue;
      if (segmentOverlap({ a: a, b: b }, other)) count += 1;
    }

    return count;
  }

  /* La pieza de la que sale o a la que llega el cable no es un obstáculo duro
     (el borne está en su borde o dentro de su caja), pero el cable no debe
     cruzar su cuerpo ni pasar por encima de sus otros bornes. */
  function ownObstacles(ends) {
    const render = CADE.EditorRender;
    const boxes = [];
    const terminals = [];

    (ends || []).forEach(function (end) {
      if (!end || !end.component || !render) return;
      const box = render.bounds(end.component);
      boxes.push({ x: box.x, y: box.y, w: box.w, h: box.h });
      if (!render.terminalPoints) return;
      render.terminalPoints(end.component).forEach(function (point) {
        if (point.component === end.component.id && point.terminal === end.terminal) return;
        terminals.push({ x: point.x, y: point.y });
      });
    });

    return { boxes: boxes, terminals: terminals };
  }

  function insideBox(x, y, box) {
    return x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h;
  }

  function crossesPoint(a, b, point) {
    if (a.y === b.y) {
      if (point.y !== a.y) return false;
      return point.x >= Math.min(a.x, b.x) && point.x <= Math.max(a.x, b.x);
    }
    if (a.x !== b.x || point.x !== a.x) return false;
    return point.y >= Math.min(a.y, b.y) && point.y <= Math.max(a.y, b.y);
  }

  function ownPenalty(a, b, own) {
    if (!own) return 0;
    let cost = 0;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };

    own.boxes.forEach(function (box) {
      if (insideBox(mid.x, mid.y, box)) cost += BODY;
    });
    own.terminals.forEach(function (point) {
      if (crossesPoint(a, b, point)) cost += TERMINAL;
    });

    return cost;
  }

  /* Montículo binario de prioridad para A*: guarda pares (coste, estado). */
  function Heap() {
    this.costs = [];
    this.states = [];
  }

  Heap.prototype.push = function (cost, state) {
    const costs = this.costs;
    const states = this.states;
    let slot = costs.length;
    costs.push(cost);
    states.push(state);

    while (slot > 0) {
      const parent = (slot - 1) >> 1;
      if (costs[parent] <= cost) break;
      costs[slot] = costs[parent];
      states[slot] = states[parent];
      slot = parent;
    }

    costs[slot] = cost;
    states[slot] = state;
  };

  Heap.prototype.pop = function () {
    const costs = this.costs;
    const states = this.states;
    const topCost = costs[0];
    const topState = states[0];
    const lastCost = costs.pop();
    const lastState = states.pop();

    if (costs.length) {
      let slot = 0;
      const size = costs.length;
      while (true) {
        let child = slot * 2 + 1;
        if (child >= size) break;
        if (child + 1 < size && costs[child + 1] < costs[child]) child += 1;
        if (costs[child] >= lastCost) break;
        costs[slot] = costs[child];
        states[slot] = states[child];
        slot = child;
      }
      costs[slot] = lastCost;
      states[slot] = lastState;
    }

    return { cost: topCost, state: topState };
  };

  Heap.prototype.empty = function () {
    return this.costs.length === 0;
  };

  /* A* sobre la rejilla de 20 px. El estado incluye la dirección para contar
     los codos; el coste suma metros, codos y solapes con otros cables. */
  function gridRoute(start, end, obstacles, segments, net, own) {
    if (start.x % STEP || start.y % STEP || end.x % STEP || end.y % STEP) return null;

    const hard = obstacles.filter(function (rect) { return !rect.soft; });
    let minX = Math.min(start.x, end.x);
    let maxX = Math.max(start.x, end.x);
    let minY = Math.min(start.y, end.y);
    let maxY = Math.max(start.y, end.y);

    hard.forEach(function (rect) {
      minX = Math.min(minX, rect.x);
      maxX = Math.max(maxX, rect.x + rect.w);
      minY = Math.min(minY, rect.y);
      maxY = Math.max(maxY, rect.y + rect.h);
    });

    minX = Math.floor(minX / STEP) * STEP - 40;
    maxX = Math.ceil(maxX / STEP) * STEP + 40;
    minY = Math.floor(minY / STEP) * STEP - 40;
    maxY = Math.ceil(maxY / STEP) * STEP + 40;

    const cols = Math.round((maxX - minX) / STEP) + 1;
    const rows = Math.round((maxY - minY) / STEP) + 1;
    const count = cols * rows;
    const startNode = ((start.y - minY) / STEP) * cols + (start.x - minX) / STEP;
    const endNode = ((end.y - minY) / STEP) * cols + (end.x - minX) / STEP;
    if (startNode === endNode) return [];

    const dirs = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
    const cost = new Float64Array(count * 4).fill(Infinity);
    const parent = new Int32Array(count * 4).fill(-1);
    const closed = new Uint8Array(count * 4);
    const heap = new Heap();
    const pointOf = function (node) {
      const col = node % cols;
      const row = (node - col) / cols;
      return { x: minX + col * STEP, y: minY + row * STEP };
    };
    const goal = { x: end.x, y: end.y };
    const extraCost = function (a, b) {
      return overlapCount(a, b, segments, net) * OVERLAP + ownPenalty(a, b, own);
    };

    for (let dir = 0; dir < 4; dir += 1) {
      const next = { x: start.x + dirs[dir].x * STEP, y: start.y + dirs[dir].y * STEP };
      if (next.x < minX || next.x > maxX || next.y < minY || next.y > maxY) continue;
      if (edgeBlocked(start, next, hard)) continue;
      const node = ((next.y - minY) / STEP) * cols + (next.x - minX) / STEP;
      const state = node * 4 + dir;
      const step = STEP + extraCost(start, next);
      const total = step + Math.abs(goal.x - next.x) + Math.abs(goal.y - next.y);
      cost[state] = step;
      heap.push(total, state);
    }

    while (!heap.empty()) {
      const top = heap.pop();
      const state = top.state;
      if (closed[state]) continue;
      closed[state] = 1;

      const node = state >> 2;
      const dir = state & 3;
      if (node === endNode) {
        const points = [];
        let current = state;
        while (current !== -1) {
          points.push(pointOf(current >> 2));
          current = parent[current];
        }
        points.reverse();
        return cleanPath([start].concat(points)).slice(1);
      }

      const here = pointOf(node);
      for (let turn = 0; turn < 4; turn += 1) {
        const next = { x: here.x + dirs[turn].x * STEP, y: here.y + dirs[turn].y * STEP };
        if (next.x < minX || next.x > maxX || next.y < minY || next.y > maxY) continue;
        if (edgeBlocked(here, next, hard)) continue;
        const nextNode = ((next.y - minY) / STEP) * cols + (next.x - minX) / STEP;
        const nextState = nextNode * 4 + turn;
        if (closed[nextState]) continue;
        const extra = STEP + (turn === dir ? 0 : TURN) + extraCost(here, next);
        const total = cost[state] + extra;
        if (total < cost[nextState]) {
          cost[nextState] = total;
          parent[nextState] = state;
          heap.push(total + Math.abs(goal.x - next.x) + Math.abs(goal.y - next.y), nextState);
        }
      }
    }

    return null;
  }

  /* Trazado de un cable importado: primero la rejilla (esquiva piezas y
     otros cables), y si no hay camino, el enrutado del editor con carriles
     (CADE.CadLanes, fase 50). */
  function route(start, end, obstacles, segments, net, ends) {
    const render = CADE.EditorRender;
    const hard = (obstacles || []);
    const taken = segments || [];
    const grid = gridRoute(start, end, hard, taken, net, ownObstacles(ends));
    if (grid) return grid;

    let path = render && render.route ? render.route(start, end, hard) : [];
    if (!path || !path.length) {
      path = render && render.orthogonalize ? render.orthogonalize([start, end]).slice(1) : [end];
    }
    if (pathCrosses(start, path, taken, net) && CADE.CadLanes) {
      const lane = CADE.CadLanes.laneRoute(start, end, hard, taken, path, net);
      if (lane) path = lane;
    }
    return path;
  }

  CADE.CadRoute = {
    route: route,
    segmentsOf: segmentsOf,
    pathCrosses: pathCrosses,
    pathLength: pathLength,
    cleanPath: cleanPath
  };
})(window);
