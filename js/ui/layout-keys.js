/* ==========================================================================
   MandoLab · teclado de la interfaz
   Ejecuta los atajos de archivo, vista y simulación y el desplazamiento con
   Espacio. Las combinaciones están en atajos.js; las del editor, en editor-keys.js.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  let spaceHeld = false;

  function init() {
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    global.addEventListener('blur', releaseSpace);
  }

  function onKeyDown(event) {
    /* Las repeticiones son cosa del editor (borrar, rotar): la interfaz no
       vuelve a ejecutar guardar o cambiar la vista al mantener la tecla. */
    if (event.repeat) return;

    const action = CADE.Shortcuts ? CADE.Shortcuts.actionFor(event) : null;

    if (action && runShortcut(action, event)) {
      event.preventDefault();
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === ' ' || event.code === 'Space') {
      if (utils.isTypingTarget(event.target) || utils.isInteractive(event.target) || isDialogOpen()) {
        return;
      }
      if (!spaceHeld) {
        spaceHeld = true;
        CADE.Canvas.setPanMode(true);
      }
      event.preventDefault();
    }
  }

  /* Ejecuta las acciones de la interfaz. Devuelve true cuando la combinación
     era suya y hay que frenar al navegador; false deja el evento al editor. */
  function runShortcut(action, event) {
    const blocked = utils.isTypingTarget(event.target) || isDialogOpen();
    const dialog = isDialogOpen();

    switch (action) {
      case 'guardar':
        if (CADE.Archive) CADE.Archive.save();
        return true;

      case 'guardar-como':
        if (CADE.Archive) CADE.Archive.saveAs();
        return true;

      case 'abrir':
        if (CADE.Archive) CADE.Archive.open();
        return true;

      case 'exportar':
        if (CADE.Archive) CADE.Archive.exportDialog();
        return true;

      case 'deshacer':
        if (blocked) return false;
        if (CADE.Editor) CADE.Editor.undo();
        return true;

      case 'rehacer':
        if (blocked) return false;
        if (CADE.Editor) CADE.Editor.redo();
        return true;

      case 'nota':
        if (blocked) return false;
        if (CADE.Editor) CADE.Editor.newNote();
        return true;

      case 'ejecutar':
        /* Aunque haya un diálogo, F5 no debe recargar la página. */
        if (!dialog && CADE.Simulation) CADE.Simulation.toggle();
        return true;

      case 'paso':
        if (!dialog && CADE.Simulation) CADE.Simulation.step();
        return true;

      case 'rejilla':
        if (blocked) return false;
        CADE.Canvas.toggleGrid();
        return true;

      case 'ajustar':
        if (blocked) return false;
        CADE.Canvas.fit();
        return true;

      case 'zoom100':
        if (blocked) return false;
        CADE.Canvas.reset();
        return true;

      case 'acercar':
        if (blocked) return false;
        CADE.Canvas.zoomIn();
        return true;

      case 'alejar':
        if (blocked) return false;
        CADE.Canvas.zoomOut();
        return true;

      case 'tema':
        if (blocked) return false;
        CADE.Layout.toggleTheme();
        return true;

      case 'buscar':
        if (blocked) return false;
        /* Con el catálogo plegado no se puede escribir en su buscador: se
           despliega antes de llevarle el foco. */
        if (CADE.Panels && !CADE.Panels.isOpen('palette')) CADE.Panels.set('palette', true);
        CADE.Palette.focusSearch();
        return true;

      case 'ayuda':
        if (blocked) return false;
        CADE.Layout.openDialog('dlg-shortcuts');
        return true;

      default:
        /* Copiar, pegar, duplicar, seleccionar todo, rotar y borrar son del
           editor: el evento sigue su camino. */
        return false;
    }
  }

  function onKeyUp(event) {
    if (event.key === ' ' || event.code === 'Space') releaseSpace();
  }

  function releaseSpace() {
    if (!spaceHeld) return;
    spaceHeld = false;
    CADE.Canvas.setPanMode(false);
  }

  function isDialogOpen() {
    return Boolean(document.querySelector('dialog[open]'));
  }

  CADE.LayoutKeys = { init: init };
})(window);
