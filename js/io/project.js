/* ==========================================================================
   MandoLab · formato de proyecto (fase 7)
   Lectura y escritura del JSON versionado. No toca el DOM ni el editor: solo
   valida, normaliza y migra. Así el guardado se puede probar sin interfaz.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const io = CADE.io = CADE.io || {};

  const FORMAT = 'mandolab';
  const VERSION = 1;
  /* Un proyecto con varias páginas se escribe como versión 2: un MandoLab
     anterior lo rechaza en vez de perder páginas sin decirlo. */
  const VERSION_PAGES = 2;
  const DEFAULT_NAME = 'Sin título';
  const MAX_NAME = 60;
  /* Texto y número de notas libres (fase 67). */
  const NOTE_MAX = 400;
  const MAX_NOTES = 500;

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  /* Nombre de archivo seguro para Windows, Linux y macOS. */
  function slug(text) {
    const clean = String(text == null ? '' : text)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);

    return clean || 'esquema';
  }

  function fileName(name, extension) {
    return slug(name) + (extension || '.json');
  }

  function number(value, fallback) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function text(value, fallback) {
    if (typeof value !== 'string') return fallback;
    const clean = value.trim();
    return clean ? clean.slice(0, MAX_NAME) : fallback;
  }

  function isoDate(value) {
    if (typeof value === 'string') {
      const date = new Date(value);
      if (!Number.isNaN(date.getTime())) return date.toISOString();
    }
    return new Date().toISOString();
  }

  /* Cajetín original de un .cad (fase 53): viaja en meta.sheet para que la
     fecha y el tamaño de hoja sobrevivan a guardar, abrir y al borrador. */
  function positive(value) {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
      return 0;
    }
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return Math.min(100000, Math.round(parsed * 10) / 10);
  }

  function normalizeSheet(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

    const sheet = {
      title: text(raw.title, ''),
      date: text(raw.date, ''),
      width: positive(raw.width),
      height: positive(raw.height)
    };

    if (!sheet.title && !sheet.date && !sheet.width && !sheet.height) return null;
    return sheet;
  }

  function normalizeRotation(value) {
    const step = Math.round(number(value, 0) / 90) * 90;
    return ((step % 360) + 360) % 360;
  }

  function normalizeProps(value) {
    const props = {};

    if (value && typeof value === 'object' && !Array.isArray(value)) {
      Object.keys(value).forEach(function (key) {
        const item = value[key];
        if (typeof item === 'number' && Number.isFinite(item)) props[key] = item;
        else if (typeof item === 'boolean') props[key] = item;
        else if (typeof item === 'string') props[key] = CADE.ProjectExtra.text(key, item);
        /* Los bornes que la importación no pudo casar viajan con la pieza
           para que el aviso siga en el lienzo al guardar y volver a abrir. */
        else if (key === 'importUnmatched' && Array.isArray(item)) {
          props[key] = item.filter(function (terminal) {
            return typeof terminal === 'string';
          }).slice(0, 24).map(function (terminal) {
            return terminal.slice(0, 12);
          });
        }
      });
    }

    return props;
  }

  function normalizeComponent(raw, index) {
    if (!raw || typeof raw !== 'object') return null;
    if (typeof raw.type !== 'string' || !raw.type.trim()) return null;

    return {
      id: text(raw.id, 'c-imp-' + (index + 1)),
      type: raw.type.trim(),
      x: Math.round(number(raw.x, 0) * 100) / 100,
      y: Math.round(number(raw.y, 0) * 100) / 100,
      rotation: normalizeRotation(raw.rotation),
      label: text(raw.label, ''),
      device: text(raw.device, ''),
      props: normalizeProps(raw.props)
    };
  }

  function normalizeTerminal(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (typeof raw.component !== 'string' || typeof raw.terminal !== 'string') return null;
    return { component: raw.component, terminal: raw.terminal };
  }

  /* Desplazamiento manual del número del cable (fase 48): relativo al punto
     automático del cable, para que siga al conductor si este se mueve. */
  function normalizeWireLabel(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

    const dx = raw.dx === null || raw.dx === undefined || raw.dx === '' ? NaN : Number(raw.dx);
    const dy = raw.dy === null || raw.dy === undefined || raw.dy === '' ? NaN : Number(raw.dy);
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;

    const clamp = function (value) {
      return Math.max(-4000, Math.min(4000, Math.round(value * 10) / 10));
    };

    return { dx: clamp(dx), dy: clamp(dy) };
  }

  /* Lectura de medidas: desplazamiento manual { dx, dy } y opción de ocultarla.
     Se guarda con el cable para que siga al tramo si el dibujo cambia. */
  function normalizeWireMeasure(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const out = {};
    const offset = normalizeWireLabel(raw);
    if (offset) { out.dx = offset.dx; out.dy = offset.dy; }
    if (raw.hidden === true) out.hidden = true;
    return out.dx !== undefined || out.hidden ? out : null;
  }

  function normalizeWire(raw, index) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.points)) return null;

    const points = raw.points.map(function (point) {
      if (!Array.isArray(point) || point.length < 2) return null;
      return [number(point[0], 0), number(point[1], 0)];
    }).filter(Boolean);

    const from = normalizeTerminal(raw.from);
    const to = normalizeTerminal(raw.to);
    /* Un cable entre dos bornes que se tocan mide cero, pero conecta. */
    if (points.length === 1 && from && to) points.push(points[0].slice());
    if (points.length < 2) return null;

    const wire = {
      id: text(raw.id, 'w-imp-' + (index + 1)),
      points: points,
      from: from,
      to: to
    };
    const label = normalizeWireLabel(raw.label);
    if (label) wire.label = label;
    const measure = normalizeWireMeasure(raw.measure);
    if (measure) wire.measure = measure;
    const cable = CADE.ProjectExtra.cable(raw.cable);
    if (cable) wire.cable = cable;

    return wire;
  }

  /* Rótulo o nota libre (fase 67). Sin texto no hay nada que conservar; los
     saltos de línea se respetan y el resto se recorta. */
  function normalizeNote(raw, index) {
    if (!raw || typeof raw !== 'object' || typeof raw.text !== 'string') return null;
    const body = raw.text.replace(/\r\n?/g, '\n').slice(0, NOTE_MAX);
    if (!body.trim()) return null;

    return {
      id: text(raw.id, 'n-imp-' + (index + 1)),
      x: Math.round(number(raw.x, 0) * 100) / 100,
      y: Math.round(number(raw.y, 0) * 100) / 100,
      text: body,
      kind: raw.kind === 'rotulo' ? 'rotulo' : 'nota'
    };
  }

  /* Un archivo tocado a mano puede traer ids repetidos, tipos que no existen o
     cables a un borne que no está. Sin este saneo la pieza sobraría sin verse
     y el cable parecería conectado sin estarlo. */
  function uniqueIds(list, used, prefix, moved) {
    const here = Object.create(null);
    list.forEach(function (item) {
      const old = item.id;
      let step = 1;
      while (used[item.id]) {
        item.id = prefix + step;
        step += 1;
      }
      used[item.id] = true;
      /* Repetido en otra página: los cables de esta siguen a su pieza. */
      if (item.id !== old && !here[old] && moved) moved[old] = item.id;
      here[old] = true;
    });
    return list;
  }

  function known(component) {
    return !CADE.Symbols || CADE.Symbols.has(component.type);
  }

  function dropBrokenEnds(wires, components) {
    if (!CADE.Symbols) return wires;
    const types = new Map();
    components.forEach(function (component) { types.set(component.id, component.type); });

    function alive(end) {
      const def = end && types.has(end.component) && CADE.Symbols.get(types.get(end.component));
      return def && def.terminals.some(function (item) { return item.id === end.terminal; })
        ? end : null;
    }

    wires.forEach(function (wire) {
      wire.from = alive(wire.from);
      wire.to = alive(wire.to);
    });
    return wires;
  }

  /* Un proyecto anterior a la fase 67 no trae notas: la lista queda vacía. */
  function normalizeNotes(raw, used) {
    return (Array.isArray(raw) ? raw : []).slice(0, MAX_NOTES)
      .map(normalizeNote)
      .filter(Boolean)
      .map(function (note, index) {
        /* Dos notas (o una nota y una pieza) no pueden compartir id. */
        let step = index + 1;
        while (used[note.id]) {
          note.id = 'n-imp-' + step;
          step += 1;
        }
        used[note.id] = true;
        return note;
      });
  }

  /* Piezas, cables y notas de una página. `used` son los ids ya vistos. */
  function normalizeContent(raw, used) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const moved = Object.create(null);
    const components = (Array.isArray(source.components) ? source.components : [])
      .map(normalizeComponent)
      .filter(Boolean)
      .filter(known);
    const wires = (Array.isArray(source.wires) ? source.wires : [])
      .map(normalizeWire)
      .filter(Boolean);

    uniqueIds(components, used, 'c-rep-', moved);
    uniqueIds(wires, used, 'w-rep-');
    wires.forEach(function (wire) {
      [wire.from, wire.to].forEach(function (end) {
        if (end && moved[end.component]) end.component = moved[end.component];
      });
    });
    dropBrokenEnds(wires, components);

    return {
      view: normalizeView(source.view),
      components: components,
      wires: wires,
      notes: normalizeNotes(source.notes, used)
    };
  }

  /* Páginas (fase 71): el contenido de la activa va arriba y las demás aquí. */
  function normalizePages(source, project, used) {
    const list = Array.isArray(source.pages) ? source.pages.slice(0, CADE.Pages.max) : [];
    if (list.length < 2) return;

    const active = Math.min(list.length - 1, Math.max(0, Math.round(number(source.page, 0))));
    const ids = Object.create(null);
    project.version = VERSION_PAGES;
    project.page = active;
    project.pages = list.map(function (raw, index) {
      const item = raw && typeof raw === 'object' ? raw : {};
      const page = { id: text(item.id, 'p-' + (index + 1)), name: text(item.name, 'Página ' + (index + 1)) };
      while (ids[page.id]) page.id += '-b';
      ids[page.id] = true;
      return index === active ? page : Object.assign(page, normalizeContent(item, used));
    });
  }

  function normalizeView(raw) {
    const view = raw && typeof raw === 'object' ? raw : {};
    const zoom = number(view.zoom, 1);
    return {
      x: number(view.x, 80),
      y: number(view.y, 80),
      zoom: zoom >= 0.25 && zoom <= 3 ? zoom : 1
    };
  }

  /* Migraciones: la clave es la versión de origen. Cuando exista la v2 se
     añade aquí el paso 1 → 2 sin tocar el resto del programa. */
  const MIGRATIONS = {};

  function migrate(data, version) {
    let current = data;
    let from = version;

    while (from < VERSION) {
      const step = MIGRATIONS[from];
      if (!step) {
        throw new Error('No se puede actualizar un proyecto de la versión ' + from + '.');
      }
      current = step(current);
      from += 1;
    }

    return current;
  }

  function normalize(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('El archivo no contiene un proyecto.');
    }
    if (data.format !== FORMAT) {
      throw new Error('El archivo no es un proyecto de MandoLab.');
    }

    const version = Math.round(number(data.version, VERSION));
    if (version > VERSION_PAGES) {
      throw new Error('El proyecto es de una versión más reciente (' + version + ').');
    }

    const source = migrate(data, Math.max(0, version));
    const meta = source.meta && typeof source.meta === 'object' ? source.meta : {};
    const cleanMeta = {
      name: text(meta.name, DEFAULT_NAME),
      created: isoDate(meta.created),
      modified: isoDate(meta.modified)
    };
    const sheet = normalizeSheet(meta.sheet);
    if (sheet) cleanMeta.sheet = sheet;

    const used = Object.create(null);
    const project = Object.assign({
      format: FORMAT, version: VERSION, meta: cleanMeta
    }, normalizeContent(source, used));
    normalizePages(source, project, used);
    return project;
  }

  function parse(raw) {
    let data;

    try {
      data = JSON.parse(String(raw == null ? '' : raw));
    } catch (error) {
      throw new Error('El archivo no es JSON válido.');
    }

    return normalize(data);
  }

  function serialize(project) {
    const copy = clone(project || {});
    copy.format = FORMAT;
    copy.version = CADE.Pages.count(copy) > 1 ? VERSION_PAGES : VERSION;
    copy.meta = copy.meta || {};
    copy.meta.modified = new Date().toISOString();
    return JSON.stringify(copy, null, 2);
  }

  io.project = {
    format: FORMAT,
    version: VERSION,
    defaultName: DEFAULT_NAME,
    parse: parse,
    normalize: normalize,
    noteMax: NOTE_MAX,
    normalizeSheet: normalizeSheet,
    serialize: serialize,
    slug: slug,
    fileName: fileName,
    clone: clone
  };
})(window);
