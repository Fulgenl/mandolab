/* ==========================================================================
   MandoLab · arrastrar una pieza de la paleta al lienzo (fase 35)
   El clic sigue armando el componente para el siguiente clic; además, una
   pieza se puede arrastrar desde la paleta y soltarla donde se quiera. El
   fantasma del lienzo sigue al cursor mientras se arrastra.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  /* Tipo propio para distinguir esta pieza de un archivo soltado. Los
     navegadores no dejan leer los datos durante `dragover`, así que el tipo
     se recuerda en memoria y solo se comprueba al soltar. */
  const DRAG_TYPE = 'application/x-mandolab-component';

  let palette = null;
  let area = null;
  let dragType = '';
  let ready = false;

  function init() {
    if (ready) return;

    palette = document.getElementById('palette-list');
    area = document.getElementById('canvas-area');
    if (!palette || !area) return;

    palette.addEventListener('dragstart', onDragStart);
    palette.addEventListener('dragend', onDragEnd);

    area.addEventListener('dragover', onDragOver);
    area.addEventListener('dragleave', onDragLeave);
    area.addEventListener('drop', onDrop);

    ready = true;
  }

  function typesOf(transfer) {
    if (!transfer || !transfer.types) return [];
    return Array.prototype.slice.call(transfer.types).map(function (type) {
      return String(type).toLowerCase();
    });
  }

  /* Un arrastre de archivos nunca es una pieza: lo gestiona CADE.Drop. */
  function accepts(types) {
    const list = typesOf({ types: types || [] });
    if (list.indexOf('files') !== -1) return false;
    return list.indexOf(DRAG_TYPE) !== -1 || list.indexOf('text/plain') !== -1;
  }

  /* Arrastre ---------------------------------------------------------------- */

  function onDragStart(event) {
    const item = event.target.closest ? event.target.closest('.comp-item') : null;
    if (!item || !item.dataset.type) return;

    dragType = item.dataset.type;

    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'copy';
      event.dataTransfer.setData(DRAG_TYPE, dragType);
      event.dataTransfer.setData('text/plain', dragType);

      const symbol = item.querySelector('.comp-sym');
      if (symbol) {
        const w = symbol.offsetWidth || 28;
        const h = symbol.offsetHeight || 30;
        event.dataTransfer.setDragImage(symbol, Math.round(w / 2), Math.round(h / 2));
      }
    }

    item.classList.add('is-dragging');
  }

  function onDragEnd() {
    clear();
  }

  function clear() {
    dragType = '';

    if (area) {
      area.classList.remove('is-drop-target');
      if (CADE.Editor && CADE.Editor.state && CADE.Editor.state.drop) {
        CADE.Editor.state.drop = null;
        CADE.Editor.scheduleRender();
      }
    }

    if (!palette) return;
    const dragging = palette.querySelectorAll('.comp-item.is-dragging');
    Array.prototype.forEach.call(dragging, function (item) {
      item.classList.remove('is-dragging');
    });
  }

  function onDragOver(event) {
    if (!dragType || !accepts(typesOf(event.dataTransfer))) return;

    /* Sin esto el navegador no deja soltar y el gesto acaba en ninguna parte. */
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';

    area.classList.add('is-drop-target');
    const point = CADE.Canvas.screenToWorld(event.clientX, event.clientY);
    CADE.Editor.state.drop = { type: dragType, x: point.x, y: point.y };
    CADE.Editor.scheduleRender();
  }

  function onDragLeave(event) {
    if (!dragType) return;
    if (event.relatedTarget && area.contains(event.relatedTarget)) return;

    area.classList.remove('is-drop-target');
    if (CADE.Editor.state.drop) {
      CADE.Editor.state.drop = null;
      CADE.Editor.scheduleRender();
    }
  }

  function onDrop(event) {
    if (!dragType || !accepts(typesOf(event.dataTransfer))) return;

    event.preventDefault();
    const type = dragType;
    const point = CADE.Canvas.screenToWorld(event.clientX, event.clientY);
    clear();
    place(type, point);
  }

  /* Colocación -------------------------------------------------------------- */

  /* Cuelga la pieza centrada en el punto, la deja seleccionada y apunta el
     cambio como estructural (`place`), igual que un clic de la paleta. */
  function place(type, point) {
    if (!CADE.Symbols || !CADE.Symbols.has(type)) return null;
    if (!point || !isFinite(point.x) || !isFinite(point.y)) return null;

    const def = CADE.Symbols.get(type);
    const state = CADE.Editor.state;

    /* El arrastre es un gesto completo: si había otra pieza armada para el
       siguiente clic, se retira para no colocarla sin querer después. */
    state.placing = null;
    state.wiring = null;
    state.ghost = null;
    CADE.Editor.syncModeClass();

    CADE.Editor.pushHistory('drop:' + type);

    const component = CADE.Editor.addComponent(
      type,
      point.x - def.w / 2,
      point.y - def.h / 2
    );

    CADE.Editor.applySelection([component.id]);
    CADE.Editor.emitMode();
    CADE.Editor.emitChange('place');

    if (CADE.Layout && CADE.Layout.dismissWelcome) CADE.Layout.dismissWelcome();
    return component;
  }

  CADE.DragParts = {
    init: init,
    place: place,
    accepts: accepts,
    type: DRAG_TYPE
  };
})(window);
