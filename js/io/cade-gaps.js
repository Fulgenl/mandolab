/* ==========================================================================
   MandoLab · descuidos del plano original de CADe SIMU (fase 73)
   Hay bornes que en el propio .cad no llegan a tocar su cable por un paso de
   rejilla, y cables que acaban sobre otro sin punto de unión. CADe tampoco los
   une: no se inventa la conexión, pero se dice dónde está el hueco.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const STEP = 3;

  function ends(wire) {
    return [[wire.nums[8], wire.nums[9]], [wire.nums[10], wire.nums[11]]];
  }

  /* Distancia de un punto a un cable recto, por el eje que más se separa. */
  function gapTo(point, wire) {
    const pair = ends(wire);
    const away = [0, 1].map(function (axis) {
      const low = Math.min(pair[0][axis], pair[1][axis]);
      const high = Math.max(pair[0][axis], pair[1][axis]);
      return Math.max(low - point[axis], point[axis] - high, 0);
    });
    return Math.max(away[0], away[1]);
  }

  function near(a, b) {
    return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= STEP;
  }

  /* Bornes sueltos a un paso de un cable o de otro borne suelto. */
  function shortOf(loose, wires) {
    const seen = new Set();
    const list = [];

    loose.forEach(function (item) {
      if (seen.has(item)) return;
      const partner = loose.find(function (other) {
        return other !== item && other.id !== item.id && near(item, other);
      });
      if (partner) {
        seen.add(partner);
        list.push(item.name + ' y ' + partner.name);
      } else if (wires.some(function (wire) { return gapTo([item.x, item.y], wire) <= STEP; })) {
        list.push(item.name);
      }
    });
    return list;
  }

  function same(a, b) {
    return a[0] === b[0] && a[1] === b[1];
  }

  /* Cables que mueren sobre el tramo de otro sin punto de unión. Devuelve la
     red de cada uno para poder nombrar la pieza que se queda suelta. */
  function withoutDot(wires, network) {
    const nets = [];
    wires.forEach(function (wire) {
      ends(wire).forEach(function (point) {
        const net = network.netAt(point[0], point[1]);
        const crossed = wires.some(function (other) {
          return other !== wire && gapTo(point, other) === 0 &&
            !ends(other).some(function (end) { return same(end, point); }) &&
            network.netAt(ends(other)[0][0], ends(other)[0][1]) !== net;
        });
        if (crossed && nets.indexOf(net) === -1) nets.push(net);
      });
    });
    return nets;
  }

  CADE.CadGaps = { shortOf: shortOf, withoutDot: withoutDot };
})(window);
