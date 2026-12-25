/* ==========================================================================
   MandoLab · diálogo de importación (fase 23)
   Elige un .cad de CADe SIMU o un .dxf, enseña qué se ha reconocido y qué se
   ha quedado fuera, y carga el resultado en el lienzo. También escucha la
   apertura de un archivo desde la barra: si era de otro formato, muestra el
   informe después de cargarlo.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  let ready = false;
  let pending = null;
  let loadedMode = false;
  let applying = false;

  function byId(id) {
    return document.getElementById(id);
  }

  /* Informe: importar-informe.js. */
  function renderReport(report) {
    CADE.ImportReport.render(byId('import-report'), report);
  }

  function toast(message, kind, duration) {
    if (CADE.Layout) CADE.Layout.toast(message, kind || 'info', duration);
  }

  function openDialog() {
    if (CADE.Archive && typeof CADE.Archive.openDialog === 'function') {
      return CADE.Archive.openDialog('dlg-import');
    }

    const dialog = byId('dlg-import');
    if (dialog && typeof dialog.showModal === 'function') dialog.showModal();
    return dialog;
  }

  /* Estado ---------------------------------------------------------------- */

  function reset() {
    pending = null;
    loadedMode = false;

    renderReport(null);

    const name = byId('import-file-name');
    if (name) name.textContent = 'Ningún archivo elegido';

    const load = byId('import-load');
    if (load) {
      load.disabled = true;
      load.hidden = false;
    }

    const choose = byId('import-choose');
    if (choose) choose.hidden = false;

    const note = byId('import-loaded-note');
    if (note) note.hidden = true;
  }

  function showLoadedNote(show) {
    const note = byId('import-loaded-note');
    if (note) note.hidden = !show;

    const load = byId('import-load');
    if (load) load.hidden = show;

    const choose = byId('import-choose');
    if (choose) choose.hidden = show;
  }

  function applyResult(result, fileName) {
    pending = result;
    const name = byId('import-file-name');
    if (name) name.textContent = fileName || 'Archivo elegido';

    renderReport(result.report);

    const load = byId('import-load');
    if (load) load.disabled = false;
  }

  function chooseFile() {
    const input = byId('import-file');
    if (input) input.click();
  }

  function onFileChange(event) {
    const input = event.target;
    const file = input.files && input.files[0];
    input.value = '';

    if (!file) return;

    if (!CADE.Import) {
      toast('El importador no está disponible.', 'error');
      return;
    }

    CADE.Import.fromFile(file).then(function (result) {
      applyResult(result, file.name);
      toast('Leído: ' + result.report.components + ' piezas y ' +
        result.report.wires + ' cables', 'info');
    }, function (error) {
      pending = null;
      renderReport(null);
      toast(error.message || 'No se pudo leer el archivo.', 'error', 8000);
    });
  }

  /* Carga la copia pendiente y deja el informe a la vista, con la nota de
     que ya está en el lienzo. Así se ven las piezas que se quedaron fuera. */
  function doLoad() {
    if (!pending) return;

    const result = pending;
    pending = null;
    applying = true;

    try {
      CADE.io.loadImported(result, byId('import-file-name').textContent);
    } catch (error) {
      applying = false;
      toast(error.message || 'No se pudo importar el esquema.', 'error');
      return;
    }

    applying = false;
    loadedMode = true;
    renderReport(result.report);
    showLoadedNote(true);

    toast('Esquema importado: ' + result.report.components + ' piezas y ' +
      result.report.wires + ' cables', 'success', 6000);
  }

  function loadIntoCanvas() {
    if (!pending) return;

    if (CADE.io.state().dirty) {
      CADE.Archive.confirm('Importar otro esquema',
        'Se descartarán los cambios sin guardar de este esquema. ¿Continuar?',
        doLoad);
      return;
    }

    doLoad();
  }

  function openFresh() {
    reset();
    showLoadedNote(false);
    openDialog();
  }

  /* Eventos --------------------------------------------------------------- */

  function onDocumentClick(event) {
    const action = event.target.closest('[data-action="import"]');
    if (!action) return;
    event.preventDefault();
    openFresh();
  }

  function onImported(detail) {
    const report = detail && detail.report;
    if (!report || applying) return;

    reset();
    loadedMode = true;
    renderReport(report);

    const name = byId('import-file-name');
    if (name) name.textContent = detail.name || 'Esquema importado';

    showLoadedNote(true);
    openDialog();
  }

  /* Localizar una pieza del informe: la selecciona, la centra y cierra el
     diálogo. Si el esquema aún no se ha cargado, solo lo explica. */
  function locateIssue(componentId) {
    const project = CADE.Editor && CADE.Editor.project ? CADE.Editor.project() : null;
    const component = project && project.components.find(function (item) {
      return item.id === componentId;
    });

    if (!component) {
      toast('Carga el esquema para localizar la pieza.', 'info');
      return;
    }

    CADE.Editor.applySelection([componentId]);
    if (CADE.Canvas && typeof CADE.Canvas.centerOn === 'function') {
      CADE.Canvas.centerOn(component.x, component.y);
    }

    const dialog = byId('dlg-import');
    if (dialog) dialog.close();

    const pending = CADE.Editor.importPending(component);
    toast(component.label + (pending.length
      ? ' · ' + (pending.length === 1 ? 'borne ' : 'bornes ') + pending.join(', ') +
        ' por revisar'
      : ' · seleccionada'), 'info');
  }

  function onDialogClick(event) {
    const button = event.target.closest ? event.target.closest('.import-issue') : null;
    if (!button) return;
    locateIssue(button.getAttribute('data-component'));
  }

  function init() {
    if (ready) return;

    const choose = byId('import-choose');
    const input = byId('import-file');
    const load = byId('import-load');

    if (choose) choose.addEventListener('click', chooseFile);
    if (input) input.addEventListener('change', onFileChange);
    if (load) load.addEventListener('click', loadIntoCanvas);

    document.addEventListener('click', onDocumentClick);
    if (CADE.util && CADE.util.bus) CADE.util.bus.on('project:imported', onImported);

    const dialog = byId('dlg-import');
    if (dialog) {
      dialog.addEventListener('click', onDialogClick);
      dialog.addEventListener('close', function () {
        if (!loadedMode) reset();
        loadedMode = false;
      });
    }

    ready = true;
  }

  CADE.ImportUI = {
    init: init,
    open: openFresh,
    renderReport: renderReport
  };
})(window);
