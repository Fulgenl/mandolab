/* MandoLab · comprobaciones del editor: archivo, guardado, almacenamiento y borrador (fase 66) */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };
  tests.checks.push(
        {
          name: 'Interfaz de archivo',
          run: function () {
            if (!CADE.Archive || typeof CADE.Archive.save !== 'function') {
              throw new Error('Falta CADE.Archive');
            }
            if (typeof CADE.io.save !== 'function' || typeof CADE.io.open !== 'function') {
              throw new Error('Falta guardar o abrir');
            }
            if (typeof CADE.io.exportPng !== 'function') {
              throw new Error('Falta la exportación a PNG');
            }

            const state = CADE.io.state();
            if (!state || typeof state.name !== 'string' || typeof state.dirty !== 'boolean') {
              throw new Error('El estado del proyecto está incompleto');
            }
            if (typeof CADE.io.rename !== 'function' || typeof CADE.io.create !== 'function') {
              throw new Error('Falta renombrar o empezar de cero');
            }
            if (!CADE.io.files || typeof CADE.io.files.beginSave !== 'function') {
              throw new Error('Falta elegir carpeta y nombre al guardar');
            }

            return 'Guardar, abrir y exportar conectados';
          }
        },
        {
          name: 'Guardado con el diálogo del sistema',
          run: async function () {
            if (!CADE.io || !CADE.io.files) throw new Error('Falta CADE.io.files');
            if (typeof CADE.io.files.beginSave !== 'function' ||
                typeof CADE.io.files.writeSave !== 'function') {
              throw new Error('Falta el guardado con diálogo');
            }

            const original = window.showSaveFilePicker;
            let options = null;
            let written = null;

            CADE.io.files.resetPicker();

            window.showSaveFilePicker = function (config) {
              options = config;
              return Promise.resolve({
                name: 'elegido-por-mi.json',
                getFile: function () {
                  return Promise.resolve({ size: written ? written.size : 0 });
                },
                createWritable: function () {
                  return Promise.resolve({
                    write: function (blob) {
                      written = blob;
                      return Promise.resolve();
                    },
                    close: function () { return Promise.resolve(); }
                  });
                }
              });
            };

            try {
              const result = await CADE.io.save();

              if (!result || result.cancelled) throw new Error('El guardado se canceló solo');
              if (result.method !== 'picker') throw new Error('No se usó el diálogo del sistema');
              if (result.name !== 'elegido-por-mi.json') {
                throw new Error('No se devolvió el nombre elegido');
              }
              if (!options || !/\.json$/.test(options.suggestedName)) {
                throw new Error('El nombre propuesto no es un JSON');
              }
              if (!written || String(written.type).indexOf('application/json') === -1) {
                throw new Error('No se escribió el JSON en el archivo elegido');
              }

              const data = JSON.parse(await written.text());
              if (data.format !== 'mandolab' || data.version !== 1) {
                throw new Error('El contenido escrito no es un proyecto');
              }
              if (!CADE.io.state().saved || CADE.io.state().dirty) {
                throw new Error('El proyecto no quedó marcado como guardado');
              }

              /* Cancelar el diálogo no debe escribir nada ni dar error. */
              window.showSaveFilePicker = function () {
                const error = new Error('Cancelado');
                error.name = 'AbortError';
                return Promise.reject(error);
              };

              const cancelled = await CADE.io.exportSvg({ frame: true });
              if (!cancelled.cancelled) {
                throw new Error('Cancelar el diálogo no se trata como cancelación');
              }
            } finally {
              if (original) window.showSaveFilePicker = original;
              else delete window.showSaveFilePicker;
              CADE.io.files.resetPicker();
            }

            return 'Elige carpeta y nombre, y la cancelación no guarda nada';
          }
        },
        {
          name: 'Guardar encima del mismo archivo',
          run: async function () {
            const original = window.showSaveFilePicker;
            const before = CADE.io.project.normalize(CADE.Editor.project());
            const disk = { stamp: 1, blob: null };
            let asked = 0;

            CADE.io.files.resetPicker();
            window.showSaveFilePicker = function () {
              asked += 1;
              return Promise.resolve({
                name: 'cuadro.json',
                getFile: function () {
                  return Promise.resolve({ size: disk.blob.size, lastModified: disk.stamp });
                },
                createWritable: function () {
                  return Promise.resolve({
                    write: function (blob) { disk.blob = blob; disk.stamp += 1; return Promise.resolve(); },
                    close: function () { return Promise.resolve(); }
                  });
                }
              });
            };

            try {
              CADE.io.create();
              await CADE.io.save();
              if (CADE.io.state().file !== 'cuadro.json') throw new Error('No se recuerda el archivo');

              CADE.io.rename('Otro nombre');
              const again = await CADE.io.save();
              if (asked !== 1 || again.name !== 'cuadro.json') throw new Error('Volvió a preguntar dónde');
              if (JSON.parse(await disk.blob.text()).meta.name !== 'Otro nombre') {
                throw new Error('No se escribió el contenido nuevo');
              }

              await CADE.io.save({ as: true });
              if (asked !== 2) throw new Error('«Guardar como» debe preguntar');

              disk.stamp += 50;
              const kept = disk.blob;
              const clash = await CADE.io.save();
              if (!clash.conflict || disk.blob !== kept) throw new Error('Pisó un archivo cambiado desde fuera');
              const forced = await CADE.io.save({ force: true });
              if (forced.cancelled || disk.blob === kept) throw new Error('No se pudo confirmar la sustitución');

              CADE.io.create();
              if (CADE.io.state().file) throw new Error('Un proyecto nuevo no debe heredar el archivo');
            } finally {
              if (original) window.showSaveFilePicker = original;
              else delete window.showSaveFilePicker;
              CADE.io.files.resetPicker();
              CADE.io.loadExample(before);
            }

            return 'Pregunta una vez, escribe encima y avisa si el archivo cambió fuera';
          }
        },
        {
          name: 'Un archivo vacío no se da por bueno',
          run: async function () {
            const files = CADE.io.files;
            if (typeof files.resetPicker !== 'function') {
              throw new Error('Falta el reinicio del selector');
            }

            files.resetPicker();

            const original = window.showSaveFilePicker;
            const realClick = HTMLAnchorElement.prototype.click;
            let downloads = 0;

            HTMLAnchorElement.prototype.click = function () { downloads += 1; };

            window.showSaveFilePicker = function (config) {
              return Promise.resolve({
                name: config.suggestedName,
                getFile: function () { return Promise.resolve({ size: 0 }); },
                createWritable: function () {
                  return Promise.resolve({
                    write: function () { return Promise.resolve(); },
                    close: function () { return Promise.resolve(); },
                    abort: function () { return Promise.resolve(); }
                  });
                }
              });
            };

            try {
              CADE.io.rename('Prueba de archivo vacío');
              const result = await CADE.io.save();

              if (result.cancelled) throw new Error('El guardado se canceló solo');
              if (!result.error) throw new Error('El archivo vacío se dio por bueno');
              if (result.method !== 'download') {
                throw new Error('No se descargó una copia de respaldo');
              }
              if (downloads !== 1) throw new Error('No se lanzó la descarga de respaldo');
              if (!/\.json$/.test(result.name)) {
                throw new Error('La copia no tiene nombre de JSON');
              }
              if (files.canPick()) {
                throw new Error('Se insistiría con un selector que deja el archivo vacío');
              }
            } finally {
              HTMLAnchorElement.prototype.click = realClick;
              if (original) window.showSaveFilePicker = original;
              else delete window.showSaveFilePicker;
              files.resetPicker();
              CADE.io.rename('Sin título');
            }

            return 'Avisa del fallo y descarga una copia con contenido';
          }
        },
        {
          name: 'Almacenamiento local',
          run: function () {
            const key = 'mandolab.prueba.' + Date.now();
            localStorage.setItem(key, 'ok');
            const value = localStorage.getItem(key);
            localStorage.removeItem(key);
            if (value !== 'ok') throw new Error('La lectura no devolvió el valor escrito');
            return 'Preferencias y autoguardado disponibles';
          }
        },
        {
          name: 'Borrador automático del proyecto',
          run: function () {
            const draft = CADE.io.draft;
            if (!draft) throw new Error('Falta CADE.io.draft');
            if (typeof CADE.io.recoverDraft !== 'function') {
              throw new Error('Falta CADE.io.recoverDraft');
            }

            const store = CADE.util.storage;

            try {
              /* Un borrador corrupto se descarta y se borra, sin romper nada. */
              store.set(draft.key, '{esto no es un borrador');
              if (draft.read() !== null) throw new Error('Se aceptó un borrador corrupto');
              if (store.get(draft.key, '') !== '') {
                throw new Error('El borrador corrupto no se borró');
              }

              const sample = CADE.io.project.normalize({
                format: 'mandolab',
                version: 1,
                meta: { name: 'Borrador del taller' },
                components: [
                  { id: 'g1', type: 'fuente-1f', x: 100, y: 100, label: 'G1' },
                  { id: 'h1', type: 'lampara', x: 300, y: 100, label: 'H1' }
                ],
                wires: [
                  {
                    id: 'w1',
                    points: [[160, 100], [300, 100]],
                    from: { component: 'g1', terminal: 'L' },
                    to: { component: 'h1', terminal: '1' }
                  }
                ]
              });

              if (!draft.write(sample)) throw new Error('No se escribió el borrador');

              const entry = draft.read();
              if (!entry) throw new Error('El borrador escrito no se pudo leer');
              if (entry.project.components.length !== 2) {
                throw new Error('El borrador perdió componentes');
              }
              if (entry.project.wires.length !== 1) {
                throw new Error('El borrador perdió cables');
              }
              if (entry.project.meta.name !== 'Borrador del taller') {
                throw new Error('El borrador perdió el nombre');
              }
              if (!entry.savedAt) throw new Error('El borrador no guarda la hora');

              const recovered = CADE.io.recoverDraft();
              if (!recovered) throw new Error('No se recuperó el borrador');
              if (CADE.Editor.project().components.length !== 2) {
                throw new Error('El editor no cargó el borrador');
              }
              if (!CADE.io.state().dirty) {
                throw new Error('El borrador recuperado debe quedar como sin guardar');
              }

              CADE.io.discardDraft();
              if (store.get(draft.key, '') !== '') {
                throw new Error('Descartar no vació el borrador');
              }
            } finally {
              CADE.Editor.reset();
              CADE.io.discardDraft();
              draft.clear();
            }

            return 'Se escribe, se valida, se recupera y se descarta sin tocar el disco';
          }
        },
        {
          name: 'Descarga de archivos',
          run: function () {
            if (!('download' in document.createElement('a'))) {
              throw new Error('El elemento <a> no admite download');
            }
            if (typeof Blob !== 'function' || !URL.createObjectURL) {
              throw new Error('Sin Blob o URL.createObjectURL');
            }
            const url = URL.createObjectURL(new Blob(['ok'], { type: 'text/plain' }));
            URL.revokeObjectURL(url);
            return 'Blob y descarga directa disponibles';
          }
        },
        {
          name: 'Lectura de archivos',
          run: function () {
            if (typeof FileReader !== 'function') throw new Error('Sin FileReader');
            return 'FileReader disponible para abrir proyectos';
          }
        },
        {
          name: 'Diálogos nativos',
          run: function () {
            if (typeof HTMLDialogElement === 'undefined') throw new Error('Sin HTMLDialogElement');
            if (!('showModal' in HTMLDialogElement.prototype)) throw new Error('Sin showModal');
            return '<dialog> modal disponible';
          }
        },
  );
})(window);
