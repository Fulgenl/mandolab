/* ==========================================================================
   MandoLab · ajustes de aspecto (fase 9)
   Color de acento, tipografía y colores de conductor. Se guardan en el
   almacenamiento local y se aplican como atributos en <html>, así que el CSS
   hace el resto sin repintar el lienzo.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const bus = utils.bus;

  const ACCENTS = ['teal', 'verde', 'azul', 'morado', 'naranja'];
  const FONTS = ['sistema', 'humanista', 'neutra', 'redonda'];
  const KEYS = {
    accent: 'mandolab.acento',
    font: 'mandolab.fuente',
    wires: 'mandolab.cables',
    numbers: 'mandolab.numeros',
    refs: 'mandolab.contactos'
  };

  let ready = false;

  function root() {
    return document.documentElement;
  }

  function accent() {
    const value = root().getAttribute('data-accent');
    return ACCENTS.indexOf(value) === -1 ? 'teal' : value;
  }

  function font() {
    const value = root().getAttribute('data-font');
    return FONTS.indexOf(value) === -1 ? 'sistema' : value;
  }

  /* true = cables por conductor; false = rojo de siempre al energizar. */
  function wireColors() {
    return root().getAttribute('data-wire-colors') !== 'mono';
  }

  /* true = cada cable lleva su número (fase 46); false = sin números. */
  function wireNumbers() {
    return root().getAttribute('data-wire-numbers') !== 'off';
  }

  /* true = junto a cada bobina se listan sus contactos (fase 69). */
  function crossRefs() {
    return root().getAttribute('data-cross-refs') !== 'off';
  }

  function sync() {
    utils.qsa('[data-setting-accent]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.dataset.settingAccent === accent()));
    });

    utils.qsa('[data-setting-font]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.dataset.settingFont === font()));
    });

    const check = document.getElementById('opt-wire-colors');
    if (check) check.checked = wireColors();

    const numbering = document.getElementById('opt-wire-numbers');
    if (numbering) numbering.checked = wireNumbers();

    const refs = document.getElementById('opt-cross-refs');
    if (refs) refs.checked = crossRefs();
  }

  function announce() {
    bus.emit('settings:change', {
      accent: accent(),
      font: font(),
      wireColors: wireColors(),
      wireNumbers: wireNumbers(),
      crossRefs: crossRefs()
    });
  }

  function setAccent(name, persist) {
    if (ACCENTS.indexOf(name) === -1) return;
    root().setAttribute('data-accent', name);
    if (persist !== false) utils.storage.set(KEYS.accent, name);
    sync();
    announce();
  }

  function setFont(name, persist) {
    if (FONTS.indexOf(name) === -1) return;
    root().setAttribute('data-font', name);
    if (persist !== false) utils.storage.set(KEYS.font, name);
    sync();
    announce();
  }

  function setWireColors(on, persist) {
    root().setAttribute('data-wire-colors', on ? 'color' : 'mono');
    if (persist !== false) utils.storage.set(KEYS.wires, on ? 'color' : 'mono');
    sync();
    announce();
  }

  function setWireNumbers(on, persist) {
    root().setAttribute('data-wire-numbers', on ? 'on' : 'off');
    if (persist !== false) utils.storage.set(KEYS.numbers, on ? 'on' : 'off');
    sync();
    announce();
  }

  function setCrossRefs(on, persist) {
    root().setAttribute('data-cross-refs', on ? 'on' : 'off');
    if (persist !== false) utils.storage.set(KEYS.refs, on ? 'on' : 'off');
    sync();
    announce();
    /* Los números de cable aprovechan el hueco que dejan las referencias. */
    if (CADE.Editor && CADE.Editor.render) CADE.Editor.render();
  }

  function init() {
    if (ready) return;
    ready = true;

    utils.qsa('[data-setting-accent]').forEach(function (button) {
      button.addEventListener('click', function () {
        setAccent(button.dataset.settingAccent);
      });
    });

    utils.qsa('[data-setting-font]').forEach(function (button) {
      button.addEventListener('click', function () {
        setFont(button.dataset.settingFont);
      });
    });

    const check = document.getElementById('opt-wire-colors');
    if (check) {
      check.addEventListener('change', function () {
        setWireColors(check.checked);
      });
    }

    const numbering = document.getElementById('opt-wire-numbers');
    if (numbering) {
      numbering.addEventListener('change', function () {
        setWireNumbers(numbering.checked);
      });
    }

    const refs = document.getElementById('opt-cross-refs');
    if (refs) {
      refs.addEventListener('change', function () {
        setCrossRefs(refs.checked);
      });
    }

    sync();
  }

  CADE.Settings = {
    init: init,
    accent: accent,
    font: font,
    wireColors: wireColors,
    wireNumbers: wireNumbers,
    crossRefs: crossRefs,
    setCrossRefs: setCrossRefs,
    setAccent: setAccent,
    setFont: setFont,
    setWireColors: setWireColors,
    setWireNumbers: setWireNumbers,
    sync: sync,
    accents: ACCENTS.slice(),
    fonts: FONTS.slice()
  };
})(window);
