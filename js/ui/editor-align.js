/* ==========================================================================
   MandoLab · alinear y distribuir (fase 63)
   Coloca las piezas seleccionadas en fila o columna según su rectángulo
   rotado y reparte las intermedias con huecos iguales. Todo cae en la
   rejilla de 20 px y cada acción es una sola instantánea del historial.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const Render = CADE.EditorRender;
  const Editor = CADE.Editor = CADE.Editor || {};

  const EDGES = ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom'];
  const MIN_ALIGN = 2;    /* alinear necesita dos piezas */
  const MIN_DISTRIBUTE = 3; /* distribuir necesita una en medio */

  /* Caja rotada de cada pieza seleccionada, en el mismo orden de selección. */
  function selectedBoxes() {
    return Editor.selectedComponents().map(function (component) {
      return { component: component, box: Render.bounds(component) };
    });
  }

  /* Grupo de coordenadas para alinear: izquierda, centro y derecha en
     horizontal; arriba, medio y abajo en vertical. */
  function groupOf(items) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    items.forEach(function (item) {
      minX = Math.min(minX, item.box.x);
      maxX = Math.max(maxX, item.box.x + item.box.w);
      minY = Math.min(minY, item.box.y);
      maxY = Math.max(maxY, item.box.y + item.box.h);
    });

    return { minX: minX, maxX: maxX, minY: minY, maxY: maxY };
  }

  /* Coordenada objetivo de una pieza para el borde pedido. Devuelve solo
     el eje que cambia; el otro se queda como estaba. */
  function targetOf(edge, box, group) {
    if (edge === 'left') return { axis: 'x', value: group.minX };
    if (edge === 'right') return { axis: 'x', value: group.maxX - box.w };
    if (edge === 'hcenter') return { axis: 'x', value: (group.minX + group.maxX - box.w) / 2 };
    if (edge === 'top') return { axis: 'y', value: group.minY };
    if (edge === 'bottom') return { axis: 'y', value: group.maxY - box.h };
    if (edge === 'vcenter') return { axis: 'y', value: (group.minY + group.maxY - box.h) / 2 };
    return null;
  }

  /* Guarda el historial una vez, mueve las piezas y avisa a la interfaz. */
  function commit(plan, reason) {
    Editor.pushHistory();
    plan.forEach(function (step) {
      step.component.x = step.x;
      step.component.y = step.y;
    });

    Editor.render();
    Editor.emitSelection();
    Editor.emitChange(reason);
    Editor.emitStatus();
    return true;
  }

  function alignSelection(edge) {
    if (EDGES.indexOf(edge) === -1) return false;

    const items = selectedBoxes();
    if (items.length < MIN_ALIGN) return false;

    const group = groupOf(items);
    const plan = [];

    items.forEach(function (item) {
      const target = targetOf(edge, item.box, group);
      if (!target) return;

      const snapped = Render.snap(target.value);
      const x = target.axis === 'x' ? snapped : item.component.x;
      const y = target.axis === 'y' ? snapped : item.component.y;

      if (x !== item.component.x || y !== item.component.y) {
        plan.push({ component: item.component, x: x, y: y });
      }
    });

    if (!plan.length) return false;
    return commit(plan, 'align');
  }

  /* Reparto con huecos iguales entre la primera y la última pieza; las
     intermedias se colocan en la rejilla más cercana al hueco exacto. */
  function distributeSelection(axis) {
    if (axis !== 'horizontal' && axis !== 'vertical') return false;

    const items = selectedBoxes();
    if (items.length < MIN_DISTRIBUTE) return false;

    const horizontal = axis === 'horizontal';
    const sorted = items.map(function (item, index) {
      const box = item.box;
      return {
        component: item.component,
        box: box,
        order: index,
        center: horizontal ? box.x + box.w / 2 : box.y + box.h / 2
      };
    }).sort(function (a, b) {
      return a.center - b.center || a.order - b.order;
    });

    const first = sorted[0].box;
    const last = sorted[sorted.length - 1].box;
    const start = horizontal ? first.x : first.y;
    const end = horizontal ? last.x + last.w : last.y + last.h;
    let used = 0;

    sorted.forEach(function (item) {
      used += horizontal ? item.box.w : item.box.h;
    });

    const gap = (end - start - used) / (sorted.length - 1);
    const plan = [];
    let cursor = start + (horizontal ? first.w : first.h);

    for (let index = 1; index < sorted.length - 1; index += 1) {
      const item = sorted[index];
      const snapped = Render.snap(cursor + gap);
      const x = horizontal ? snapped : item.component.x;
      const y = horizontal ? item.component.y : snapped;

      if (x !== item.component.x || y !== item.component.y) {
        plan.push({ component: item.component, x: x, y: y });
      }

      cursor += gap + (horizontal ? item.box.w : item.box.h);
    }

    if (!plan.length) return false;
    return commit(plan, 'distribute');
  }

  Editor.alignSelection = alignSelection;
  Editor.distributeSelection = distributeSelection;
})(window);
