/* ==========================================================================
   MandoLab · filas del panel de simulación
   Temporizadores con su avance y cargas con su consumo nominal.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const esc = CADE.util.escapeHtml;

  function shortName(type) {
    const item = CADE.Catalog && CADE.Catalog.find(type);
    return item ? item.name : type;
  }

  function decimal(value, digits) {
    return Number(value).toFixed(digits).replace('.', ',');
  }

  function powerText(value) {
    const watts = Number(value) || 0;
    if (watts >= 1000) return decimal(watts / 1000, 2) + ' kW';
    return decimal(watts, watts < 10 ? 1 : 0) + ' W';
  }

  /* Conexión de los devanados y sentido de giro del motor de seis bornes.
     El giro es el orden de fases que ve el motor, no una medida de vueltas. */
  function loadSuffix(load) {
    if (!load || load.kind !== 'motor3') return '';

    let text = '';
    if (load.connection === 'estrella') text += ' · estrella';
    else if (load.connection === 'triangulo') text += ' · triángulo';

    if (load.energized && load.direction === 1) text += ' ↻';
    else if (load.energized && load.direction === -1) text += ' ↺';

    return text;
  }

  /* Barras de los temporizadores: la lista se reconstruye solo cuando cambia
     el esquema; el avance se pinta sobre las filas existentes. */
  function syncTimers(info) {
    const container = document.getElementById('sim-timers');
    if (!container) return;

    const project = CADE.Editor.whole();
    const list = project.components.filter(function (component) {
      return component.type === 'temporizador';
    });
    const key = list.map(function (component) {
      const props = component.props || {};
      return component.id + ':' + (props.mode || '') + ':' + (props.preset || '');
    }).join('|');

    if (container.dataset.key !== key) {
      container.dataset.key = key;
      container.innerHTML = list.map(function (component) {
        const props = component.props || {};
        const mode = props.mode === 'desconexion' ? 'desconexión' : 'conexión';
        const preset = Number(props.preset) || 3000;

        return '<div class="sim-timer" data-timer="' + esc(component.id) + '">' +
          '<span class="sim-timer-name">' + esc(component.label) +
            '<span class="sim-timer-mode">' + mode + '</span></span>' +
          '<span class="sim-timer-bar" role="presentation"><i></i></span>' +
          '<span class="sim-timer-value">0,0 / ' +
            (preset / 1000).toFixed(1).replace('.', ',') + ' s</span></div>';
      }).join('') || '<p class="card-hint">Sin temporizadores en el esquema.</p>';
    }

    const timers = (info && info.timers) || {};

    list.forEach(function (component) {
      const row = container.querySelector('[data-timer="' + component.id + '"]');
      if (!row) return;

      const timer = timers[component.id] ||
        { elapsed: 0, preset: Number(component.props && component.props.preset) || 3000 };
      const preset = Number(timer.preset) || 3000;
      const elapsed = Math.min(preset, Number(timer.elapsed) || 0);
      const percent = preset > 0 ? Math.round((elapsed / preset) * 100) : 0;

      const bar = row.querySelector('.sim-timer-bar i');
      const value = row.querySelector('.sim-timer-value');
      if (bar) bar.style.width = percent + '%';
      if (value) {
        value.textContent = (elapsed / 1000).toFixed(1).replace('.', ',') +
          ' / ' + (preset / 1000).toFixed(1).replace('.', ',') + ' s';
      }
    });
  }

  /* Tensión, intensidad e impedancia calculadas de cada carga, y su placa. */
  function syncLoads(info) {
    const container = document.getElementById('sim-loads');
    if (!container || !CADE.engine.values) return;

    const project = CADE.Editor.whole();
    const list = project.components.filter(function (component) {
      return CADE.engine.values.isRated(component.type);
    });
    const key = list.map(function (component) {
      return component.id + ':' + JSON.stringify(component.props || {});
    }).join('|');

    if (container.dataset.key !== key) {
      container.dataset.key = key;
      container.innerHTML = list.map(function (component) {
        return '<div class="sim-load" data-load="' + esc(component.id) + '">' +
          '<span class="sim-load-name">' + esc(component.label) +
            '<span class="sim-load-kind">' + esc(shortName(component.type)) + '</span></span>' +
          '<span class="sim-load-value"></span></div>';
      }).join('');
    }

    const snapshot = info && info.snapshot;
    const measures = snapshot && CADE.engine.medidas.of(project, snapshot);
    const byId = Object.create(null);
    ((snapshot && snapshot.loads) || []).forEach(function (load) {
      byId[load.id] = load;
    });

    list.forEach(function (component) {
      const row = container.querySelector('[data-load="' + component.id + '"]');
      if (!row) return;

      const rating = CADE.engine.values.ratingOf(component);
      const load = byId[component.id];
      const on = Boolean(load && load.energized);
      const value = row.querySelector('.sim-load-value');

      row.classList.toggle('is-on', on);
      if (value && rating) {
        const branches = on && measures && measures.loads[component.id];
        value.textContent = (branches
          ? CADE.Medidas.loadText(branches)
          : '0 V · 0,00 A') +
          ' · placa ' + decimal(rating.voltage, 0) + ' V, ' + powerText(rating.power) +
          loadSuffix(load);
      }
    });
  }

  CADE.SimRows = { timers: syncTimers, loads: syncLoads, shortName: shortName };
})(window);
