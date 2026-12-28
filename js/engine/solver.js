/* ==========================================================================
   MandoLab · motor · solver
   Construye la red de cada ciclo, reparte potenciales y busca el punto fijo
   entre contactos, bobinas y cargas. No depende del DOM.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine = CADE.engine || {};
  const devices = engine.devices;
  const net = engine.net;
  const values = engine.values;
  const PHASE = engine.PHASE;

  const MAX_CYCLES = 30;

  /* Firma del estado visual: sirve para detectar estabilidad y oscilación. */
  function signature(components, active) {
    let text = '';
    for (let i = 0; i < components.length; i += 1) {
      text += Number(active[components[i].id] || 0);
    }
    return text;
  }

  /* Conexión de los devanados de un motor de seis bornes: si U2, V2 y W2
     comparten nodo está en estrella; si cada final va al borne de línea
     siguiente, en triángulo. Describe lo que hay cableado, no mide cada
     devanado ni la tensión que cae en él. */
  function windingConnection(network, id) {
    function same(a, b) {
      const first = network.netOf(id, a);
      return Boolean(first) && first === network.netOf(id, b);
    }

    if (same('U2', 'V2') && same('V2', 'W2')) return 'estrella';
    if (same('U2', 'V1') && same('V2', 'W1') && same('W2', 'U1')) return 'triangulo';
    return 'abierta';
  }

  /* Enlaces con el mismo nombre: cada uno se une al primero. */
  function linkPairs(components) {
    const first = Object.create(null);
    const pairs = [];

    components.forEach(function (component) {
      const model = devices.get(component.type);
      const name = model && model.link ? devices.deviceOf(component) : '';
      if (!name) return;
      const key = net.key(component.id, '1');
      if (first[name]) pairs.push([first[name], key]);
      else first[name] = key;
    });
    return pairs;
  }

  /* Una pasada completa: red, potenciales, faltas, cargas y estados. */
  function evaluate(components, wires, controls, active) {
    const terminals = [];
    const conducting = [];

    components.forEach(function (component) {
      devices.terminals(component.type).forEach(function (terminal) {
        terminals.push([component.id, terminal]);
      });

      const model = devices.get(component.type);
      if (!model || typeof model.poles !== 'function') return;

      const control = controls[component.id] || {};
      const pairs = model.poles(component, control, Boolean(active[component.id]));
      (pairs || []).forEach(function (pair) {
        conducting.push([
          net.key(component.id, pair[0]),
          net.key(component.id, pair[1])
        ]);
      });
    });

    linkPairs(components).forEach(function (pair) { conducting.push(pair); });
    const network = net.create(terminals, conducting, wires);

    /* Potenciales de las fuentes. */
    components.forEach(function (component) {
      const model = devices.get(component.type);
      if (!model || !model.source) return;

      Object.keys(model.source).forEach(function (terminal) {
        const netObject = network.netOf(component.id, terminal);
        const phase = PHASE[model.source[terminal]];
        if (netObject && phase) netObject.mask |= phase;
      });
    });

    const faults = net.faults(network.nets);
    const energized = Object.create(null);
    const direction = Object.create(null);
    const loads = [];

    components.forEach(function (component) {
      const model = devices.get(component.type);
      if (!model) return;

      if (model.kind === 'motor3') {
        const line = model.line || model.terminals;
        const masks = line.map(function (terminal) {
          return network.maskOf(component.id, terminal);
        });
        const present = masks.filter(function (mask) { return mask !== 0; });
        const distinct = new Set(present);
        /* Un motor de seis bornes solo gira si sus devanados están cerrados:
           en estrella o en triángulo. Con U2, V2 y W2 al aire no hay circuito. */
        const connection = model.windings ? windingConnection(network, component.id) : '';
        const on = present.length >= 2 && distinct.size >= 2 &&
          (!model.windings || connection !== 'abierta');
        const rating = values ? values.ratingOf(component) : null;
        const load = {
          id: component.id,
          kind: 'motor3',
          terminals: line.slice(),
          masks: masks,
          energized: on,
          direction: on ? net.direction(masks) : 0,
          voltage: rating ? rating.voltage : 0,
          power: rating ? rating.power : 0,
          current: on && rating ? rating.current : 0
        };

        if (connection) load.connection = connection;

        energized[component.id] = on;
        direction[component.id] = load.direction;
        loads.push(load);
        return;
      }

      if (!model.load) return;

      const a = network.maskOf(component.id, model.load[0]);
      const b = network.maskOf(component.id, model.load[1]);
      const on = net.excited(a, b);
      const rating = values ? values.ratingOf(component) : null;

      energized[component.id] = on;
      loads.push({
        id: component.id,
        kind: model.kind,
        coil: model.kind === 'coil',
        terminals: model.load.slice(),
        masks: [a, b],
        energized: on,
        voltage: rating ? rating.voltage : 0,
        power: rating ? rating.power : 0,
        current: on && rating ? rating.current : 0
      });
    });

    /* Cargas en serie: un nodo intermedio no tiene tensión de fuente, pero si
       el grupo de cargas unidas a él desemboca en dos potenciales distintos,
       todas conducen. Las bobinas y los motores trifásicos quedan como estaban. */
    const groupOf = new Map();
    const rootOf = function (node) {
      let root = node;
      if (!groupOf.has(root)) groupOf.set(root, root);
      while (groupOf.get(root) !== root) root = groupOf.get(root);
      while (groupOf.get(node) !== root) {
        const next = groupOf.get(node);
        groupOf.set(node, root);
        node = next;
      }
      return root;
    };
    const joinLoads = function (a, b) {
      if (!groupOf.has(a)) groupOf.set(a, a);
      if (!groupOf.has(b)) groupOf.set(b, b);
      const ra = rootOf(a);
      const rb = rootOf(b);
      if (ra !== rb) groupOf.set(rb, ra);
    };
    const endsOf = function (load) {
      return [network.netOf(load.id, load.terminals[0]), network.netOf(load.id, load.terminals[1])];
    };

    /* Solo se atraviesan nodos sin tensión propia: un nodo con fase o neutro
       es un extremo y no se cruza para seguir por otra carga en paralelo. */
    loads.forEach(function (load) {
      if (load.kind === 'motor3' || load.coil) return;
      const ends = endsOf(load);
      if (ends[0] && ends[1] && !ends[0].mask && !ends[1].mask) joinLoads(ends[0], ends[1]);
    });

    const groupMask = new Map();
    const addBoundary = function (interior, mask) {
      if (!mask) return;
      const root = rootOf(interior);
      groupMask.set(root, (groupMask.get(root) || 0) | mask);
    };
    loads.forEach(function (load) {
      if (load.kind === 'motor3' || load.coil) return;
      const ends = endsOf(load);
      if (!ends[0] || !ends[1] || ends[0] === ends[1]) return;
      if (ends[0].mask && !ends[1].mask) addBoundary(ends[1], ends[0].mask);
      if (ends[1].mask && !ends[0].mask) addBoundary(ends[0], ends[1].mask);
    });

    const SUPPLY = PHASE.L1 | PHASE.L2 | PHASE.L3 | PHASE.N | PHASE.PE;
    loads.forEach(function (load) {
      if (load.kind === 'motor3' || load.coil || load.energized) return;
      const ends = endsOf(load);
      if (!ends[0] || !ends[1] || ends[0] === ends[1]) return;
      if (ends[0].mask && ends[1].mask) return;
      const interior = ends[0].mask ? ends[1] : ends[0];
      const mask = (groupMask.get(rootOf(interior)) || 0) | ends[0].mask | ends[1].mask;
      if ((mask & (PHASE.L1 | PHASE.L2 | PHASE.L3)) && net.bits(mask & SUPPLY) >= 2) {
        load.energized = true;
        energized[load.id] = true;
      }
    });

    /* Bobinas energizadas por etiqueta de aparato. */
    const coils = Object.create(null);

    components.forEach(function (component) {
      const model = devices.get(component.type);
      if (!model || model.kind !== 'coil') return;

      const device = devices.deviceOf(component);
      if (!device) return;
      if (energized[component.id]) coils[device] = true;
      else if (!(device in coils)) coils[device] = false;
    });

    /* Protecciones disparadas por etiqueta. Un contacto auxiliar cuyo
       dispositivo es un térmico (97-98, por ejemplo) sigue su disparo aunque
       no haya bobina con ese nombre. */
    const protections = Object.create(null);

    components.forEach(function (component) {
      const model = devices.get(component.type);
      if (!model || model.kind !== 'protection') return;

      const device = devices.deviceOf(component);
      if (!device) return;
      const control = controls[component.id] || {};
      if (control.tripped || control.blown) protections[device] = true;
    });

    const environment = {
      energized: energized,
      direction: direction,
      coil: function (component) {
        const device = devices.deviceOf(component);
        if (!device) return false;
        if (device in coils) return Boolean(coils[device]);
        return Boolean(protections[device]);
      },
      trip: function (component) {
        return Boolean(protections[devices.deviceOf(component)]);
      }
    };

    const next = Object.create(null);

    components.forEach(function (component) {
      const model = devices.get(component.type);
      const control = controls[component.id] || {};
      const value = model && typeof model.active === 'function'
        ? model.active(component, control, environment) : false;
      /* Todo es sí o no salvo la segunda posición de un selector. */
      next[component.id] = value === 2 ? 2 : Boolean(value);
    });

    return {
      active: next,
      energized: energized,
      direction: direction,
      coils: coils,
      loads: loads,
      nets: network.nets,
      netOf: network.netOf,
      conducting: conducting,
      maskOf: network.maskOf,
      faults: faults,
      groundFault: faults.some(function (fault) { return fault.kind === 'ground'; }),
      shortFault: faults.some(function (fault) {
        return fault.kind === 'short-phase' || fault.kind === 'short-neutral';
      })
    };
  }

  /* Punto fijo. `controls` guarda lo que hace el usuario o el reloj:
     held, position, actuated, tripped, blown, overload, preset, mode.
     `previous` es el estado visual del ciclo anterior: los contactos tienen
     memoria y un enclavamiento no debe caerse al soltar el pulsador. */
  function solve(project, controls, previous) {
    const components = (project && project.components) || [];
    const wires = (project && project.wires) || [];
    const controlMap = controls || {};

    let active = Object.create(null);
    components.forEach(function (component) {
      active[component.id] = (previous && previous[component.id]) || false;
    });

    const seen = Object.create(null);
    let snapshot = null;
    let stable = false;
    let oscillation = false;
    let cycles = 0;

    for (let i = 0; i < MAX_CYCLES; i += 1) {
      cycles = i + 1;
      snapshot = evaluate(components, wires, controlMap, active);

      const current = signature(components, active);
      const next = signature(components, snapshot.active);

      if (current === next) {
        stable = true;
        break;
      }

      if (seen[current]) {
        oscillation = true;
        /* Congelamos la fase actual para que dibujo y red coincidan. */
        snapshot.active = active;
        break;
      }

      seen[current] = true;
      active = snapshot.active;
    }

    if (!stable && !oscillation) oscillation = true;

    snapshot.stable = stable;
    snapshot.oscillation = oscillation;
    snapshot.cycles = cycles;
    return snapshot;
  }

  engine.solve = solve;
  engine.evaluate = function (project, controls, active) {
    return evaluate(
      (project && project.components) || [],
      (project && project.wires) || [],
      controls || {},
      active || Object.create(null)
    );
  };
})(window);
