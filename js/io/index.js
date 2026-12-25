/* ==========================================================================
   MandoLab · entrada y salida (fase 7)
   Une el formato y los archivos con el editor. Mantiene el estado «guardado /
   sin guardar» y el archivo del disco donde se guarda, y avisa por el bus. Las
   exportaciones viven en exportar.js. No dibuja nada.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const io = CADE.io = CADE.io || {};

  const format = io.project;
  const files = io.files;

  let ready = false;
  let dirty = false;
  /* `saved` distingue un proyecto recién abierto o guardado de un borrador
     que nunca ha tocado el disco: el segundo enseña «sin guardar» sin haber
     cambios pendientes. */
  let saved = false;

  /* Archivo del disco que hay detrás del proyecto (fase 69): { handle, stamp }.
     `stamp` es su última modificación conocida, para no pisar cambios hechos
     desde fuera. Vive solo mientras la página está abierta. */
  let target = null;

  /* Borrador automático (fase 18). `draftAt` es la hora del último borrador
     escrito, para que la ficha del proyecto pueda decirlo. */
  const DRAFT_DELAY = 1200;
  let draftTimer = null;
  let draftAt = 0;
  let draftPaused = false;
  let draftWarned = false;

  /* El bus vive en CADE.util, que puede cargarse después que este archivo:
     se busca en cada uso en vez de guardarlo al arrancar. */
  function bus() {
    return CADE.util && CADE.util.bus ? CADE.util.bus : null;
  }

  function project() {
    return CADE.Editor.project();
  }

  function state() {
    const current = project();
    const all = CADE.Pages.whole(current);
    return {
      name: current.meta.name || format.defaultName,
      dirty: dirty,
      saved: saved,
      file: target ? target.handle.name || '' : '',
      draftAt: draftAt || null,
      components: all.components.length,
      wires: all.wires.length
    };
  }

  function publish() {
    const channel = bus();
    if (channel) channel.emit('project:state', state());
  }

  function markDirty() {
    if (!dirty) {
      dirty = true;
      publish();
    }
    scheduleDraft();
  }

  /* Borrador automático ----------------------------------------------------- */
  /* Cada cambio deja una copia en el navegador tras una pausa corta: así
     escribir en un campo no guarda en cada tecla y una ráfaga de movimientos
     se escribe una sola vez. Nunca se da por bueno un guardado en disco. */
  function scheduleDraft() {
    if (!io.draft || draftPaused) return;
    if (draftTimer) global.clearTimeout(draftTimer);

    draftTimer = global.setTimeout(function () {
      draftTimer = null;
      writeDraft();
    }, DRAFT_DELAY);
  }

  function writeDraft() {
    if (!io.draft || draftPaused) return false;

    const current = project();
    syncView(current);

    if (!io.draft.write(current)) {
      const channel = bus();
      if (!draftWarned && channel) {
        draftWarned = true;
        channel.emit('project:draft-error', {});
      }
      return false;
    }

    draftAt = Date.now();
    publish();
    return true;
  }

  /* Vacía el borrador y cancela la escritura pendiente: al guardar, abrir o
     empezar de cero, el borrador ya no representa trabajo sin guardar. */
  function clearDraft() {
    if (draftTimer) {
      global.clearTimeout(draftTimer);
      draftTimer = null;
    }
    if (io.draft) io.draft.clear();
    draftAt = 0;
  }

  /* Descarta sin publicar: lo usan las operaciones que publican después. */
  function dropDraft() {
    draftPaused = false;
    clearDraft();
  }

  function draftInfo() {
    return io.draft ? io.draft.read() : null;
  }

  /* Recupera el borrador en el editor y lo marca como trabajo sin guardar. */
  function recoverDraft() {
    const entry = draftInfo();
    if (!entry) return null;

    draftPaused = false;
    CADE.Editor.load(entry.project);
    dirty = true;
    saved = false;
    target = null;
    publish();
    return entry;
  }

  function discardDraft() {
    dropDraft();
    publish();
  }

  /* Cerrar el aviso sin decidir conserva el borrador y pausa el autoguardado:
     así una edición nueva no lo sobrescribe sin querer. Se reanuda al guardar,
     abrir o empezar de cero. */
  function keepDraft() {
    if (draftTimer) {
      global.clearTimeout(draftTimer);
      draftTimer = null;
    }
    draftPaused = true;
  }

  /* Al cerrar o esconder la pestaña se escribe ya, sin esperar la pausa. Solo
     si había una escritura pendiente: si el borrador está al día, no se toca
     su hora. */
  function flushDraft() {
    if (!draftTimer) return;

    global.clearTimeout(draftTimer);
    draftTimer = null;
    if (dirty && !draftPaused) writeDraft();
  }

  function init() {
    if (ready) return;
    const channel = bus();
    if (!channel) throw new Error('CADE.util no está disponible para el guardado.');

    channel.on('editor:change', markDirty);

    /* `pagehide` cubre cerrar la pestaña y cambiar de página: el último
       cambio no se queda esperando los 1200 ms. */
    global.addEventListener('pagehide', flushDraft);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') flushDraft();
    });

    ready = true;
    io.ready = true;
    publish();
  }

  /* La vista vive en el lienzo. Antes de guardar se copia al proyecto para que
     al abrir el archivo se recupere el mismo encuadre. */
  function syncView(current) {
    if (!CADE.Canvas || typeof CADE.Canvas.getView !== 'function') return;

    const view = CADE.Canvas.getView();
    current.view = {
      x: Math.round(view.x),
      y: Math.round(view.y),
      zoom: Math.round(view.zoom * 100) / 100
    };
  }

  /* Una sola operación de archivo a la vez: un segundo clic mientras el
     diálogo está abierto no abre otro ni reescribe el mismo archivo. */
  let pending = null;

  function once(task) {
    if (pending) return pending;

    pending = task().then(function (result) {
      pending = null;
      return result;
    }, function (error) {
      pending = null;
      throw error;
    });

    return pending;
  }

  /* Guardar ----------------------------------------------------------------- */

  /* Elige dónde escribir: encima del archivo conocido o preguntando. Si alguien
     lo cambió desde fuera no se escribe: se devuelve `conflict` y decide el
     usuario. Un archivo borrado o movido se olvida y se vuelve a preguntar. */
  async function saveSession(name, opts) {
    if (!target || opts.as) return files.beginSave(name, 'json');

    let stamp = 0;
    try {
      stamp = (await target.handle.getFile()).lastModified || 0;
    } catch (error) {
      target = null;
      publish();
      return files.beginSave(name, 'json');
    }

    if (stamp !== target.stamp && !opts.force) {
      return { cancelled: true, conflict: true, name: target.handle.name || name };
    }

    return files.reuseSave(target.handle, name, 'json');
  }

  async function doSave(opts) {
    const current = project();
    const name = format.fileName(current.meta.name, '.json');

    syncView(current);

    const session = await saveSession(name, opts);
    if (session.cancelled) {
      return { cancelled: true, conflict: Boolean(session.conflict), name: session.name };
    }

    const blob = new Blob([format.serialize(current)], {
      type: 'application/json;charset=utf-8'
    });
    const result = await files.writeSave(session, blob);

    if (!result.cancelled) {
      dirty = false;
      saved = true;
      target = result.handle ? { handle: result.handle, stamp: result.stamp } : null;
      dropDraft();
      publish();
    }

    return result;
  }

  /* Opciones: `as` pregunta siempre dónde; `force` escribe aunque el archivo
     haya cambiado desde fuera. */
  function save(options) {
    return once(function () { return doSave(options || {}); });
  }

  function rename(name) {
    CADE.Editor.rename(name);
    publish();
  }

  /* Importar (fase 23). El proyecto ya viene normalizado por el lector; se
     carga como una copia sin archivo en disco y se ajusta la vista. */
  function loadImported(result, source, file) {
    if (!result || !result.project) {
      throw new Error('El archivo no ha producido ningún proyecto.');
    }

    const isProject = Boolean(result.report && result.report.format === 'MandoLab');
    const copy = format.normalize(result.project);
    CADE.Editor.load(copy);
    /* Un proyecto abierto tiene archivo detrás; uno importado no: queda como
       trabajo sin guardar para que el borrador lo proteja y se pida
       confirmación antes de descartarlo. */
    dirty = !isProject;
    saved = isProject;
    /* Solo se guarda encima de un archivo propio, nunca de un .cad o un DXF. */
    target = isProject && file ? file : null;
    dropDraft();
    if (!isProject) scheduleDraft();
    publish();

    if (CADE.Canvas && typeof CADE.Canvas.fit === 'function') CADE.Canvas.fit();

    const channel = bus();
    if (!channel) return copy;

    if (isProject) {
      channel.emit('project:opened', { name: copy.meta.name, lost: result.report.lost || 0 });
    } else {
      channel.emit('project:imported', {
        name: copy.meta.name,
        source: String(source || ''),
        report: result.report || null
      });
    }

    return copy;
  }

  /* Abrir ------------------------------------------------------------------- */

  function open() {
    const accept = CADE.Import ? CADE.Import.accept : '.json,application/json';

    files.openHandle(accept, function (file, handle) {
      const reader = CADE.Import && typeof CADE.Import.fromFile === 'function'
        ? CADE.Import.fromFile(file)
        : Promise.reject(new Error('El importador no está disponible.'));

      reader.then(function (result) {
        try {
          loadImported(result, file.name,
            handle ? { handle: handle, stamp: file.lastModified || 0 } : null);
        } catch (error) {
          const channel = bus();
          if (channel) channel.emit('project:error', { message: error.message });
        }
      }, function (error) {
        const channel = bus();
        if (channel) channel.emit('project:error', { message: error.message });
      });
    }, function (error) {
      const channel = bus();
      if (channel) channel.emit('project:error', { message: error.message });
    });
  }

  function create() {
    CADE.Editor.reset();
    dirty = false;
    saved = false;
    target = null;
    dropDraft();
    publish();
  }

  /* Ejemplos (fase 20). Se abre una copia normalizada, como si fuera un
     proyecto nuevo: sin cambios pendientes y sin archivo en disco. */
  function loadExample(project) {
    const copy = format.normalize(project);
    CADE.Editor.load(copy);
    dirty = false;
    saved = false;
    target = null;
    dropDraft();
    publish();
    return copy;
  }

  io.version = 1;
  io.phase = 23;
  io.init = init;
  io.state = state;
  io.save = save;
  io.open = open;
  io.create = create;
  io.loadExample = loadExample;
  io.loadImported = loadImported;
  io.rename = rename;
  io.draftInfo = draftInfo;
  io.recoverDraft = recoverDraft;
  io.discardDraft = discardDraft;
  io.keepDraft = keepDraft;
  io._once = once;
})(window);
