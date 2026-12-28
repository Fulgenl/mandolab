/* ==========================================================================
   MandoLab · motor · autómata
   Modelo del autómata compacto y su ciclo: lee entradas, ejecuta el programa
   y escribe salidas en cada paso. Las salidas son contactos de relé que unen
   el común C con Q1…Q4. Sin alimentación en L y N no hace nada y pierde la
   memoria.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine = CADE.engine || {};
  const TYPE = 'automata';
  const OUTPUTS = ['Q1', 'Q2', 'Q3', 'Q4'];
  const INPUTS = ['I1', 'I2', 'I3', 'I4', 'I5', 'I6'];
  const DEFAULT_PROGRAM = '// Marcha y paro con enclavamiento\nQ1 = (I1 OR Q1) AND NOT I2';

  engine.devices.define(TYPE, {
    kind: 'plc',
    load: ['L', 'N'],
    active: function (component, control, env) { return Boolean(env.energized[component.id]); },
    poles: function (component, control, active) {
      const bits = (control.plc && control.plc.bits) || {};
      if (!active) return [];
      return OUTPUTS.filter(function (name) { return bits[name]; })
        .map(function (name) { return ['C', name]; });
    }
  });

  function fresh() {
    return { run: false, bits: {}, timers: {}, counters: {} };
  }

  function evaluate(node, bits) {
    if (node.op === 'var') return Boolean(bits[node.name]);
    if (node.op === 'bit') return node.value;
    if (node.op === 'not') return !evaluate(node.item, bits);
    const test = function (item) { return evaluate(item, bits); };
    return node.op === 'and' ? node.items.every(test) : node.items.some(test);
  }

  /* TON: conexión · TOF: desconexión · TP: impulso de duración fija. */
  function runTimer(rung, input, state, dt) {
    const timer = state.timers[rung.target] ||
      (state.timers[rung.target] = { elapsed: 0, prev: false, busy: false });
    timer.preset = rung.preset;

    if (rung.kind === 'TON') {
      timer.elapsed = input ? Math.min(rung.preset, timer.elapsed + (timer.prev ? dt : 0)) : 0;
      state.bits[rung.target] = input && timer.elapsed >= rung.preset;
    } else if (rung.kind === 'TOF') {
      if (input) timer.busy = true;
      timer.elapsed = input || !timer.busy ? 0 : timer.elapsed + dt;
      if (timer.elapsed >= rung.preset) { timer.busy = false; timer.elapsed = 0; }
      state.bits[rung.target] = input || timer.busy;
    } else {
      if (timer.busy) timer.elapsed += dt;
      if (timer.elapsed >= rung.preset) { timer.busy = false; timer.elapsed = 0; }
      else if (input && !timer.prev && !timer.busy) { timer.busy = true; timer.elapsed = 0; }
      state.bits[rung.target] = timer.busy;
    }
    timer.prev = input;
  }

  function runCounter(rung, input, state) {
    const counter = state.counters[rung.target] ||
      (state.counters[rung.target] = { value: 0, prev: false });
    counter.preset = rung.preset;
    if (evaluate(rung.zero, state.bits)) counter.value = 0;
    else if (input && !counter.prev) counter.value = Math.min(9999, counter.value + 1);
    counter.prev = input;
    state.bits[rung.target] = counter.value >= rung.preset;
  }

  function scan(program, state, dt) {
    program.rungs.forEach(function (rung) {
      const input = evaluate(rung.expr, state.bits);
      if (rung.kind === 'COIL') state.bits[rung.target] = input;
      else if (rung.kind === 'SET') { if (input) state.bits[rung.target] = true; }
      else if (rung.kind === 'RESET') { if (input) state.bits[rung.target] = false; }
      else if (rung.kind === 'CTU') runCounter(rung, input, state);
      else runTimer(rung, input, state, dt);
    });
  }

  function programOf(component) {
    const text = component.props && component.props.program;
    return typeof text === 'string' ? text : DEFAULT_PROGRAM;
  }

  function step(sim, snapshot, dt, controlOf) {
    (sim.project.components || []).forEach(function (component) {
      if (component.type !== TYPE) return;
      const control = controlOf(component.id);
      const program = engine.plcLang.compile(programOf(component));

      /* Con un error en el programa el autómata se queda en paro. */
      if (!snapshot.energized[component.id] || program.errors.length) {
        control.plc = fresh();
        return;
      }
      const state = control.plc || (control.plc = fresh());
      const neutral = snapshot.maskOf(component.id, 'N');
      state.run = true;
      INPUTS.forEach(function (name) {
        state.bits[name] = engine.net.excited(snapshot.maskOf(component.id, name), neutral);
      });
      scan(program, state, dt);
    });
  }

  /* Entradas y salidas a 1, para las luces del dibujo. */
  function view(sim, snapshot) {
    (sim.project.components || []).forEach(function (component) {
      if (component.type !== TYPE) return;
      const state = (sim.controls[component.id] || {}).plc;
      const on = {};
      if (state) {
        INPUTS.concat(OUTPUTS).forEach(function (name) { if (state.bits[name]) on[name] = 1; });
      }
      snapshot.detail = snapshot.detail || {};
      snapshot.detail[component.id] = { on: on, run: Boolean(state && state.run) };
    });
  }

  (engine.extensions = engine.extensions || []).push({ step: step, view: view });

  engine.plc = {
    TYPE: TYPE,
    INPUTS: INPUTS,
    OUTPUTS: OUTPUTS,
    DEFAULT_PROGRAM: DEFAULT_PROGRAM,
    programOf: programOf,
    fresh: fresh,
    evaluate: evaluate,
    scan: scan
  };
})(window);
