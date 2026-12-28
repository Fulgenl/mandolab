/* ==========================================================================
   MandoLab · diálogo «Cálculo de cables»
   Datos de cada cable, caída de tensión en las cargas y corriente de
   cortocircuito. El cálculo está en engine/cables.js; aquí solo se enseña.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const esc = CADE.util.escapeHtml;
  let dialog = null;

  function byId(id) { return document.getElementById(id); }

  /* Estado que se calcula: el de la simulación o, parada, el de reposo. */
  function current() {
    const project = CADE.Editor.whole();
    const info = CADE.Simulation.state().sim;
    const snapshot = (info && info.snapshot) || CADE.engine.solve(project, {});
    return { project: project, snapshot: snapshot, data: CADE.engine.cables.of(project, snapshot) };
  }

  function result() { return current().data; }

  function electricWires() {
    const project = CADE.Editor.whole();
    return project.wires.filter(function (wire) { return !CADE.engine.air.isTube(project, wire); });
  }

  function amps(value) {
    if (value === null) return '—';
    return value >= 1000 ? CADE.Medidas.number(value / 1000) + ' kA' : CADE.Medidas.number(value) + ' A';
  }

  function named(id) {
    const component = CADE.Editor.whole().components.find(function (item) { return item.id === id; });
    return component ? esc(component.label || component.type) : '';
  }

  function dropRows(data) {
    return Object.keys(data.loads).map(function (id) {
      const load = data.loads[id];
      return '<tr' + (load.over ? ' class="is-over"' : '') + '><th scope="row">' + named(id) + '</th>' +
        '<td>' + CADE.Medidas.number(load.voltage) + ' V</td>' +
        '<td>' + CADE.Medidas.number(load.drop) + ' V</td>' +
        '<td>' + load.percent.toFixed(2).replace('.', ',') + ' %</td>' +
        '<td>' + load.limit + ' %</td></tr>';
    }).join('');
  }

  function faultRows(data) {
    return Object.keys(data.faults).filter(function (id) {
      return data.faults[id].max !== null || data.faults[id].min !== null;
    }).map(function (id) {
      const fault = data.faults[id];
      return '<tr><th scope="row">' + named(id) + '</th><td>' + amps(fault.max) + '</td><td>' +
        amps(fault.min) + '</td></tr>';
    }).join('');
  }

  function startRows(data) {
    return Object.keys(data.loads).filter(function (id) { return data.loads[id].start; }).map(function (id) {
      const start = data.loads[id].start;
      return '<tr' + (start.over ? ' class="is-over"' : '') + '><th scope="row">' + named(id) + '</th>' +
        '<td>' + CADE.Medidas.number(start.voltage) + ' V</td>' +
        '<td>' + start.percent.toFixed(2).replace('.', ',') + ' %</td>' +
        '<td>' + start.limit + ' %</td></tr>';
    }).join('');
  }

  /* Sección orientativa para las cargas que pasan de su límite de caída. */
  function tips(info) {
    const list = [];
    Object.keys(info.data.loads).forEach(function (id) {
      const load = info.data.loads[id];
      if (!load.over) return;
      const section = CADE.engine.cables.suggestSection(info.project, info.snapshot, id);
      if (section) list.push(named(id) + ': ' + CADE.Medidas.number(section) + ' mm²');
    });
    return list.length ? 'Sección orientativa para bajar del límite (en todos los cables con datos): ' +
      list.join(' · ') + '.' : '';
  }

  function table(target, rows, empty) {
    byId(target).querySelector('tbody').innerHTML = rows;
    byId(target).hidden = !rows;
    byId(target + '-empty').hidden = Boolean(rows);
    byId(target + '-empty').textContent = empty;
  }

  function render() {
    if (!dialog || !dialog.open) return;
    const info = current();
    const data = info.data;
    const missing = electricWires().filter(function (wire) { return !CADE.engine.cables.dataOf(wire); }).length;
    byId('cables-known').textContent = String(data.known);
    byId('cables-missing').textContent = String(missing);

    const none = data.fault
      ? 'Hay un cortocircuito en el esquema: arréglalo para poder calcular.'
      : 'Ejecuta la simulación y acciona el circuito: solo se calculan las cargas en marcha.';
    table('cables-drops', data.fault ? '' : dropRows(data), none);
    const tip = data.fault ? '' : tips(info);
    byId('cables-suggest').textContent = tip;
    byId('cables-suggest').hidden = !tip;
    table('cables-start', data.fault ? '' : startRows(data), data.fault ? none
      : 'Pon en marcha un motor con cables con datos para estimar el arranque.');
    table('cables-faults', data.fault ? '' : faultRows(data), data.fault ? none
      : 'Pon la longitud y la sección de los cables, o la Icc de la fuente, para poder calcularlo.');

    const guessed = Object.keys(data.faults).some(function (id) { return !data.faults[id].known; });
    byId('cables-icc').hidden = !guessed;
  }

  /* Datos comunes para todos los cables que aún no tienen. */
  function applyAll() {
    const read = function (name) { return byId('cables-form').querySelector('[data-cable="' + name + '"]').value; };
    const cable = CADE.ProjectExtra.cable({
      length: read('length'), section: read('section'), material: read('material')
    });
    if (!cable || !cable.length || !cable.section) {
      CADE.UI.toast('Escribe la longitud y elige la sección', 'warning', 2600);
      return;
    }
    const wires = electricWires().filter(function (wire) { return !CADE.engine.cables.dataOf(wire); });
    if (!wires.length) {
      CADE.UI.toast('Todos los cables tienen ya sus datos', 'info', 2400);
      return;
    }
    CADE.Editor.setCable(wires.map(function (wire) { return wire.id; }), cable);
    render();
  }

  /* Campo de la ficha de un cable seleccionado. */
  function change(input) {
    const wire = CADE.Editor.selection().wires[0];
    if (!wire) return;
    const next = Object.assign({}, wire.cable || {});
    next[input.dataset.cable] = input.value;
    CADE.Editor.setCable([wire.id], CADE.ProjectExtra.cable(next));
  }

  function open() {
    byId('cables-form').innerHTML = CADE.InspectorExtras.cableInputs(null);
    CADE.Archive.openDialog('dlg-cables');
    render();
  }

  function init() {
    dialog = byId('dlg-cables');
    if (!dialog) return;
    document.addEventListener('click', function (event) {
      if (event.target.closest('[data-action="cables"]')) open();
      if (event.target.closest('#cables-apply')) applyAll();
    });
  }

  CADE.CablesUI = { init: init, open: open, result: result, change: change, render: render };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
