/* ==========================================================================
   MandoLab · paneles laterales plegables (fases 43 y 61)
   La paleta y las propiedades se pliegan por separado: la columna se cierra,
   el lienzo ocupa su sitio y un asa en el borde permite volver a abrirlos.
   El estado vive en el almacenamiento del navegador y theme-boot.js lo aplica
   antes de pintar, así que al recargar no hay destellos. Desde la fase 61
   viaja en el perfil de interfaz y se puede sustituir al importarlo.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const bus = utils.bus;

  const KEY = 'mandolab.paneles';

  const PANELS = {
    palette: {
      attr: 'data-palette',
      openLabel: 'Plegar el catálogo',
      closeLabel: 'Mostrar el catálogo'
    },
    inspector: {
      attr: 'data-inspector',
      openLabel: 'Plegar las propiedades',
      closeLabel: 'Mostrar las propiedades'
    }
  };

  let state = { palette: true, inspector: true };
  let ready = false;

  /* Estado guardado. Un valor raro se interpreta como panel abierto, que es
     lo que se ve si nunca se ha tocado nada. */
  function read() {
    let data = null;

    try {
      data = JSON.parse(utils.storage.get(KEY, '{}'));
    } catch (error) {
      data = null;
    }

    return {
      palette: !data || data.palette !== 'closed',
      inspector: !data || data.inspector !== 'closed'
    };
  }

  function write() {
    utils.storage.set(KEY, JSON.stringify({
      palette: state.palette ? 'open' : 'closed',
      inspector: state.inspector ? 'open' : 'closed'
    }));
  }

  /* Atributo en <html> para el CSS y los dos botones que controlan el panel:
     el de la esquina del panel y el asa que queda cuando está plegado. */
  function apply(name) {
    const config = PANELS[name];
    if (!config) return;

    const open = state[name] !== false;
    document.documentElement.setAttribute(config.attr, open ? 'open' : 'closed');

    utils.qsa('[data-panel-toggle="' + name + '"]').forEach(function (button) {
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', open ? config.openLabel : config.closeLabel);
      button.setAttribute('title', open ? config.openLabel : config.closeLabel);
    });
  }

  function applyAll() {
    Object.keys(PANELS).forEach(apply);
  }

  function emit() {
    bus.emit('panels:change', {
      palette: state.palette,
      inspector: state.inspector
    });
  }

  function set(name, open) {
    if (!PANELS[name]) return false;

    /* Acepta también el nombre del estado ('closed') por comodidad. */
    const next = open !== false && open !== 'closed';
    const changed = state[name] !== next;

    state[name] = next;
    apply(name);

    if (changed) {
      write();
      emit();
    }

    return changed;
  }

  function toggle(name) {
    if (!PANELS[name]) return false;
    return set(name, !state[name]);
  }

  function isOpen(name) {
    return PANELS[name] ? state[name] !== false : false;
  }

  /* Saneo para el perfil de interfaz (fase 61): solo se aceptan los estados
     'open' y 'closed' de los paneles conocidos. Devuelve una copia limpia. */
  function sanitize(raw) {
    const clean = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clean;

    Object.keys(PANELS).forEach(function (name) {
      const value = raw[name];
      if (value === 'open' || value === 'closed') clean[name] = value;
    });

    return clean;
  }

  function serialize() {
    return {
      palette: isOpen('palette') ? 'open' : 'closed',
      inspector: isOpen('inspector') ? 'open' : 'closed'
    };
  }

  /* Sustituye el estado de los paneles indicados sin avisar dos veces: aplica
     cada atributo, guarda una sola vez y emite un único panels:change. */
  function replace(raw) {
    const clean = sanitize(raw);
    const names = Object.keys(clean);
    if (!names.length) return clean;

    names.forEach(function (name) {
      state[name] = clean[name] !== 'closed';
      apply(name);
    });
    write();
    emit();

    return clean;
  }

  /* Al plegar, el foco pasa al asa; al desplegar, a la esquina del panel. Así
     el teclado no se queda en un botón que acaba de desaparecer. */
  function moveFocus(name) {
    const open = state[name];
    const target = document.querySelector(
      '[data-panel-toggle="' + name + '"]' + (open ? '.panel-toggle' : '.panel-rail')
    );

    if (target && typeof target.focus === 'function') target.focus();
  }

  function onClick(event) {
    const button = event.target && event.target.closest
      ? event.target.closest('[data-panel-toggle]')
      : null;

    if (!button) return;

    const name = button.getAttribute('data-panel-toggle');
    if (!PANELS[name]) return;

    toggle(name);
    moveFocus(name);
  }

  function init() {
    if (ready) return;

    state = read();
    applyAll();
    document.addEventListener('click', onClick);

    ready = true;
  }

  CADE.Panels = {
    init: init,
    set: set,
    toggle: toggle,
    isOpen: isOpen,
    sanitize: sanitize,
    serialize: serialize,
    replace: replace,
    state: function () {
      return { palette: state.palette, inspector: state.inspector };
    }
  };
})(window);
