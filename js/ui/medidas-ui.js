/* ==========================================================================
   MandoLab · medidas y recorrido de la corriente
   Textos de tensión e intensidad, y las dos preferencias del panel: cómo se
   anima el flujo y si las medidas se escriben sobre el esquema.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const PREFS = [
    { id: 'sim-flow', key: 'mandolab.flujo', attr: 'data-flujo', fallback: 'corriente' },
    { id: 'sim-measures', key: 'mandolab.medidas', attr: 'data-medidas', fallback: 'no' }
  ];

  function number(value) {
    const size = Math.abs(value);
    if (size < 1e-6) return '0';
    const digits = size >= 100 ? 0 : size >= 10 ? 1 : size >= 0.1 || size === 0 ? 2 : 3;
    return size.toFixed(digits).replace('.', ',');
  }

  function wireText(measure) {
    return measure ? number(measure.voltage) + ' V · ' + number(measure.current) + ' A' : '';
  }

  /* Ramas de una carga: la de una lámpara o la de cada devanado de un motor.
     Parada, solo se enseña la impedancia que tendría. */
  function loadText(branches) {
    if (!branches || !branches.length) return '';
    const first = branches[0];
    const same = branches.every(function (branch) {
      return number(branch.voltage) === number(first.voltage) &&
        number(branch.current) === number(first.current);
    });
    const one = function (branch) {
      return number(branch.voltage) + ' V · ' + number(branch.current) + ' A · ' +
        number(branch.ohms) + ' Ω';
    };
    if (same) return one(first) + (branches.length > 1 ? ' por fase' : '');
    return branches.map(function (branch) { return branch.name + ': ' + one(branch); }).join(' | ');
  }

  function read(key) {
    try { return global.localStorage.getItem(key); } catch (error) { return null; }
  }

  function apply(pref, value) {
    document.documentElement.setAttribute(pref.attr, value);
  }

  /* Botón para recuperar las lecturas ocultas con doble clic. Solo se enseña
     cuando hay alguna. */
  function syncHidden() {
    const button = document.getElementById('sim-measures-reset');
    if (!button || !CADE.Editor || !CADE.Editor.whole) return;
    const count = CADE.Editor.whole().wires.filter(function (wire) {
      return wire.measure && wire.measure.hidden;
    }).length;
    button.hidden = count === 0;
    button.textContent = 'Mostrar las lecturas ocultas (' + count + ')';
  }

  function init() {
    PREFS.forEach(function (pref) {
      const control = document.getElementById(pref.id);
      const value = read(pref.key) || pref.fallback;
      apply(pref, value);
      if (!control) return;

      const check = control.type === 'checkbox';
      if (check) control.checked = value === 'si';
      else control.value = value;

      control.addEventListener('change', function () {
        const next = check ? (control.checked ? 'si' : 'no') : control.value;
        apply(pref, next);
        try { global.localStorage.setItem(pref.key, next); } catch (error) { /* sin memoria */ }
      });
    });

    const reset = document.getElementById('sim-measures-reset');
    if (reset) {
      reset.addEventListener('click', function () {
        if (CADE.Editor && CADE.Editor.clearHiddenMeasures) CADE.Editor.clearHiddenMeasures();
        syncHidden();
      });
    }
    if (CADE.util && CADE.util.bus) {
      CADE.util.bus.on('editor:change', syncHidden);
      CADE.util.bus.on('project:state', syncHidden);
    }
    document.addEventListener('change', function (event) {
      if (event.target && event.target.id === 'sim-measures') syncHidden();
    });
    syncHidden();
  }

  CADE.Medidas = { number: number, wireText: wireText, loadText: loadText };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
