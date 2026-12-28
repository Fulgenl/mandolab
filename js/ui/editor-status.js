/* ==========================================================================
   MandoLab · selección y avisos del editor (fase 66)
   Selección simple y múltiple, estado de la barra inferior y avisos al resto
   de la interfaz por el bus. Comparte CADE.Editor con editor-view.js.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const bus = CADE.util.bus;
  const Editor = CADE.Editor = CADE.Editor || {};

  function state() {
    return Editor.state;
  }

  /* Selección -------------------------------------------------------------- */
  function applySelection(ids) {
    const current = state();

    current.selection = ids.filter(function (id) {
      return Boolean(Editor.findMovable(id) || Editor.findWire(id));
    });

    Editor.render();
    emitSelection();
    emitStatus();
  }

  function selectOnly(id) {
    applySelection([id]);
  }

  function toggleSelection(id) {
    const next = state().selection.slice();
    const index = next.indexOf(id);
    if (index === -1) next.push(id);
    else next.splice(index, 1);
    applySelection(next);
  }

  function unionSelection(ids) {
    const next = state().selection.slice();
    ids.forEach(function (id) {
      if (next.indexOf(id) === -1) next.push(id);
    });
    applySelection(next);
  }

  /* Avisos al resto de la interfaz ----------------------------------------- */
  function emitSelection() {
    bus.emit('editor:selection', {
      ids: state().selection.slice(),
      components: Editor.selectedComponents(),
      wires: Editor.selectedWires(),
      notes: Editor.selectedNotes()
    });
  }

  function emitChange(reason) {
    state().project.meta.modified = new Date().toISOString();
    bus.emit('editor:change', { project: state().project, reason: reason });
    Editor.syncHistoryButtons();
  }

  function emitMode() {
    bus.emit('editor:mode', { type: state().placing });
  }

  /* Qué hace un mando al pulsarlo. La barra de estado lo recuerda al
     seleccionarlo: el interruptor no se cierra solo y el pulsador tampoco. */
  function mandoHint(type) {
    const kind = CADE.engine && CADE.engine.devices
      ? CADE.engine.devices.kindOf(type)
      : '';
    if (kind !== 'manual') return '';

    if (type === 'interruptor' || type === 'seccionador-3p') return 'un clic lo abre o lo cierra';
    if (type === 'selector-2p' || type === 'selector-3p') return 'un clic cambia de posición';
    if (type === 'seta-emergencia') return 'queda enclavado; se rearma en el panel';
    if (CADE.engine.devices.isSensor(type) || type === 'valvula-52-palanca') {
      return 'un clic lo acciona o lo rearma';
    }
    return 'mantenlo pulsado';
  }

  function emitStatus() {
    const current = state();
    const components = Editor.selectedComponents();
    const wires = Editor.selectedWires();
    let text = 'Listo · elige un componente en la paleta';

    if (current.placing) {
      text = 'Coloca «' + Editor.typeName(current.placing) + '» · clic en el lienzo · Esc cancela';
    } else if (current.wiring) {
      text = 'Cable en curso · anillos en los bornes libres · clic en un terminal ' +
        'para cerrar o en un cable para unirte en T · Esc cancela';
    } else if (current.selection.length > 1) {
      text = current.selection.length + ' elementos seleccionados';
    } else if (Editor.selectedNotes().length === 1) {
      text = 'Nota · doble clic para escribir · arrástrala para moverla · Supr para borrarla';
    } else if (components.length === 1 && !wires.length) {
      text = components[0].label + ' · ' + Editor.typeName(components[0].type);
      const hint = mandoHint(components[0].type);
      if (hint) text += ' · ' + hint;
      const siblings = typeof Editor.deviceIds === 'function'
        ? Editor.deviceIds(components[0])
        : [];
      if (siblings.length > 1) {
        text += ' · ' + siblings.length + ' piezas del mismo dispositivo';
      }
    } else if (wires.length === 1 && !components.length) {
      const index = current.project.wires.indexOf(wires[0]);
      text = (index === -1 ? 'Cable' : 'Cable ' + (index + 1 + CADE.Pages.wireOffset(current.project))) + ' · Supr para borrarlo' +
        (wires[0].label
          ? ' · número a mano (doble clic para devolverlo)'
          : ' · arrastra su número para moverlo');
    }

    const overlaps = Editor.overlapIds().length;
    if (overlaps) {
      text += ' · ' + overlaps + (overlaps === 1 ? ' pieza solapada' : ' piezas solapadas');
    }

    const pending = Editor.importPendingIds().length;
    if (pending) {
      text += ' · ' + pending +
        (pending === 1 ? ' pieza con bornes por revisar' : ' piezas con bornes por revisar');
    }

    bus.emit('editor:status', { text: text });
  }

  function syncModeClass() {
    const area = document.getElementById('canvas-area');
    if (!area) return;

    area.classList.toggle('is-placing', Boolean(state().placing));
    area.classList.toggle('is-wiring', Boolean(state().wiring));
  }

  /* API compartida --------------------------------------------------------- */
  Editor.applySelection = applySelection;
  Editor.selectOnly = selectOnly;
  Editor.toggleSelection = toggleSelection;
  Editor.unionSelection = unionSelection;

  Editor.emitSelection = emitSelection;
  Editor.emitChange = emitChange;
  Editor.emitMode = emitMode;
  Editor.emitStatus = emitStatus;
  Editor.syncModeClass = syncModeClass;
})(window);
