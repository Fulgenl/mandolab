/* ==========================================================================
   MandoLab · archivo (fase 7)
   Interfaz de guardar, abrir, nuevo, renombrar y exportar. Los diálogos y los
   avisos viven aquí; el trabajo con archivos, en js/io/.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const bus = utils.bus;

  const DEFAULT_NAME = 'Sin título';
  const FILE_ACTIONS = ['new', 'open', 'save', 'save-as', 'export', 'rename'];

  let ready = false;
  let pendingSave = null;
  let pendingAction = null;

  function byId(id) {
    return document.getElementById(id);
  }

  function toast(message, type, duration) {
    if (CADE.Layout) CADE.Layout.toast(message, type, duration);
  }

  /* Nombre y estado en la barra y en la tarjeta del proyecto. */
  function syncProject(info) {
    const name = (info && info.name) || DEFAULT_NAME;
    const dirty = Boolean(info && info.dirty);
    const saved = Boolean(info && info.saved);
    const chip = byId('project-chip');
    const tag = dirty || !saved ? 'sin guardar' : 'guardado';

    [byId('project-name'), byId('project-card-name')].forEach(function (element) {
      if (element) element.textContent = name;
    });

    [byId('project-tag'), byId('project-card-tag')].forEach(function (element) {
      if (element) element.textContent = tag;
    });

    /* Con archivo detrás, guardar escribe encima: conviene decir en cuál. */
    const file = byId('project-card-file');
    const path = (info && info.file) || '';
    if (file) {
      file.textContent = path ? 'Se guarda en ' + path : '';
      file.hidden = !path;
    }

    if (chip) chip.classList.toggle('is-dirty', dirty);
    document.title = name + ' · MandoLab';
  }

  /* Diálogos --------------------------------------------------------------- */

  function openDialog(id) {
    const dialog = byId(id);
    if (!dialog) return null;

    utils.qsa('dialog[open]').forEach(function (other) {
      if (other !== dialog) other.close();
    });

    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }

    return dialog;
  }

  function closeDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  function openName(current) {
    const dialog = openDialog('dlg-project');
    const input = byId('project-name-input');

    if (input) {
      input.value = current === DEFAULT_NAME ? '' : current;
      global.setTimeout(function () {
        input.focus();
        input.select();
      }, 30);
    }

    return dialog;
  }

  function ask(title, message, action) {
    const dialog = byId('dlg-confirm');
    if (!dialog) {
      action();
      return;
    }

    const titleEl = byId('confirm-title');
    const textEl = byId('confirm-text');

    if (titleEl) titleEl.textContent = title;
    if (textEl) textEl.textContent = message;

    pendingAction = action;
    openDialog('dlg-confirm');
  }

  /* Acciones --------------------------------------------------------------- */

  /* Aviso común: distingue el archivo elegido a mano de la descarga clásica,
     para que siempre quede claro dónde ha quedado el archivo. Si el navegador
     dejó el archivo vacío o no pudo escribir, se dice y se avisa de la copia. */
  function savedToast(label, result) {
    if (!result || result.cancelled) return;

    if (result.error) {
      const motive = (CADE.io.files && CADE.io.files.errorLabel)
        ? CADE.io.files.errorLabel(result.error)
        : 'error';

      toast('No se pudo escribir en la carpeta elegida (' + motive + '). ' +
        'Copia descargada: ' + result.name, 'error', 10000);
      return;
    }

    const message = result.method === 'picker'
      ? label + ' guardado: ' + result.name
      : label + ' descargado en la carpeta de descargas: ' + result.name;

    toast(message, 'success');
  }

  async function saveNow(options) {
    let result;

    try {
      result = await CADE.io.save(options);
    } catch (error) {
      toast('No se pudo guardar: ' + error.message, 'error');
      return;
    }

    if (result && result.conflict) {
      ask('El archivo ha cambiado',
        '«' + result.name + '» se modificó fuera de esta ventana desde la última vez. ' +
          'Si continúas, se sustituye por este esquema. Para conservar los dos, cancela y usa «Guardar como».',
        function () { saveNow({ force: true }); });
      return;
    }

    savedToast('Proyecto', result);
  }

  function save(options) {
    const info = CADE.io.state();
    const opts = options || {};

    if (!info.name || info.name === DEFAULT_NAME) {
      pendingSave = opts;
      openName(info.name);
      return;
    }

    saveNow(opts);
  }

  function saveAs() {
    save({ as: true });
  }

  function rename() {
    pendingSave = null;
    openName(CADE.io.state().name);
  }

  function open() {
    if (CADE.io.state().dirty) {
      ask('Abrir otro proyecto',
        'Se descartarán los cambios sin guardar de este esquema. ¿Continuar?',
        function () { CADE.io.open(); });
      return;
    }

    CADE.io.open();
  }

  function create() {
    if (CADE.io.state().dirty) {
      ask('Empezar de cero',
        'Se descartarán los cambios sin guardar de este esquema. ¿Continuar?',
        function () {
          CADE.io.create();
          toast('Esquema nuevo', 'info');
        });
      return;
    }

    CADE.io.create();
    toast('Esquema nuevo', 'info');
  }

  function openExport() {
    const dialog = openDialog('dlg-export');
    const form = byId('form-export');
    if (form) syncExportFields(form);
    return dialog;
  }

  /* La hoja de la lista solo tiene sentido en PDF y la resolución solo en PNG:
     los otros dos formatos son vectoriales. */
  function syncExportFields(form) {
    const checked = form.querySelector('input[name="export-format"]:checked');
    const format = checked ? checked.value : 'svg';

    const listing = form.querySelector('[name="export-listing"]');
    if (listing) {
      const enabled = format === 'pdf';
      listing.disabled = !enabled;
      const label = listing.closest('.check-field');
      if (label) label.classList.toggle('is-disabled', !enabled);
    }

    const scale = form.querySelector('[name="export-scale"]');
    if (scale) {
      const enabled = format === 'png';
      scale.disabled = !enabled;
      const field = scale.closest('.field');
      if (field) field.classList.toggle('is-disabled', !enabled);
    }
  }

  async function runExport(form) {
    const format = (form.querySelector('input[name="export-format"]:checked') || {}).value || 'svg';
    const frame = Boolean((form.querySelector('[name="export-frame"]') || {}).checked);
    const color = Boolean((form.querySelector('[name="export-color"]') || {}).checked);
    const listing = Boolean((form.querySelector('[name="export-listing"]') || {}).checked);
    const scale = Number((form.querySelector('[name="export-scale"]') || {}).value) || 2;

    try {
      let result;
      let label = 'SVG';

      if (format === 'png') {
        label = 'PNG';
        result = await CADE.io.exportPng({ frame: frame, scale: scale, color: color });
      } else if (format === 'pdf') {
        label = 'PDF';
        result = await CADE.io.exportPdf({
          frame: frame, scale: scale, color: color, listing: listing
        });
      } else {
        result = await CADE.io.exportSvg({ frame: frame, color: color });
      }

      savedToast(label, result);
    } catch (error) {
      toast('No se pudo exportar: ' + error.message, 'error');
    }
  }

  /* Eventos ---------------------------------------------------------------- */

  function onDocumentClick(event) {
    const button = event.target.closest('[data-action]');
    if (!button) return;

    const action = button.dataset.action;
    if (FILE_ACTIONS.indexOf(action) === -1) return;

    event.preventDefault();

    switch (action) {
      case 'new': create(); break;
      case 'open': open(); break;
      case 'save': save(); break;
      case 'save-as': saveAs(); break;
      case 'export': openExport(); break;
      case 'rename': rename(); break;
      default: break;
    }
  }

  function onCloseClick(event) {
    const button = event.target.closest('[data-close]');
    if (!button) return;
    closeDialog(button.closest('dialog'));
  }

  function initDialogs() {
    const nameForm = byId('form-project');
    if (nameForm) {
      nameForm.addEventListener('submit', function (event) {
        event.preventDefault();

        const input = byId('project-name-input');
        const value = input ? input.value.trim() : '';

        if (!value) {
          if (input) input.focus();
          return;
        }

        const shouldSave = pendingSave;
        pendingSave = null;

        CADE.io.rename(value);
        closeDialog(byId('dlg-project'));
        toast('Proyecto: ' + value, 'info');

        if (shouldSave) saveNow(shouldSave);
      });
    }

    const exportForm = byId('form-export');
    if (exportForm) {
      exportForm.addEventListener('change', function () {
        syncExportFields(exportForm);
      });
      syncExportFields(exportForm);
      exportForm.addEventListener('submit', function (event) {
        event.preventDefault();
        closeDialog(byId('dlg-export'));
        runExport(exportForm);
      });
    }

    const confirmForm = byId('form-confirm');
    if (confirmForm) {
      confirmForm.addEventListener('submit', function (event) {
        event.preventDefault();
        const action = pendingAction;

        pendingAction = null;
        closeDialog(byId('dlg-confirm'));
        if (action) action();
      });
    }

    /* Cerrar sin aceptar no debe dejar acciones pendientes en cola. */
    const nameDialog = byId('dlg-project');
    if (nameDialog) {
      nameDialog.addEventListener('close', function () {
        pendingSave = null;
      });
    }

    const confirmDialog = byId('dlg-confirm');
    if (confirmDialog) {
      confirmDialog.addEventListener('close', function () {
        pendingAction = null;
      });
    }
  }

  function init() {
    if (ready) return;

    CADE.io.init();
    initDialogs();

    document.addEventListener('click', onDocumentClick);
    document.addEventListener('click', onCloseClick);

    bus.on('project:state', syncProject);
    bus.on('project:opened', function (detail) {
      toast('Abierto: ' + detail.name, 'success');
      if (detail.lost) {
        toast(detail.lost + ' pieza(s) del archivo no se reconocen y se han dejado fuera.', 'warning', 8000);
      }
    });
    bus.on('project:error', function (detail) {
      toast(detail.message || 'No se pudo abrir el archivo.', 'error');
    });

    ready = true;
    syncProject(CADE.io.state());

    /* El aviso del borrador vive en su propio módulo. */
    if (CADE.DraftUI && typeof CADE.DraftUI.init === 'function') CADE.DraftUI.init();
  }

  CADE.Archive = {
    init: init,
    save: save,
    saveAs: saveAs,
    open: open,
    create: create,
    rename: rename,
    confirm: ask,
    exportDialog: openExport,
    openDialog: openDialog,
    closeDialog: closeDialog
  };
})(window);
