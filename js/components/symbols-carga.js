/* ==========================================================================
   MandoLab · símbolos de potencia, cargas y conexión
   Contactos de potencia, motores, lámparas, otras cargas y borne.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const l = CADE.Symbols.draw.l;
  const box = CADE.Symbols.draw.box;
  const circ = CADE.Symbols.draw.circ;
  const dot = CADE.Symbols.draw.dot;
  const txt = CADE.Symbols.draw.txt;
  const group = CADE.Symbols.draw.group;
  const define = CADE.Symbols.draw.define;

  /* Potencia -------------------------------------------------------------- */
  define({
    type: 'contacto-potencia-3p',
    w: 80, h: 100,
    states: true,
    label: 'KM',
    terminals: [
      { id: '1', x: 20, y: 0, label: '1' }, { id: '2', x: 20, y: 100, label: '2' },
      { id: '3', x: 40, y: 0, label: '3' }, { id: '4', x: 40, y: 100, label: '4' },
      { id: '5', x: 60, y: 0, label: '5' }, { id: '6', x: 60, y: 100, label: '6' }
    ],
    body: function (o) {
      const poles = [20, 40, 60].map(function (cx) {
        const blade = o.active ? l(cx, 22, cx, 36) : l(cx, 22, cx + 10, 36);
        return l(cx, 0, cx, 22) + dot(cx, 22) + blade + l(cx, 36, cx, 100);
      }).join('');
      return '<g class="sym-power">' + poles + '</g>' + l(20, 44, 60, 44, 'sym-dash');
    }
  });

  define({
    type: 'contacto-potencia-2p',
    w: 60, h: 100,
    states: true,
    label: 'KM',
    terminals: [
      { id: '1', x: 20, y: 0, label: '1' }, { id: '2', x: 20, y: 100, label: '2' },
      { id: '3', x: 40, y: 0, label: '3' }, { id: '4', x: 40, y: 100, label: '4' }
    ],
    body: function (o) {
      const poles = [20, 40].map(function (cx) {
        const blade = o.active ? l(cx, 22, cx, 36) : l(cx, 22, cx + 10, 36);
        return l(cx, 0, cx, 22) + dot(cx, 22) + blade + l(cx, 36, cx, 100);
      }).join('');
      return '<g class="sym-power">' + poles + '</g>' + l(20, 44, 40, 44, 'sym-dash');
    }
  });

  /* Contactor inversor: los dos polos centrales salen cruzados (3-6 y 5-4),
     así el motor recibe dos fases cambiadas y gira al otro lado sin tener que
     cruzar cables a mano. */
  define({
    type: 'contactor-inversor-3p',
    w: 80, h: 100,
    states: true,
    label: 'KM',
    terminals: [
      { id: '1', x: 20, y: 0, label: '1' }, { id: '2', x: 20, y: 100, label: '2' },
      { id: '3', x: 40, y: 0, label: '3' }, { id: '4', x: 40, y: 100, label: '4' },
      { id: '5', x: 60, y: 0, label: '5' }, { id: '6', x: 60, y: 100, label: '6' }
    ],
    body: function (o) {
      function blade(cx) {
        return o.active ? l(cx, 22, cx, 36) : l(cx, 22, cx + 10, 36);
      }

      return '<g class="sym-power">' +
        l(20, 0, 20, 22) + dot(20, 22) + blade(20) + l(20, 36, 20, 100) +
        l(40, 0, 40, 22) + dot(40, 22) + blade(40) + l(40, 36, 60, 100) +
        l(60, 0, 60, 22) + dot(60, 22) + blade(60) + l(60, 36, 40, 100) +
        '</g>' + l(20, 44, 60, 44, 'sym-dash');
    }
  });

  define({
    type: 'seccionador-3p',
    w: 80, h: 80,
    states: true,
    label: 'Q',
    terminals: [
      { id: '1', x: 20, y: 0, label: '1' }, { id: '2', x: 20, y: 80, label: '2' },
      { id: '3', x: 40, y: 0, label: '3' }, { id: '4', x: 40, y: 80, label: '4' },
      { id: '5', x: 60, y: 0, label: '5' }, { id: '6', x: 60, y: 80, label: '6' }
    ],
    body: function (o) {
      const poles = [20, 40, 60].map(function (cx) {
        const blade = o.active ? l(cx, 22, cx, 36) : l(cx, 22, cx + 10, 36);
        return l(cx, 0, cx, 22) + dot(cx, 22) + blade + l(cx, 36, cx, 80);
      }).join('');
      return poles + l(20, 44, 60, 44, 'sym-dash');
    }
  });

  /* Cargas ---------------------------------------------------------------- */
  define({
    type: 'lampara',
    w: 40, h: 80,
    states: true,
    label: 'H',
    terminals: [
      { id: '1', x: 20, y: 0, label: 'X1' },
      { id: '2', x: 20, y: 80, label: 'X2' }
    ],
    body: function (o) {
      return '<g class="' + (o.active ? 'is-lit' : 'is-rest') + '">' +
        l(20, 0, 20, 24) +
        '<circle class="sym-circle sym-lamp" cx="20" cy="40" r="16"/>' +
        l(8.7, 28.7, 31.3, 51.3) + l(31.3, 28.7, 8.7, 51.3) +
        l(20, 56, 20, 80) + '</g>';
    }
  });

  define({
    type: 'zumbador',
    w: 80, h: 80,
    states: true,
    label: 'HA',
    terminals: [
      { id: '1', x: 40, y: 0, label: '1' },
      { id: '2', x: 40, y: 80, label: '2' }
    ],
    body: function (o) {
      const waves = o.active
        ? '<path class="sym-line" d="M56 34 Q61 40 56 46"/>' +
          '<path class="sym-line" d="M61 29 Q69 40 61 51"/>'
        : '';
      return group(o.active,
        l(40, 0, 40, 26) +
        '<path class="sym-line" d="M28 52 Q28 30 40 30 Q52 30 52 52 Z"/>' +
        l(28, 52, 52, 52) + l(40, 52, 40, 80) + waves);
    }
  });

  define({
    type: 'resistencia',
    w: 40, h: 80,
    states: true,
    label: 'R',
    terminals: [
      { id: '1', x: 20, y: 0, label: '1' },
      { id: '2', x: 20, y: 80, label: '2' }
    ],
    body: function (o) {
      return group(o.active,
        l(20, 0, 20, 22) + box(10, 22, 20, 36, 0) + l(20, 58, 20, 80));
    }
  });

  define({
    type: 'electrovalvula',
    w: 100, h: 80,
    states: true,
    label: 'YV',
    terminals: [
      { id: 'A1', x: 40, y: 0, label: 'A1' },
      { id: 'A2', x: 40, y: 80, label: 'A2' }
    ],
    body: function (o) {
      return group(o.active,
        l(40, 0, 40, 22) + box(20, 22, 40, 36, 4) +
        txt(40, 46, o.label) + l(40, 58, 40, 80) + l(60, 40, 70, 40) +
        l(70, 30, 86, 30) + l(86, 30, 78, 40) + l(78, 40, 70, 30) +
        l(70, 50, 86, 50) + l(86, 50, 78, 40) + l(78, 40, 70, 50));
    }
  });

  define({
    type: 'motor-1f',
    w: 80, h: 100,
    states: false,
    label: 'M',
    terminals: [
      { id: 'U1', x: 40, y: 0, label: 'U1' },
      { id: 'U2', x: 40, y: 100, label: 'U2' }
    ],
    body: function () {
      return l(40, 0, 40, 26) + circ(40, 50, 24) +
        txt(40, 47, 'M', 'sym-motor') + txt(40, 61, '1~', 'sym-motor-small') +
        l(40, 74, 40, 100);
    }
  });

  define({
    type: 'motor-3f',
    w: 80, h: 100,
    states: false,
    label: 'M',
    terminals: [
      { id: 'U1', x: 20, y: 0, label: 'U1' },
      { id: 'V1', x: 40, y: 0, label: 'V1' },
      { id: 'W1', x: 60, y: 0, label: 'W1' }
    ],
    body: function () {
      return l(20, 0, 28, 40) + l(40, 0, 40, 36) + l(60, 0, 52, 40) +
        circ(40, 60, 24) + txt(40, 57, 'M', 'sym-motor') +
        txt(40, 71, '3~', 'sym-motor-small');
    }
  });

  /* Motor de seis bornes: tres devanados con sus dos extremos a la vista,
     para poder cablear el arranque estrella-triángulo. */
  define({
    type: 'motor-3f-6b',
    w: 140, h: 140,
    states: false,
    label: 'M',
    terminals: [
      { id: 'U1', x: 20, y: 0, label: 'U1' },
      { id: 'V1', x: 60, y: 0, label: 'V1' },
      { id: 'W1', x: 100, y: 0, label: 'W1' },
      { id: 'U2', x: 20, y: 140, label: 'U2' },
      { id: 'V2', x: 60, y: 140, label: 'V2' },
      { id: 'W2', x: 100, y: 140, label: 'W2' }
    ],
    body: function () {
      /* Cada devanado: tramo de entrada, tres semicírculos y tramo de salida. */
      function winding(x) {
        return l(x, 0, x, 32) +
          '<path class="sym-line" d="M' + x + ' 32 A8 8 0 0 1 ' + x + ' 48 ' +
          'A8 8 0 0 1 ' + x + ' 64 A8 8 0 0 1 ' + x + ' 80"/>' +
          l(x, 80, x, 140);
      }

      return winding(20) + winding(60) + winding(100) +
        txt(124, 66, 'M', 'sym-motor') + txt(124, 82, '3~', 'sym-motor-small');
    }
  });

  /* Conexión -------------------------------------------------------------- */
  define({
    type: 'borne',
    w: 40, h: 40,
    states: false,
    label: 'X',
    terminals: [
      { id: '1', x: 0, y: 20, label: '1' },
      { id: '2', x: 40, y: 20, label: '2' }
    ],
    body: function () {
      return l(0, 20, 14, 20) + dot(20, 20, 4.5) + l(26, 20, 40, 20);
    }
  });

  /* Dos enlaces con el mismo nombre son el mismo punto, aunque estén en
     páginas distintas. */
  define({
    type: 'enlace',
    w: 40, h: 40,
    states: false,
    label: 'E',
    terminals: [{ id: '1', x: 0, y: 20, label: '1' }],
    body: function () {
      return l(0, 20, 12, 20) + l(12, 11, 28, 11) + l(28, 11, 38, 20) + l(38, 20, 28, 29) +
        l(28, 29, 12, 29) + l(12, 29, 12, 11);
    }
  });
})(window);
