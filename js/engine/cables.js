/* ==========================================================================
   MandoLab · motor · cables reales
   Caída de tensión y corriente de cortocircuito a partir de la longitud, la
   sección y el material de cada cable. Un cable sin datos cuenta como ideal.

   Hipótesis (se enseñan también en pantalla):
   - Solo resistencia: la reactancia del cable se desprecia, algo razonable
     hasta secciones de unos 120 mm².
   - Conductividad en m/(Ω·mm²): cobre 56 y aluminio 35 a 20 °C; cobre 48 y
     aluminio 30 a 70 °C.
   - Caída: cable a 70 °C y cada carga como impedancia constante de su placa.
   - Cortocircuito franco. Máximo: cable a 20 °C y tensión +5 %. Mínimo: cable
     a 70 °C y tensión −5 %.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine = CADE.engine || {};
  const PHASE = engine.PHASE;

  const GAMMA = {
    cu: { cold: 56, hot: 48 },
    al: { cold: 35, hot: 30 }
  };
  const SECTIONS = [0.5, 0.75, 1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120];
  const LIMITS = { length: [0.1, 5000], section: [0.5, 400] };
  const C_MAX = 1.05;
  const C_MIN = 0.95;
  /* Límites del REBT (ITC-BT-19) para la instalación interior. */
  const DROP_LAMP = 3;
  const DROP_OTHER = 5;
  const NONE = 1e-9;

  function inside(value, range) {
    const number = Number(value);
    return Number.isFinite(number) && number >= range[0] && number <= range[1] ? number : 0;
  }

  /* Datos válidos de un cable, o null si falta la longitud o la sección. */
  function dataOf(wire) {
    const raw = wire && wire.cable;
    if (!raw || typeof raw !== 'object') return null;
    const length = inside(raw.length, LIMITS.length);
    const section = inside(raw.section, LIMITS.section);
    if (!length || !section) return null;
    return { length: length, section: section, material: raw.material === 'al' ? 'al' : 'cu' };
  }

  function ohmsOf(cable, state) {
    return cable.length / (GAMMA[cable.material][state || 'hot'] * cable.section);
  }

  /* Une bornes que están al mismo potencial: polos cerrados y cables ideales. */
  function merger() {
    const parent = new Map();
    function find(name) {
      if (!parent.has(name)) parent.set(name, name);
      let root = name;
      while (parent.get(root) !== root) root = parent.get(root);
      parent.set(name, root);
      return root;
    }
    return {
      find: find,
      union: function (a, b) { parent.set(find(a), find(b)); }
    };
  }

  function endsOf(wire) {
    return [wire.from.component + ':' + wire.from.terminal,
      wire.to.component + ':' + wire.to.terminal];
  }

  /* Red con los cables de datos conocidos como ramas resistivas. */
  function networkOf(project, snapshot) {
    const merge = merger();
    const cables = [];
    (snapshot.conducting || []).forEach(function (pair) { merge.union(pair[0], pair[1]); });
    (project.wires || []).forEach(function (wire) {
      if (!wire.from || !wire.to) return;
      const ends = endsOf(wire);
      const cable = dataOf(wire);
      if (cable) cables.push({ id: wire.id, a: ends[0], b: ends[1], cable: cable });
      else merge.union(ends[0], ends[1]);
    });

    const sources = engine.medidas.kit.sourceNets(project.components || [], function (id, terminal) {
      return merge.find(id + ':' + terminal);
    });
    return { find: merge.find, cables: cables, fixed: sources.fixed, feeds: sources.feeds };
  }

  function branchOf(item, state) {
    const ohms = ohmsOf(item.cable, state);
    return { id: item.id, a: item.a, b: item.b, z: [ohms, 0], ohms: ohms };
  }

  /* Nodos a los que se llega desde `start` recorriendo ramas. */
  function reach(start, branches, find) {
    const seen = new Set(start);
    const queue = start.slice();
    const links = new Map();
    branches.forEach(function (branch) {
      const a = find(branch.a);
      const b = find(branch.b);
      [[a, b], [b, a]].forEach(function (pair) {
        if (!links.has(pair[0])) links.set(pair[0], []);
        links.get(pair[0]).push(pair[1]);
      });
    });
    while (queue.length) {
      (links.get(queue.shift()) || []).forEach(function (next) {
        if (!seen.has(next)) { seen.add(next); queue.push(next); }
      });
    }
    return seen;
  }

  /* --- Caída de tensión ---------------------------------------------------- */

  function drops(project, snapshot, network, out) {
    const kit = engine.medidas.kit;
    let loads = [];
    project.components.forEach(function (component) {
      if (snapshot.energized[component.id]) loads = loads.concat(kit.branchesOf(component));
    });
    const wires = network.cables.map(function (item) { return branchOf(item, 'hot'); });
    const fed = reach(Array.from(network.fixed.keys()), wires.concat(loads), network.find);
    const live = wires.concat(loads).filter(function (branch) { return fed.has(network.find(branch.a)); });
    const volts = kit.voltages(live, network.find, network.fixed);
    const across = function (branch) {
      return kit.abs(kit.sub(volts(network.find(branch.a)), volts(network.find(branch.b))));
    };

    wires.forEach(function (branch) {
      const drop = fed.has(network.find(branch.a)) ? across(branch) : 0;
      const current = drop / branch.ohms;
      out.wires[branch.id] = { ohms: branch.ohms, drop: drop, current: current, loss: drop * current };
    });

    const ideal = engine.medidas.of(project, snapshot).loads;
    const turn = {};
    loads.forEach(function (branch) {
      const k = turn[branch.id] = (turn[branch.id] || 0) + 1;
      const rated = ideal[branch.id] && ideal[branch.id][k - 1];
      if (!rated || !rated.voltage) return;
      const voltage = across(branch);
      const drop = Math.max(0, rated.voltage - voltage);
      const percent = drop / rated.voltage * 100;
      const worst = out.loads[branch.id];
      if (worst && worst.percent >= percent) return;
      out.loads[branch.id] = { voltage: voltage, ideal: rated.voltage, drop: drop, percent: percent };
    });

    project.components.forEach(function (component) {
      const load = out.loads[component.id];
      if (!load) return;
      load.limit = engine.devices.kindOf(component.type) === 'lamp' ? DROP_LAMP : DROP_OTHER;
      load.over = load.percent > load.limit;
    });
  }

  /* --- Cortocircuito ------------------------------------------------------- */

  /* Resistencia desde un nodo hasta la fuente que lo alimenta: se prueba con
     1 V a través de 1 Ω y se deduce del divisor de tensión. */
  function pathOhms(node, branches, network) {
    if (network.fixed.has(node)) return 0;
    const near = reach([node], branches, network.find);
    const local = branches.filter(function (branch) { return near.has(network.find(branch.a)); });
    const fixed = new Map();
    near.forEach(function (name) { if (network.fixed.has(name)) fixed.set(name, [0, 0]); });
    if (!fixed.size) return null;
    fixed.set('#prueba', [1, 0]);
    const probe = { a: node, b: '#prueba', z: [1, 0], ohms: 1 };
    const find = function (name) { return name === '#prueba' ? name : network.find(name); };
    const v = engine.medidas.kit.voltages(local.concat([probe]), find, fixed)(node)[0];
    return v / (1 - v);
  }

  /* Fuente que alimenta un nodo: tensión fase-neutro e impedancia propia. */
  function feederOf(node, branches, network, byId) {
    const near = reach([node], branches, network.find);
    let feeder = null;
    near.forEach(function (name) {
      const terminals = network.feeds.get(name);
      if (feeder || !terminals) return;
      const component = byId[terminals[0].split(':')[0]];
      const three = component.type === 'fuente-3f';
      const volts = engine.values.sourceVoltageOf(component) / (three ? Math.sqrt(3) : 1);
      const icc = Number(component.props && component.props.icc) * 1000;
      feeder = { volts: volts, known: icc > 0, ohms: icc > 0 ? C_MAX * volts / icc : 0, three: three };
    });
    return feeder;
  }

  function divide(volts, ohms) { return ohms > NONE ? volts / ohms : null; }

  /* Máxima: la impedancia de la fuente se suma en cuadratura (casi toda es
     reactiva junto a un transformador), que es el caso que da más corriente. */
  function maxCurrent(phases, neutral, feeder) {
    const z = feeder.ohms;
    const mean = phases.reduce(function (sum, r) { return sum + r; }, 0) / phases.length;
    if (phases.length >= 3) return divide(C_MAX * feeder.volts, Math.hypot(mean, z));
    if (phases.length === 2) {
      return divide(C_MAX * feeder.volts * Math.sqrt(3), Math.hypot(2 * mean, 2 * z));
    }
    return divide(C_MAX * feeder.volts, Math.hypot(mean + (neutral || 0), z));
  }

  /* Mínima: la impedancia de la fuente se suma entera, el caso que menos
     corriente da y el que decide si la protección llega a disparar. */
  function minCurrent(phases, neutral, feeder) {
    const z = feeder.ohms * (feeder.three ? 2 : 1);
    const top = Math.max.apply(null, phases);
    if (neutral !== null) return divide(C_MIN * feeder.volts, top + neutral + z);
    if (phases.length < 2) return null;
    return divide(C_MIN * feeder.volts * Math.sqrt(3), 2 * top + z);
  }

  function pointsOf(component) {
    const kind = engine.devices.kindOf(component.type);
    if (kind === 'protection') {
      return engine.devices.terminals(component.type).filter(function (id) {
        return /^[135]$/.test(id) || id === 'N' || id === 'N1';
      });
    }
    const model = engine.devices.get(component.type);
    if (!engine.values.isRated(component.type) || engine.devices.isSource(component.type)) return [];
    return model.line || model.terminals || model.load || [];
  }

  function faults(project, snapshot, network, out) {
    const byId = {};
    project.components.forEach(function (component) { byId[component.id] = component; });
    const cold = network.cables.map(function (item) { return branchOf(item, 'cold'); });
    const hot = network.cables.map(function (item) { return branchOf(item, 'hot'); });

    project.components.forEach(function (component) {
      const seen = { cold: {}, hot: {} };
      let feeder = null;
      pointsOf(component).forEach(function (terminal) {
        const mask = snapshot.maskOf(component.id, terminal);
        const name = ['L1', 'L2', 'L3', 'N'].find(function (p) { return mask === PHASE[p]; });
        if (!name || name in seen.cold) return;
        const node = network.find(component.id + ':' + terminal);
        const ohms = pathOhms(node, cold, network);
        if (ohms === null) return;
        seen.cold[name] = ohms;
        seen.hot[name] = pathOhms(node, hot, network);
        if (name !== 'N') feeder = feeder || feederOf(node, cold, network, byId);
      });
      if (!feeder) return;

      const list = function (state) {
        return ['L1', 'L2', 'L3'].filter(function (p) { return p in seen[state]; })
          .map(function (p) { return seen[state][p]; });
      };
      const neutral = function (state) { return 'N' in seen[state] ? seen[state].N : null; };
      const protection = engine.devices.isProtection(component.type);
      out.faults[component.id] = {
        max: maxCurrent(list('cold'), neutral('cold'), feeder),
        min: protection ? null : minCurrent(list('hot'), neutral('hot'), feeder),
        known: feeder.known,
        phases: list('cold').length
      };
    });
  }

  /* --- Resultado ----------------------------------------------------------- */

  function compute(project, snapshot) {
    const wires = (project && project.wires) || [];
    const out = { fault: false, known: 0, missing: 0, wires: {}, loads: {}, faults: {} };
    wires.forEach(function (wire) { if (dataOf(wire)) out.known += 1; else out.missing += 1; });
    if (!snapshot || !snapshot.maskOf) return out;
    if (snapshot.faults && snapshot.faults.length) {
      out.fault = true;
      return out;
    }
    const network = networkOf(project, snapshot);
    drops(project, snapshot, network, out);
    faults(project, snapshot, network, out);
    return out;
  }

  let last = { project: null, key: '', value: null };

  function of(project, snapshot) {
    if (!snapshot) return compute(project, snapshot);
    const key = JSON.stringify([snapshot.active, snapshot.energized, snapshot.conducting,
      (snapshot.faults || []).length,
      project.components.map(function (component) { return component.props || 0; }),
      project.wires.map(function (wire) { return [wire.id, wire.from, wire.to, wire.cable || 0]; })]);
    if (last.project !== project || last.key !== key) {
      last = { project: project, key: key, value: compute(project, snapshot) };
    }
    return last.value;
  }

  engine.cables = {
    SECTIONS: SECTIONS,
    LIMITS: LIMITS,
    dataOf: dataOf,
    ohmsOf: ohmsOf,
    compute: compute,
    of: of
  };
})(window);
