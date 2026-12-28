/* ==========================================================================
   MandoLab · motor · simulación en el tiempo
   Reloj simulado, mandos, temporizadores, disparos y paso a paso.
   El motor no toca el DOM: la interfaz lo consulta y pinta.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine = CADE.engine || {};
  const devices = engine.devices;

  const DEFAULTS = {
    stepMs: 100,
    speed: 1,
    timerPreset: 3000,
    thermalPreset: 5000,
    speedMin: 0.25,
    speedMax: 10
  };

  function copy(value) {
    const out = {};
    Object.keys(value || {}).forEach(function (key) { out[key] = value[key]; });
    return out;
  }

  function create(project, options) {
    const opts = Object.assign({}, DEFAULTS, options || {});
    const sim = {
      project: project || { components: [], wires: [] },
      controls: Object.create(null),
      timers: Object.create(null),
      running: false,
      speed: opts.speed,
      stepMs: opts.stepMs,
      time: 0,
      acc: 0,
      active: null,
      snapshot: null,
      lastEvent: null
    };

    function find(id) {
      const list = sim.project.components || [];
      for (let i = 0; i < list.length; i += 1) {
        if (list[i].id === id) return list[i];
      }
      return null;
    }

    /* Autómata y neumática se enganchan aquí (plc.js, neumatica.js): `step`
       avanza su estado en cada paso y `view` completa la foto del instante. */
    function extensions() { return engine.extensions || []; }

    function solve() {
      const snapshot = engine.solve(sim.project, sim.controls, sim.active);
      sim.active = snapshot.active;
      extensions().forEach(function (part) {
        if (part.view) part.view(sim, snapshot, controlOf);
      });
      return snapshot;
    }

    /* Los props del proyecto (preset, modo, posición...) son el estado inicial. */
    function seedControls() {
      sim.controls = Object.create(null);
      (sim.project.components || []).forEach(function (component) {
        if (component.props) sim.controls[component.id] = copy(component.props);
      });
      extensions().forEach(function (part) { if (part.start) part.start(sim, controlOf); });
    }

    function controlOf(id) {
      if (!sim.controls[id]) {
        const component = find(id);
        const props = component && component.props ? component.props : {};
        sim.controls[id] = copy(props);
      }
      return sim.controls[id];
    }

    /* Los contactos NA y NC de un mismo pulsador comparten cabezal: al
       accionar uno se accionan los dos. La marca viaja en props.head. */
    function headOf(component) {
      const head = component && component.props ? component.props.head : '';
      return typeof head === 'string' ? head : '';
    }

    function propagateHead(id, patch) {
      const head = headOf(find(id));
      if (!head) return;

      (sim.project.components || []).forEach(function (other) {
        if (other.id === id || headOf(other) !== head) return;
        const peer = controlOf(other.id);
        Object.keys(patch || {}).forEach(function (key) { peer[key] = patch[key]; });
      });
    }

    function timerOf(id) {
      if (!sim.timers[id]) {
        sim.timers[id] = { elapsed: 0, tail: 0, done: false, overload: 0 };
      }
      return sim.timers[id];
    }

    function presetOf(id, fallback) {
      const value = Number(controlOf(id).preset);
      return value > 0 ? value : fallback;
    }

    /* Diferenciales y protecciones de cortocircuito (trips.js). Quedan
       abiertas hasta que se rearman a mano, como el aparato real. */
    function applyTrips(snapshot) {
      if (snapshot.groundFault) {
        const ids = engine.trips.ground(sim.project, sim.controls, sim.active);
        ids.forEach(function (id) { controlOf(id).tripped = true; });
        if (ids.length) sim.lastEvent = { kind: 'ground-trip', id: ids[0], ids: ids, at: sim.time };
      }

      if (snapshot.shortFault) {
        const ids = engine.trips.short(sim.project, sim.controls, sim.active);
        ids.forEach(function (id) {
          controlOf(id)[engine.trips.isFuse(find(id).type) ? 'blown' : 'tripped'] = true;
        });
        if (ids.length) sim.lastEvent = { kind: 'short-trip', id: ids[0], ids: ids, at: sim.time };
      }
    }

    function updateTimers(snapshot, dt) {
      (sim.project.components || []).forEach(function (component) {
        if (component.type !== 'temporizador') return;

        const control = controlOf(component.id);
        const timer = timerOf(component.id);
        const preset = presetOf(component.id, opts.timerPreset);
        const on = Boolean(snapshot.energized[component.id]);
        const mode = control.mode === 'desconexion' ? 'desconexion' : 'conexion';

        if (mode === 'conexion') {
          if (on) {
            timer.elapsed = Math.min(preset, timer.elapsed + dt);
            timer.done = timer.elapsed >= preset;
          } else {
            timer.elapsed = 0;
            timer.done = false;
          }
          timer.tail = 0;
        } else {
          if (on) {
            timer.tail = preset;
            timer.elapsed = 0;
          } else {
            timer.tail = Math.max(0, timer.tail - dt);
          }
          timer.done = timer.tail > 0;
          timer.elapsed = preset - timer.tail;
        }

        timer.preset = preset;
        timer.mode = mode;
        timer.energized = on;
      });
    }

    /* Los contactos temporizados no tienen reloj propio: copian el estado
       (vencido o no) del temporizador con el que comparten dispositivo. */
    function updateTimedContacts() {
      const done = Object.create(null);

      (sim.project.components || []).forEach(function (component) {
        if (component.type !== 'temporizador') return;
        const device = devices.deviceOf(component);
        if (device) done[device] = Boolean(timerOf(component.id).done);
      });

      (sim.project.components || []).forEach(function (component) {
        if (component.type !== 'contacto-temp-na' && component.type !== 'contacto-temp-nc') return;
        const device = devices.deviceOf(component);
        controlOf(component.id).timerDone = Boolean(device && done[device]);
      });
    }

    /* La sobrecarga no se deduce de la corriente (no se calcula): se introduce
       como condición y el relé dispara cuando se cumple su tiempo. */
    function updateThermal(dt) {
      (sim.project.components || []).forEach(function (component) {
        if (!devices.isThermal(component.type)) return;

        const control = controlOf(component.id);
        const timer = timerOf(component.id);

        if (control.tripped) return;

        if (control.overload) {
          timer.overload += dt;
          if (timer.overload >= presetOf(component.id, opts.thermalPreset)) {
            control.tripped = true;
            sim.lastEvent = { kind: 'thermal-trip', id: component.id, at: sim.time };
          }
        } else {
          timer.overload = 0;
        }
      });
    }

    function step(dt) {
      let snapshot = solve();

      applyTrips(snapshot);
      updateTimers(snapshot, dt);
      updateTimedContacts();
      updateThermal(dt);
      extensions().forEach(function (part) { part.step(sim, snapshot, dt, controlOf); });
      sim.time += dt;

      snapshot = solve();
      sim.snapshot = snapshot;

      if (snapshot.oscillation) sim.running = false;
      return snapshot;
    }

    function advance(ms) {
      let left = Math.max(0, Number(ms) || 0);
      let guard = 0;

      while (left > 0 && guard < 1000) {
        const dt = Math.min(sim.stepMs, left);
        step(dt);
        left -= dt;
        guard += 1;
        if (sim.snapshot && sim.snapshot.oscillation) break;
      }

      return sim.snapshot;
    }

    function setControl(id, patch) {
      const control = controlOf(id);
      Object.keys(patch || {}).forEach(function (key) { control[key] = patch[key]; });
      propagateHead(id, patch);
      sim.snapshot = solve();
      return sim.snapshot;
    }

    function reset(id) {
      const control = controlOf(id);
      control.tripped = false;
      control.blown = false;
      control.overload = false;
      control.held = false;
      control.actuated = false;
      control.latched = false;
      control.timerDone = false;
      sim.timers[id] = { elapsed: 0, tail: 0, done: false, overload: 0 };

      /* Los dos contactos de un pulsador importado comparten cabezal. */
      propagateHead(id, { held: false, actuated: false });

      /* Al rearmar un temporizador, sus contactos vuelven al reposo. */
      const component = find(id);
      const device = component && component.type === 'temporizador'
        ? devices.deviceOf(component) : '';

      if (device) {
        (sim.project.components || []).forEach(function (item) {
          if (item.type !== 'contacto-temp-na' && item.type !== 'contacto-temp-nc') return;
          if (devices.deviceOf(item) === device) controlOf(item.id).timerDone = false;
        });
      }

      sim.snapshot = solve();
      return sim.snapshot;
    }

    function resetAll() {
      seedControls();
      sim.timers = Object.create(null);
      sim.time = 0;
      sim.acc = 0;
      sim.lastEvent = null;
      sim.running = false;
      sim.active = null;
      sim.snapshot = solve();
      return sim.snapshot;
    }

    function setProject(next) {
      sim.project = next || { components: [], wires: [] };
      return resetAll();
    }

    seedControls();
    sim.snapshot = solve();

    return {
      project: function () { return sim.project; },
      setProject: setProject,
      snapshot: function () {
        if (!sim.snapshot) {
          sim.snapshot = solve();
        }
        return sim.snapshot;
      },
      state: function () {
        const controls = {};
        Object.keys(sim.controls).forEach(function (id) {
          controls[id] = copy(sim.controls[id]);
        });
        const timers = {};
        Object.keys(sim.timers).forEach(function (id) {
          timers[id] = copy(sim.timers[id]);
        });
        return {
          running: sim.running,
          speed: sim.speed,
          time: sim.time,
          stepMs: sim.stepMs,
          lastEvent: sim.lastEvent,
          controls: controls,
          timers: timers,
          snapshot: sim.snapshot
        };
      },
      play: function () {
        sim.running = true;
        if (!sim.snapshot) {
          sim.snapshot = solve();
        }
        return sim.snapshot;
      },
      pause: function () {
        sim.running = false;
        return sim.snapshot;
      },
      stop: function () { return resetAll(); },
      toggle: function () {
        return sim.running ? this.pause() : this.play();
      },
      setSpeed: function (value) {
        const speed = Number(value);
        if (Number.isFinite(speed) && speed > 0) {
          sim.speed = Math.min(opts.speedMax, Math.max(opts.speedMin, speed));
        }
        return sim.speed;
      },
      tick: function (realMs) {
        if (!sim.running) return sim.snapshot;
        sim.acc += Math.max(0, Number(realMs) || 0) * sim.speed;

        let guard = 0;
        while (sim.acc >= sim.stepMs && guard < 240) {
          sim.acc -= sim.stepMs;
          step(sim.stepMs);
          guard += 1;
          if (!sim.running) break;
        }
        return sim.snapshot;
      },
      advance: advance,
      stepOnce: function () { return advance(sim.stepMs); },
      setControl: setControl,
      release: function (id) {
        return setControl(id, { held: false, actuated: false });
      },
      trip: function (id) {
        const component = find(id);
        const fuse = component && engine.trips.isFuse(component.type);
        return setControl(id, fuse ? { blown: true } : { tripped: true });
      },
      testTrip: function (id) {
        const component = find(id);
        if (!component || String(component.type).indexOf('diferencial') !== 0) return sim.snapshot;
        return setControl(id, { tripped: true });
      },
      reset: reset,
      resetAll: resetAll,
      setTime: function (ms) {
        sim.time = Math.max(0, Number(ms) || 0);
        return sim.time;
      }
    };
  }

  engine.create = create;
})(window);
