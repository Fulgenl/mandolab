/* ==========================================================================
   MandoLab · bornes y redes del .cad
   Apunta cada borne importado a su red y da dispositivo a los contactos sin
   referencia. Lo usa cade.js después de colocar las piezas.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  /* Devuelve { members, sources, pending, unmatched }. */
  function assign(symbols, components, aliases, network, table) {
    let unmatched = 0;
    /* Bornes sueltos con su sitio en el plano, y piezas corridas un paso. */
    const loose = [];
    const shifted = [];

    /* Cada borne se apunta a su red. En los aparatos de dos bornes manda el
       número de red del archivo; en los de tres o seis, la posición. */
    const members = new Map();
    const sources = new Map();
    const pendingByComponent = new Map();

    function addMember(net, componentId, terminal) {
      if (!members.has(net)) members.set(net, []);
      members.get(net).push({ component: componentId, terminal: terminal });
    }

    /* Un borne que no casa con ninguna red se apunta a su pieza: el lienzo y
       el inspector lo señalan y el aviso se retira al cablearlo a mano. */
    function markPending(componentId, terminal, record, offset) {
      const owner = components.find(function (item) { return item.id === componentId; });
      if (offset) {
        loose.push({
          id: componentId, name: owner.label + ' · ' + terminal,
          x: record.nums[8] + offset[0], y: record.nums[9] + offset[1]
        });
      }
      if (!pendingByComponent.has(componentId)) pendingByComponent.set(componentId, []);
      const list = pendingByComponent.get(componentId);
      if (list.indexOf(terminal) === -1) list.push(terminal);
    }

    /* Red que toca cada borne según su sitio. Una fila entera sin tocar nada
       se prueba con el corrimiento de su clase, si lo tiene. */
    function netsByPosition(record, offsets, component) {
      const at = function (offset, shift) {
        return network.netAt(record.nums[8] + offset[0] + shift[0], record.nums[9] + offset[1] + shift[1]);
      };
      const nets = offsets.map(function (offset) { return at(offset, [0, 0]); });
      const shift = table.shift(record.klass);
      if (!shift) return nets;

      return nets.map(function (net, index) {
        const alone = offsets.every(function (other, position) {
          return other[1] !== offsets[index][1] || !nets[position];
        });
        const moved = alone ? at(offsets[index], shift) : null;
        if (moved && shifted.indexOf(component.label) === -1) shifted.push(component.label);
        return net || moved;
      });
    }

    symbols.forEach(function (item, index) {
      const component = components[index];

      /* Fuente de una toma de línea: L y N van a sus redes. */
      if (item.tap) {
        [['L', 'L1'], ['N', 'N']].forEach(function (pair) {
          const net = item.tap.nets[pair[0]];
          if (!net) return;
          addMember(net, component.id, pair[0]);
          if (!sources.has(net)) sources.set(net, new Set());
          sources.get(net).add(pair[1]);
        });
        return;
      }

      const info = item.info;
      const record = item.record;
      const offsets = table.offsets(record.klass) || [];
      const touched = netsByPosition(record, offsets, component);
      /* Si los dos bornes tocan cable, manda el dibujo: el número guardado
         puede ser el id de un cable que ya no existe. */
      const bothTouch = table.isTwoPin(record.klass) && touched[0] && touched[1];

      info.pins.forEach(function (pair, pinIndex) {
        const cadPin = pair[0];
        const terminal = pair[1];
        if (!terminal) return;

        let net = null;

        if (table.isTwoPin(record.klass) && !bothTouch && pinIndex < 2) {
          const netId = Number(record.nums[21 + pinIndex]) || 0;
          if (netId) net = network.resolveNet ? network.resolveNet(netId) : 'n' + netId;
        }

        if (!net) net = touched[pinIndex] || null;

        if (!net) {
          unmatched += 1;
          markPending(component.id, terminal, record, offsets[pinIndex]);
          return;
        }

        addMember(net, component.id, terminal);

        if (cadPin === 'L1' || cadPin === 'L2' || cadPin === 'L3' ||
            cadPin === 'L' || cadPin === 'N') {
          if (!sources.has(net)) sources.set(net, new Set());
          sources.get(net).add(cadPin === 'L' ? 'L1' : (cadPin === 'N' ? 'N' : cadPin));
        }
      });
    });

    /* Los bornes 95-96 del térmico suelto se apuntan al relé al que pertenecen.
       Solo se consideran relés térmicos: un contacto auxiliar con la misma
       referencia no tiene esos bornes. */
    const byLabel = new Map();
    components.forEach(function (component) {
      if (component.type !== 'rele-termico') return;
      const key = component.label.toUpperCase();
      if (!byLabel.has(key)) byLabel.set(key, component);
    });

    aliases.forEach(function (alias) {
      const target = byLabel.get(alias.ref.toUpperCase());
      if (!target) return;

      const offsets = table.offsets(alias.record.klass) || [];
      [['95', '95'], ['96', '96']].forEach(function (pair, index) {
        if (!offsets[index]) return;

        const net = network.netAt(
          alias.record.nums[8] + offsets[index][0],
          alias.record.nums[9] + offsets[index][1]
        );

        if (!net) {
          unmatched += 1;
          markPending(target.id, pair[1], alias.record, offsets[index]);
          return;
        }

        if (!members.has(net)) members.set(net, []);
        members.get(net).push({ component: target.id, terminal: pair[1] });
      });
    });

    return {
      members: members, sources: sources, pending: pendingByComponent, unmatched: unmatched,
      loose: loose, shifted: shifted
    };
  }

  function inheritDevices(components, origins, CONTACTS) {
    /* Un contacto sin referencia hereda el contactor o temporizador más
       cercano en el dibujo, no el primero del esquema. */
    const coils = components.filter(function (other) {
      return other.type === 'bobina-contactor' || other.type === 'temporizador';
    });

    components.forEach(function (component) {
      if (CONTACTS.indexOf(component.type) === -1) return;
      if (component.device) return;

      const base = origins.get(component.id) || component;
      let nearest = null;
      let distance = Infinity;
      coils.forEach(function (coil) {
        const home = origins.get(coil.id) || coil;
        const dx = home.x - base.x;
        const dy = home.y - base.y;
        const square = dx * dx + dy * dy;
        if (square < distance) {
          distance = square;
          nearest = coil;
        }
      });

      component.device = nearest ? nearest.label : component.label;
      component.label = component.device;
    });
  }

  CADE.CadNets = { assign: assign, inheritDevices: inheritDevices };
})(window);
