/* ==========================================================================
   MandoLab · soltar un archivo sobre la aplicación (fase 34)
   Arrastrar un .cad, un .dxf o un .json desde el escritorio y soltarlo abre
   el mismo lector y el mismo informe que el botón de importar. Mientras se
   arrastra, un aviso flota sobre el lienzo; al soltar desaparece.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  let ready = false;
  /* `depth` cuenta las entradas y salidas de los hijos: sin él, pasar por
     encima de un botón apagaría el aviso a mitad del arrastre. */
  let depth = 0;
  let hint = null;

  function byId(id) {
    return document.getElementById(id);
  }

  function toast(message, kind, duration) {
    if (CADE.Layout) CADE.Layout.toast(message, kind || 'info', duration);
  }

  /* Un archivo cada vez: cargar dos esquemas a la vez no tiene sentido. Si
     llegan varios se abre el primero y se dice cuál. */
  function first(files) {
    const list = Array.prototype.slice.call(files || []);

    if (!list.length) {
      return { file: null, error: 'No se ha soltado ningún archivo.' };
    }

    if (list.length > 1) {
      return {
        file: list[0],
        error: 'Suelta un archivo cada vez: se abrirá ' + list[0].name + '.'
      };
    }

    return { file: list[0], error: '' };
  }

  function hasFiles(event) {
    const types = event.dataTransfer && event.dataTransfer.types;
    if (!types) return false;
    return Array.prototype.indexOf.call(types, 'Files') !== -1;
  }

  function dialogOpen() {
    return Boolean(document.querySelector('dialog[open]'));
  }

  /* El aviso se crea la primera vez: así la página no lleva marcado que
     solo sirve mientras se arrastra. */
  function overlay() {
    if (hint && document.body.contains(hint)) return hint;

    hint = byId('drop-hint');
    if (hint) return hint;

    hint = document.createElement('div');
    hint.className = 'drop-hint';
    hint.id = 'drop-hint';
    hint.hidden = true;
    hint.setAttribute('role', 'status');

    const title = document.createElement('strong');
    title.textContent = 'Suelta el archivo para abrirlo';

    const detail = document.createElement('span');
    detail.textContent = 'Un .cad de CADe SIMU, un .dxf ASCII o un .json de MandoLab';

    hint.appendChild(title);
    hint.appendChild(detail);
    document.body.appendChild(hint);
    return hint;
  }

  function showHint() {
    const box = overlay();
    if (box) box.hidden = false;
  }

  function hideHint() {
    depth = 0;
    if (hint) hint.hidden = true;
  }

  /* Arrastre ---------------------------------------------------------------- */

  function onDragEnter(event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    depth += 1;
    if (!dialogOpen()) showHint();
  }

  function onDragOver(event) {
    if (!hasFiles(event)) return;
    /* Sin esto el navegador navega al archivo y se pierde el esquema que
       hubiera en el lienzo, incluso al soltarlo fuera del lienzo. */
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  }

  function onDragLeave(event) {
    if (!hasFiles(event)) return;
    depth = Math.max(0, depth - 1);
    if (!depth) hideHint();
  }

  function onDrop(event) {
    if (!hasFiles(event)) return;

    event.preventDefault();
    hideHint();

    if (dialogOpen()) {
      toast('Cierra el diálogo antes de soltar un archivo.', 'info');
      return;
    }

    const picked = first(event.dataTransfer && event.dataTransfer.files);
    if (!picked.file) {
      toast(picked.error, 'error');
      return;
    }
    if (picked.error) toast(picked.error, 'info', 6000);

    readFile(picked.file);
  }

  /* Lectura y carga --------------------------------------------------------- */

  function readFile(file) {
    if (!CADE.Import || typeof CADE.Import.fromFile !== 'function') {
      toast('El lector de archivos no está disponible.', 'error');
      return;
    }

    CADE.Import.fromFile(file).then(function (result) {
      askAndLoad(result, file.name);
    }, function (error) {
      toast(error && error.message ? error.message : 'No se pudo leer el archivo.',
        'error', 8000);
    });
  }

  function askAndLoad(result, name) {
    const apply = function () {
      try {
        CADE.io.loadImported(result, name);
      } catch (error) {
        toast(error.message || 'No se pudo abrir el archivo.', 'error');
      }
    };

    const dirty = CADE.io && typeof CADE.io.state === 'function' && CADE.io.state().dirty;
    if (dirty && CADE.Archive && typeof CADE.Archive.confirm === 'function') {
      CADE.Archive.confirm('Abrir el archivo soltado',
        'Se descartarán los cambios sin guardar de este esquema. ¿Continuar?', apply);
      return;
    }

    apply();
  }

  function init() {
    if (ready) return;

    document.addEventListener('dragenter', onDragEnter);
    document.addEventListener('dragover', onDragOver);
    document.addEventListener('dragleave', onDragLeave);
    document.addEventListener('drop', onDrop);

    /* Salir de la ventana o soltar fuera deja el contador a cero. */
    global.addEventListener('dragend', hideHint);
    global.addEventListener('blur', hideHint);

    ready = true;
  }

  CADE.Drop = {
    init: init,
    first: first,
    accept: '.cad,.dxf,.json'
  };
})(window);
