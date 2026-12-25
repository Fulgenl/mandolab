/* ==========================================================================
   MandoLab · motor · red de nodos
   Union-find de terminales, máscaras de fase y detección de faltas.
   Sin dependencias del DOM: el motor puede probarse en su propio contexto.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine = CADE.engine || {};

  const PHASE = { L1: 1, L2: 2, L3: 4, N: 8, PE: 16 };
  const PHASES = PHASE.L1 | PHASE.L2 | PHASE.L3;
  const SUPPLY = PHASES | PHASE.N;
  const POTENTIAL = SUPPLY | PHASE.PE;

  function key(component, terminal) {
    return component + ':' + terminal;
  }

  function bits(mask) {
    let count = 0;
    while (mask) {
      count += mask & 1;
      mask >>>= 1;
    }
    return count;
  }

  function phaseNames(mask) {
    const names = [];
    if (mask & PHASE.L1) names.push('L1');
    if (mask & PHASE.L2) names.push('L2');
    if (mask & PHASE.L3) names.push('L3');
    if (mask & PHASE.N) names.push('N');
    if (mask & PHASE.PE) names.push('PE');
    return names;
  }

  /* Construye la red. `terminals` son pares [componente, terminal];
     `conducting` son pares de claves que unen nodos; `wires` son cables. */
  function create(terminals, conducting, wires) {
    const index = new Map();
    const parent = [];

    function node(name) {
      let i = index.get(name);
      if (i === undefined) {
        i = parent.length;
        index.set(name, i);
        parent.push(i);
      }
      return i;
    }

    function find(i) {
      while (parent[i] !== i) {
        parent[i] = parent[parent[i]];
        i = parent[i];
      }
      return i;
    }

    function union(a, b) {
      const ra = find(node(a));
      const rb = find(node(b));
      if (ra !== rb) parent[rb] = ra;
    }

    (terminals || []).forEach(function (pair) { node(key(pair[0], pair[1])); });
    (conducting || []).forEach(function (pair) { union(pair[0], pair[1]); });

    (wires || []).forEach(function (wire) {
      if (!wire || !wire.from || !wire.to) return;
      union(
        key(wire.from.component, wire.from.terminal),
        key(wire.to.component, wire.to.terminal)
      );
    });

    const nets = [];
    const byRoot = new Map();

    index.forEach(function (i, name) {
      const root = find(i);
      let net = byRoot.get(root);
      if (!net) {
        net = { mask: 0, members: [] };
        byRoot.set(root, net);
        nets.push(net);
      }
      net.members.push(name);
    });

    function netOf(component, terminal) {
      const i = index.get(key(component, terminal));
      return i === undefined ? null : byRoot.get(find(i)) || null;
    }

    return {
      nets: nets,
      netOf: netOf,
      maskOf: function (component, terminal) {
        const net = netOf(component, terminal);
        return net ? net.mask : 0;
      }
    };
  }

  /* Faltas por nodo: dos fases, fase con neutro, fase con tierra. */
  function faults(nets) {
    const list = [];

    nets.forEach(function (net, index) {
      if (!net.mask) return;

      const phases = net.mask & PHASES;
      const phasesInNet = bits(phases);

      if (phasesInNet > 1) {
        list.push({
          kind: 'short-phase',
          net: index,
          phases: phaseNames(net.mask),
          members: net.members.slice()
        });
      }

      if (phasesInNet && (net.mask & PHASE.N)) {
        list.push({
          kind: 'short-neutral',
          net: index,
          phases: phaseNames(net.mask),
          members: net.members.slice()
        });
      }

      if (phasesInNet && (net.mask & PHASE.PE)) {
        list.push({
          kind: 'ground',
          net: index,
          phases: phaseNames(net.mask),
          members: net.members.slice()
        });
      }
    });

    return list;
  }

  /* Una carga se excita si sus dos extremos pueden cerrar corriente. */
  function excited(a, b) {
    if ((a & b) !== 0) return false;
    if (!((a | b) & PHASES)) return false;
    if (!(a & POTENTIAL) || !(b & POTENTIAL)) return false;
    return true;
  }

  function dominantPhase(mask) {
    const phases = mask & PHASES;
    if (!phases || bits(phases) !== 1) return 0;
    return phases;
  }

  const ORDER = [PHASE.L1, PHASE.L2, PHASE.L3];

  /* Sentido de giro a partir de las fases en U1, V1 y W1. */
  function direction(masks) {
    const seq = masks.map(dominantPhase);
    if (seq.some(function (p) { return !p; })) return 0;

    const i0 = ORDER.indexOf(seq[0]);
    const i1 = ORDER.indexOf(seq[1]);
    const i2 = ORDER.indexOf(seq[2]);
    if (i0 < 0 || i1 < 0 || i2 < 0) return 0;

    const step1 = (i1 - i0 + 3) % 3;
    const step2 = (i2 - i1 + 3) % 3;
    if (step1 === 1 && step2 === 1) return 1;
    if (step1 === 2 && step2 === 2) return -1;
    return 0;
  }

  engine.PHASE = PHASE;
  engine.PHASES = PHASES;
  engine.net = {
    key: key,
    create: create,
    faults: faults,
    excited: excited,
    direction: direction,
    dominantPhase: dominantPhase,
    phaseNames: phaseNames,
    bits: bits
  };
})(window);
