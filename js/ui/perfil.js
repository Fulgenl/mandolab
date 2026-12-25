/* ==========================================================================
   MandoLab · perfil de interfaz (fases 22, 59, 60 y 61)
   Reúne tema, acento, tipografía, colores de cable, atajos, las medidas
   propias de hoja y los paneles plegados en un único JSON que se puede
   guardar y volver a cargar en otro navegador o equipo.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const Profile = CADE.Profile = CADE.Profile || {};

  const FORMAT = 'mandolab-ajustes';
  const VERSION = 1;

  let busy = false;

  function toast(message, type, duration) {
    if (CADE.Layout && typeof CADE.Layout.toast === 'function') {
      CADE.Layout.toast(message, type, duration);
    }
  }

  function theme() {
    return (CADE.Layout && typeof CADE.Layout.theme === 'function')
      ? CADE.Layout.theme()
      : 'light';
  }

  function build() {
    return {
      format: FORMAT,
      version: VERSION,
      appearance: {
        theme: theme(),
        accent: CADE.Settings.accent(),
        font: CADE.Settings.font(),
        wireColors: CADE.Settings.wireColors(),
        wireNumbers: CADE.Settings.wireNumbers(),
        crossRefs: CADE.Settings.crossRefs()
      },
      shortcuts: CADE.Shortcuts.serialize(),
      sheets: (CADE.Sheets && typeof CADE.Sheets.custom === 'function') ? CADE.Sheets.custom() : [],
      panels: (CADE.Panels && typeof CADE.Panels.serialize === 'function')
        ? CADE.Panels.serialize()
        : { palette: 'open', inspector: 'open' }
    };
  }

  function toJson(profile) {
    return JSON.stringify(profile || build(), null, 2) + '\n';
  }

  /* Lectura defensiva: un perfil ajeno no debe cambiar nada a medias. */
  function normalize(raw) {
    const errors = [];
    const ignored = [];

    if (!raw || typeof raw !== 'object') {
      return { ok: false, errors: ['El archivo no contiene un perfil.'], ignored: [] };
    }

    if (raw.format !== FORMAT) {
      return { ok: false, errors: ['No es un perfil de MandoLab.'], ignored: [] };
    }

    if (Number(raw.version) !== VERSION) {
      errors.push(Number(raw.version) > VERSION
        ? 'El perfil es de una versión más nueva de MandoLab.'
        : 'La versión del perfil no es válida.');
      return { ok: false, errors: errors, ignored: [] };
    }

    const appearance = {};
    const rawAppearance = (raw.appearance && typeof raw.appearance === 'object')
      ? raw.appearance
      : {};

    if (rawAppearance.theme === 'light' || rawAppearance.theme === 'dark') {
      appearance.theme = rawAppearance.theme;
    } else if (rawAppearance.theme !== undefined) {
      ignored.push('tema');
    }

    if (CADE.Settings.accents.indexOf(rawAppearance.accent) !== -1) {
      appearance.accent = rawAppearance.accent;
    } else if (rawAppearance.accent !== undefined) {
      ignored.push('acento');
    }

    if (CADE.Settings.fonts.indexOf(rawAppearance.font) !== -1) {
      appearance.font = rawAppearance.font;
    } else if (rawAppearance.font !== undefined) {
      ignored.push('tipografía');
    }

    if (typeof rawAppearance.wireColors === 'boolean') {
      appearance.wireColors = rawAppearance.wireColors;
    } else if (rawAppearance.wireColors !== undefined) {
      ignored.push('colores de cable');
    }

    if (typeof rawAppearance.wireNumbers === 'boolean') {
      appearance.wireNumbers = rawAppearance.wireNumbers;
    } else if (rawAppearance.wireNumbers !== undefined) {
      ignored.push('numeración de los cables');
    }

    if (typeof rawAppearance.crossRefs === 'boolean') {
      appearance.crossRefs = rawAppearance.crossRefs;
    } else if (rawAppearance.crossRefs !== undefined) {
      ignored.push('referencias cruzadas');
    }

    const shortcuts = {};
    const rawShortcuts = (raw.shortcuts && typeof raw.shortcuts === 'object' && !Array.isArray(raw.shortcuts))
      ? raw.shortcuts
      : {};
    const known = CADE.Shortcuts.list().map(function (item) { return item.id; });

    Object.keys(rawShortcuts).forEach(function (id) {
      if (known.indexOf(id) === -1) {
        ignored.push('atajo «' + id + '»');
        return;
      }

      const combo = CADE.Shortcuts.normalizeBinding(rawShortcuts[id]);
      if (!combo || CADE.Shortcuts.reasonFor(combo)) {
        ignored.push('atajo «' + id + '»');
        return;
      }

      shortcuts[id] = combo;
    });

    /* Medidas propias de hoja (fase 59): se validan con las mismas reglas que
       el catálogo. Si el perfil no trae la lista (perfiles anteriores) no se
       toca lo guardado; una lista vacía sí la sustituye por vacío. */
    let sheets;
    if (raw.sheets !== undefined) {
      if (!Array.isArray(raw.sheets)) {
        ignored.push('medidas propias de hoja');
      } else if (CADE.Sheets && typeof CADE.Sheets.sanitize === 'function') {
        const clean = CADE.Sheets.sanitize(raw.sheets);
        if (clean.length < raw.sheets.length) {
          ignored.push(raw.sheets.length - clean.length === 1
            ? 'medida propia no válida'
            : 'medidas propias no válidas');
        }
        /* Una lista con entradas pero ninguna válida no borra lo guardado. */
        if (clean.length || raw.sheets.length === 0) sheets = clean;
      }
    }

    /* Paneles plegados (fase 61): se sanean con las reglas del registro de
       paneles. Un perfil anterior sin `panels` no toca cómo están; si vienen
       entradas pero ninguna válida, tampoco se cambia lo que hay abierto. */
    let panels;
    if (raw.panels !== undefined) {
      if (!raw.panels || typeof raw.panels !== 'object' || Array.isArray(raw.panels)) {
        ignored.push('estado de los paneles');
      } else if (CADE.Panels && typeof CADE.Panels.sanitize === 'function') {
        const clean = CADE.Panels.sanitize(raw.panels);
        const total = Object.keys(raw.panels).length;
        const valid = Object.keys(clean).length;
        if (valid < total) ignored.push('estado de los paneles');
        if (valid) panels = clean;
      }
    }

    const plan = {
      ok: true,
      errors: errors,
      ignored: ignored,
      appearance: appearance,
      shortcuts: shortcuts
    };
    if (sheets !== undefined) plan.sheets = sheets;
    if (panels !== undefined) plan.panels = panels;
    return plan;
  }

  /* Aplica un plan ya validado. Devuelve cuántos atajos entraron. */
  function apply(plan) {
    if (!plan || !plan.ok) return { applied: 0, skipped: 0 };

    if (plan.appearance.theme && CADE.Layout) CADE.Layout.setTheme(plan.appearance.theme);
    if (plan.appearance.accent) CADE.Settings.setAccent(plan.appearance.accent);
    if (plan.appearance.font) CADE.Settings.setFont(plan.appearance.font);
    if (typeof plan.appearance.wireColors === 'boolean') {
      CADE.Settings.setWireColors(plan.appearance.wireColors);
    }
    if (typeof plan.appearance.wireNumbers === 'boolean') {
      CADE.Settings.setWireNumbers(plan.appearance.wireNumbers);
    }
    if (typeof plan.appearance.crossRefs === 'boolean') {
      CADE.Settings.setCrossRefs(plan.appearance.crossRefs);
    }

    const result = CADE.Shortcuts.apply(plan.shortcuts);
    if (Array.isArray(plan.sheets) && CADE.Sheets && typeof CADE.Sheets.replace === 'function') {
      CADE.Sheets.replace(plan.sheets);
    }
    if (plan.panels && CADE.Panels && typeof CADE.Panels.replace === 'function') {
      CADE.Panels.replace(plan.panels);
    }
    if (CADE.util && CADE.util.bus) {
      CADE.util.bus.emit('profile:applied', {
        appearance: plan.appearance,
        sheets: Array.isArray(plan.sheets) ? plan.sheets.length : null,
        panels: plan.panels ? Object.keys(plan.panels).length : null
      });
    }

    return result;
  }

  /* Guardar ---------------------------------------------------------------- */

  function savedToast(result) {
    if (!result || result.cancelled) return;

    if (result.error) {
      const motive = CADE.io.files.errorLabel(result.error) || 'error';
      toast('No se pudo escribir el perfil (' + motive + '). Copia descargada: ' +
        result.name, 'error', 10000);
      return;
    }

    toast(result.method === 'picker'
      ? 'Perfil guardado: ' + result.name
      : 'Perfil descargado en la carpeta de descargas: ' + result.name, 'success');
  }

  async function exportFile() {
    if (busy) return;
    busy = true;

    try {
      const name = CADE.io.project.fileName('mandolab perfil', '.json');
      const session = await CADE.io.files.beginSave(name, 'perfil');
      if (session.cancelled) return;

      const blob = new Blob([toJson()], { type: 'application/json;charset=utf-8' });
      savedToast(await CADE.io.files.writeSave(session, blob));
    } catch (error) {
      toast('No se pudo guardar el perfil: ' + error.message, 'error');
    } finally {
      busy = false;
    }
  }

  /* Cargar ----------------------------------------------------------------- */

  function joinParts(parts) {
    if (parts.length < 2) return parts.join('');
    return parts.slice(0, -1).join(', ') + ' y ' + parts[parts.length - 1];
  }

  function describe(plan) {
    const bits = [];
    const appearance = plan.appearance || {};
    if (appearance.theme) bits.push('tema');
    if (appearance.accent) bits.push('acento');
    if (appearance.font) bits.push('letra');
    if (typeof appearance.wireColors === 'boolean') bits.push('cables');
    if (typeof appearance.wireNumbers === 'boolean') bits.push('numeración');

    const count = Object.keys(plan.shortcuts || {}).length;
    const sheetCount = Array.isArray(plan.sheets) ? plan.sheets.length : 0;
    const panelCount = plan.panels ? Object.keys(plan.panels).length : 0;
    const parts = [];
    if (bits.length) parts.push(bits.join(', '));
    if (panelCount) parts.push('paneles laterales');
    if (count) parts.push(count + (count === 1 ? ' atajo' : ' atajos'));
    if (sheetCount) {
      parts.push(sheetCount + (sheetCount === 1
        ? ' medida propia de hoja'
        : ' medidas propias de hoja'));
    }

    if (!parts.length) return 'El perfil estaba vacío.';
    return 'Perfil importado · ' + joinParts(parts);
  }

  function importText(text) {
    let raw;

    try {
      raw = JSON.parse(text);
    } catch (error) {
      toast('El archivo no es un JSON válido.', 'error');
      return;
    }

    const plan = normalize(raw);
    if (!plan.ok) {
      toast(plan.errors[0] || 'El perfil no es válido.', 'error', 7000);
      return;
    }

    if (plan.ignored.length) {
      toast('Se ignora: ' + plan.ignored.slice(0, 3).join(', ') +
        (plan.ignored.length > 3 ? '…' : ''), 'info', 6000);
    }

    const run = function () {
      const result = apply(plan);
      const skipped = (plan.ignored.length ? ' · ' + plan.ignored.length + ' sin aplicar' : '') +
        (result.skipped ? ' · ' + result.skipped + ' con conflicto' : '');
      toast(describe(plan) + skipped, result.skipped ? 'info' : 'success', 6000);
    };

    if (CADE.Archive && typeof CADE.Archive.confirm === 'function') {
      const items = [
        'el tema', 'el acento', 'la letra', 'los colores de cable',
        'la numeración de los cables'
      ];
      if (plan.panels) items.push('los paneles laterales');
      items.push('los atajos');
      if (Array.isArray(plan.sheets)) items.push('las medidas propias de hoja');
      CADE.Archive.confirm('Importar perfil',
        'Se cambiarán ' + joinParts(items) + '. El proyecto abierto no se toca.', run);
      return;
    }

    run();
  }

  function importFile() {
    CADE.io.files.openText('.json,application/json', importText, function (error) {
      toast('No se pudo leer el perfil: ' + error.message, 'error');
    });
  }

  /* Arranque --------------------------------------------------------------- */

  function init() {
    const exportButton = document.getElementById('btn-profile-export');
    const importButton = document.getElementById('btn-profile-import');

    if (exportButton) exportButton.addEventListener('click', exportFile);
    if (importButton) importButton.addEventListener('click', importFile);
  }

  Profile.build = build;
  Profile.toJson = toJson;
  Profile.normalize = normalize;
  Profile.apply = apply;
  Profile.exportFile = exportFile;
  Profile.importFile = importFile;
  Profile.importText = importText;
  Profile.init = init;
})(window);
