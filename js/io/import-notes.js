/* ==========================================================================
   MandoLab · textos importados como notas (fase 68)
   Un rótulo suelto de un .cad o de un DXF se convierte en una nota. Sigue a la
   pieza que tenía más cerca, porque la importación separa las que se pisan, y
   se aparta de piezas, cables y otras notas si hay sitio alrededor.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  const MAX = 500;
  /* Un texto fuera de la hoja no debe alejar la vista de todo el esquema. */
  const REACH = 400;

  function snap(value) {
    return Math.round((Number(value) || 0) / 20) * 20;
  }

  function hits(a, b) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  }

  function partBoxes(components) {
    return components.map(function (component) {
      const box = CADE.EditorRender.bounds(component);
      return { x: box.x, y: box.y, w: box.w, h: box.h + 18 };
    });
  }

  function wireBoxes(wires) {
    const list = [];
    wires.forEach(function (wire) {
      for (let index = 1; index < wire.points.length; index += 1) {
        const a = wire.points[index - 1];
        const b = wire.points[index];
        list.push({
          x: Math.min(a[0], b[0]) - 1, y: Math.min(a[1], b[1]) - 1,
          w: Math.abs(a[0] - b[0]) + 2, h: Math.abs(a[1] - b[1]) + 2
        });
      }
    });
    return list;
  }

  function clamp(value, low, high) {
    return Math.min(high, Math.max(low, value));
  }

  /* Lleva el texto junto a la pieza que tenía más cerca en el original. */
  function follow(item, components, origins) {
    let best = null;
    let distance = Infinity;
    components.forEach(function (component) {
      const home = origins.get(component.id) || component;
      const gap = Math.hypot(home.x - item.x, home.y - item.y);
      if (gap < distance) {
        distance = gap;
        best = { component: component, home: home };
      }
    });
    if (!best) return { x: item.x, y: item.y };

    const box = CADE.EditorRender.bounds(best.component);
    return {
      x: best.component.x + clamp(item.x - best.home.x, -REACH, box.w + REACH),
      y: best.component.y + clamp(item.y - best.home.y, -REACH, box.h + REACH)
    };
  }

  /* Huecos alrededor del sitio original, del más cercano al más lejano. */
  const OFFSETS = [];
  for (let dx = -160; dx <= 160; dx += 20) {
    for (let dy = -160; dy <= 160; dy += 20) OFFSETS.push([dx, dy]);
  }
  OFFSETS.sort(function (a, b) {
    return (Math.abs(a[0]) + Math.abs(a[1])) - (Math.abs(b[0]) + Math.abs(b[1]));
  });

  function settle(note, solid, thin) {
    const box = CADE.EditorRender.noteBox(note);

    function free(offset, obstacles) {
      const moved = { x: box.x + offset[0], y: box.y + offset[1], w: box.w, h: box.h };
      return !obstacles.some(function (other) { return hits(moved, other); });
    }

    const spot = OFFSETS.find(function (offset) { return free(offset, solid.concat(thin)); }) ||
      OFFSETS.find(function (offset) { return free(offset, solid); }) || [0, 0];
    note.x += spot[0];
    note.y += spot[1];
  }

  /* `items`: { body, x, y, size, h, v } con x/y ya en el lienzo y `size` en px.
     `origins` guarda dónde estaba cada pieza antes de separar las solapadas. */
  function build(items, components, origins, wires) {
    const solid = partBoxes(components);
    const thin = wireBoxes(wires);
    const limit = CADE.io.project.noteMax;

    return items.filter(function (item) { return item.body; }).slice(0, MAX)
      .map(function (item, index) {
        const note = {
          id: 'n-imp-' + (index + 1), x: 0, y: 0,
          text: item.body.slice(0, limit),
          kind: item.size >= 18 ? 'rotulo' : 'nota'
        };
        const box = CADE.EditorRender.noteBox(note);
        const spot = follow(item, components, origins);
        note.x = snap(spot.x - box.w * (item.h || 0));
        note.y = snap(spot.y - box.h * (item.v || 0));
        settle(note, solid, thin);
        solid.push(CADE.EditorRender.noteBox(note));
        return note;
      });
  }

  CADE.ImportNotes = { build: build };
})(window);
