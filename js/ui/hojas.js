/* ==========================================================================
   MandoLab · catálogo de hojas del cajetín (fases 59 y 60)
   Hojas estándar (A5, A4 y A3 en horizontal o vertical) y medidas propias
   guardadas por el usuario en este navegador bajo «mandolab.hojas». No toca
   el DOM: el editor, la ficha del cajetín y el perfil de interfaz leen de aquí.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const KEY = 'mandolab.hojas';
  const MAX_CUSTOM = 24;
  const MAX_NAME = 40;

  /* Hojas estándar (fase 58): la primera, A4 horizontal, es la de siempre. */
  const STANDARD = [
    { id: 'a4-h', name: 'A4 horizontal', width: 297, height: 210 },
    { id: 'a4-v', name: 'A4 vertical', width: 210, height: 297 },
    { id: 'a3-h', name: 'A3 horizontal', width: 420, height: 297 },
    { id: 'a3-v', name: 'A3 vertical', width: 297, height: 420 },
    { id: 'a5-h', name: 'A5 horizontal', width: 210, height: 148 },
    { id: 'a5-v', name: 'A5 vertical', width: 148, height: 210 }
  ];

  function copy(size) {
    return { id: size.id, name: size.name, width: size.width, height: size.height };
  }

  /* Mismas reglas que la hoja del proyecto: positiva, a 0,1 y con tope. */
  function dimension(value) {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
      return 0;
    }
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return Math.min(100000, Math.round(parsed * 10) / 10);
  }

  function token(value) {
    return String(value).replace('.', '_');
  }

  /* El id sale de las medidas: una sola medida guardada por cada tamaño. */
  function ownId(width, height) {
    return 'own-' + token(width) + 'x' + token(height);
  }

  function cleanName(value) {
    if (typeof value !== 'string') return '';
    return value.trim().slice(0, MAX_NAME);
  }

  function standard() {
    return STANDARD.map(copy);
  }

  function sameSize(size, width, height) {
    return size.width === width && size.height === height;
  }

  function standardFor(width, height) {
    for (let i = 0; i < STANDARD.length; i += 1) {
      if (sameSize(STANDARD[i], width, height)) return STANDARD[i];
    }
    return null;
  }

  function fallbackName(list) {
    let n = list.length + 1;
    const names = list.map(function (item) { return item.name; });
    while (names.indexOf('Medida ' + n) !== -1) n += 1;
    return 'Medida ' + n;
  }

  /* Sanea cualquier lista de medidas propias: descarta entradas rotas,
     duplicadas o que coinciden con una hoja estándar (manda la estándar). La
     usan la lectura del almacenamiento y la importación de un perfil. */
  function sanitize(raw) {
    const parsed = Array.isArray(raw) ? raw : [];
    const list = [];
    for (let i = 0; i < parsed.length && list.length < MAX_CUSTOM; i += 1) {
      const item = parsed[i];
      if (!item || typeof item !== 'object') continue;
      const width = dimension(item.width);
      const height = dimension(item.height);
      if (!(width > 0 && height > 0)) continue;
      if (standardFor(width, height)) continue;
      const id = ownId(width, height);
      if (list.some(function (saved) { return saved.id === id; })) continue;
      const name = cleanName(item.name) || fallbackName(list);
      list.push({ id: id, name: name, width: width, height: height });
    }
    return list;
  }

  function custom() {
    let raw = '';
    try {
      raw = utils.storage.get(KEY, '[]');
    } catch (error) {
      raw = '[]';
    }
    let parsed;
    try {
      parsed = JSON.parse(raw || '[]');
    } catch (error) {
      parsed = [];
    }
    return sanitize(parsed);
  }

  function write(list) {
    return utils.storage.set(KEY, JSON.stringify(list));
  }

  function changed() {
    if (utils && utils.bus) utils.bus.emit('sheets:change', {});
  }

  function all() {
    return standard().concat(custom());
  }

  function find(id) {
    if (!id || id === 'custom') return null;
    const list = all();
    for (let i = 0; i < list.length; i += 1) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  /* Una hoja por su id; si no se reconoce, la A4 horizontal de siempre. */
  function sizeFor(id) {
    return find(id) || STANDARD[0];
  }

  function idOf(sheet) {
    if (!sheet) return '';
    const width = Number(sheet.width);
    const height = Number(sheet.height);
    if (!(width > 0 && height > 0)) return 'custom';
    const list = all();
    for (let i = 0; i < list.length; i += 1) {
      if (sameSize(list[i], width, height)) return list[i].id;
    }
    return 'custom';
  }

  /* Guarda una medida propia con su nombre. Si ya existe una hoja estándar o
     guardada con esas medidas, devuelve esa y no crea duplicados; con nombre
     nuevo, renombra la guardada. */
  function save(name, width, height) {
    const w = dimension(width);
    const h = dimension(height);
    if (!(w > 0 && h > 0)) return null;

    const std = standardFor(w, h);
    if (std) return copy(std);

    const list = custom();
    const clean = cleanName(typeof name === 'string' ? name : '');
    const existing = list.find(function (item) { return item.width === w && item.height === h; });
    if (existing) {
      if (clean && clean !== existing.name) {
        existing.name = clean;
        write(list);
        changed();
      }
      return copy(existing);
    }
    if (list.length >= MAX_CUSTOM) return null;

    const entry = { id: ownId(w, h), name: clean || fallbackName(list), width: w, height: h };
    list.push(entry);
    write(list);
    changed();
    return copy(entry);
  }

  function remove(id) {
    if (!id || id === 'custom') return false;
    const list = custom();
    const next = list.filter(function (item) { return item.id !== id; });
    if (next.length === list.length) return false;
    write(next);
    changed();
    return true;
  }

  /* Sustituye las medidas guardadas por una lista validada (fase 60): lo usa
     la importación de un perfil de interfaz. Devuelve copias de las guardadas. */
  function replace(raw) {
    const list = sanitize(raw);
    write(list);
    changed();
    return list.map(copy);
  }

  CADE.Sheets = {
    KEY: KEY,
    MAX_CUSTOM: MAX_CUSTOM,
    standard: standard,
    custom: custom,
    all: all,
    find: find,
    sizeFor: sizeFor,
    idOf: idOf,
    sanitize: sanitize,
    save: save,
    remove: remove,
    replace: replace
  };
})(window);
