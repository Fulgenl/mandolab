/* ==========================================================================
   MandoLab · motor · medidas
   Tensión, intensidad e impedancia en régimen alterno senoidal. Cada carga es
   la impedancia que sale de su placa; cables y contactos cerrados son ideales
   (0 Ω). Con longitud y sección, la caída se calcula en cables.js. Sin DOM.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine = CADE.engine || {};
  const PHASE = engine.PHASE;
  const ANGLE = { L1: 0, L2: -120, L3: 120 };
  const TINY = 1e-6;
  const WIRE = 1000;

  /* Números complejos como pares [real, imaginario]. */
  function add(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
  function mul(a, b) { return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }
  function abs(a) { return Math.hypot(a[0], a[1]); }
  function polar(r, degrees) {
    const rad = degrees * Math.PI / 180;
    return [r * Math.cos(rad), r * Math.sin(rad)];
  }
  function degrees(a) { return Math.atan2(a[1], a[0]) * 180 / Math.PI; }

  /* Gauss con pivote sobre una matriz y un término complejos. */
  function solveLinear(matrix, vector) {
    const n = vector.length;
    for (let col = 0; col < n; col += 1) {
      let pivot = col;
      for (let row = col + 1; row < n; row += 1) {
        if (abs(matrix[row][col]) > abs(matrix[pivot][col])) pivot = row;
      }
      if (abs(matrix[pivot][col]) < 1e-12) continue;
      [matrix[col], matrix[pivot]] = [matrix[pivot], matrix[col]];
      [vector[col], vector[pivot]] = [vector[pivot], vector[col]];

      const p = matrix[col][col];
      const norm = p[0] * p[0] + p[1] * p[1];
      const inverse = [p[0] / norm, -p[1] / norm];
      for (let row = 0; row < n; row += 1) {
        if (row === col || abs(matrix[row][col]) === 0) continue;
        const factor = mul(matrix[row][col], inverse);
        for (let k = col; k < n; k += 1) {
          matrix[row][k] = sub(matrix[row][k], mul(factor, matrix[col][k]));
        }
        vector[row] = sub(vector[row], mul(factor, vector[col]));
      }
    }
    return vector.map(function (value, i) {
      const p = matrix[i][i];
      const norm = p[0] * p[0] + p[1] * p[1];
      return norm < 1e-20 ? [0, 0] : mul(value, [p[0] / norm, -p[1] / norm]);
    });
  }

  /* Ramas con impedancia de cada carga. Los motores trifásicos se modelan
     devanado a devanado (seis bornes) o como estrella equivalente. */
  function branchesOf(component) {
    const model = engine.devices.get(component.type);
    const rating = model && engine.values.ratingOf(component);
    if (!rating) return [];

    const motor = component.type.indexOf('motor') === 0;
    const factor = motor ? rating.cosphi * rating.efficiency : 1;
    const ohms = rating.voltage * rating.voltage * factor / rating.power;
    const lag = motor ? Math.acos(rating.cosphi) * 180 / Math.PI : 0;
    const key = function (t) { return component.id + ':' + t; };
    const branch = function (a, b, r, name) {
      return { id: component.id, a: a, b: b, z: polar(r, lag), ohms: r, name: name };
    };

    if (model.windings) {
      return model.windings.map(function (w) {
        return branch(key(w[0]), key(w[1]), 3 * ohms, w[0] + '-' + w[1]);
      });
    }
    if (model.kind === 'motor3') {
      return model.terminals.map(function (t) {
        return branch(key(t), component.id + ':estrella', ohms, t);
      });
    }
    return [branch(key(model.load[0]), key(model.load[1]), ohms, '')];
  }

  /* Tensión impuesta por las fuentes en cada nodo eléctrico. */
  function sourceNets(components, netOf) {
    const fixed = new Map();
    const feeds = new Map();

    components.forEach(function (component) {
      const model = engine.devices.get(component.type);
      if (!model || !model.source) return;
      const line = engine.values.sourceVoltageOf(component);
      const phaseVolts = component.type === 'fuente-3f' ? line / Math.sqrt(3) : line;

      Object.keys(model.source).forEach(function (terminal) {
        const net = netOf(component.id, terminal);
        if (!net) return;
        const name = model.source[terminal];
        const volts = name in ANGLE ? polar(phaseVolts, ANGLE[name]) : [0, 0];
        if (name in ANGLE || !fixed.has(net)) fixed.set(net, volts);
        if (!feeds.has(net)) feeds.set(net, []);
        feeds.get(net).push(component.id + ':' + terminal);
      });
    });
    return { fixed: fixed, feeds: feeds };
  }

  /* Tensión de cada nodo: los sin fuente (punto de estrella) se despejan. */
  function voltages(branches, netKey, fixed) {
    const free = [];
    branches.forEach(function (branch) {
      [branch.a, branch.b].forEach(function (terminal) {
        const net = netKey(terminal);
        if (!fixed.has(net) && free.indexOf(net) === -1) free.push(net);
      });
    });

    const matrix = free.map(function () { return free.map(function () { return [0, 0]; }); });
    const vector = free.map(function () { return [0, 0]; });
    branches.forEach(function (branch) {
      const y = [branch.z[0] / (branch.ohms * branch.ohms), -branch.z[1] / (branch.ohms * branch.ohms)];
      const ends = [netKey(branch.a), netKey(branch.b)];
      ends.forEach(function (net, side) {
        const i = free.indexOf(net);
        if (i < 0) return;
        const other = ends[1 - side];
        matrix[i][i] = add(matrix[i][i], y);
        const j = free.indexOf(other);
        if (j >= 0) matrix[i][j] = sub(matrix[i][j], y);
        else vector[i] = add(vector[i], mul(y, fixed.get(other) || [0, 0]));
      });
    });

    const solved = solveLinear(matrix, vector);
    return function (net) {
      const i = free.indexOf(net);
      return i >= 0 ? solved[i] : fixed.get(net) || [0, 0];
    };
  }

  /* Reparte en los conductores ideales de un nodo lo que entra y sale por sus
     bornes. Con caminos en paralelo se reparte como si fueran iguales. */
  function spread(nodes, edges, inject, currents) {
    const index = new Map();
    nodes.forEach(function (name, i) { index.set(name, i); });
    const n = nodes.length - 1; /* El último nodo es la referencia. */
    if (n < 1) return;

    const matrix = [];
    for (let i = 0; i < n; i += 1) {
      matrix.push(new Array(n).fill(null).map(function () { return [0, 0]; }));
    }
    edges.forEach(function (edge) {
      const a = index.get(edge.a);
      const b = index.get(edge.b);
      if (a === b) return;
      /* Un contacto cerrado opone mucho más que un trozo de cable. */
      const weight = edge.wire ? WIRE : 1;
      [[a, b], [b, a]].forEach(function (pair) {
        if (pair[0] >= n) return;
        matrix[pair[0]][pair[0]][0] += weight;
        if (pair[1] < n) matrix[pair[0]][pair[1]][0] -= weight;
      });
    });

    const vector = nodes.slice(0, n).map(function (name) {
      return (inject.get(name) || [0, 0]).slice();
    });
    const potential = solveLinear(matrix, vector);
    potential.push([0, 0]);
    edges.forEach(function (edge) {
      const drop = sub(potential[index.get(edge.a)], potential[index.get(edge.b)]);
      const weight = edge.wire ? WIRE : 1;
      currents.set(edge, [drop[0] * weight, drop[1] * weight]);
    });
  }

  function compute(project, snapshot) {
    const components = (project && project.components) || [];
    const wires = (project && project.wires) || [];
    const out = { fault: false, wires: {}, loads: {} };
    if (!snapshot || !snapshot.netOf) return out;
    if (snapshot.faults && snapshot.faults.length) {
      out.fault = true;
      return out;
    }

    const netOf = snapshot.netOf;
    const netKey = function (terminal) {
      const cut = terminal.indexOf(':');
      return netOf(terminal.slice(0, cut), terminal.slice(cut + 1)) || terminal;
    };
    const sources = sourceNets(components, netOf);

    let branches = [];
    components.forEach(function (component) {
      if (snapshot.energized[component.id]) branches = branches.concat(branchesOf(component));
    });
    const volts = voltages(branches, netKey, sources.fixed);

    /* Corriente de cada rama y lo que mete o saca en sus bornes. */
    const inject = new Map();
    const push = function (terminal, current) {
      inject.set(terminal, add(inject.get(terminal) || [0, 0], current));
    };
    branches.forEach(function (branch) {
      const drop = sub(volts(netKey(branch.a)), volts(netKey(branch.b)));
      const current = mul(drop, [branch.z[0] / (branch.ohms * branch.ohms),
        -branch.z[1] / (branch.ohms * branch.ohms)]);
      push(branch.a, sub([0, 0], current));
      push(branch.b, current);
      const load = out.loads[branch.id] || (out.loads[branch.id] = []);
      load.push({ name: branch.name, voltage: abs(drop), current: abs(current), ohms: branch.ohms });
    });

    /* La fuente de cada nodo cierra el balance. */
    sources.feeds.forEach(function (terminals, net) {
      let total = [0, 0];
      net.members.forEach(function (name) { total = add(total, inject.get(name) || [0, 0]); });
      terminals.forEach(function (terminal) {
        push(terminal, [-total[0] / terminals.length, -total[1] / terminals.length]);
      });
      net.returned = total;
    });

    /* Conductores ideales: cables y polos cerrados, agrupados por nodo. */
    const groups = new Map();
    const edge = function (a, b, wire) {
      const net = netKey(a);
      if (!groups.has(net)) groups.set(net, []);
      groups.get(net).push({ a: a, b: b, wire: wire });
    };
    (snapshot.conducting || []).forEach(function (pair) { edge(pair[0], pair[1], null); });
    wires.forEach(function (wire) {
      if (!wire.from || !wire.to) return;
      edge(wire.from.component + ':' + wire.from.terminal,
        wire.to.component + ':' + wire.to.terminal, wire.id);
    });

    groups.forEach(function (edges, net) {
      const currents = new Map();
      spread(net.members, edges, inject, currents);
      const voltage = volts(net);
      /* Referencia de sentido: en una fase, su propia tensión (va de la fuente
         a la carga); en el neutro, la corriente que vuelve (de la carga a la
         fuente). Es el semiciclo positivo. */
      let reference = voltage;
      if (abs(reference) < TINY) {
        const back = net.returned || [0, 0];
        reference = abs(back) > TINY ? back : [1, 0];
      }
      const neutral = abs(voltage) < TINY;

      edges.forEach(function (item) {
        if (!item.wire) return;
        const current = currents.get(item) || [0, 0];
        const amps = abs(current);
        const along = current[0] * reference[0] + current[1] * reference[1];
        out.wires[item.wire] = {
          voltage: abs(voltage),
          current: amps < TINY ? 0 : amps,
          /* 1: de `from` a `to`; -1: al revés; 0: no pasa corriente. */
          direction: amps < TINY ? 0 : (along >= 0 ? 1 : -1),
          angle: amps < TINY ? 0 : degrees(current),
          neutral: neutral
        };
      });
    });

    /* Cables que ningún conductor cerrado une a nada: solo tienen tensión. */
    return out;
  }

  /* El reloj pide las medidas en cada fotograma: se recalculan solo si cambia
     el estado eléctrico. */
  let last = { project: null, key: '', value: null };

  function of(project, snapshot) {
    if (!snapshot) return compute(project, snapshot);
    const key = JSON.stringify([snapshot.active, snapshot.energized, snapshot.conducting,
      (snapshot.faults || []).length,
      project.components.map(function (component) { return component.props || 0; })]);
    if (last.project !== project || last.key !== key) {
      last = { project: project, key: key, value: compute(project, snapshot) };
    }
    return last.value;
  }

  engine.medidas = {
    compute: compute,
    of: of,
    /* Piezas que reutiliza el cálculo con cables reales (cables.js). */
    kit: { add: add, sub: sub, mul: mul, abs: abs, branchesOf: branchesOf,
      sourceNets: sourceNets, voltages: voltages }
  };
})(window);
