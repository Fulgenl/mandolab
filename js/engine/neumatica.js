/* ==========================================================================
   MandoLab · motor · neumática
   Red de aire aparte de la eléctrica: los cables que unen bocas neumáticas
   son tubos. Es un modelo de funcionamiento, no de caudales: el aire está o
   no está, y los reguladores solo cambian la velocidad del cilindro.

   - feed: mejor camino desde un compresor (0…1); vent: mejor camino al escape.
   - Una boca de trabajo sin conectar escapa a la atmósfera.
   - El aire encerrado entre válvulas conserva la presión que tenía.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine = CADE.engine || {};
  const devices = engine.devices;
  const AIR = {};
  const STROKE = { min: 100, max: 60000, base: 1000 };
  const END = 0.001;

  /* spool: reposo y accionada, cada una con sus vías. Las bocas 3 y 5 son
     escapes. drive: quién mueve la corredera. */
  const REST_32 = [['2', '3']];
  const WORK_32 = [['1', '2']];
  const REST_52 = [['1', '2'], ['4', '5']];
  const WORK_52 = [['1', '4'], ['2', '3']];

  function define(type, model) {
    AIR[type] = model;
    devices.define(type, {
      kind: model.hand ? 'manual' : 'air',
      air: true,
      active: function (component, control) {
        if (model.hand) return Boolean(control.held || control.actuated);
        if (model.spool) return Boolean(control.shifted);
        if (model.cylinder) return Number(control.pos) > 0.5;
        return false;
      }
    });
  }

  define('compresor', { source: '1' });
  define('unidad-aire', { pass: ['1', '2'] });
  define('regulador-caudal', { pass: ['1', '2'], throttle: true });
  define('valvula-32-pulsador', { spool: [REST_32, WORK_32], exhaust: ['3'], hand: 'hold' });
  define('valvula-32-electro', { spool: [REST_32, WORK_32], exhaust: ['3'], drive: 'spring' });
  define('valvula-52-palanca', { spool: [REST_52, WORK_52], exhaust: ['3', '5'], hand: 'latch' });
  define('valvula-52-electro', { spool: [REST_52, WORK_52], exhaust: ['3', '5'], drive: 'spring' });
  define('valvula-52-biestable', { spool: [REST_52, WORK_52], exhaust: ['3', '5'], drive: 'memory' });
  define('cilindro-simple', { cylinder: 'spring', ports: ['1'] });
  define('cilindro-doble', { cylinder: 'double', ports: ['1', '2'] });

  function isAir(type) { return Boolean(AIR[type]); }

  function upper(value) { return String(value || '').trim().toUpperCase(); }

  function throttleOf(component) {
    const value = Number(component.props && component.props.open);
    return value >= 1 && value <= 100 ? value / 100 : 0.5;
  }

  /* Tramos por los que pasa el aire, con el caudal en cada sentido. */
  function passages(component, control) {
    const model = AIR[component.type];
    const link = function (a, b, there, back) {
      return { a: component.id + ':' + a, b: component.id + ':' + b, there: there, back: back };
    };
    if (!model) {
      /* Un borne o empalme en mitad de un tubo lo deja pasar. */
      return component.type === 'borne' ? [link('1', '2', 1, 1)] : [];
    }
    if (model.pass) {
      /* El regulador estrangula de 1 a 2; al volver, el antirretorno abre. */
      return [link('1', '2', model.throttle ? throttleOf(component) : 1, 1)];
    }
    if (model.spool) {
      const moved = model.hand ? control.held || control.actuated : control.shifted;
      return model.spool[moved ? 1 : 0].map(function (way) { return link(way[0], way[1], 1, 1); });
    }
    return [];
  }

  /* Mejor camino desde unos extremos hasta cada boca: por el tramo más
     estrecho de cada recorrido, quedándose con el recorrido más ancho. */
  function widest(starts, links, forward) {
    const best = new Map();
    const queue = [];
    const offer = function (name, flow) {
      if (flow <= (best.get(name) || 0)) return;
      best.set(name, flow);
      queue.push(name);
    };
    starts.forEach(function (name) { offer(name, 1); });
    while (queue.length) {
      const name = queue.shift();
      const flow = best.get(name);
      (links.get(name) || []).forEach(function (edge) {
        offer(edge.to, Math.min(flow, forward ? edge.out : edge.into));
      });
    }
    return best;
  }

  function network(project, controls) {
    const links = new Map();
    const tubes = {};
    const sources = [];
    const vents = [];
    const used = new Set();
    const join = function (a, b, there, back) {
      if (!links.has(a)) links.set(a, []);
      if (!links.has(b)) links.set(b, []);
      links.get(a).push({ to: b, out: there, into: back });
      links.get(b).push({ to: a, out: back, into: there });
    };

    (project.wires || []).forEach(function (wire) {
      if (!wire.from || !wire.to) return;
      const a = wire.from.component + ':' + wire.from.terminal;
      const b = wire.to.component + ':' + wire.to.terminal;
      used.add(a);
      used.add(b);
      join(a, b, 1, 1);
      tubes[wire.id] = a;
    });

    (project.components || []).forEach(function (component) {
      const model = AIR[component.type];
      const at = function (port) { return component.id + ':' + port; };
      passages(component, controls[component.id] || {}).forEach(function (way) {
        join(way.a, way.b, way.there, way.back);
      });
      if (!model) return;
      if (model.source) sources.push(at(model.source));
      (model.exhaust || []).forEach(function (port) { vents.push(at(port)); });
      /* Bocas de trabajo al aire: 2 y 4 de las válvulas, o las del cilindro. */
      const open = model.spool ? ['2', '4'] : model.ports || (model.pass ? ['2'] : []);
      open.map(at).forEach(function (name) { if (!used.has(name)) vents.push(name); });
    });

    return {
      tubes: tubes,
      feed: widest(sources, links, true),
      vent: widest(vents, links, false)
    };
  }

  /* 1 con presión, 0 sin ella, null si el aire ha quedado encerrado. */
  function pressureOf(air, name) {
    if (air.vent.get(name)) return 0;
    return air.feed.get(name) ? 1 : null;
  }

  /* Un tubo alimentado y a la vez abierto a la atmósfera es una fuga. */
  function leaks(air) {
    let found = false;
    air.feed.forEach(function (flow, name) { if (air.vent.get(name)) found = true; });
    return found;
  }

  /* --- Movimiento ---------------------------------------------------------- */

  function coilOn(components, snapshot, name) {
    return Boolean(name) && components.some(function (component) {
      return component.type === 'electrovalvula' && devices.deviceOf(component) === name &&
        snapshot.energized[component.id];
    });
  }

  function moveSpools(components, snapshot, controlOf) {
    components.forEach(function (component) {
      const model = AIR[component.type];
      if (!model || !model.drive) return;
      const control = controlOf(component.id);
      const on = coilOn(components, snapshot, devices.deviceOf(component));
      if (model.drive === 'spring') { control.shifted = on; return; }
      const back = coilOn(components, snapshot, upper(component.props && component.props.coil12));
      /* Con las dos bobinas a la vez, la corredera se queda donde estaba. */
      if (on !== back) control.shifted = on;
    });
  }

  function strokeOf(component) {
    const value = Number(component.props && component.props.stroke);
    return value >= STROKE.min && value <= STROKE.max ? value : STROKE.base;
  }

  /* Velocidad entre -1 y 1. La marca el tramo más estrecho de los dos lados:
     por eso regular el escape también frena el cilindro. */
  function speedOf(model, air, control, at) {
    const chamber = function (port) {
      const name = at(port);
      const now = pressureOf(air, name);
      if (now !== null) control['p' + port] = now;
      return { p: Number(control['p' + port]) || 0, feed: air.feed.get(name) || 0, vent: air.vent.get(name) || 0 };
    };
    const one = chamber('1');
    if (model.cylinder === 'spring') {
      if (one.p && one.feed) return one.feed;
      return one.p ? 0 : -one.vent;
    }
    const two = chamber('2');
    if (one.p === two.p) return 0;
    if (one.p) return Math.min(one.feed, two.vent);
    return -Math.min(two.feed, one.vent);
  }

  function moveCylinders(components, controls, project, dt, controlOf) {
    const air = network(project, controls);
    components.forEach(function (component) {
      const model = AIR[component.type];
      if (!model || !model.cylinder) return;
      const control = controlOf(component.id);
      const at = function (port) { return component.id + ':' + port; };
      const speed = speedOf(model, air, control, at);
      const pos = (Number(control.pos) || 0) + speed * dt / strokeOf(component);
      control.pos = Math.min(1, Math.max(0, Math.round(pos * 1e6) / 1e6));
      control.speed = control.pos <= 0 || control.pos >= 1 ? 0 : speed;
      pressSensors(components, component, control.pos, controlOf);
    });
  }

  /* Los finales de carrera del vástago se nombran en la ficha del cilindro. */
  function pressSensors(components, cylinder, pos, controlOf) {
    const props = cylinder.props || {};
    const mark = function (name, on) {
      if (!name) return;
      components.forEach(function (component) {
        const sensor = component.type === 'final-carrera' || devices.isSensor(component.type);
        if (sensor && devices.deviceOf(component) === name) {
          controlOf(component.id).actuated = on;
        }
      });
    };
    mark(upper(props.sensorIn), pos <= END);
    mark(upper(props.sensorOut), pos >= 1 - END);
  }

  function hasAir(components) {
    return components.some(function (component) { return isAir(component.type); });
  }

  /* En reposo el vástago está recogido y ya pisa su final de carrera. */
  function start(sim, controlOf) {
    const components = sim.project.components || [];
    components.forEach(function (component) {
      const model = AIR[component.type];
      if (model && model.cylinder) pressSensors(components, component, 0, controlOf);
    });
  }

  function step(sim, snapshot, dt, controlOf) {
    const components = sim.project.components || [];
    if (!hasAir(components)) return;
    moveSpools(components, snapshot, controlOf);
    moveCylinders(components, sim.controls, sim.project, dt, controlOf);
  }

  /* Presión de cada tubo para la pantalla. */
  function view(sim, snapshot) {
    const components = sim.project.components || [];
    snapshot.air = { tubes: {}, leak: false };
    if (!hasAir(components)) return;
    const air = network(sim.project, sim.controls);
    Object.keys(air.tubes).forEach(function (id) {
      snapshot.air.tubes[id] = pressureOf(air, air.tubes[id]) === 1;
    });
    snapshot.air.leak = leaks(air);
    snapshot.detail = snapshot.detail || {};
    components.forEach(function (component) {
      const model = AIR[component.type];
      if (!model || !model.cylinder) return;
      const pos = Number((sim.controls[component.id] || {}).pos) || 0;
      snapshot.detail[component.id] = { pos: Math.round(pos * 100) / 100 };
    });
  }

  /* Extremo neumático de un cable: bocas de una pieza de aire. */
  function isTube(project, wire) {
    return [wire.from, wire.to].some(function (end) {
      const component = end && project.components.find(function (item) { return item.id === end.component; });
      return Boolean(component) && isAir(component.type);
    });
  }

  (engine.extensions = engine.extensions || []).push({ start: start, step: step, view: view });

  engine.air = { isAir: isAir, isTube: isTube, network: network, pressureOf: pressureOf, STROKE: STROKE };
})(window);
