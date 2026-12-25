/* ==========================================================================
   MandoLab · capas del lienzo (fase 69)
   Actualiza una capa SVG tocando solo los elementos cuyo dibujo ha cambiado.
   Cada elemento es { id, html } con un único nodo raíz.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const NS = 'http://www.w3.org/2000/svg';
  const known = new WeakMap();

  /* Convierte todo el markup de una vez: es más rápido que nodo a nodo. */
  function parse(items) {
    const holder = document.createElementNS(NS, 'svg');
    holder.innerHTML = items.map(function (item) { return item.html; }).join('');
    return Array.from(holder.childNodes);
  }

  function update(layer, list) {
    const items = list.filter(function (item) { return item.html; });
    const before = known.get(layer) || new Map();
    const after = new Map();
    const changed = items.filter(function (item) {
      const old = before.get(item.id);
      return !old || old.html !== item.html;
    });

    if (!changed.length && items.length === before.size) {
      /* Mismo contenido: solo podría haber cambiado el orden. */
      let index = 0;
      let same = true;
      before.forEach(function (value, id) {
        if (items[index].id !== id) same = false;
        index += 1;
      });
      if (same) return 0;
    }

    const nodes = parse(changed);
    const fresh = new Map(changed.map(function (item, index) { return [item.id, nodes[index]]; }));

    let cursor = layer.firstChild;
    items.forEach(function (item) {
      const old = before.get(item.id);
      const node = fresh.get(item.id) || old.node;

      if (old && old.node !== node) {
        if (cursor === old.node) cursor = node;
        old.node.replaceWith(node);
      }
      if (node === cursor) cursor = cursor.nextSibling;
      else layer.insertBefore(node, cursor);

      after.set(item.id, { html: item.html, node: node });
    });

    while (cursor) {
      const next = cursor.nextSibling;
      cursor.remove();
      cursor = next;
    }

    known.set(layer, after);
    return changed.length;
  }

  CADE.Layers = { update: update };
})(window);
