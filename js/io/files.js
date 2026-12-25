/* ==========================================================================
   MandoLab · descarga y lectura de archivos (fase 7)
   Guardar con el diálogo del sistema (carpeta y nombre a elegir) cuando el
   navegador lo permite, con descarga clásica como respaldo. Comprueba que el
   archivo elegido se escribe de verdad: si queda vacío o falla, no lo da por
   bueno y descarga una copia. También lee el JSON con un <input type="file">.
   Todo funciona desde file:// sin librerías.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const io = CADE.io = CADE.io || {};

  const KINDS = {
    json: { mime: 'application/json', ext: 'json', label: 'Proyecto de MandoLab' },
    svg: { mime: 'image/svg+xml', ext: 'svg', label: 'Dibujo vectorial (SVG)' },
    png: { mime: 'image/png', ext: 'png', label: 'Imagen PNG' },
    pdf: { mime: 'application/pdf', ext: 'pdf', label: 'Documento PDF' },
    csv: { mime: 'text/csv', ext: 'csv', label: 'Lista de piezas (CSV)' },
    perfil: { mime: 'application/json', ext: 'json', label: 'Perfil de MandoLab' }
  };

  let picker = null;
  /* Si el navegador abre el diálogo pero no deja escribir (pasa al abrir el
     archivo con doble clic), no se insiste: la siguiente vez se descarga. */
  let pickerBroken = false;

  function downloadBlob(name, blob) {
    const url = global.URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = name;
    link.rel = 'noopener';
    /* Fuera de la vista pero sin display:none: algunos navegadores se saltan
       la descarga si el enlace no está pintado. */
    link.style.position = 'fixed';
    link.style.left = '-9999px';
    link.style.top = '0';

    document.body.appendChild(link);
    link.click();

    /* Se retira con margen: el clic y la descarga no siempre son síncronos. */
    global.setTimeout(function () {
      link.remove();
      global.URL.revokeObjectURL(url);
    }, 10000);
  }

  /* Un único selector oculto, reutilizado: cancelar no deja nodos sueltos. */
  function pickerInput() {
    if (picker && document.body.contains(picker)) return picker;

    picker = document.createElement('input');
    picker.type = 'file';
    picker.style.display = 'none';
    document.body.appendChild(picker);
    return picker;
  }

  /* Abre el selector del sistema y devuelve el texto del primer archivo. */
  function openText(accept, onText, onError) {
    openFile(accept, function (file) {
      const reader = new FileReader();

      reader.onload = function () {
        onText(String(reader.result || ''), file);
      };

      reader.onerror = function () {
        if (onError) onError(new Error('No se pudo leer el archivo.'));
      };

      reader.readAsText(file, 'utf-8');
    }, onError);
  }

  /* Igual, pero entrega el File: el importador decide cómo decodificarlo. */
  function openFile(accept, onFile, onError) {
    const input = pickerInput();

    input.accept = accept || '.json';
    input.value = '';

    input.onchange = function () {
      const file = input.files && input.files[0];
      input.onchange = null;

      if (!file) return;
      onFile(file);
    };

    input.onerror = function () {
      if (onError) onError(new Error('No se pudo abrir el archivo.'));
    };

    input.click();
  }

  /* Igual que openFile, pero en Chrome y Edge entrega también el archivo del
     disco, para poder guardar después encima de él. */
  async function openHandle(accept, onFile, onError) {
    if (typeof global.showOpenFilePicker !== 'function') {
      openFile(accept, onFile, onError);
      return;
    }

    let handle = null;

    try {
      const found = await global.showOpenFilePicker({
        types: [{ description: 'Esquemas', accept: { 'application/json': ['.json', '.cad', '.dxf'] } }]
      });
      handle = found[0];
    } catch (error) {
      /* Cancelar no es un error; si el diálogo no existe de verdad, el clásico. */
      if (!error || error.name !== 'AbortError') openFile(accept, onFile, onError);
      return;
    }

    try {
      onFile(await handle.getFile(), handle);
    } catch (error) {
      if (onError) onError(new Error('No se pudo leer el archivo.'));
    }
  }

  /* Guardar ----------------------------------------------------------------- */

  function kindOf(name) {
    return KINDS[name] || KINDS.json;
  }

  function canPick() {
    return typeof global.showSaveFilePicker === 'function' && !pickerBroken;
  }

  /* Un nombre de error corto y legible para el aviso. */
  function errorLabel(error) {
    if (!error) return '';
    return error.name || 'Error';
  }

  /* Primer paso: en Chrome y Edge abre el diálogo del sistema para elegir
     carpeta y nombre. En el resto (o si falla) deja preparada una descarga. */
  async function beginSave(name, kindName) {
    const kind = kindOf(kindName);
    const session = {
      name: name,
      kind: kind,
      handle: null,
      cancelled: false,
      method: 'download',
      pickerError: null
    };

    if (!canPick()) return session;

    try {
      session.handle = await global.showSaveFilePicker({
        suggestedName: name,
        types: [{ description: kind.label, accept: { [kind.mime]: ['.' + kind.ext] } }]
      });
      session.method = 'picker';
    } catch (error) {
      /* Cancelar el diálogo no es un error: no se guarda nada y ya está. */
      if (error && error.name === 'AbortError') {
        session.cancelled = true;
        return session;
      }

      /* Sin permiso o sin soporte real: se descarga, sin volver a preguntar. */
      pickerBroken = true;
      session.pickerError = error;
    }

    return session;
  }

  /* Sesión sobre un archivo ya conocido: se escribe encima sin preguntar. */
  function reuseSave(handle, name, kindName) {
    return {
      name: name,
      kind: kindOf(kindName),
      handle: handle,
      reused: true,
      cancelled: false,
      method: 'picker',
      pickerError: null
    };
  }

  /* Segundo paso: escribe en el archivo elegido, comprueba que no ha quedado
     vacío y, si algo falla, descarga una copia para no perder el trabajo. */
  async function writeSave(session, blob) {
    if (!session) return { cancelled: true, method: 'none', name: '' };
    if (session.cancelled) return { cancelled: true, method: 'none', name: session.name };

    if (!session.handle) {
      downloadBlob(session.name, blob);
      return {
        cancelled: false,
        method: 'download',
        name: session.name,
        size: blob.size,
        error: session.pickerError
      };
    }

    let writable = null;

    try {
      /* Algunos navegadores conceden el permiso de escritura solo al elegir el
         archivo; se comprueba antes de abrir el flujo por si acaso. */
      if (typeof session.handle.queryPermission === 'function') {
        const state = await session.handle.queryPermission({ mode: 'readwrite' });

        if (state !== 'granted' && typeof session.handle.requestPermission === 'function') {
          const asked = await session.handle.requestPermission({ mode: 'readwrite' });
          if (asked !== 'granted') {
            const denied = new Error('El navegador no dio permiso de escritura.');
            denied.name = 'NotAllowedError';
            throw denied;
          }
        }
      }

      writable = await session.handle.createWritable();
      await writable.write(blob);
      await writable.close();
      writable = null;

      /* Un archivo de 0 bytes es un fallo silencioso: se comprueba al final. */
      const file = await session.handle.getFile();
      if (!file || !file.size) {
        throw new Error('El archivo se ha quedado vacío.');
      }

      return {
        cancelled: false,
        method: 'picker',
        name: session.handle.name || session.name,
        size: file.size,
        handle: session.handle,
        stamp: file.lastModified || 0,
        error: null
      };
    } catch (error) {
      if (writable) {
        try {
          await writable.abort();
        } catch (ignored) {
          /* El flujo ya estaba cerrado o roto: no hay nada que abortar. */
        }
      }

      /* Un archivo recordado que ya no se deja escribir no dice nada del
         diálogo: la próxima vez se vuelve a preguntar dónde guardar. */
      if (!session.reused) pickerBroken = true;
      downloadBlob(session.name, blob);

      return {
        cancelled: false,
        method: 'download',
        name: session.name,
        size: blob.size,
        error: error
      };
    }
  }

  io.files = {
    downloadBlob: downloadBlob,
    openText: openText,
    openFile: openFile,
    openHandle: openHandle,
    reuseSave: reuseSave,
    beginSave: beginSave,
    writeSave: writeSave,
    canPick: canPick,
    errorLabel: errorLabel,
    /* Solo para las pruebas: devuelve el módulo a su estado inicial. */
    resetPicker: function () { pickerBroken = false; }
  };
})(window);
