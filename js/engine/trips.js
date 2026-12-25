/* ==========================================================================
   MandoLab · motor · disparo de protecciones
   Qué aparatos abren ante una falta a tierra o un cortocircuito. Solo mira
   la red: abre cada protección en una copia y comprueba si la falta se va.
   No calcula corrientes ni curvas: con dos protecciones en serie abre la
   más cercana a la falta, como en una instalación con selectividad.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine = CADE.engine || {};
  const devices = engine.devices;
  const net = engine.net;

  const FUSES = ['fusible', 'fusible-3p'];
  const SHORT = FUSES.concat([
    'magnetotermico', 'magnetotermico-1p', 'magnetotermico-2p',
    'magnetotermico-4p', 'guardamotor'
  ]);

  function isFuse(type) {
    return FUSES.indexOf(type) !== -1;
  }

  /* Un banco de pruebas: evalúa el circuito con esos aparatos abiertos. */
  function bench(project, controls, active) {
    return function (ids) {
      const next = Object.assign({}, controls);
      ids.forEach(function (id) {
        next[id] = Object.assign({}, controls[id], { tripped: true, blown: true });
      });
      return engine.evaluate(project, next, active);
    };
  }

  /* Cierra del grupo los que sobran: quedan solo los que hacen falta juntos. */
  function needed(ids, clears) {
    let set = ids.slice();
    ids.forEach(function (id) {
      const rest = set.filter(function (other) { return other !== id; });
      if (rest.length && clears(rest)) set = rest;
    });
    return set;
  }

  /* Cuántas fases siguen en contacto con tierra. */
  function grounded(snapshot) {
    return snapshot.faults.reduce(function (sum, fault) {
      if (fault.kind !== 'ground') return sum;
      return sum + fault.phases.filter(function (name) { return name[0] === 'L'; }).length;
    }, 0);
  }

  /* Potenciales de más que se tocan: dos fases en un nodo cuentan uno. */
  function shorted(snapshot) {
    return snapshot.nets.reduce(function (sum, item) {
      const live = item.mask & (engine.PHASES | engine.PHASE.N);
      return sum + Math.max(0, net.bits(live) - 1);
    }, 0);
  }

  function ready(project, controls, test) {
    return (project.components || []).filter(function (component) {
      const control = controls[component.id] || {};
      return test(component.type) && !control.tripped && !control.blown;
    });
  }

  /* Falta a tierra: el diferencial que, al abrir, reduce la falta. Dos en
     paralelo no la quitan por separado, pero la corriente pasa por los dos. */
  function ground(project, controls, active) {
    const open = bench(project, controls, active);
    const before = grounded(open([]));
    const clears = function (ids) { return grounded(open(ids)) < before; };
    const list = ready(project, controls, function (type) {
      return String(type).indexOf('diferencial') === 0;
    }).map(function (component) { return component.id; });

    const alone = list.filter(function (id) { return clears([id]); });
    if (alone.length || !list.length) return alone;
    return clears(list) ? needed(list, clears) : [];
  }

  /* ¿Le llega fase a este polo por alguno de sus lados? */
  function fed(snapshot, id, pole) {
    return pole.some(function (terminal) {
      return (snapshot.maskOf(id, terminal) & engine.PHASES) !== 0;
    });
  }

  /* `a` está detrás de `b` si, al abrir también `b`, algún polo suyo se queda
     sin la fase que le llegaba. */
  function losesFeed(open, a, b) {
    const single = open([a.id]);
    const both = open([a.id, b.id]);
    return devices.get(a.type).poles(a, {}, false).some(function (pole) {
      return fed(single, a.id, pole) && !fed(both, a.id, pole);
    });
  }

  /* Cortocircuito: abre la protección más cercana. Diferenciales y térmicos
     no cuentan: ni uno ni otro cortan un cortocircuito. */
  function short(project, controls, active) {
    const open = bench(project, controls, active);
    const before = shorted(open([]));
    if (!before) return [];

    const clears = function (ids) { return shorted(open(ids)) < before; };
    const list = ready(project, controls, function (type) { return SHORT.indexOf(type) !== -1; });
    const alone = list.filter(function (item) { return clears([item.id]); });

    if (alone.length) {
      return alone.filter(function (item) {
        return !alone.some(function (other) {
          return other !== item && losesFeed(open, other, item) && !losesFeed(open, item, other);
        });
      }).map(function (item) { return item.id; });
    }

    const ids = list.map(function (item) { return item.id; });
    return ids.length && clears(ids) ? needed(ids, clears) : [];
  }

  engine.trips = { ground: ground, short: short, isFuse: isFuse };
})(window);
