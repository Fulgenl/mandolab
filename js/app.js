/* ==========================================================================
   MandoLab · arranque
   Orden de inicialización: lienzo, paleta e interfaz. Cualquier fallo se
   muestra en pantalla y en la consola, sin dejar una página a medio pintar.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  CADE.App = {
    version: '1.3.0',
    ready: false
  };

  function boot() {
    guardErrors();

    try {
      CADE.Canvas.init();
      CADE.Palette.init();
      CADE.Layout.init();
      if (CADE.Panels) CADE.Panels.init();
      CADE.Settings.init();
      if (CADE.ShortcutsUI) CADE.ShortcutsUI.init();
      if (CADE.Profile) CADE.Profile.init();
      CADE.Editor.init();
      CADE.Simulation.init();
      CADE.SimPanel.init();
      CADE.Inspector.init();
      CADE.Archive.init();
      if (CADE.SheetUI) CADE.SheetUI.init();
      if (CADE.ExamplesUI) CADE.ExamplesUI.init();
      if (CADE.PracticeUI) CADE.PracticeUI.init();
      if (CADE.PartsList) CADE.PartsList.init();
      CADE.ReviewUI.init();
      CADE.NoteInline.init();
      CADE.PagesUI.init();
      if (CADE.ImportUI) CADE.ImportUI.init();
      if (CADE.Drop) CADE.Drop.init();
      if (CADE.DragParts) CADE.DragParts.init();

      CADE.App.ready = true;
      document.documentElement.classList.add('app-ready');
    } catch (error) {
      console.error('[MandoLab] No se pudo iniciar la interfaz:', error);
      showFatalError();
    }
  }

  /* Un fallo suelto no debe dejar la sensación de que se ha perdido el trabajo:
     se avisa una vez cada pocos segundos y el detalle queda en la consola. */
  function guardErrors() {
    let last = 0;

    function warn() {
      const now = Date.now();
      if (now - last < 6000) return;
      last = now;

      if (CADE.UI && CADE.UI.toast) {
        CADE.UI.toast(
          'Algo ha fallado, pero el esquema sigue en el lienzo. Si se repite, guarda y recarga la página.',
          'error',
          8000
        );
      }
    }

    global.addEventListener('error', warn);
    global.addEventListener('unhandledrejection', warn);
  }

  function showFatalError() {
    const container = document.getElementById('toasts');
    if (!container) return;

    const element = document.createElement('div');
    element.className = 'toast toast--error';
    element.textContent = 'No se pudo iniciar la interfaz. Abre la consola del navegador para ver el detalle.';
    container.appendChild(element);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
