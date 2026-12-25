/* ==========================================================================
   MandoLab · referencias cruzadas (fase 69)
   Junto a cada bobina, temporizador o protección se listan los contactos que
   gobierna. En el lienzo cada línea lleva a su contacto; al exportar con marco
   se añade la zona de la hoja (B3) donde está dibujado. Sin DOM ni estado.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const LINE = 12;
  const GAP = 8;
  const ZONE = 200;

  const NAMES = {
    'contacto-aux-na': 'NA 13-14',
    'contacto-aux-nc': 'NC 21-22',
    'contacto-conmutado': 'Conm. 11-14',
    'contacto-termico-nc': 'NC 95-96',
    'contacto-termico-na': 'NA 97-98',
    'contacto-temp-na': 'NA 67-68',
    'contacto-temp-nc': 'NC 55-56',
    'contacto-potencia-2p': '2P 1-4',
    'contacto-potencia-3p': '3P 1-6',
    'contactor-inversor-3p': '3P inv. 1-6',
    'enlace': 'Enlace'
  };

  function devices() {
    return CADE.engine.devices;
  }

  function isTimed(type) {
    return type.indexOf('contacto-temp-') === 0;
  }

  /* ¿Mueve esta pieza ese contacto? Los temporizados solo siguen a su
     temporizador; los demás, a cualquier bobina o protección. */
  function drives(owner, contact) {
    if (isTimed(contact.type)) return owner.type === 'temporizador';
    if (contact.type.indexOf('contacto-termico') === 0) return devices().isProtection(owner.type);
    return devices().isCoil(owner.type) || devices().isProtection(owner.type);
  }

  /* Contactos por pieza que los gobierna: { idBobina: [contactos] }. */
  function index(project) {
    const byDevice = Object.create(null);
    const map = Object.create(null);
    /* Los contactos de otra página también cuentan. */
    const list = CADE.Pages.whole(project).components || [];
    const links = list.filter(function (component) { return component.type === 'enlace'; });

    links.forEach(function (component) {
      const pairs = links.filter(function (other) {
        return other !== component && devices().deviceOf(other) === devices().deviceOf(component);
      });
      if (pairs.length && devices().deviceOf(component)) map[component.id] = pairs;
    });

    list.forEach(function (component) {
      if (devices().kindOf(component.type) !== 'contact') return;
      const key = devices().deviceOf(component);
      if (key) (byDevice[key] = byDevice[key] || []).push(component);
    });

    list.forEach(function (component) {
      const found = (byDevice[devices().deviceOf(component)] || []).filter(function (contact) {
        return drives(component, contact);
      });
      if (found.length && component.type.indexOf('contacto') !== 0) map[component.id] = found;
    });

    return map;
  }

  /* Lo que la lista no debe tapar: piezas, cables y notas. */
  function obstacles(project) {
    const Render = CADE.EditorRender;
    const rects = (project.components || []).map(function (component) {
      const box = Render.bounds(component);
      return { x: box.x, y: box.y, w: box.w, h: box.h + 18 };
    }).concat((project.notes || []).map(Render.noteBox));

    (project.wires || []).forEach(function (wire) {
      const points = wire.points || [];
      for (let i = 1; i < points.length; i += 1) {
        const a = points[i - 1];
        const b = points[i];
        rects.push({
          x: Math.min(a[0], b[0]) - 3, y: Math.min(a[1], b[1]) - 3,
          w: Math.abs(b[0] - a[0]) + 6, h: Math.abs(b[1] - a[1]) + 6
        });
      }
    });
    return rects;
  }

  /* Sitio de la lista: a la derecha de la pieza, un poco más allá o a la
     izquierda. Si todo está ocupado se queda a la derecha. */
  function placeBox(component, count, zoned, taken) {
    const box = CADE.EditorRender.bounds(component);
    const w = zoned ? 92 : 62;
    const right = box.x + box.w;
    const spots = [right + GAP, right + GAP + 20, right + GAP + 40,
      box.x - GAP - w, box.x - GAP - 20 - w].map(function (x) {
      return { x: x, y: box.y, w: w, h: count * LINE + 2 };
    });

    return spots.find(function (spot) {
      return !taken.some(function (rect) { return CADE.WireLabels.intersects(spot, rect); });
    }) || spots[0];
  }

  /* { idBobina: { contacts, box } }, listo para dibujar. */
  function layout(project, zoned) {
    const map = index(project);
    const owners = (project.components || []).filter(function (item) { return map[item.id]; });
    const result = {};
    if (!owners.length) return result;

    const taken = obstacles(project);
    const pages = otherPages(project);
    owners.forEach(function (component) {
      const contacts = map[component.id];
      const wide = zoned || contacts.some(function (contact) { return pages[contact.id]; });
      const box = placeBox(component, contacts.length, wide, taken);
      taken.push(box);
      result[component.id] = { contacts: contacts, box: box, pages: pages };
    });
    return result;
  }

  /* { idPieza: número de página } de lo que no está en la página actual. */
  function otherPages(project) {
    const map = Object.create(null);
    (project.pages || []).forEach(function (page, index) {
      if (index === CADE.Pages.current(project)) return;
      (page.components || []).forEach(function (component) { map[component.id] = index + 1; });
    });
    return map;
  }

  function textOf(contact, zoneOf, page) {
    const zone = page ? 'pág. ' + page : (zoneOf ? zoneOf(contact) : '');
    return (NAMES[contact.type] || contact.type) + (zone ? ' · ' + zone : '');
  }

  /* Un <text> por contacto. `interactive` añade el destino para el lienzo. */
  function markup(entry, options) {
    const opts = options || {};
    const box = entry.box;
    const esc = CADE.util.escapeHtml;

    return entry.contacts.map(function (contact, line) {
      return '<text class="xref" x="' + box.x + '" y="' + (box.y + 10 + line * LINE) + '"' +
        (opts.interactive ? ' data-xref="' + esc(contact.id) + '"' : '') + '>' +
        esc(textOf(contact, opts.zoneOf, entry.pages && entry.pages[contact.id])) +
        (opts.interactive ? '<title>Ir a esta pieza</title>' : '') + '</text>';
    }).join('');
  }

  /* Zonas de la hoja: columnas con número y filas con letra, de unos 200 px. */
  function zones(area) {
    const cols = Math.max(2, Math.round(area.w / ZONE));
    const rows = Math.min(26, Math.max(2, Math.round(area.h / ZONE)));

    function clampIndex(value, size, count) {
      return Math.min(count - 1, Math.max(0, Math.floor(value / size * count)));
    }

    return {
      cols: cols,
      rows: rows,
      of: function (component) {
        const box = CADE.EditorRender.bounds(component);
        return String.fromCharCode(65 + clampIndex(box.y + box.h / 2 - area.y, area.h, rows)) +
          (clampIndex(box.x + box.w / 2 - area.x, area.w, cols) + 1);
      }
    };
  }

  function enabled() {
    return !CADE.Settings || CADE.Settings.crossRefs();
  }

  CADE.CrossRefs = {
    index: index,
    layout: layout,
    markup: markup,
    textOf: textOf,
    zones: zones,
    enabled: enabled
  };
})(window);
