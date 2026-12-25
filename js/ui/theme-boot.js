/* ==========================================================================
   MandoLab · preferencias iniciales
   Se carga en el <head> para aplicar tema, acento, tipografía, color de
   cables y paneles plegados antes de pintar, y evitar destellos al abrir.
   No depende de la UI.
   ========================================================================== */

(function (global) {
  'use strict';

  const ACCENTS = ['teal', 'verde', 'azul', 'morado', 'naranja'];
  const FONTS = ['sistema', 'humanista', 'neutra', 'redonda'];

  function read(key, allowed, fallback) {
    let value = '';
    try {
      value = global.localStorage.getItem(key) || '';
    } catch (error) {
      value = '';
    }
    return allowed.indexOf(value) === -1 ? fallback : value;
  }

  const root = document.documentElement;

  let theme = '';
  try {
    theme = global.localStorage.getItem('mandolab.tema') || '';
  } catch (error) {
    theme = '';
  }

  if (theme !== 'dark' && theme !== 'light') {
    theme = global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }

  root.setAttribute('data-theme', theme);
  root.setAttribute('data-accent', read('mandolab.acento', ACCENTS, 'teal'));
  root.setAttribute('data-font', read('mandolab.fuente', FONTS, 'sistema'));

  const wires = read('mandolab.cables', ['color', 'mono'], 'color');
  root.setAttribute('data-wire-colors', wires);
  root.setAttribute('data-wire-numbers', read('mandolab.numeros', ['on', 'off'], 'on'));
  root.setAttribute('data-cross-refs', read('mandolab.contactos', ['on', 'off'], 'on'));

  /* Paneles laterales (fase 43). Se guardan juntos como JSON; si la copia no
     se puede leer, los dos quedan abiertos como al empezar. */
  let panels = {};
  try {
    panels = JSON.parse(global.localStorage.getItem('mandolab.paneles') || '{}') || {};
  } catch (error) {
    panels = {};
  }

  root.setAttribute('data-palette', panels.palette === 'closed' ? 'closed' : 'open');
  root.setAttribute('data-inspector', panels.inspector === 'closed' ? 'closed' : 'open');

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#101b21' : '#ffffff');
})(window);
