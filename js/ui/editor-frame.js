/* ==========================================================================
   MandoLab · encuadrar la selección (fase 65)
   Calcula la caja que ocupa lo seleccionado —el rectángulo rotado de cada
   pieza y todos los puntos de cada cable— y lleva la vista del lienzo a esa
   caja. No toca el proyecto, el historial ni la simulación: solo mueve la
   vista, como el zoom o el desplazamiento.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const Editor = CADE.Editor = CADE.Editor || {};

  /* Caja de una pieza con su rectángulo ya rotado (Render.bounds). */
  function componentBox(component) {
    if (!component || !CADE.EditorRender || typeof CADE.EditorRender.bounds !== 'function') {
      return null;
    }

    const bounds = CADE.EditorRender.bounds(component);
    if (!bounds ||
        !Number.isFinite(Number(bounds.x)) || !Number.isFinite(Number(bounds.y)) ||
        !Number.isFinite(Number(bounds.w)) || !Number.isFinite(Number(bounds.h))) {
      return null;
    }

    return {
      x: Number(bounds.x),
      y: Number(bounds.y),
      width: Math.max(0, Number(bounds.w)),
      height: Math.max(0, Number(bounds.h))
    };
  }

  /* Caja de un cable: abarca todos sus puntos y por tanto todos sus tramos. */
  function wireBox(wire) {
    const points = wire && Array.isArray(wire.points) ? wire.points : [];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    points.forEach(function (point) {
      if (!point || point.length < 2) return;
      const x = Number(point[0]);
      const y = Number(point[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    });

    if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;

    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  }

  function mergeBoxes(boxes) {
    if (!boxes.length) return null;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    boxes.forEach(function (box) {
      minX = Math.min(minX, box.x);
      minY = Math.min(minY, box.y);
      maxX = Math.max(maxX, box.x + box.width);
      maxY = Math.max(maxY, box.y + box.height);
    });

    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  }

  /* Caja de todo lo seleccionado, sin distinguir piezas y cables. Devuelve
     null si no hay selección o nada de ella tiene geometría válida. */
  function selectionBox() {
    if (!Editor.selection) return null;

    const selection = Editor.selection();
    const boxes = [];

    (selection.components || []).forEach(function (component) {
      const box = componentBox(component);
      if (box) boxes.push(box);
    });

    (selection.wires || []).forEach(function (wire) {
      const box = wireBox(wire);
      if (box) boxes.push(box);
    });

    (selection.notes || []).forEach(function (note) {
      const box = CADE.EditorRender.noteBox(note);
      boxes.push({ x: box.x, y: box.y, width: box.w, height: box.h });
    });

    return mergeBoxes(boxes);
  }

  /* Encuadra la selección actual en la vista. Devuelve true si la vista se
     movió y false si no hay nada seleccionado o el lienzo no puede encuadrar.
     No apunta historial ni emite editor:change. */
  function frameSelection(options) {
    const box = selectionBox();
    if (!box || !CADE.Canvas || typeof CADE.Canvas.fitBox !== 'function') return false;
    return CADE.Canvas.fitBox(box, options);
  }

  Editor.selectionBox = selectionBox;
  /* Selecciona una pieza o un cable y lo centra sin cambiar el zoom. */
  function goTo(id) {
    if (Editor.showPageOf) Editor.showPageOf(id);
    if (!Editor.findMovable(id) && !Editor.findWire(id)) return false;
    Editor.applySelection([id]);

    const box = Editor.selectionBox();
    if (box) CADE.Canvas.centerOn(box.x + box.width / 2, box.y + box.height / 2);
    return true;
  }

  Editor.goTo = goTo;
  Editor.frameSelection = frameSelection;
})(window);
