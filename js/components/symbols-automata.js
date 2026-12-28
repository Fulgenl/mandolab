/* ==========================================================================
   MandoLab · símbolos · autómata compacto
   Caja con seis entradas arriba y cuatro salidas de relé abajo. Los puntos
   que se encienden enseñan qué entradas y salidas están a 1.
   ========================================================================== */

(function (global) {
  'use strict';

  const draw = global.CADE.Symbols.draw;

  const TOP = [['L', 20], ['N', 60], ['I1', 100], ['I2', 140], ['I3', 180], ['I4', 220], ['I5', 260], ['I6', 300]];
  const LOW = [['C', 100], ['Q1', 140], ['Q2', 180], ['Q3', 220], ['Q4', 260]];

  function terminals(list, y) {
    return list.map(function (item) { return { id: item[0], x: item[1], y: y, label: item[0] }; });
  }

  function pins(list, on, stub, ledY, textY) {
    return list.map(function (item) {
      const name = item[0];
      const led = /^[IQ]/.test(name)
        ? '<circle class="sym-led' + (on[name] ? ' is-on' : '') + '" cx="' + item[1] + '" cy="' + ledY + '" r="4"/>'
        : '';
      return draw.l(item[1], stub[0], item[1], stub[1]) + led +
        draw.txt(item[1], textY, name);
    }).join('');
  }

  draw.define({
    type: 'automata',
    w: 320, h: 120,
    states: false,
    label: 'PLC',
    terminals: terminals(TOP, 0).concat(terminals(LOW, 120)),
    body: function (o) {
      const on = (o.detail && o.detail.on) || {};
      return draw.box(6, 14, 308, 92, 6) +
        pins(TOP, on, [0, 14], 38, 27) + pins(LOW, on, [106, 120], 82, 99) +
        draw.txt(40, 64, 'PLC', 'sym-motor') +
        '<circle class="sym-led' + (o.detail && o.detail.run ? ' is-on' : '') + '" cx="40" cy="78" r="4"/>' +
        draw.l(84, 60, 300, 60, 'sym-dash');
    }
  });
})(window);
