/* ==========================================================================
   MandoLab · lienzo
   Vista infinita con rejilla, zoom centrado en el cursor y desplazamiento.
   No conoce componentes: solo gestiona la transformación del mundo.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const bus = utils.bus;
  const clamp = utils.clamp;
  const mod = utils.mod;

  const GRID = 20;
  /* Cuentas del encuadre: canvas-fit.js. */
  const MIN_ZOOM = CADE.CanvasFit.MIN_ZOOM;
  const MAX_ZOOM = CADE.CanvasFit.MAX_ZOOM;
  const viewForBox = CADE.CanvasFit.viewForBox;
  const unionBox = CADE.CanvasFit.unionBox;
  const INITIAL = { x: 80, y: 80, zoom: 1 };

  const state = {
    x: INITIAL.x,
    y: INITIAL.y,
    zoom: INITIAL.zoom,
    grid: true,
    panMode: false
  };

  let area = null;
  let svg = null;
  let gridEl = null;
  let viewport = null;
  let pan = null;
  let ready = false;

  function init() {
    if (ready) return;

    area = document.getElementById('canvas-area');
    svg = document.getElementById('lienzo');
    gridEl = document.getElementById('canvas-grid');
    viewport = document.getElementById('viewport');

    if (!area || !svg || !gridEl || !viewport) {
      throw new Error('No se encontraron los elementos del lienzo.');
    }

    // La rueda se escucha sobre el área para que también funcione sobre la guía.
    area.addEventListener('wheel', onWheel, { passive: false });
    svg.addEventListener('pointerdown', onPointerDown);
    svg.addEventListener('pointermove', onPointerMove);
    svg.addEventListener('pointerup', onPointerUp);
    svg.addEventListener('pointercancel', onPointerUp);
    svg.addEventListener('pointerleave', onPointerLeave);
    svg.addEventListener('auxclick', function (event) {
      if (event.button === 1) event.preventDefault();
    });
    global.addEventListener('blur', function () {
      setPanMode(false);
      endPan();
    });

    applyView();
    ready = true;
  }

  function applyView() {
    if (!viewport) return;

    viewport.setAttribute(
      'transform',
      'translate(' + fixed(state.x, 2) + ' ' + fixed(state.y, 2) + ') scale(' + fixed(state.zoom, 4) + ')'
    );

    const cell = GRID * state.zoom;
    const cell5 = cell * 5;

    gridEl.style.setProperty('--cell', fixed(cell, 2) + 'px');
    gridEl.style.setProperty('--gx', fixed(mod(state.x, cell), 2) + 'px');
    gridEl.style.setProperty('--gy', fixed(mod(state.y, cell), 2) + 'px');
    gridEl.style.setProperty('--gx5', fixed(mod(state.x, cell5), 2) + 'px');
    gridEl.style.setProperty('--gy5', fixed(mod(state.y, cell5), 2) + 'px');

    // Con celdas muy pequeñas los puntos se convierten en ruido: quedan las líneas.
    area.classList.toggle('grid-coarse', cell < 9.5);

    bus.emit('view:change', getView());
  }

  /* Rueda y trackpad. La pinza del trackpad y Ctrl+rueda llegan aquí con
     ctrlKey: son zoom. El gesto de dos dedos y la rueda suelta desplazan. */
  function onWheel(event) {
    event.preventDefault();

    if (event.ctrlKey || event.metaKey) {
      zoomWheel(event);
      return;
    }

    panWheel(event);
  }

  function wheelUnit(event) {
    if (event.deltaMode === 1) return 16;
    if (event.deltaMode === 2) return svg.getBoundingClientRect().height;
    return 1;
  }

  function zoomWheel(event) {
    const rect = svg.getBoundingClientRect();
    const pointerX = event.clientX - rect.left;
    const pointerY = event.clientY - rect.top;

    const delta = event.deltaY * wheelUnit(event);
    const factor = clamp(Math.exp(-delta * 0.0015), 0.4, 2.5);

    zoomAt(state.zoom * factor, pointerX, pointerY);
  }

  function panWheel(event) {
    let dx = event.deltaX * wheelUnit(event);
    let dy = event.deltaY * wheelUnit(event);

    // Mayús cambia el eje, como en cualquier lista desplazable.
    if (event.shiftKey && !dx) {
      dx = dy;
      dy = 0;
    }

    if (!dx && !dy) return;

    state.x -= dx;
    state.y -= dy;
    applyView();
  }

  function zoomAt(nextZoom, anchorX, anchorY) {
    const zoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
    if (Math.abs(zoom - state.zoom) < 0.0001) return;

    const rect = svg.getBoundingClientRect();
    const x = anchorX == null ? rect.width / 2 : anchorX;
    const y = anchorY == null ? rect.height / 2 : anchorY;

    // El punto del mundo bajo el cursor debe seguir bajo el cursor.
    const worldX = (x - state.x) / state.zoom;
    const worldY = (y - state.y) / state.zoom;

    state.zoom = zoom;
    state.x = x - worldX * zoom;
    state.y = y - worldY * zoom;

    applyView();
  }

  function onPointerDown(event) {
    const wantsPan = event.button === 1 || (event.button === 0 && state.panMode);
    if (!wantsPan) return;

    event.preventDefault();
    pan = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: state.x,
      originY: state.y
    };

    area.classList.add('is-panning');

    try {
      svg.setPointerCapture(event.pointerId);
    } catch (error) {
      // Algunos navegadores no permiten capturar el puntero sobre SVG.
    }
  }

  function onPointerMove(event) {
    if (pan && event.pointerId === pan.id) {
      state.x = pan.originX + (event.clientX - pan.startX);
      state.y = pan.originY + (event.clientY - pan.startY);
      applyView();
    }
    emitPointer(event);
  }

  function onPointerUp(event) {
    if (!pan || event.pointerId !== pan.id) return;

    try {
      svg.releasePointerCapture(event.pointerId);
    } catch (error) {
      // La captura ya pudo haberse liberado.
    }
    endPan();
  }

  function endPan() {
    pan = null;
    if (area) area.classList.remove('is-panning');
  }

  function onPointerLeave() {
    if (!pan) bus.emit('pointer:leave');
  }

  function emitPointer(event) {
    const point = screenToWorld(event.clientX, event.clientY);
    bus.emit('pointer:move', point);
  }

  function screenToWorld(clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    return {
      x: (clientX - rect.left - state.x) / state.zoom,
      y: (clientY - rect.top - state.y) / state.zoom
    };
  }

  function setPanMode(enabled) {
    state.panMode = Boolean(enabled);
    if (area) area.classList.toggle('is-pan-ready', state.panMode);
  }

  function setGrid(enabled) {
    state.grid = Boolean(enabled);
    if (area) area.classList.toggle('grid-off', !state.grid);
    bus.emit('grid:change', state.grid);
  }

  function toggleGrid() {
    setGrid(!state.grid);
    return state.grid;
  }

  function resetView() {
    state.x = INITIAL.x;
    state.y = INITIAL.y;
    state.zoom = INITIAL.zoom;
    applyView();
  }

  /* Restaura la vista guardada en el proyecto (abrir un archivo). */
  function setView(view) {
    const source = view || {};
    const zoom = clamp(Number(source.zoom) || INITIAL.zoom, MIN_ZOOM, MAX_ZOOM);

    state.x = Number.isFinite(Number(source.x)) ? Number(source.x) : INITIAL.x;
    state.y = Number.isFinite(Number(source.y)) ? Number(source.y) : INITIAL.y;
    state.zoom = zoom;
    applyView();
  }

  function zoomIn() {
    zoomAt(state.zoom * 1.25);
  }

  function zoomOut() {
    zoomAt(state.zoom / 1.25);
  }

  // Ajusta la vista al contenido existente. En la fase 1 no hay contenido:
  // equivale a restablecer la vista, y quedará listo para el editor.
  function fit() {
    const layers = [
      document.getElementById('layer-notes'),
      document.getElementById('layer-wires'),
      document.getElementById('layer-components')
    ];

    let box = null;

    layers.forEach(function (layer) {
      if (!layer || !layer.childElementCount) return;
      try {
        const current = layer.getBBox();
        if (!current || (!current.width && !current.height)) return;
        box = box ? unionBox(box, current) : {
          x: current.x,
          y: current.y,
          width: current.width,
          height: current.height
        };
      } catch (error) {
        // getBBox puede fallar si la capa no está renderizada.
      }
    });

    if (!box) {
      resetView();
      return;
    }

    const padding = 64;
    const width = area.clientWidth;
    const height = area.clientHeight;
    const zoom = clamp(
      Math.min((width - padding * 2) / box.width, (height - padding * 2) / box.height),
      MIN_ZOOM,
      2
    );

    state.zoom = zoom;
    state.x = (width - box.width * zoom) / 2 - box.x * zoom;
    state.y = (height - box.height * zoom) / 2 - box.y * zoom;
    applyView();
  }

  /* Centra un punto del mundo en el área visible sin tocar el zoom. La lista
     de piezas lo usa para llevar la vista a la pieza elegida. */
  function centerOn(worldX, worldY) {
    if (!area) return;

    const width = area.clientWidth;
    const height = area.clientHeight;
    if (!width || !height) return;

    state.x = width / 2 - (Number(worldX) || 0) * state.zoom;
    state.y = height / 2 - (Number(worldY) || 0) * state.zoom;
    applyView();
  }

  /* Encuadre de una caja del mundo (fase 65) ------------------------------- */

  /* Lleva la vista a una caja del mundo. Devuelve false sin tocar nada si la
     caja no es válida o el área todavía no tiene tamaño. */
  function fitBox(box, options) {
    if (!area) return false;

    const width = area.clientWidth;
    const height = area.clientHeight;
    if (!width || !height) return false;

    const opts = Object.assign({}, options || {});
    if (opts.zoom == null) opts.zoom = state.zoom;

    const view = viewForBox(box, width, height, opts);
    if (!view) return false;

    state.zoom = view.zoom;
    state.x = view.x;
    state.y = view.y;
    applyView();
    return true;
  }

  function getView() {
    return {
      x: state.x,
      y: state.y,
      zoom: state.zoom,
      grid: state.grid,
      gridSize: GRID,
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM
    };
  }

  function fixed(value, digits) {
    return Number(value.toFixed(digits));
  }

  CADE.Canvas = {
    init: init,
    reset: resetView,
    fit: fit,
    fitBox: fitBox,
    fitView: viewForBox,
    centerOn: centerOn,
    zoomIn: zoomIn,
    zoomOut: zoomOut,
    setGrid: setGrid,
    toggleGrid: toggleGrid,
    setPanMode: setPanMode,
    getView: getView,
    setView: setView,
    screenToWorld: screenToWorld
  };
})(window);
