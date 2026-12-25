/* ==========================================================================
   MandoLab · símbolos de mando
   Pulsadores, sensores, bobinas, temporizadores y contactos auxiliares.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const l = CADE.Symbols.draw.l;
  const box = CADE.Symbols.draw.box;
  const circ = CADE.Symbols.draw.circ;
  const arc = CADE.Symbols.draw.arc;
  const txt = CADE.Symbols.draw.txt;
  const group = CADE.Symbols.draw.group;
  const define = CADE.Symbols.draw.define;

  /* Mando ----------------------------------------------------------------- */
  function horizontal(y, opening, tick) {
    return {
      rest: opening ? l(28, y, 52, y - 12) : l(28, y, 52, y),
      active: opening ? l(28, y, 52, y) : l(28, y, 52, y - 12),
      tick: tick ? l(52, y - 8, 52, y + 8) : ''
    };
  }

  function pushbutton(type, opening, tick) {
    const ids = opening ? ['13', '14'] : ['21', '22'];
    return {
      type: type,
      w: 80, h: 80,
      states: true,
      label: type === 'pulsador-na' ? 'S' : 'S0',
      terminals: [
        { id: ids[0], x: 0, y: 40, label: ids[0] },
        { id: ids[1], x: 80, y: 40, label: ids[1] }
      ],
      body: function (o) {
        const contact = horizontal(40, opening, tick);
        const blade = o.active ? contact.active : contact.rest;
        const stemY = o.active ? 40 : 34;
        const barY = o.active ? 26 : 20;
        return l(0, 40, 28, 40) + blade + l(52, 40, 80, 40) + contact.tick +
          l(40, stemY, 40, barY) + l(32, barY, 48, barY);
      }
    };
  }

  define(pushbutton('pulsador-na', true, false));
  define(pushbutton('pulsador-nc', false, true));

  /* Pulsador con un NA y un NC que comparten el mismo cabezal: al pulsarlo
     cierra 13-14 y abre 21-22. Se usa en arranques marcha-paro. */
  define({
    type: 'pulsador-doble',
    w: 100, h: 140,
    states: true,
    label: 'SB',
    terminals: [
      { id: '13', x: 0, y: 40, label: '13' },
      { id: '14', x: 100, y: 40, label: '14' },
      { id: '21', x: 0, y: 100, label: '21' },
      { id: '22', x: 100, y: 100, label: '22' }
    ],
    body: function (o) {
      const na = o.active ? l(42, 40, 64, 40) : l(42, 40, 64, 28);
      const nc = o.active ? l(42, 100, 64, 88) : l(42, 100, 64, 100);
      const barX = o.active ? 80 : 76;
      return l(0, 40, 42, 40) + na + l(64, 40, 100, 40) +
        l(0, 100, 42, 100) + nc + l(64, 100, 100, 100) +
        l(barX, 34, barX, 106, 'sym-dash') +
        l(barX - 6, 34, barX + 6, 34) +
        l(barX - 6, 106, barX + 6, 106, 'sym-dash');
    }
  });

  /* Interruptor manual: se queda como lo dejes. A diferencia del pulsador,
     no vuelve solo al soltarlo. */
  define({
    type: 'interruptor',
    w: 80, h: 80,
    states: true,
    label: 'Q',
    terminals: [
      { id: '1', x: 0, y: 40, label: '1' },
      { id: '2', x: 80, y: 40, label: '2' }
    ],
    body: function (o) {
      const tip = o.active ? { x: 52, y: 40 } : { x: 52, y: 28 };
      return l(0, 40, 28, 40) +
        (o.active ? l(28, 40, 52, 40) : l(28, 40, 52, 28)) +
        l(52, 40, 80, 40) +
        l(tip.x, tip.y, 58, tip.y - 12) +
        l(54, tip.y - 14, 62, tip.y - 14, 'sym-dash');
    }
  });

  /* Seta de emergencia: contacto NC que queda abierto al accionarla. La seta
     se dibuja con el casquete hacia arriba y baja al enclavarse. */
  define({
    type: 'seta-emergencia',
    w: 80, h: 80,
    states: true,
    label: 'S0',
    terminals: [
      { id: '21', x: 0, y: 40, label: '21' },
      { id: '22', x: 80, y: 40, label: '22' }
    ],
    body: function (o) {
      const blade = o.active ? l(28, 40, 52, 28) : l(28, 40, 52, 40);
      const capY = o.active ? 28 : 24;
      return l(0, 40, 28, 40) + blade + l(52, 40, 80, 40) +
        '<g class="sym-emergency">' + l(40, 40, 40, capY) +
        arc(40, capY, 11) + l(29, capY, 51, capY) + '</g>';
    }
  });

  define({
    type: 'selector-2p',
    w: 80, h: 80,
    states: true,
    label: 'SA',
    terminals: [
      { id: '13', x: 0, y: 40, label: '13' },
      { id: '14', x: 80, y: 40, label: '14' }
    ],
    body: function (o) {
      const blade = o.active ? l(28, 40, 52, 40) : l(28, 40, 52, 28);
      const lever = o.active ? l(40, 40, 54, 16) : l(40, 34, 54, 16);
      return l(0, 40, 28, 40) + blade + l(52, 40, 80, 40) +
        lever + circ(54, 16, 3.2) + l(30, 12, 36, 12, 'sym-dash') + l(52, 8, 58, 8, 'sym-dash');
    }
  });

  /* Selector 1-0-2: en el centro no cierra nada. `o.active` vale 2 en la
     segunda posición, para dibujar el contacto que toca. */
  define({
    type: 'selector-3p',
    w: 100, h: 140,
    states: true,
    label: 'SA',
    terminals: [
      { id: '13', x: 0, y: 40, label: '13' },
      { id: '14', x: 100, y: 40, label: '14' },
      { id: '23', x: 0, y: 100, label: '23' },
      { id: '24', x: 100, y: 100, label: '24' }
    ],
    body: function (o) {
      const position = Number(o.active) || 0;
      const row = function (y, closed) {
        return l(0, y, 42, y) + l(42, y, 64, closed ? y : y - 12) + l(64, y, 100, y);
      };
      const tip = position === 1 ? 42 : position === 2 ? 64 : 53;
      return row(40, position === 1) + row(100, position === 2) +
        l(53, 24, 53, 94, 'sym-dash') + l(53, 24, tip, 14) + circ(53, 24, 2.4) +
        txt(34, 14, '1', 'sym-micro') + txt(53, 8, '0', 'sym-micro') + txt(72, 14, '2', 'sym-micro');
    }
  });

  define({
    type: 'final-carrera',
    w: 100, h: 140,
    states: true,
    label: 'SQ',
    terminals: [
      { id: '13', x: 0, y: 40, label: '13' },
      { id: '14', x: 100, y: 40, label: '14' },
      { id: '21', x: 0, y: 100, label: '21' },
      { id: '22', x: 100, y: 100, label: '22' }
    ],
    body: function (o) {
      const na = o.active ? l(42, 40, 64, 40) : l(42, 40, 64, 28);
      const nc = o.active ? l(42, 100, 64, 88) : l(42, 100, 64, 100);
      /* El rodillo va arriba: los bornes quedan en el borde y el cable entra
         sin cruzar el accionamiento. */
      return l(0, 40, 42, 40) + na + l(64, 40, 100, 40) +
        l(0, 100, 42, 100) + nc + l(64, 100, 100, 100) + l(64, 92, 64, 108) +
        l(53, 18, 53, o.active ? 94 : 100, 'sym-dash') + l(45, 18, 61, 18) + circ(53, 12, 5);
    }
  });

  /* Termostato y presostato: un contacto que abre (NC) o cierra (NA) cuando
     la magnitud vigilada alcanza su consigna. La marca superior indica cuál es. */
  function sensorSwitch(type, label, mark, normallyOpen, pins) {
    const pair = pins || ['21', '22'];
    return {
      type: type,
      w: 80, h: 80,
      states: true,
      label: label,
      terminals: [
        { id: pair[0], x: 0, y: 40, label: pair[0] },
        { id: pair[1], x: 80, y: 40, label: pair[1] }
      ],
      body: function (o) {
        const open = normallyOpen ? !o.active : o.active;
        const blade = open ? l(28, 40, 52, 28) : l(28, 40, 52, 40);
        return l(0, 40, 28, 40) + blade + l(52, 40, 80, 40) + mark();
      }
    };
  }

  function thermoMark() {
    return l(40, 34, 40, 26) + arc(40, 26, 9, 'sym-dash') + txt(40, 12, 'θ', 'sym-micro');
  }

  define(sensorSwitch('termostato', 'ST', thermoMark, false));

  /* Termostato con contacto NA: cierra al alcanzar la consigna, como el que
     pide marcha en una instalación de frío. Sus bornes son 13-14. */
  define(sensorSwitch('termostato-na', 'ST', thermoMark, true, ['13', '14']));

  function pressureMark() {
    return l(40, 34, 40, 26) + circ(40, 18, 8) + txt(40, 21, 'p', 'sym-micro');
  }

  define(sensorSwitch('presostato', 'SP', pressureMark, false));
  define(sensorSwitch('presostato-na', 'SP', pressureMark, true, ['13', '14']));

  /* Flotador de nivel: contacto NC que abre cuando el agua alcanza la
     boya. La marca superior dibuja la boya sobre la lámina de agua. */
  function levelMark() {
    return l(40, 34, 40, 26) + circ(40, 15, 5) +
      '<path class="sym-line sym-dash" d="M26 24 q7 -6 14 0 t14 0"/>';
  }

  define(sensorSwitch('flotador', 'SL', levelMark, false));
  define(sensorSwitch('flotador-na', 'SL', levelMark, true, ['13', '14']));

  /* Detector de proximidad: el rombo indica que actúa sin contacto. */
  define(sensorSwitch('detector', 'B', function () {
    return l(40, 34, 40, 26) + l(40, 6, 50, 16) + l(50, 16, 40, 26) + l(40, 26, 30, 16) +
      l(30, 16, 40, 6) + l(37, 12, 37, 20) + l(43, 12, 43, 20);
  }, true, ['13', '14']));

  define({
    type: 'bobina-contactor',
    w: 80, h: 80,
    states: true,
    label: 'KM',
    terminals: [
      { id: 'A1', x: 40, y: 0, label: 'A1' },
      { id: 'A2', x: 40, y: 80, label: 'A2' }
    ],
    body: function (o) {
      return group(o.active,
        l(40, 0, 40, 22) + box(20, 22, 40, 36, 4) +
        txt(40, 46, o.label, 'sym-device') + l(40, 58, 40, 80));
    }
  });

  function auxContact(type, opening, tick) {
    const ids = opening ? ['13', '14'] : ['21', '22'];
    return {
      type: type,
      w: 80, h: 80,
      states: true,
      label: type === 'contacto-aux-na' ? 'KA' : 'KA',
      terminals: [
        { id: ids[0], x: 0, y: 40, label: ids[0] },
        { id: ids[1], x: 80, y: 40, label: ids[1] }
      ],
      body: function (o) {
        const contact = horizontal(40, opening, tick);
        return l(0, 40, 28, 40) + (o.active ? contact.active : contact.rest) +
          l(52, 40, 80, 40) + contact.tick;
      }
    };
  }

  /* Contacto de un relé térmico o un guardamotor: sigue a su disparo. */
  function tripContact(type, opening, ids) {
    return {
      type: type,
      w: 80, h: 80,
      states: true,
      label: 'F',
      terminals: [
        { id: ids[0], x: 0, y: 40, label: ids[0] },
        { id: ids[1], x: 80, y: 40, label: ids[1] }
      ],
      body: function (o) {
        const contact = horizontal(40, opening, !opening);
        return l(0, 40, 28, 40) + (o.active ? contact.active : contact.rest) +
          l(52, 40, 80, 40) + contact.tick + l(40, 34, 40, 24, 'sym-dash') + box(33, 10, 14, 14, 0) +
          l(37, 10, 37, 14) + l(37, 14, 43, 14) + l(43, 14, 43, 20) + l(43, 20, 37, 20) +
          l(37, 20, 37, 24);
      }
    };
  }

  define(tripContact('contacto-termico-nc', false, ['95', '96']));
  define(tripContact('contacto-termico-na', true, ['97', '98']));

  /* Contacto conmutado: en reposo une el común 11 con 12; accionado, con 14. */
  define({
    type: 'contacto-conmutado',
    w: 80, h: 80,
    states: true,
    label: 'KA',
    terminals: [
      { id: '11', x: 0, y: 40, label: '11' },
      { id: '12', x: 80, y: 20, label: '12' },
      { id: '14', x: 80, y: 60, label: '14' }
    ],
    body: function (o) {
      return l(0, 40, 26, 40) + l(26, 40, 54, o.active ? 60 : 20) +
        l(54, 20, 80, 20) + l(54, 60, 80, 60) + circ(26, 40, 2.4);
    }
  });

  define(auxContact('contacto-aux-na', true, false));
  define(auxContact('contacto-aux-nc', false, true));

  define({
    type: 'temporizador',
    w: 80, h: 80,
    states: true,
    label: 'KT',
    terminals: [
      { id: 'A1', x: 40, y: 0, label: 'A1' },
      { id: 'A2', x: 40, y: 80, label: 'A2' }
    ],
    body: function (o) {
      return group(o.active,
        l(40, 0, 40, 22) + box(20, 22, 40, 36, 4) + circ(40, 40, 9) +
        l(40, 40, 40, 33) + l(40, 40, 45, 43) + l(40, 58, 40, 80));
    }
  });

  /* Contactos gobernados por un temporizador del mismo aparato. La marca
     superior (arco y "t") los distingue de un contacto auxiliar normal. */
  function timedContact(type, opening, ids) {
    return {
      type: type,
      w: 80, h: 80,
      states: true,
      label: 'KA',
      terminals: [
        { id: ids[0], x: 0, y: 40, label: ids[0] },
        { id: ids[1], x: 80, y: 40, label: ids[1] }
      ],
      body: function (o) {
        const contact = horizontal(40, opening, false);
        return l(0, 40, 28, 40) + (o.active ? contact.active : contact.rest) +
          l(52, 40, 80, 40) + arc(38, 24, 7, 'sym-dash') + txt(52, 20, 't', 'sym-micro');
      }
    };
  }

  define(timedContact('contacto-temp-na', true, ['67', '68']));
  define(timedContact('contacto-temp-nc', false, ['55', '56']));
})(window);
