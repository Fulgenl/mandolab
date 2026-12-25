/* ==========================================================================
   MandoLab · borrador automático (fase 18)
   Guarda una copia del proyecto en el almacenamiento del navegador para no
   perder el esquema al cerrar la pestaña. No toca el archivo del disco: es una
   red de seguridad, no un guardado. El formato se valida como cualquier JSON.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const io = CADE.io = CADE.io || {};

  const KEY = 'mandolab.borrador';
  /* Un borrador más viejo que esto ya no se ofrece: es más probable que el
     usuario no lo quiera que recuperarlo por sorpresa. */
  const MAX_AGE = 14 * 24 * 60 * 60 * 1000;

  function storage() {
    return CADE.util && CADE.util.storage ? CADE.util.storage : null;
  }

  function format() {
    return io.project;
  }

  function available() {
    return Boolean(storage() && format());
  }

  /* Devuelve `{ project, savedAt }` o null si no hay borrador útil. Un
     borrador corrupto se borra en el acto para no fallar en cada arranque. */
  function read() {
    const store = storage();
    if (!store) return null;

    const raw = store.get(KEY, '');
    if (!raw) return null;

    let entry;
    try {
      entry = JSON.parse(raw);
    } catch (error) {
      store.remove(KEY);
      return null;
    }

    if (!entry || typeof entry !== 'object' || !entry.project) {
      store.remove(KEY);
      return null;
    }

    const savedAt = Number(entry.savedAt) || 0;
    if (savedAt && Date.now() - savedAt > MAX_AGE) {
      store.remove(KEY);
      return null;
    }

    try {
      return { project: format().normalize(entry.project), savedAt: savedAt };
    } catch (error) {
      store.remove(KEY);
      return null;
    }
  }

  /* Escribe el proyecto entero. Devuelve false si el navegador no deja
     almacenar (modo privado o cuota llena): el editor sigue funcionando. */
  function write(project) {
    const store = storage();
    if (!store || !project) return false;

    try {
      const raw = JSON.stringify({ savedAt: Date.now(), project: project });
      return store.set(KEY, raw);
    } catch (error) {
      return false;
    }
  }

  function clear() {
    const store = storage();
    if (store) store.remove(KEY);
  }

  io.draft = {
    key: KEY,
    maxAge: MAX_AGE,
    available: available,
    read: read,
    write: write,
    clear: clear
  };
})(window);
