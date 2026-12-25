/* ==========================================================================
   MandoLab · copiar, pegar, duplicar y seleccionar todo (fase 66)
   El portapapeles es propio, en memoria. Se separó de editor-project.js
   para no pasar de ~400 líneas; comparte CADE.Editor y su estado.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const Render = CADE.EditorRender;
  const Editor = CADE.Editor = CADE.Editor || {};
  const state = Editor.state;
  const GRID = 20;
  /* Portapapeles propio, en memoria: no toca el del sistema ni guarda nada. */
  let clipboard = null;

  /* Copiar, pegar y seleccionar todo --------------------------------------- */
  /* Viajan los componentes y las notas elegidos y los cables que unen esas
     piezas entre sí: un cable que sale de la selección se queda donde está. */
  function copySelection() {
    const components = Editor.selectedComponents();
    const notes = Editor.selectedNotes();
    if (!components.length && !notes.length) return 0;

    const ids = components.map(function (component) {
      return component.id;
    });

    const internal = state.project.wires.filter(function (wire) {
      return wire.from && wire.to &&
        ids.indexOf(wire.from.component) !== -1 &&
        ids.indexOf(wire.to.component) !== -1;
    });

    clipboard = JSON.parse(JSON.stringify({
      components: components, wires: internal, notes: notes
    }));
    return components.length + internal.length + notes.length;
  }

  function pasteClipboard() {
    if (!clipboard || (!clipboard.components.length && !clipboard.notes.length)) return 0;

    const offset = GRID * 2;
    Editor.pushHistory();

    const bySource = Object.create(null);
    const fresh = [];

    clipboard.components.forEach(function (source) {
      const copy = JSON.parse(JSON.stringify(source));
      copy.id = utils.uid('c');
      copy.x = Render.snap(copy.x + offset);
      copy.y = Render.snap(copy.y + offset);

      /* La copia de un pulsador importado es un mando nuevo: el cabezal
         compartido se queda en el original. El aviso de bornes sin casar
         tampoco viaja: es de la pieza que vino del .cad. */
      if (copy.props) {
        delete copy.props.head;
        delete copy.props.importUnmatched;
      }

      bySource[source.id] = copy;
      state.project.components.push(copy);
      fresh.push(copy);
    });

    const freshWires = [];

    clipboard.wires.forEach(function (source) {
      const from = bySource[source.from.component];
      const to = bySource[source.to.component];
      if (!from || !to) return;

      const copy = JSON.parse(JSON.stringify(source));
      copy.id = utils.uid('w');
      copy.from = { component: from.id, terminal: source.from.terminal };
      copy.to = { component: to.id, terminal: source.to.terminal };
      copy.points = (copy.points || []).map(function (point) {
        return [point[0] + offset, point[1] + offset];
      });

      state.project.wires.push(copy);
      freshWires.push(copy);
    });

    const freshNotes = clipboard.notes.map(function (source) {
      const copy = Object.assign({}, source, {
        id: utils.uid('n'),
        x: Render.snap(source.x + offset),
        y: Render.snap(source.y + offset)
      });
      state.project.notes.push(copy);
      return copy;
    });

    /* Pegar otra vez sigue desplazando, sin amontonar copias encima. */
    clipboard = JSON.parse(JSON.stringify({
      components: fresh, wires: freshWires, notes: freshNotes
    }));

    const ids = fresh.map(function (component) {
      return component.id;
    }).concat(freshWires.map(function (wire) {
      return wire.id;
    })).concat(freshNotes.map(function (note) {
      return note.id;
    }));

    Editor.applySelection(ids);
    /* Pegar solo notas no cambia el circuito: la simulación sigue. */
    Editor.emitChange(fresh.length ? 'paste' : 'note');

    return ids.length;
  }

  function duplicateSelection() {
    const copied = copySelection();
    if (!copied) return 0;
    return pasteClipboard();
  }

  function selectAll() {
    const ids = state.project.components.map(function (component) {
      return component.id;
    }).concat(state.project.wires.map(function (wire) {
      return wire.id;
    })).concat(state.project.notes.map(function (note) {
      return note.id;
    }));

    Editor.applySelection(ids);
    return ids.length;
  }

  /* API compartida --------------------------------------------------------- */
  Editor.copySelection = copySelection;
  Editor.pasteClipboard = pasteClipboard;
  Editor.duplicateSelection = duplicateSelection;
  Editor.selectAll = selectAll;
})(window);
