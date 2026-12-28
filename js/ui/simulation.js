/* ==========================================================================
   MandoLab · simulación conectada al editor
   Reloj, mandos, protecciones y traslado del estado del motor al lienzo.
   Este módulo no toca el DOM del panel: avisa a CADE.SimPanel.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const bus = utils.bus;

  const MOMENTARY = ['pulsador-na', 'pulsador-nc', 'pulsador-doble', 'final-carrera',
    'valvula-32-pulsador'];
  const SELECTOR = 'selector-2p';
  const STRUCTURAL = ['init', 'place', 'wire', 'delete', 'edit', 'history', 'load', 'new', 'paste'];

  const state = {
    sim: null,
    started: false,
    running: false,
    frame: 0,
    last: 0,
    held: [],
    faultKey: '',
    eventKey: '',
    oscillated: false,
    speed: 1,
    uiAt: 0
  };

  let ready = false;

  /* Arranque --------------------------------------------------------------- */
  function init() {
    if (ready) return;

    global.addEventListener('pointerup', releaseAll);
    global.addEventListener('pointercancel', releaseAll);
    global.addEventListener('blur', releaseAll);
    bus.on('editor:change', function (detail) {
      onProjectChange(detail && detail.reason);
    });

    ready = true;
    refreshPanel();
    syncPanel();
  }

  /* Motor ------------------------------------------------------------------ */
  function componentById(id) {
    const project = (state.sim && state.sim.project()) || CADE.Editor.whole();
    const list = project.components || [];

    for (let i = 0; i < list.length; i += 1) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  function kindOf(type) {
    return CADE.engine.devices.kindOf(type);
  }

  function ensureSim() {
    if (state.sim) return state.sim;

    state.sim = CADE.engine.create(CADE.Editor.whole(), { speed: state.speed });
    state.started = false;
    state.running = false;
    state.held = [];
    state.faultKey = '';
    state.eventKey = '';
    state.oscillated = false;
    return state.sim;
  }

  function startPaused() {
    const sim = ensureSim();
    state.started = true;
    apply(sim.snapshot());
    syncPanel();
    return sim;
  }

  function play() {
    const changed = !state.sim;
    const sim = ensureSim();
    if (!sim.project().components.length) {
      notify('Coloca algún componente antes de ejecutar.', 'info');
      return;
    }

    sim.play();
    state.started = true;
    state.running = true;
    startLoop();
    apply(sim.snapshot());
    syncPanel();
    /* Esquema recién cambiado: la revisión avisa si encuentra fallos. */
    if (changed) bus.emit('simulation:start', {});
  }

  function pause() {
    if (!state.sim) return;
    state.sim.pause();
    state.running = false;
    stopLoop();
    syncPanel();
  }

  function stop() {
    if (!state.sim) return;
    state.sim.stop();
    state.started = false;
    state.running = false;
    state.held = [];
    state.faultKey = '';
    state.eventKey = '';
    state.oscillated = false;
    stopLoop();
    CADE.Editor.clearSimulation();
    syncPanel();
  }

  function toggle() {
    if (state.running) pause();
    else play();
  }

  function step() {
    const sim = startPaused();
    apply(sim.stepOnce());
    syncPanel();
  }

  function setSpeed(value) {
    const speed = utils.clamp(Number(value) || 1, 0.25, 10);
    state.speed = speed;
    if (state.sim) state.sim.setSpeed(speed);
    syncPanel();
  }

  /* Condición de sobrecarga del relé térmico: no se deduce de la corriente,
     se inyecta desde el panel para probar el disparo temporizado. */
  function setOverload(id, value) {
    const sim = ensureSim();
    state.started = true;
    apply(sim.setControl(id, { overload: Boolean(value) }));
    syncPanel();
  }

  function toggleOverload(id) {
    const sim = ensureSim();
    const control = sim.state().controls[id] || {};
    setOverload(id, !control.overload);
  }

  /* Reloj ------------------------------------------------------------------ */
  function startLoop() {
    if (state.frame) return;

    state.last = global.performance.now();

    const tick = function (now) {
      state.frame = 0;
      if (!state.sim) return;

      const dt = Math.min(120, Math.max(0, now - state.last));
      state.last = now;
      state.sim.tick(dt);

      const info = state.sim.state();
      if (!info.running) state.running = false;
      apply(info.snapshot);

      if (now - state.uiAt > 120) {
        state.uiAt = now;
        syncPanel();
      }

      if (state.running) state.frame = global.requestAnimationFrame(tick);
      else syncPanel();
    };

    state.frame = global.requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (!state.frame) return;
    global.cancelAnimationFrame(state.frame);
    state.frame = 0;
  }

  /* Estado del motor hacia la vista ---------------------------------------- */
  function apply(snapshot) {
    if (!snapshot) return;

    CADE.Editor.applySimulation(snapshot);
    CADE.SimNotices.report(state, snapshot, componentById);
    if (CADE.SimPanel) CADE.SimPanel.faults(snapshot);
  }

  /* Mandos ----------------------------------------------------------------- */
  function press(component) {
    if (!state.started) startPaused();
    if (!state.sim) return;

    if (component.type === SELECTOR) {
      const controls = state.sim.state().controls;
      const current = (controls[component.id] && Number(controls[component.id].position)) || 0;
      apply(state.sim.setControl(component.id, { position: current === 1 ? 0 : 1 }));
      syncPanel();
      return;
    }

    /* 1-0-2: siempre pasa por el centro, y al volver va al otro lado. */
    if (component.type === 'selector-3p') {
      const control = state.sim.state().controls[component.id] || {};
      const position = Number(control.position) || 0;
      apply(state.sim.setControl(component.id, position
        ? { position: 0, side: position } : { position: control.side === 1 ? 2 : 1 }));
      syncPanel();
      return;
    }

    /* El seccionador conmuta y se queda en la posición elegida. */
    if (component.type === 'seccionador-3p' || component.type === 'interruptor') {
      const controls = state.sim.state().controls;
      const closed = Boolean(controls[component.id] && controls[component.id].closed);
      apply(state.sim.setControl(component.id, { closed: !closed }));
      syncPanel();
      return;
    }

    /* La seta queda enclavada; se rearma desde el panel. */
    if (component.type === 'seta-emergencia') {
      apply(state.sim.setControl(component.id, { latched: true }));
      syncPanel();
      return;
    }

    /* Termostato, presostato, flotador y detector: conmutan al alcanzar su consigna y
       se quedan en la posición elegida hasta volver a pulsarlos. */
    if (CADE.engine.devices.isSensor(component.type) || component.type === 'valvula-52-palanca') {
      const controls = state.sim.state().controls;
      const actuated = Boolean(controls[component.id] && controls[component.id].actuated);
      apply(state.sim.setControl(component.id, { actuated: !actuated }));
      syncPanel();
      return;
    }

    if (MOMENTARY.indexOf(component.type) === -1) return;

    if (state.held.indexOf(component.id) === -1) state.held.push(component.id);
    const patch = component.type === 'final-carrera' ? { actuated: true } : { held: true };
    apply(state.sim.setControl(component.id, patch));
    syncPanel();
  }

  function release(id) {
    if (!state.sim) return;

    const index = state.held.indexOf(id);
    if (index === -1) return;
    state.held.splice(index, 1);
    apply(state.sim.release(id));
    syncPanel();
  }

  function releaseAll() {
    if (!state.held.length) return;
    state.held.slice().forEach(release);
  }

  /* Puntero sobre el lienzo: el editor delega aquí antes de arrastrar. */
  function handlePointer(event) {
    if (!event || !event.target) return false;

    const node = event.target.closest ? event.target.closest('.component-node') : null;
    if (!node) return false;

    const component = componentById(node.dataset.id);
    if (!component) return false;

    if (kindOf(component.type) !== 'manual') return false;

    /* Con el reloj parado un clic solo selecciona: se avisa para que el mando
       no parezca roto. Cada pieza avisa como mucho una vez cada pocos
       segundos, así que insistir con el ratón no llena la pantalla de globos. */
    if (!state.started) {
      hintStopped(component);
      return false;
    }

    event.preventDefault();
    press(component);
    return true;
  }

  /* Aviso de mando con el reloj parado. Se guarda la última vez por pieza. */
  const stoppedHints = {};

  function hintStopped(component) {
    const now = Date.now();
    if (stoppedHints[component.id] && now - stoppedHints[component.id] < 8000) return;
    stoppedHints[component.id] = now;

    const catalog = CADE.Catalog && CADE.Catalog.find(component.type);
    const name = catalog ? catalog.name : component.type;
    notify(component.label + ' · ' + name +
      ': pulsa Ejecutar (F5) y vuelve a pulsarlo para accionarlo.', 'info');
  }

  /* Protecciones ----------------------------------------------------------- */
  function action(id, kind) {
    const sim = ensureSim();
    state.started = true;

    let snapshot = null;
    if (kind === 'test') snapshot = sim.testTrip(id);
    else if (kind === 'trip') snapshot = sim.trip(id);
    else snapshot = sim.reset(id);

    apply(snapshot);
    syncPanel();
  }

  /* Proyecto --------------------------------------------------------------- */
  function onProjectChange(reason) {
    if (STRUCTURAL.indexOf(reason) === -1) {
      /* Mover o rotar no cambia la electricidad: el motor sigue igual. */
      refreshPanel();
      syncPanel();
      return;
    }

    if (state.started) {
      stop();
      notify('Simulación detenida: el esquema ha cambiado.', 'info');
    }

    /* Deshacer o abrir otro archivo cambia el objeto del proyecto: el motor se
       crea de nuevo en el siguiente arranque para no simular el anterior. */
    state.sim = null;

    refreshPanel();
    syncPanel();
  }

  /* Ayudas ----------------------------------------------------------------- */
  function refreshPanel() {
    if (CADE.SimPanel && CADE.SimPanel.refresh) CADE.SimPanel.refresh();
  }

  function syncPanel() {
    if (CADE.SimPanel && CADE.SimPanel.sync) CADE.SimPanel.sync();
  }

  function notify(message, kind) {
    if (CADE.UI && CADE.UI.toast) CADE.UI.toast(message, kind || 'info');
  }

  CADE.Simulation = {
    init: init,
    play: play,
    pause: pause,
    toggle: toggle,
    stop: stop,
    step: step,
    setSpeed: setSpeed,
    handlePointer: handlePointer,
    press: function (id) {
      const component = componentById(id);
      if (component) press(component);
    },
    trip: function (id) { action(id, 'trip'); },
    testTrip: function (id) { action(id, 'test'); },
    reset: function (id) { action(id, 'reset'); },
    toggleOverload: toggleOverload,
    setOverload: setOverload,
    releaseAll: releaseAll,
    faultText: CADE.SimNotices.faultText,
    state: function () {
      return {
        started: state.started,
        running: state.running,
        speed: state.speed,
        sim: state.sim ? state.sim.state() : null
      };
    }
  };
})(window);
