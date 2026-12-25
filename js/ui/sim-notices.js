/* ==========================================================================
   MandoLab · avisos de la simulación
   Traduce faltas, disparos y oscilación del motor a avisos, sin repetirlos.
   `state` es el de simulation.js: guarda la última falta y el último disparo.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  function notify(message, kind) {
    if (CADE.UI && CADE.UI.toast) CADE.UI.toast(message, kind || 'info');
  }

  function report(state, snapshot, componentById) {
    reportFaults(state, snapshot);
    reportEvent(state, componentById);
    if (snapshot.oscillation) reportOscillation(state);
  }

  function reportFaults(state, snapshot) {
    const faults = snapshot.faults || [];
    const key = faults.map(function (fault) {
      return fault.kind + ':' + (fault.phases || []).join(',');
    }).join('|');

    if (key === state.faultKey) return;
    state.faultKey = key;

    if (!key) return;

    const seen = [];
    faults.forEach(function (fault) {
      const text = faultText(fault);
      if (text && seen.indexOf(text) === -1) seen.push(text);
    });

    if (seen.length) notify(seen.join(' · '), 'error');
  }

  function faultText(fault) {
    const phases = (fault.phases || []).join(' y ');
    if (fault.kind === 'short-phase') return 'Cortocircuito entre fases (' + phases + ')';
    if (fault.kind === 'short-neutral') return 'Cortocircuito entre fase y neutro (' + phases + ')';
    if (fault.kind === 'ground') return 'Falta a tierra (' + phases + ')';
    return '';
  }

  function reportEvent(state, componentById) {
    const info = state.sim ? state.sim.state() : null;
    const event = info && info.lastEvent;
    if (!event) return;

    const key = event.kind + ':' + event.id + ':' + Math.round(event.at || 0);
    if (key === state.eventKey) return;
    state.eventKey = key;

    const names = (event.ids || [event.id]).map(function (id) {
      const component = componentById(id);
      return (component && component.label) || 'La protección';
    });
    const label = names.join(' y ');
    const verb = names.length > 1 ? ' han disparado' : ' ha disparado';

    if (event.kind === 'thermal-trip') notify(label + verb + ' por sobrecarga.', 'warning');
    if (event.kind === 'ground-trip') notify(label + verb + ' por falta a tierra.', 'warning');
    if (event.kind === 'short-trip') {
      notify(label + verb + ' por cortocircuito. Corrige el cableado y rearma.', 'error');
    }
  }

  function reportOscillation(state) {
    if (state.oscillated) return;
    state.oscillated = true;
    notify('El circuito oscila: la simulación se ha detenido.', 'warning');
  }

  CADE.SimNotices = { report: report, faultText: faultText };
})(window);
