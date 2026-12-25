/* ==========================================================================
   MandoLab · capa de interfaz
   Tema, acciones de la barra, diálogos, atajos, avisos y estado.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const UI = CADE.UI = CADE.UI || {};

  const THEME_KEY = 'mandolab.tema';
  const HINT_KEY = 'mandolab.pista.fase4';

  let ready = false;

  function init() {
    if (ready) return;

    initTheme();
    initDialogs();
    initActions();
    CADE.LayoutKeys.init();
    initStatus();
    syncVersion();
    firstRunHint();

    ready = true;
  }

  /* Tema ------------------------------------------------------------------ */
  function initTheme() {
    const saved = utils.storage.get(THEME_KEY, '');
    const systemDark = global.matchMedia &&
      global.matchMedia('(prefers-color-scheme: dark)').matches;

    applyTheme(saved === 'dark' || saved === 'light' ? saved : (systemDark ? 'dark' : 'light'), false);
  }

  function applyTheme(theme, persist) {
    document.documentElement.setAttribute('data-theme', theme);

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#101b21' : '#ffffff');

    const button = document.getElementById('btn-theme');
    if (button) {
      button.setAttribute('aria-pressed', String(theme === 'dark'));
      button.setAttribute('aria-label', theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
    }

    if (persist) utils.storage.set(THEME_KEY, theme);
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark', true);
  }

  function theme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  /* Lo usa el perfil de interfaz al importar un JSON. */
  function setTheme(name) {
    if (name !== 'light' && name !== 'dark') return false;
    applyTheme(name, true);
    return true;
  }

  /* Acciones -------------------------------------------------------------- */
  function initActions() {
    // Funciones que todavía no existen: se explican en lugar de quedar muertas.
    utils.qsa('[data-phase]').forEach(function (button) {
      button.addEventListener('click', function () {
        const phase = button.dataset.phase;
        const label = button.dataset.label || 'Esta función';
        toast(label + ' llegará en la fase ' + phase + '.', 'info');
      });
    });

    utils.qsa('[data-dialog]').forEach(function (button) {
      button.addEventListener('click', function () {
        openDialog(button.dataset.dialog);
      });
    });

    utils.qsa('[data-action]').forEach(function (button) {
      button.addEventListener('click', function () {
        switch (button.dataset.action) {
          case 'grid':
            CADE.Canvas.toggleGrid();
            break;
          case 'fit':
            CADE.Canvas.fit();
            break;
          case 'zoom-in':
            CADE.Canvas.zoomIn();
            break;
          case 'zoom-out':
            CADE.Canvas.zoomOut();
            break;
          case 'zoom-reset':
            CADE.Canvas.reset();
            break;
          case 'theme':
            toggleTheme();
            break;
          case 'undo':
            if (CADE.Editor) CADE.Editor.undo();
            break;
          case 'redo':
            if (CADE.Editor) CADE.Editor.redo();
            break;
          case 'note':
            if (CADE.Editor) CADE.Editor.newNote();
            break;
          case 'sim-play':
            if (CADE.Simulation) CADE.Simulation.play();
            break;
          case 'sim-pause':
            if (CADE.Simulation) CADE.Simulation.pause();
            break;
          case 'sim-step':
            if (CADE.Simulation) CADE.Simulation.step();
            break;
          case 'sim-stop':
            if (CADE.Simulation) CADE.Simulation.stop();
            break;
          case 'dismiss-welcome':
            dismissWelcome();
            break;
          case 'about':
            openDialog('dlg-about');
            break;
          default:
            break;
        }
      });
    });
  }

  function dismissWelcome() {
    const welcome = document.getElementById('welcome');
    if (!welcome || welcome.hidden || welcome.classList.contains('is-hidden')) return;

    welcome.classList.add('is-hidden');
    global.setTimeout(function () {
      welcome.hidden = true;
    }, 230);
  }

  /* Diálogos -------------------------------------------------------------- */
  function initDialogs() {
    utils.qsa('dialog').forEach(function (dialog) {
      dialog.addEventListener('pointerdown', function (event) {
        dialog._backdropDown = event.target === dialog;
      });

      dialog.addEventListener('click', function (event) {
        if (event.target === dialog && dialog._backdropDown) dialog.close();
      });
    });
  }

  function openDialog(id) {
    const dialog = document.getElementById(id);
    if (!dialog) return;

    utils.qsa('dialog[open]').forEach(function (other) {
      if (other !== dialog) other.close();
    });

    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  /* Estado y coordenadas -------------------------------------------------- */
  function initStatus() {
    const view = CADE.Canvas.getView();

    syncZoom(view);
    syncGrid(view.grid);

    utils.bus.on('view:change', syncZoom);
    utils.bus.on('grid:change', syncGrid);

    /* La guía de inicio taparía el esquema recién abierto o importado. */
    utils.bus.on('project:opened', dismissWelcome);
    utils.bus.on('project:imported', dismissWelcome);

    utils.bus.on('pointer:move', function (point) {
      const coords = document.getElementById('coords');
      if (!coords) return;
      coords.textContent = 'x ' + Math.round(point.x) + ' · y ' + Math.round(point.y);
    });

    utils.bus.on('pointer:leave', function () {
      const coords = document.getElementById('coords');
      if (coords) coords.textContent = 'x — · y —';
    });

    utils.bus.on('editor:status', function (detail) {
      const status = document.getElementById('status-text');
      if (status) status.textContent = detail.text;
    });

    const coords = document.getElementById('coords');
    if (coords) coords.textContent = 'x — · y —';
  }

  function syncZoom(view) {
    const label = document.getElementById('zoom-label');
    if (!label) return;

    const percent = Math.round(view.zoom * 100);
    label.textContent = percent + ' %';
    label.setAttribute('aria-label', 'Zoom ' + percent + ' por ciento. Pulsa para restablecer');
  }

  function syncGrid(enabled) {
    const button = document.getElementById('btn-grid');
    if (button) {
      button.classList.toggle('is-on', Boolean(enabled));
      button.setAttribute('aria-pressed', String(Boolean(enabled)));
    }

    const label = document.getElementById('status-grid');
    if (label) label.textContent = enabled ? 'rejilla 20 px' : 'rejilla oculta';
  }

  function syncVersion() {
    const app = CADE.App || { version: '' };
    const short = 'v' + app.version;
    const long = 'Versión ' + app.version;

    const status = document.getElementById('status-version');
    if (status) status.textContent = short;

    const about = document.getElementById('about-version');
    if (about) about.textContent = long;
  }

  /* Avisos ---------------------------------------------------------------- */
  function toast(message, type, duration) {
    const container = document.getElementById('toasts');
    if (!container) return;

    const kind = type || 'info';

    while (container.children.length >= 4) {
      container.removeChild(container.firstElementChild);
    }

    const element = document.createElement('div');
    element.className = 'toast toast--' + kind;

    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('class', 'icon toast-icon');
    icon.setAttribute('aria-hidden', 'true');

    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', iconFor(kind));
    icon.appendChild(use);

    const text = document.createElement('div');
    text.className = 'toast-text';
    text.textContent = message;

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'toast-close';
    close.setAttribute('aria-label', 'Cerrar aviso');
    close.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-close"></use></svg>';

    element.appendChild(icon);
    element.appendChild(text);
    element.appendChild(close);

    let timer = 0;

    function remove() {
      if (!element.isConnected) return;
      global.clearTimeout(timer);
      element.classList.add('is-out');
      global.setTimeout(function () {
        element.remove();
      }, 190);
    }

    close.addEventListener('click', remove);

    if (duration !== 0) {
      timer = global.setTimeout(remove, duration || 3800);
    }

    element.addEventListener('mouseenter', function () {
      global.clearTimeout(timer);
    });

    element.addEventListener('mouseleave', function () {
      if (duration === 0) return;
      timer = global.setTimeout(remove, 1800);
    });

    container.appendChild(element);
  }

  function iconFor(kind) {
    if (kind === 'success') return '#i-check';
    if (kind === 'error' || kind === 'warning') return '#i-warning';
    return '#i-info';
  }

  function firstRunHint() {
    if (utils.storage.get(HINT_KEY, '0') === '1') return;
    utils.storage.set(HINT_KEY, '1');

    global.setTimeout(function () {
      toast('Empieza por la paleta: elige un componente y haz clic en el lienzo.', 'info', 5200);
    }, 900);
  }

  UI.toast = toast;
  UI.openDialog = openDialog;

  CADE.Layout = {
    init: init,
    openDialog: openDialog,
    toast: toast,
    dismissWelcome: dismissWelcome,
    theme: theme,
    setTheme: setTheme,
    toggleTheme: toggleTheme
  };
})(window);
