/* ==========================================================================
   MandoLab · cajetín del plano en el editor (fase 66)
   Crear y corregir meta.sheet desde la ficha del proyecto y exponer las
   hojas estándar y las medidas propias guardadas. Se separó de
   editor-project.js para no pasar de ~400 líneas; comparte CADE.Editor y
   su estado (Editor.state) y apunta historial con Editor.pushHistory.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const Editor = CADE.Editor = CADE.Editor || {};
  const state = Editor.state;

  /* Cajetín del plano (fase 54): la ficha del proyecto corrige título, fecha
     y tamaño de hoja. Se normaliza con las mismas reglas que al guardar y
     abrir; sin ningún dato válido, el cajetín desaparece. */
  function updateSheet(patch) {
    if (!patch || typeof patch !== 'object') return state.project.meta.sheet || null;

    const merged = Object.assign({}, state.project.meta.sheet || {}, patch);
    const normalize = CADE.io && CADE.io.project && CADE.io.project.normalizeSheet;
    const clean = normalize ? normalize(merged) : null;
    const before = state.project.meta.sheet ? JSON.stringify(state.project.meta.sheet) : '';
    const after = clean ? JSON.stringify(clean) : '';
    if (before === after) return clean;

    /* Cada corrección del cajetín es una instantánea propia: deshacer
       devuelve campo a campo lo que había antes. */
    Editor.pushHistory();
    if (clean) state.project.meta.sheet = clean;
    else delete state.project.meta.sheet;

    /* El cajetín no cambia la electricidad: el motivo no es estructural y la
       simulación en marcha sigue. */
    Editor.emitChange('sheet');
    Editor.emitStatus();
    return clean;
  }

  /* Fecha corta del cajetín (dd/mm/aaaa) para un proyecto que no traía uno:
     la misma forma que la exportación enseña cuando no hay fecha original. */
  function sheetDate(value) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '';

    function pad(part) {
      return String(part).padStart(2, '0');
    }

    return pad(date.getDate()) + '/' + pad(date.getMonth() + 1) + '/' + date.getFullYear();
  }

  function sheetSizes() {
    return CADE.Sheets ? CADE.Sheets.standard() : [];
  }

  /* Medidas propias guardadas en este navegador (fase 59). */
  function customSheetSizes() {
    return CADE.Sheets ? CADE.Sheets.custom() : [];
  }

  /* Hojas estándar y medidas propias juntas, para los selectores. */
  function allSheetSizes() {
    return CADE.Sheets ? CADE.Sheets.all() : [];
  }

  /* Una hoja por su id (estándar o propia); si no se reconoce, la de siempre. */
  function sheetSize(id) {
    return CADE.Sheets ? CADE.Sheets.sizeFor(id) : null;
  }

  /* Qué hoja corresponde a las medidas actuales (estándar o propia guardada);
     `custom` si no coincide con ninguna. */
  function sheetSizeId(sheet) {
    return CADE.Sheets ? CADE.Sheets.idOf(sheet) : '';
  }

  /* Guardar una medida propia con su nombre para reutilizarla en el selector. */
  function saveSheetSize(name, width, height) {
    return CADE.Sheets ? CADE.Sheets.save(name, width, height) : null;
  }

  function removeSheetSize(id) {
    return CADE.Sheets ? CADE.Sheets.remove(id) : false;
  }

  /* Crear cajetín (fases 57, 58 y 59): un proyecto normal puede ganar uno de
     cualquiera de las hojas estándar (A5, A4 o A3 en horizontal o vertical) o
     de una medida propia guardada, A4 horizontal por defecto, con el nombre
     actual y la fecha de hoy. Pasa por updateSheet para compartir
     normalización, historial y aviso; si ya hay cajetín no lo pisa. */
  function createSheet(now, preset) {
    if (state.project.meta.sheet) return state.project.meta.sheet;

    const size = sheetSize(preset);
    const name = String(state.project.meta.name || '').trim() || 'Sin título';
    return updateSheet({
      title: name,
      date: sheetDate(now || new Date()),
      width: size.width,
      height: size.height
    });
  }

  /* API compartida --------------------------------------------------------- */
  Editor.updateSheet = updateSheet;
  Editor.createSheet = createSheet;
  Editor.sheetSizes = sheetSizes;
  Editor.customSheetSizes = customSheetSizes;
  Editor.allSheetSizes = allSheetSizes;
  Editor.sheetSize = sheetSize;
  Editor.sheetSizeId = sheetSizeId;
  Editor.saveSheetSize = saveSheetSize;
  Editor.removeSheetSize = removeSheetSize;
})(window);
