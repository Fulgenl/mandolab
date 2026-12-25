/* ==========================================================================
   MandoLab · teclado del editor (fase 66)
   Atajos de edición y movimiento con flechas. Comparte CADE.Editor y el
   estado con editor.js; el resto de atajos vive en layout.js.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const Editor = CADE.Editor = CADE.Editor || {};
  const core = Editor._core;
  const state = core.state;
  const handlers = Editor._handlers = Editor._handlers || {};

  function toast(message, type, duration) {
    if (CADE.UI && CADE.UI.toast) CADE.UI.toast(message, type, duration);
  }

  function isDialogOpen() {
    return Boolean(document.querySelector('dialog[open]'));
  }

  function copyNow() {
    const count = Editor.copySelection();

    if (!count) {
      toast('La copia viaja con sus piezas y notas: selecciona alguna primero.', 'info');
      return;
    }

    toast('Copiado · ' + count + (count === 1 ? ' elemento' : ' elementos'), 'success', 2200);
  }

  function pasteNow() {
    const count = Editor.pasteClipboard();

    if (!count) {
      toast('No hay nada que pegar todavía. Copia algo con Ctrl+C.', 'info');
      return;
    }

    toast('Pegado · ' + count + (count === 1 ? ' elemento' : ' elementos') +
      ' a 40 px de la copia', 'success', 2200);
  }

  function duplicateNow() {
    const count = Editor.duplicateSelection();

    if (!count) {
      toast('Selecciona una pieza o una nota para duplicarla.', 'info');
      return;
    }

    toast('Duplicado · ' + count + (count === 1 ? ' elemento' : ' elementos'), 'success', 2200);
  }

  /* Teclado ---------------------------------------------------------------- */
  function onKeyDown(event) {
    if (utils.isTypingTarget(event.target) || isDialogOpen()) return;

    const action = CADE.Shortcuts ? CADE.Shortcuts.actionFor(event) : null;

    /* Copiar, pegar, duplicar, seleccionar todo, rotar y borrar. El resto de
       combinaciones (archivo, zoom, rejilla, simulación…) es de layout.js. */
    if (action) {
      switch (action) {
        case 'copiar':
          event.preventDefault();
          copyNow();
          return;
        case 'pegar':
          event.preventDefault();
          pasteNow();
          return;
        case 'duplicar':
          event.preventDefault();
          duplicateNow();
          return;
        case 'todo':
          event.preventDefault();
          Editor.selectAll();
          return;
        case 'rotar':
          event.preventDefault();
          Editor.rotateSelection();
          return;
        case 'borrar':
          event.preventDefault();
          Editor.deleteSelection();
          return;
        default:
          break;
      }
    }

    /* Las flechas con Ctrl, Alt o Meta son del navegador o del sistema, no
       del lienzo: no deben mover la selección. */
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const key = event.key;

    if (key === 'Escape') {
      if (state.wiring || state.placing) core.cancelTransient();
      else if (state.selection.length) Editor.applySelection([]);
      return;
    }

    const grid = Editor.grid;
    const moves = {
      ArrowLeft: [-grid, 0],
      ArrowRight: [grid, 0],
      ArrowUp: [0, -grid],
      ArrowDown: [0, grid]
    };

    if (moves[key]) {
      event.preventDefault();
      Editor.nudge(moves[key][0], moves[key][1]);
    }
  }

  handlers.keyDown = onKeyDown;
})(window);
