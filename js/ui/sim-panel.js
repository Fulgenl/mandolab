/* ==========================================================================
   MandoLab · panel de simulación
   Mandos, protecciones, temporizadores y estado del reloj en el inspector.
   Solo pinta y recoge gestos: la simulación vive en CADE.Simulation.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const esc = utils.escapeHtml;

  const SELECTOR = 'selector-2p';
  const PROTECTIONS = [
    'fusible', 'fusible-3p', 'magnetotermico', 'magnetotermico-1p', 'magnetotermico-2p',
    'magnetotermico-4p',
    'diferencial', 'diferencial-2p', 'rele-termico', 'guardamotor'
  ];

  let panel = null;
  let controlsEl = null;
  let faultsEl = null;
  let hintEl = null;
  let stateEl = null;
  let timeEl = null;
  let dotEl = null;
  let speedEl = null;
  let playBtn = null;
  let pauseBtn = null;
  let stepBtn = null;
  let ready = false;

  /* Arranque --------------------------------------------------------------- */
  function ensure() {
    if (ready) return;

    panel = document.getElementById('sim-panel');
    controlsEl = document.getElementById('sim-controls');
    faultsEl = document.getElementById('sim-faults');
    hintEl = document.getElementById('sim-hint');
    stateEl = document.getElementById('sim-state');
    timeEl = document.getElementById('sim-time');
    dotEl = document.getElementById('sim-dot');
    speedEl = document.getElementById('sim-speed');
    playBtn = document.getElementById('btn-sim-play');
    pauseBtn = document.getElementById('btn-sim-pause');
    stepBtn = document.getElementById('btn-sim-step');

    if (panel) {
      panel.addEventListener('pointerdown', onPanelDown);
      panel.addEventListener('click', onPanelClick);
      panel.addEventListener('keydown', onPanelKeyDown);
      panel.addEventListener('keyup', onPanelKeyUp);
    }

    if (speedEl) {
      speedEl.addEventListener('change', function () {
        CADE.Simulation.setSpeed(parseFloat(speedEl.value) || 1);
      });
    }

    ready = true;
  }

  function init() {
    ensure();
    refresh();
    sync();
  }

  /* Mandos y protecciones del proyecto ------------------------------------- */
  function refresh() {
    ensure();
    if (!controlsEl) return;

    const project = CADE.Editor.whole();
    const mandos = [];
    const protections = [];
    const loads = [];
    const heads = new Set();

    project.components.forEach(function (component) {
      const kind = CADE.engine.devices.kindOf(component.type);
      if (kind === 'manual') {
        /* Un pulsador importado de CADe son dos contactos con el mismo cabezal:
           se maneja con un solo botón, porque se accionan juntos. */
        const head = component.props && component.props.head;
        if (head && heads.has(head)) return;
        if (head) heads.add(head);
        mandos.push(component);
      }
      if (kind === 'protection' && PROTECTIONS.indexOf(component.type) !== -1) {
        protections.push(component);
      }
      if (CADE.engine.values && CADE.engine.values.isRated(component.type)) {
        loads.push(component);
      }
    });

    let html = '';

    if (mandos.length) {
      html += '<p class="sim-group-title">Mandos</p><div class="sim-buttons">';
      html += mandos.map(function (component) {
        const paired = component.props && component.props.head;
        const name = paired ? 'Pulsador NA+NC' : CADE.SimRows.shortName(component.type);
        const main = '<button class="sim-btn" type="button" data-mando="' + esc(component.id) +
          '" aria-pressed="false">' + esc(component.label) + ' · ' +
          esc(name) + '</button>';
        const reset = component.type === 'seta-emergencia'
          ? '<button class="sim-btn sim-btn--warn" type="button" data-reset="' +
            esc(component.id) + '">' + esc(component.label) + ' · rearmar</button>'
          : '';
        return main + reset;
      }).join('');
      html += '</div>';
    }

    if (protections.length) {
      html += '<p class="sim-group-title">Protecciones</p><div class="sim-buttons">';
      html += protections.map(function (component) {
        const overload = CADE.engine.devices.isThermal(component.type)
          ? '<button class="sim-btn" type="button" data-overload="' + esc(component.id) +
            '" aria-pressed="false">' + esc(component.label) + ' · sobrecarga</button>'
          : '';

        const fuse = component.type === 'fusible' || component.type === 'fusible-3p';
        const test = component.type.indexOf('diferencial') === 0
          ? '<button class="sim-btn sim-btn--warn" type="button" data-test="' + esc(component.id) +
            '">' + esc(component.label) + ' · probar</button>'
          : '<button class="sim-btn sim-btn--warn" type="button" data-trip="' + esc(component.id) +
            '">' + esc(component.label) + ' · ' + (fuse ? 'fundir' : 'disparar') + '</button>';

        return overload + test +
          '<button class="sim-btn" type="button" data-reset="' + esc(component.id) +
          '">' + esc(component.label) + ' · rearmar</button>';
      }).join('');
      html += '</div>';
    }

    if (loads.length) {
      html += '<p class="sim-group-title">Cargas</p><div id="sim-loads" class="sim-loads"></div>';
    }

    if (!html) {
      html = '<p class="card-hint">Añade un pulsador, un selector o una protección para manejarlos desde aquí.</p>';
    }

    html += '<div id="sim-extras"></div>';
    html += '<p class="sim-group-title">Temporizadores</p><div id="sim-timers" class="sim-timers"></div>';

    controlsEl.innerHTML = html;

    if (hintEl) {
      hintEl.textContent = mandos.length
        ? 'Ejecuta y mantén pulsado un mando, en el panel o en el lienzo.'
        : 'Ejecuta el circuito y observa el resaltado de cables y bobinas.';
    }
  }

  /* Sincronización --------------------------------------------------------- */
  function sync() {
    ensure();

    const info = CADE.Simulation.state();
    const running = info.running;
    const started = info.started;

    if (playBtn) {
      playBtn.disabled = running;
      playBtn.classList.toggle('is-on', running);
      playBtn.setAttribute('aria-pressed', String(running));
    }
    if (pauseBtn) pauseBtn.disabled = !running;
    if (stepBtn) stepBtn.disabled = running;

    if (stateEl) {
      stateEl.textContent = running ? 'Ejecutando' : (started ? 'Pausada' : 'Detenida');
    }
    if (dotEl) {
      dotEl.className = 'dot ' + (running ? 'dot--live' : (started ? 'dot--paused' : 'dot--idle'));
    }
    if (hintEl && running) {
      hintEl.textContent = 'En marcha. Mantén pulsado un mando para accionarlo.';
    }

    const engineState = info.sim;
    const seconds = engineState ? engineState.time / 1000 : 0;
    if (timeEl) timeEl.textContent = seconds.toFixed(1).replace('.', ',') + ' s';

    CADE.SimRows.timers(engineState);
    CADE.SimRows.loads(engineState);
    CADE.SimExtras.sync(engineState);
    syncMandos(engineState);
  }

  /* Refleja el estado de cada mando y de cada protección en su botón. */
  function syncMandos(info) {
    if (!controlsEl) return;

    const controls = (info && info.controls) || {};
    const project = CADE.Editor.whole();

    utils.qsa('[data-mando]', controlsEl).forEach(function (button) {
      const control = controls[button.dataset.mando];
      if (!control) return;

      const component = project.components.filter(function (item) {
        return item.id === button.dataset.mando;
      })[0];

      let on = Boolean(control.held || control.actuated);

      if (component && component.type === SELECTOR) {
        on = Number(control.position) === 1;
      } else if (component && component.type === 'selector-3p') {
        on = Number(control.position) > 0;
        button.textContent = component.label + ' · posición ' + (Number(control.position) || 0);
      } else if (component && component.type === 'seccionador-3p') {
        on = Boolean(control.closed);
      } else if (component && component.type === 'interruptor') {
        on = Boolean(control.closed);
      } else if (component && component.type === 'seta-emergencia') {
        on = Boolean(control.latched);
      } else if (component && component.type === 'flotador') {
        on = Boolean(control.actuated);
      }

      button.classList.toggle('is-on', on);
      button.setAttribute('aria-pressed', String(on));
    });

    const snapshot = info && info.snapshot;
    const active = snapshot ? snapshot.active || {} : {};

    utils.qsa('[data-reset]', controlsEl).forEach(function (button) {
      button.classList.toggle('is-tripped', Boolean(active[button.dataset.reset]));
    });

    utils.qsa('[data-overload]', controlsEl).forEach(function (button) {
      const control = controls[button.dataset.overload];
      const on = Boolean(control && control.overload);
      button.classList.toggle('is-on', on);
      button.setAttribute('aria-pressed', String(on));
    });
  }

  /* Faltas del circuito ---------------------------------------------------- */
  function faults(snapshot) {
    ensure();
    if (!faultsEl) return;

    const list = (snapshot && snapshot.faults) || [];
    if (!list.length) {
      faultsEl.hidden = true;
      faultsEl.innerHTML = '';
      return;
    }

    const seen = [];
    list.forEach(function (fault) {
      const text = CADE.Simulation.faultText(fault);
      if (text && seen.indexOf(text) === -1) seen.push(text);
    });

    faultsEl.hidden = false;
    faultsEl.innerHTML = seen.map(function (text) {
      return '<li>' + esc(text) + '</li>';
    }).join('');
  }

  /* Gestos del panel ------------------------------------------------------- */
  function onPanelDown(event) {
    const button = event.target.closest('[data-mando]');
    if (!button) return;

    event.preventDefault();
    CADE.Simulation.press(button.dataset.mando);
  }

  function onPanelClick(event) {
    const overload = event.target.closest('[data-overload]');
    if (overload) {
      CADE.Simulation.toggleOverload(overload.dataset.overload);
      return;
    }

    const trip = event.target.closest('[data-trip]');
    if (trip) {
      CADE.Simulation.trip(trip.dataset.trip);
      return;
    }

    const test = event.target.closest('[data-test]');
    if (test) {
      CADE.Simulation.testTrip(test.dataset.test);
      return;
    }

    const reset = event.target.closest('[data-reset]');
    if (reset) CADE.Simulation.reset(reset.dataset.reset);
  }

  function onPanelKeyDown(event) {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    const button = event.target.closest('[data-mando]');
    if (!button) return;

    event.preventDefault();
    CADE.Simulation.press(button.dataset.mando);
  }

  function onPanelKeyUp(event) {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    const button = event.target.closest('[data-mando]');
    if (!button) return;

    event.preventDefault();
    CADE.Simulation.releaseAll();
  }

  CADE.SimPanel = {
    init: init,
    refresh: refresh,
    sync: sync,
    faults: faults
  };
})(window);
