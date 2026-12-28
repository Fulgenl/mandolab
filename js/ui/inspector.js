/* ==========================================================================
   MandoLab · inspector
   Propiedades del componente o cable seleccionado, acciones rápidas y
   contadores del proyecto. Escucha al editor por el bus de eventos.
   El markup de las fichas vive en inspector-cards.js (fase 66).
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const bus = utils.bus;
  const Cards = CADE.InspectorCards;

  let panel = null;
  let empty = null;
  let badge = null;
  let ready = false;

  function init() {
    if (ready) return;

    panel = document.getElementById('selection-panel');
    empty = document.getElementById('inspector-empty');
    badge = document.getElementById('selection-count');

    if (!panel) return;

    panel.addEventListener('click', onClick);
    panel.addEventListener('change', onChange);
    panel.addEventListener('input', Cards.onNoteInput);
    panel.addEventListener('change', Cards.onNoteChange);

    bus.on('editor:selection', refresh);
    bus.on('editor:change', refresh);

    ready = true;
    refresh();
  }

  function refresh() {
    if (!ready || !CADE.Editor) return;

    const selection = CADE.Editor.selection();
    const project = CADE.Editor.project();

    if (badge) badge.textContent = String(selection.ids.length);
    syncStats(CADE.Pages.whole(project));

    const alone = selection.ids.length === 1;
    const single = alone && selection.components.length === 1;
    const singleWire = alone && selection.wires.length === 1;
    const singleNote = alone && selection.notes.length === 1;

    if (!selection.ids.length) {
      panel.hidden = true;
      panel.innerHTML = '';
      if (empty) empty.hidden = false;
      return;
    }

    if (empty) empty.hidden = true;
    panel.hidden = false;

    if (singleNote && Cards.noteIsWriting(selection.notes[0])) return;

    if (single) panel.innerHTML = Cards.componentCard(selection.components[0]);
    else if (singleWire) panel.innerHTML = Cards.wireCard(selection.wires[0]);
    else if (singleNote) panel.innerHTML = Cards.noteCard(selection.notes[0]);
    else panel.innerHTML = Cards.multiCard(selection.components, selection.wires, selection.notes);
  }

  function syncStats(project) {
    const components = project.components || [];
    const wires = project.wires || [];
    const devices = new Set();

    components.forEach(function (component) {
      if (component.device) devices.add(component.device);
    });

    setText('stat-components', String(components.length));
    setText('stat-wires', String(wires.length));
    setText('stat-refs', String(devices.size));
  }

  function setText(id, text) {
    const element = document.getElementById(id);
    if (element) element.textContent = text;
  }

  function toast(message, kind, duration) {
    if (CADE.UI && CADE.UI.toast) CADE.UI.toast(message, kind, duration);
  }

  function onClick(event) {
    const action = event.target.closest('[data-act]');
    if (!action) return;

    if (action.dataset.act === 'rotate') CADE.Editor.rotateSelection();
    if (action.dataset.act === 'delete') CADE.Editor.deleteSelection();

    if (action.dataset.act === 'align') {
      const done = CADE.Editor.alignSelection &&
        CADE.Editor.alignSelection(action.dataset.edge);
      const names = {
        left: 'izquierda', hcenter: 'centro horizontal', right: 'derecha',
        top: 'arriba', vcenter: 'centro vertical', bottom: 'abajo'
      };
      toast(done
        ? 'Piezas alineadas · ' + names[action.dataset.edge]
        : 'Las piezas ya están alineadas', done ? 'success' : 'info', 1800);
    }

    if (action.dataset.act === 'distribute') {
      const done = CADE.Editor.distributeSelection &&
        CADE.Editor.distributeSelection(action.dataset.axis);
      toast(done
        ? 'Piezas distribuidas en ' + (action.dataset.axis === 'horizontal'
            ? 'horizontal' : 'vertical')
        : 'Los huecos ya son iguales', done ? 'success' : 'info', 1800);
    }

    if (action.dataset.act === 'select-device') {
      const selection = CADE.Editor.selection();
      const component = selection.components.length === 1 ? selection.components[0] : null;
      const count = component && CADE.Editor.selectDevice
        ? CADE.Editor.selectDevice(component)
        : false;
      if (count) toast(count + ' piezas del dispositivo seleccionadas', 'success', 2200);
    }

    if (action.dataset.act === 'frame') {
      const done = CADE.Editor.frameSelection && CADE.Editor.frameSelection();
      toast(done
        ? 'Vista encuadrada a la selección'
        : 'No se pudo encuadrar la selección en la vista', done ? 'success' : 'info', 1800);
    }

    if (action.dataset.act === 'reset-label') {
      const selection = CADE.Editor.selection();
      if (selection.wires.length === 1 &&
          CADE.Editor.resetWireLabel(selection.wires[0].id) &&
          CADE.UI && CADE.UI.toast) {
        CADE.UI.toast('Número del cable devuelto a su sitio automático', 'success', 2200);
      }
    }
  }

  function onChange(event) {
    if (event.target.dataset.cable) {
      CADE.CablesUI.change(event.target);
      return;
    }

    const prop = event.target.dataset.prop;
    if (prop) {
      onPropChange(event.target, prop);
      return;
    }

    const field = event.target.dataset.field;
    if (!field) return;

    const selection = CADE.Editor.selection();
    if (selection.components.length !== 1) return;

    const component = selection.components[0];
    const value = event.target.value;
    const patch = Object.create(null);

    if (field === 'x' || field === 'y') {
      const number = Number(value);
      if (!Number.isFinite(number)) {
        refresh();
        return;
      }
      patch[field] = number;
    } else {
      if (field === 'label' && !String(value).trim()) {
        refresh();
        return;
      }
      patch[field] = String(value).trim();
    }

    CADE.Editor.updateComponent(component.id, patch);
  }

  function onPropChange(input, prop) {
    const selection = CADE.Editor.selection();
    if (selection.components.length !== 1) return;

    const component = selection.components[0];
    const props = Object.assign({}, component.props || {});
    const numeric = {
      voltage: [12, 690, 0],
      power: [0.1, 100000, 2],
      cosphi: [0.3, 1, 2],
      efficiency: [0.3, 1, 2],
      icc: [0, 200, 2],
      open: [1, 100, 0]
    };

    if (Object.prototype.hasOwnProperty.call(numeric, prop)) {
      const limits = numeric[prop];
      const value = Number(input.value);
      if (!Number.isFinite(value) || value < limits[0] || value > limits[1]) {
        refresh();
        return;
      }
      const factor = Math.pow(10, limits[2]);
      props[prop] = Math.round(value * factor) / factor;
    } else if (prop === 'stroke') {
      const time = Number(input.value);
      if (!Number.isFinite(time) || time < 0.1) {
        refresh();
        return;
      }
      props.stroke = Math.round(Math.min(60, time) * 1000);
    } else if (prop === 'preset') {
      const seconds = Number(input.value);
      if (!Number.isFinite(seconds) || seconds < 0.1) {
        refresh();
        return;
      }
      props.preset = Math.round(Math.min(600, seconds) * 1000);
    } else {
      props[prop] = String(input.value);
    }

    CADE.Editor.updateComponent(component.id, { props: props });
  }

  CADE.Inspector = {
    init: init,
    refresh: refresh
  };
})(window);
