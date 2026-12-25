/* ==========================================================================
   MandoLab · atajos de teclado (fase 22)
   Registro único de atajos, lectura y escritura de la combinación de cada
   acción, comparación con los eventos del teclado y persistencia en el
   almacenamiento local. La ayuda y el editor de atajos viven en
   atajos-ui.js; aquí no se toca el DOM.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const Shortcuts = CADE.Shortcuts = CADE.Shortcuts || {};
  const utils = CADE.util;

  const STORAGE_KEY = 'mandolab.atajos';

  /* Las combinaciones se guardan en inglés (Ctrl, Shift, Delete…) para que el
     JSON del perfil no dependa del idioma; la pantalla las traduce. */
  const DEFINITIONS = [
    { id: 'guardar', label: 'Guardar el proyecto', group: 'Archivo', combo: 'Ctrl+S' },
    { id: 'guardar-como', label: 'Guardar como', group: 'Archivo', combo: 'Ctrl+Shift+S' },
    { id: 'abrir', label: 'Abrir un proyecto', group: 'Archivo', combo: 'Ctrl+O' },
    { id: 'exportar', label: 'Exportar SVG, PNG o PDF', group: 'Archivo', combo: 'Ctrl+E' },
    { id: 'deshacer', label: 'Deshacer', group: 'Edición', combo: 'Ctrl+Z' },
    { id: 'rehacer', label: 'Rehacer', group: 'Edición', combo: 'Ctrl+Y' },
    { id: 'copiar', label: 'Copiar la selección', group: 'Edición', combo: 'Ctrl+C' },
    { id: 'pegar', label: 'Pegar', group: 'Edición', combo: 'Ctrl+V' },
    { id: 'duplicar', label: 'Duplicar la selección', group: 'Edición', combo: 'Ctrl+D' },
    { id: 'todo', label: 'Seleccionar todo', group: 'Edición', combo: 'Ctrl+A' },
    { id: 'rotar', label: 'Rotar la selección 90°', group: 'Edición', combo: 'R' },
    { id: 'borrar', label: 'Borrar la selección', group: 'Edición', combo: 'Delete' },
    { id: 'nota', label: 'Añadir una nota', group: 'Edición', combo: 'N' },
    { id: 'ejecutar', label: 'Ejecutar o pausar', group: 'Simulación', combo: 'F5' },
    { id: 'paso', label: 'Un paso de simulación', group: 'Simulación', combo: 'F6' },
    { id: 'rejilla', label: 'Mostrar u ocultar la rejilla', group: 'Vista', combo: 'G' },
    { id: 'ajustar', label: 'Ajustar la vista al contenido', group: 'Vista', combo: 'F' },
    { id: 'zoom100', label: 'Volver al 100 %', group: 'Vista', combo: '0' },
    { id: 'acercar', label: 'Acercar', group: 'Vista', combo: '+' },
    { id: 'alejar', label: 'Alejar', group: 'Vista', combo: '-' },
    { id: 'tema', label: 'Cambiar de tema', group: 'Vista', combo: 'T' },
    { id: 'buscar', label: 'Buscar un componente', group: 'Vista', combo: '/' },
    { id: 'ayuda', label: 'Ver esta ayuda', group: 'Vista', combo: '?' }
  ];

  const DEFAULTS = Object.create(null);
  const LABELS = Object.create(null);
  DEFINITIONS.forEach(function (item) {
    DEFAULTS[item.id] = item.combo;
    LABELS[item.id] = item.label;
  });

  const MODIFIERS = ['Control', 'Shift', 'Alt', 'Meta', 'CapsLock', 'Fn', 'ContextMenu'];

  /* Teclas que se quedan fijas porque son gestos, no acciones. */
  const RESERVED_KEYS = ['Escape', 'Tab', 'Enter', 'Space',
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

  /* Combinaciones que el navegador atiende antes que la página. */
  const BROWSER_COMBOS = ['Ctrl+W', 'Ctrl+T', 'Ctrl+N', 'Ctrl+L', 'Ctrl+Q', 'Ctrl+R',
    'Ctrl+P', 'Ctrl+Shift+W', 'Ctrl+Shift+T', 'Ctrl+Shift+N', 'Ctrl+Shift+R',
    'Ctrl+Tab', 'Ctrl+Shift+Tab', 'Alt+F4'];

  const KEY_ALIASES = {
    space: 'Space', espacio: 'Space',
    esc: 'Escape', escape: 'Escape',
    delete: 'Delete', del: 'Delete', supr: 'Delete', suprimir: 'Delete',
    backspace: 'Backspace', retroceso: 'Backspace',
    enter: 'Enter', intro: 'Enter', return: 'Enter',
    tab: 'Tab', tabulador: 'Tab',
    home: 'Home', inicio: 'Home',
    end: 'End', fin: 'End',
    pageup: 'PageUp', repag: 'PageUp',
    pagedown: 'PageDown', avpag: 'PageDown',
    arrowleft: 'ArrowLeft', left: 'ArrowLeft', izquierda: 'ArrowLeft',
    arrowright: 'ArrowRight', right: 'ArrowRight', derecha: 'ArrowRight',
    arrowup: 'ArrowUp', up: 'ArrowUp', arriba: 'ArrowUp',
    arrowdown: 'ArrowDown', down: 'ArrowDown', abajo: 'ArrowDown'
  };

  const DISPLAY = {
    Shift: 'Mayús',
    Delete: 'Supr',
    Backspace: 'Retroceso',
    Space: 'Espacio',
    Escape: 'Esc',
    PageUp: 'RePág',
    PageDown: 'AvPág',
    Enter: 'Intro',
    Home: 'Inicio',
    End: 'Fin',
    ArrowLeft: '←',
    ArrowRight: '→',
    ArrowUp: '↑',
    ArrowDown: '↓',
    '-': '−'
  };

  let overrides = load();

  /* Lectura y guardado ------------------------------------------------------ */

  function load() {
    const clean = Object.create(null);
    const raw = utils.storage.get(STORAGE_KEY, '');
    if (!raw) return clean;

    let data;
    try {
      data = JSON.parse(raw);
    } catch (error) {
      return clean;
    }

    if (!data || typeof data !== 'object') return clean;

    Object.keys(data).forEach(function (id) {
      if (!DEFAULTS[id]) return;
      const combo = normalizeBinding(data[id]);
      if (combo && !reasonFor(combo)) clean[id] = combo;
    });

    /* Una copia retocada a mano puede repetir una combinación: se queda la
       primera acción y la repetida vuelve a su tecla de siempre. */
    const seen = Object.create(null);
    DEFINITIONS.forEach(function (item) {
      const combo = clean[item.id] || DEFAULTS[item.id];
      if (seen[combo]) delete clean[item.id];
      else seen[combo] = item.id;
    });

    return clean;
  }

  function persist() {
    if (!Object.keys(overrides).length) {
      utils.storage.remove(STORAGE_KEY);
      return;
    }
    utils.storage.set(STORAGE_KEY, JSON.stringify(overrides));
  }

  /* Combinaciones ---------------------------------------------------------- */

  function normalizeModifier(text) {
    const value = String(text).toLowerCase();
    if (value === 'ctrl' || value === 'control' || value === 'meta' || value === 'cmd') return 'Ctrl';
    if (value === 'alt') return 'Alt';
    if (value === 'shift' || value === 'mayus' || value === 'mayús' || value === 'mays') return 'Shift';
    return null;
  }

  function normalizeKey(text) {
    const value = String(text).trim();
    if (!value) return null;

    const alias = KEY_ALIASES[value.toLowerCase()];
    if (alias) return alias;

    if (/^[a-z]$/i.test(value)) return value.toUpperCase();
    if (/^[0-9]$/.test(value)) return value;
    if (value.length === 1) return value;
    if (/^f([1-9]|1[0-2])$/i.test(value)) return value.toUpperCase();
    return null;
  }

  /* «ctrl + shift + s» y «Ctrl+Mayús+S» acaban en la misma combinación. */
  function normalizeBinding(value) {
    if (typeof value !== 'string') return null;

    const text = value.trim();
    if (!text) return null;
    if (text === '+') return '+';

    const parts = text.split('+').map(function (part) { return part.trim(); })
      .filter(function (part) { return part !== ''; });
    if (!parts.length) return null;

    const key = normalizeKey(parts.pop());
    if (!key) return null;

    const modifiers = [];
    for (let index = 0; index < parts.length; index += 1) {
      const modifier = normalizeModifier(parts[index]);
      if (!modifier || modifiers.indexOf(modifier) !== -1) return null;
      modifiers.push(modifier);
    }

    return modifiers.concat(key).join('+');
  }

  function displayOf(combo) {
    if (!combo) return '';
    if (combo === '+') return '+';

    return combo.split('+').map(function (part) {
      return DISPLAY[part] || part;
    }).join('+');
  }

  function partsOf(combo) {
    if (!combo) return [];
    if (combo === '+') return ['+'];
    return combo.split('+').map(function (part) { return DISPLAY[part] || part; });
  }

  function reasonFor(combo) {
    if (!combo) return 'Esa combinación no vale.';
    if (BROWSER_COMBOS.indexOf(combo) !== -1) {
      return 'El navegador se queda esa combinación. Prueba con otra.';
    }

    const key = combo.split('+').pop();
    if (RESERVED_KEYS.indexOf(key) !== -1) {
      return 'Esa tecla está reservada para el lienzo. Prueba con otra.';
    }

    return '';
  }

  /* Traduce un evento del teclado a la combinación canónica. Con Ctrl o Alt
     se conserva Mayús (Ctrl+Mayús+Z es distinto de Ctrl+Z); sin ellos, las
     letras y signos ya vienen con su forma final y Mayús no cuenta. */
  function comboFromEvent(event) {
    if (!event || !event.key) return null;
    if (MODIFIERS.indexOf(event.key) !== -1) return null;

    const control = event.ctrlKey || event.metaKey;
    const printable = event.key.length === 1;
    const parts = [];

    if (control) parts.push('Ctrl');
    if (event.altKey) parts.push('Alt');
    if (event.shiftKey && (!printable || control)) parts.push('Shift');

    const key = normalizeKey(event.key);
    if (!key) return null;

    return parts.concat(key).join('+');
  }

  /* Consulta --------------------------------------------------------------- */

  function bindingOf(id) {
    return overrides[id] || DEFAULTS[id] || '';
  }

  function isDefault(id) {
    return !overrides[id];
  }

  /* Algunas teclas de siempre se aceptan además de la combinación guardada,
     siempre que nadie la haya cambiado. */
  function aliasesOf(id) {
    if (!isDefault(id)) return [];
    if (id === 'rehacer') return ['Ctrl+Shift+Z'];
    if (id === 'borrar') return ['Backspace'];
    if (id === 'acercar') return ['='];
    if (id === 'alejar') return ['_'];
    return [];
  }

  function conflict(combo, exceptId) {
    for (let index = 0; index < DEFINITIONS.length; index += 1) {
      const id = DEFINITIONS[index].id;
      if (id === exceptId) continue;
      if (bindingOf(id) === combo) return id;
      if (aliasesOf(id).indexOf(combo) !== -1) return id;
    }
    return null;
  }

  function actionFor(event) {
    const combo = comboFromEvent(event);
    if (!combo) return null;

    for (let index = 0; index < DEFINITIONS.length; index += 1) {
      if (bindingOf(DEFINITIONS[index].id) === combo) return DEFINITIONS[index].id;
    }

    for (let index = 0; index < DEFINITIONS.length; index += 1) {
      if (aliasesOf(DEFINITIONS[index].id).indexOf(combo) !== -1) return DEFINITIONS[index].id;
    }

    return null;
  }

  /* Cambios ---------------------------------------------------------------- */

  function set(id, value) {
    if (!DEFAULTS[id]) return { ok: false, reason: 'unknown' };

    const combo = normalizeBinding(value);
    if (!combo) {
      return { ok: false, reason: 'invalid', message: 'Esa combinación no se entiende.' };
    }

    const reserved = reasonFor(combo);
    if (reserved) return { ok: false, reason: 'reserved', message: reserved };

    const other = conflict(combo, id);
    if (other) {
      return {
        ok: false,
        reason: 'conflict',
        withId: other,
        message: 'Esa combinación ya es de «' + LABELS[other] + '».'
      };
    }

    if (combo === DEFAULTS[id]) delete overrides[id];
    else overrides[id] = combo;

    persist();
    utils.bus.emit('shortcuts:change', { id: id, combo: combo });
    return { ok: true, combo: combo };
  }

  function apply(map) {
    const known = Object.keys(DEFAULTS);
    const pending = [];
    let skipped = 0;

    Object.keys(map || {}).forEach(function (id) {
      if (known.indexOf(id) === -1) {
        skipped += 1;
        return;
      }

      const combo = normalizeBinding(map[id]);
      if (!combo || reasonFor(combo)) {
        skipped += 1;
        return;
      }

      pending.push({ id: id, combo: combo });
    });

    /* Se aplican primero los atajos que ya no chocan. Así un intercambio
       (guardar pasa a Ctrl+O y abrir a Ctrl+S) no se rechaza por el orden en
       que vengan las claves del JSON. */
    let applied = 0;
    let progress = true;

    while (pending.length && progress) {
      progress = false;

      for (let index = pending.length - 1; index >= 0; index -= 1) {
        const item = pending[index];
        if (conflict(item.combo, item.id)) continue;

        if (item.combo === DEFAULTS[item.id]) delete overrides[item.id];
        else overrides[item.id] = item.combo;
        pending.splice(index, 1);
        applied += 1;
        progress = true;
      }
    }

    skipped += pending.length;
    persist();
    utils.bus.emit('shortcuts:change', { id: null, combo: '' });
    return { applied: applied, skipped: skipped };
  }

  function reset() {
    overrides = Object.create(null);
    utils.storage.remove(STORAGE_KEY);
    utils.bus.emit('shortcuts:change', { id: null, combo: '' });
  }

  function serialize() {
    const map = {};
    DEFINITIONS.forEach(function (item) {
      map[item.id] = bindingOf(item.id);
    });
    return map;
  }

  function list() {
    return DEFINITIONS.map(function (item) {
      const combo = bindingOf(item.id);
      return {
        id: item.id,
        label: item.label,
        group: item.group,
        combo: combo,
        display: displayOf(combo),
        isDefault: isDefault(item.id)
      };
    });
  }

  function labelOf(id) {
    return LABELS[id] || id;
  }

  Shortcuts.list = list;
  Shortcuts.bindingOf = bindingOf;
  Shortcuts.labelOf = labelOf;
  Shortcuts.actionFor = actionFor;
  Shortcuts.comboFromEvent = comboFromEvent;
  Shortcuts.normalizeBinding = normalizeBinding;
  Shortcuts.displayOf = displayOf;
  Shortcuts.partsOf = partsOf;
  Shortcuts.reasonFor = reasonFor;
  Shortcuts.set = set;
  Shortcuts.apply = apply;
  Shortcuts.reset = reset;
  Shortcuts.serialize = serialize;
})(window);
