/* ==========================================================================
   MandoLab · símbolos · neumática
   Dibujo propio según ISO 1219-1. Las válvulas se representan en reposo y, al
   accionarse, las casillas se desplazan sobre las bocas, que no se mueven.
   ========================================================================== */

(function (global) {
  'use strict';

  const draw = global.CADE.Symbols.draw;
  const l = draw.l;
  const box = draw.box;
  const circ = draw.circ;
  const group = draw.group;
  const define = draw.define;

  const LEFT = 30;
  const CELL = 60;
  const TOP = 20;
  const BOTTOM = 60;

  function path(d, extra) {
    return '<path class="sym-line' + (extra ? ' ' + extra : '') + '" d="' + d + '"/>';
  }

  /* Vía con punta de flecha en el extremo por el que sale el aire. */
  function arrow(x1, y1, x2, y2) {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const tip = [-0.45, 0.45].map(function (turn) {
      return l(x2, y2, (x2 - 8 * Math.cos(angle + turn)).toFixed(1),
        (y2 - 8 * Math.sin(angle + turn)).toFixed(1));
    }).join('');
    return l(x1, y1, x2, y2) + tip;
  }

  function closed(x, y) {
    const inner = y === TOP ? y + 9 : y - 9;
    return l(x, y, x, inner) + l(x - 5, inner, x + 5, inner);
  }

  function solenoid(x) {
    return box(x, 30, 20, 20, 0) + l(x, 50, x + 20, 30);
  }

  function spring(x) {
    return path('M' + x + ' 40 l3 -6 l4 12 l4 -12 l4 12 l3 -6');
  }

  const ACTUATOR = {
    push: function () { return l(LEFT, 40, 14, 40) + path('M14 28 q-6 12 0 24'); },
    lever: function () { return l(LEFT, 40, 18, 40) + l(18, 40, 8, 22) + circ(8, 20, 2.6); },
    solenoid: function () { return solenoid(LEFT - 20); }
  };

  function cells32() {
    const w = LEFT;
    const r = LEFT + CELL;
    return arrow(w + 10, BOTTOM, w + 10, TOP) + closed(w + 50, BOTTOM) +
      arrow(r + 10, TOP, r + 50, BOTTOM) + closed(r + 10, BOTTOM);
  }

  function cells52() {
    const w = LEFT;
    const r = LEFT + CELL;
    return arrow(w + 30, BOTTOM, w + 10, TOP) + arrow(w + 50, TOP, w + 50, BOTTOM) +
      closed(w + 10, BOTTOM) +
      arrow(r + 30, BOTTOM, r + 50, TOP) + arrow(r + 10, TOP, r + 10, BOTTOM) +
      closed(r + 50, BOTTOM);
  }

  const PORTS_32 = [
    { id: '2', x: 100, y: 0 }, { id: '1', x: 100, y: 80 }, { id: '3', x: 140, y: 80 }
  ];
  const PORTS_52 = [
    { id: '4', x: 100, y: 0 }, { id: '2', x: 140, y: 0 },
    { id: '5', x: 100, y: 80 }, { id: '1', x: 120, y: 80 }, { id: '3', x: 140, y: 80 }
  ];

  function valve(type, ports, cells, left, right) {
    define({
      type: type,
      w: 240, h: 80,
      states: true,
      label: 'V',
      terminals: ports.map(function (port) {
        return { id: port.id, x: port.x, y: port.y, label: port.id };
      }),
      body: function (o) {
        const stubs = ports.map(function (port) {
          return port.y ? l(port.x, BOTTOM, port.x, 80) : l(port.x, 0, port.x, TOP);
        }).join('');
        const body = box(LEFT, TOP, CELL, 40, 0) + box(LEFT + CELL, TOP, CELL, 40, 0) + cells() +
          ACTUATOR[left]() + (right === 'spring' ? spring(LEFT + 2 * CELL) : solenoid(LEFT + 2 * CELL));
        return stubs + '<g class="sym-spool" transform="translate(' + (o.active ? CELL : 0) + ' 0)">' +
          group(o.active, body) + '</g>';
      }
    });
  }

  valve('valvula-32-pulsador', PORTS_32, cells32, 'push', 'spring');
  valve('valvula-32-electro', PORTS_32, cells32, 'solenoid', 'spring');
  valve('valvula-52-palanca', PORTS_52, cells52, 'lever', 'spring');
  valve('valvula-52-electro', PORTS_52, cells52, 'solenoid', 'spring');
  valve('valvula-52-biestable', PORTS_52, cells52, 'solenoid', 'solenoid');

  define({
    type: 'compresor',
    w: 80, h: 80,
    states: false,
    label: 'P',
    terminals: [{ id: '1', x: 40, y: 0, label: '1' }],
    body: function () {
      return l(40, 0, 40, 24) + circ(40, 46, 22) + path('M40 25 L31 40 L49 40 Z');
    }
  });

  define({
    type: 'unidad-aire',
    w: 120, h: 80,
    states: false,
    label: 'Z',
    terminals: [{ id: '1', x: 0, y: 40, label: '1' }, { id: '2', x: 120, y: 40, label: '2' }],
    body: function () {
      return l(0, 40, 30, 40) + l(90, 40, 120, 40) + path('M30 40 L60 12 L90 40 L60 68 Z') +
        l(60, 12, 60, 54, 'sym-dash') + path('M46 54 L74 54');
    }
  });

  define({
    type: 'regulador-caudal',
    w: 80, h: 80,
    states: false,
    label: 'V',
    terminals: [{ id: '1', x: 40, y: 0, label: '1' }, { id: '2', x: 40, y: 80, label: '2' }],
    body: function () {
      return l(40, 0, 40, 80) + path('M30 30 Q38 40 30 50') + path('M50 30 Q42 40 50 50') +
        arrow(20, 54, 58, 26) +
        /* Antirretorno en paralelo: deja volver el aire de 2 a 1. */
        l(40, 14, 68, 14) + l(68, 14, 68, 36) + circ(68, 41, 4.5) +
        path('M60 42 L68 51 L76 42') + l(68, 51, 68, 66) + l(68, 66, 40, 66);
    }
  });

  function posOf(o) {
    const pos = o.detail && Number(o.detail.pos);
    return Number.isFinite(pos) ? pos : (o.active ? 1 : 0);
  }

  /* Camisa de x = 10 a 110; el émbolo corre 70 y el vástago asoma a la derecha. */
  function cylinder(o, inner) {
    const x = 20 + posOf(o) * 70;
    return box(10, 16, 100, 40, 0) +
      '<rect class="sym-box sym-piston" x="' + (x - 4).toFixed(1) + '" y="16" width="8" height="40"/>' +
      l((x + 4).toFixed(1), 33, (x + 100).toFixed(1), 33) + l((x + 4).toFixed(1), 39, (x + 100).toFixed(1), 39) +
      l((x + 100).toFixed(1), 33, (x + 100).toFixed(1), 39) + inner(x + 4);
  }

  define({
    type: 'cilindro-simple',
    w: 200, h: 80,
    states: false,
    label: 'A',
    terminals: [{ id: '1', x: 20, y: 80, label: '1' }],
    body: function (o) {
      return l(20, 56, 20, 80) + cylinder(o, function (x) {
        const step = (110 - x) / 8;
        let d = 'M' + x.toFixed(1) + ' 24';
        for (let i = 1; i <= 8; i += 1) d += ' L' + (x + step * i).toFixed(1) + ' ' + (i % 2 ? 50 : 22);
        return path(d, 'sym-spring');
      });
    }
  });

  define({
    type: 'cilindro-doble',
    w: 200, h: 80,
    states: false,
    label: 'A',
    terminals: [{ id: '1', x: 20, y: 80, label: '1' }, { id: '2', x: 100, y: 80, label: '2' }],
    body: function (o) {
      return l(20, 56, 20, 80) + l(100, 56, 100, 80) + cylinder(o, function () { return ''; });
    }
  });
})(window);
