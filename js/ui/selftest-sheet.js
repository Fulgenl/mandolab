/* MandoLab · comprobaciones del editor: cajetín del plano: crear, formato y medidas propias (fase 66) */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };
  tests.checks.push(
        {
          name: 'El cajetín se crea en un proyecto normal',
          run: function () {
            if (typeof CADE.Editor.createSheet !== 'function') {
              throw new Error('Falta Editor.createSheet');
            }

            const base = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Cuadro del taller' },
              components: [
                { id: 'g1', type: 'fuente-1f', x: 80, y: 120, label: 'G1' },
                { id: 'h1', type: 'lampara', x: 420, y: 120, label: 'H1' }
              ],
              wires: []
            });
            CADE.Editor.load(base);
            if (CADE.Editor.project().meta.sheet) {
              throw new Error('Un proyecto normal no debe traer cajetín');
            }

            /* El botón crea un A4 apaisado con el nombre actual y la fecha. */
            const created = CADE.Editor.createSheet(new Date(2026, 11, 19));
            if (!created || created.title !== 'Cuadro del taller' ||
                created.date !== '19/12/2026' ||
                created.width !== 297 || created.height !== 210) {
              throw new Error('El cajetín creado no es el A4 esperado: ' +
                JSON.stringify(created));
            }
            if (!CADE.Editor.project().meta.sheet) {
              throw new Error('El cajetín creado no queda en el proyecto');
            }

            /* Crear otra vez no pisa lo que ya existe. */
            CADE.Editor.updateSheet({ width: 210, height: 297 });
            const again = CADE.Editor.createSheet(new Date(2027, 0, 5));
            if (again.width !== 210 || again.height !== 297 ||
                again.date !== '19/12/2026') {
              throw new Error('Crear cajetín no debe pisar uno existente');
            }
            CADE.Editor.undo();
            if (CADE.Editor.project().meta.sheet.width !== 297 ||
                CADE.Editor.project().meta.sheet.height !== 210) {
              throw new Error('Deshacer debe devolver el tamaño anterior');
            }

            /* Viaja al JSON y manda en el marco: hoja apaisada → A4 horizontal. */
            const saved = CADE.io.project.parse(
              CADE.io.project.serialize(CADE.Editor.project())
            );
            if (!saved.meta.sheet || saved.meta.sheet.width !== 297 ||
                saved.meta.sheet.height !== 210 ||
                saved.meta.sheet.title !== 'Cuadro del taller') {
              throw new Error('El cajetín creado no sobrevive a guardar y abrir');
            }
            const built = CADE.io.exporter.build(saved, { frame: true });
            const ratio = built.width / built.height;
            if (Math.abs(ratio - 297 / 210) > 0.08) {
              throw new Error('El marco no adopta la proporción A4 creada: ' + ratio);
            }
            if (built.svg.indexOf('Cuadro del taller') === -1 ||
                built.svg.indexOf('19/12/2026') === -1 ||
                built.svg.indexOf('297 × 210') === -1 ||
                built.svg.indexOf('>Hoja<') === -1) {
              throw new Error('La exportación no usa el cajetín creado');
            }
            const page = CADE.io.pdfSvg.page(built.svg);
            if (page.width !== 841.89 || page.height !== 595.28) {
              throw new Error('El PDF del cajetín A4 creado debe salir horizontal');
            }

            /* Crear se deshace de una vez; vaciar los campos lo retira y el
               botón puede volver a ofrecerlo. */
            CADE.Editor.undo();
            CADE.Editor.undo();
            if (CADE.Editor.project().meta.sheet) {
              throw new Error('Deshacer dos veces debe retirar el cajetín creado');
            }
            CADE.Editor.redo();
            if (!CADE.Editor.project().meta.sheet) {
              throw new Error('Rehacer debe recuperar el cajetín creado');
            }
            const gone = CADE.Editor.updateSheet({
              title: '', date: '', width: 0, height: 0
            });
            if (gone !== null || CADE.Editor.project().meta.sheet) {
              throw new Error('Vaciar los campos debe retirar el cajetín');
            }
            const plain = CADE.io.exporter.build(
              CADE.io.project.normalize(CADE.Editor.project()), { frame: true }
            ).svg;
            if (plain.indexOf('>Esquema<') === -1 ||
                plain.indexOf('>MandoLab<') === -1 || plain.indexOf(' × ') !== -1) {
              throw new Error('Sin cajetín el marco vuelve a Esquema · MandoLab');
            }

            CADE.Editor.reset();
            return 'crea un A4 con nombre y fecha, viaja a la exportación y se deshace';
          }
        },
        {
          name: 'El formato y la orientación de la hoja se eligen',
          run: function () {
            if (typeof CADE.Editor.sheetSizes !== 'function' ||
                typeof CADE.Editor.sheetSizeId !== 'function') {
              throw new Error('Falta la lista de hojas estándar');
            }

            const sizes = CADE.Editor.sheetSizes();
            const expected = {
              'a4-h': [297, 210], 'a4-v': [210, 297],
              'a3-h': [420, 297], 'a3-v': [297, 420],
              'a5-h': [210, 148], 'a5-v': [148, 210]
            };
            if (sizes.length !== 6) {
              throw new Error('Se esperaban seis hojas estándar');
            }
            sizes.forEach(function (size) {
              const pair = expected[size.id];
              if (!pair || size.width !== pair[0] || size.height !== pair[1]) {
                throw new Error('Medidas inesperadas para ' + size.id);
              }
            });

            const base = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Cuadro A3' },
              components: [
                { id: 'g1', type: 'fuente-1f', x: 80, y: 120, label: 'G1' },
                { id: 'h1', type: 'lampara', x: 420, y: 120, label: 'H1' }
              ],
              wires: []
            });
            CADE.Editor.load(base);

            /* Se crea con la hoja elegida (A3 vertical) y la fecha fijada. */
            const created = CADE.Editor.createSheet(new Date(2026, 11, 19), 'a3-v');
            if (!created || created.width !== 297 || created.height !== 420 ||
                created.title !== 'Cuadro A3' || created.date !== '19/12/2026') {
              throw new Error('El cajetín no nace con la hoja A3 vertical elegida: ' +
                JSON.stringify(created));
            }
            if (CADE.Editor.sheetSizeId(created) !== 'a3-v') {
              throw new Error('El formato A3 vertical no se reconoce');
            }

            /* La hoja manda en el marco y en la orientación del PDF. */
            const built = CADE.io.exporter.build(
              CADE.io.project.normalize(CADE.Editor.project()), { frame: true }
            );
            const ratio = built.width / built.height;
            if (Math.abs(ratio - 297 / 420) > 0.08) {
              throw new Error('El marco no adopta la proporción A3 vertical: ' + ratio);
            }
            if (built.svg.indexOf('297 × 420') === -1) {
              throw new Error('La exportación no lleva el tamaño A3 vertical');
            }
            const page = CADE.io.pdfSvg.page(built.svg);
            if (page.width !== 595.28 || page.height !== 841.89) {
              throw new Error('El PDF de una hoja vertical debe salir en A4 vertical');
            }

            /* Cambiar de formato guarda historial; girar intercambia medidas. */
            CADE.Editor.updateSheet({ width: 210, height: 148 });
            if (CADE.Editor.sheetSizeId(CADE.Editor.project().meta.sheet) !== 'a5-h') {
              throw new Error('No se reconoce A5 horizontal tras cambiar el formato');
            }
            CADE.Editor.updateSheet({ width: 148, height: 210 });
            if (CADE.Editor.sheetSizeId(CADE.Editor.project().meta.sheet) !== 'a5-v') {
              throw new Error('No se reconoce A5 vertical al girar la hoja');
            }
            CADE.Editor.updateSheet({ width: 500, height: 200 });
            if (CADE.Editor.sheetSizeId(CADE.Editor.project().meta.sheet) !== 'custom') {
              throw new Error('Una medida propia debe quedar como «Otra medida»');
            }
            CADE.Editor.undo();
            if (CADE.Editor.project().meta.sheet.width !== 148 ||
                CADE.Editor.project().meta.sheet.height !== 210) {
              throw new Error('Deshacer debe devolver el formato anterior');
            }

            /* Un id desconocido no rompe la creación: cae en A4 horizontal. */
            const fresh = JSON.parse(JSON.stringify(base));
            delete fresh.meta.sheet;
            CADE.Editor.load(fresh);
            const fallback = CADE.Editor.createSheet(new Date(2026, 11, 19), 'no-existe');
            if (!fallback || fallback.width !== 297 || fallback.height !== 210) {
              throw new Error('Un formato desconocido debe caer en A4 horizontal');
            }

            CADE.Editor.reset();
            return 'seis hojas estándar, hoja elegida en marco y PDF, y medidas propias';
          }
        },
        {
          name: 'Las medidas propias de hoja se guardan y se reutilizan',
          run: function () {
            if (!CADE.Sheets || typeof CADE.Editor.saveSheetSize !== 'function' ||
                typeof CADE.Editor.removeSheetSize !== 'function' ||
                typeof CADE.Editor.customSheetSizes !== 'function' ||
                typeof CADE.Editor.allSheetSizes !== 'function') {
              throw new Error('Falta el catálogo de medidas propias de hoja');
            }

            const key = CADE.Sheets.KEY || 'mandolab.hojas';
            const backup = window.localStorage.getItem(key);
            window.localStorage.removeItem(key);

            try {
              if (CADE.Editor.customSheetSizes().length !== 0) {
                throw new Error('Sin medidas guardadas la lista propia debe estar vacía');
              }

              /* Guardar una medida propia con nombre, recortado y con id propio. */
              const own = CADE.Editor.saveSheetSize('  Tablero del taller  ', 500, 200);
              if (!own || own.id !== 'own-500x200' || own.name !== 'Tablero del taller' ||
                  own.width !== 500 || own.height !== 200) {
                throw new Error('La medida propia no se guarda con su nombre: ' + JSON.stringify(own));
              }
              if (CADE.Editor.sheetSizes().length !== 6 ||
                  CADE.Editor.customSheetSizes().length !== 1 ||
                  CADE.Editor.allSheetSizes().length !== 7) {
                throw new Error('La medida propia debe sumarse a las seis estándar sin tocarlas');
              }
              if (CADE.Editor.sheetSizeId({ width: 500, height: 200 }) !== 'own-500x200') {
                throw new Error('La hoja del proyecto no reconoce la medida guardada');
              }
              const stored = JSON.parse(window.localStorage.getItem(key) || '[]');
              if (!Array.isArray(stored) || stored.length !== 1 || stored[0].id !== 'own-500x200') {
                throw new Error('La medida propia no queda en ' + key);
              }

              /* Mismas medidas con otro nombre: se renombra y no se duplica. */
              const renamed = CADE.Editor.saveSheetSize('Tablero grande', 500, 200);
              if (!renamed || renamed.name !== 'Tablero grande' ||
                  CADE.Editor.customSheetSizes().length !== 1) {
                throw new Error('Guardar dos veces las mismas medidas no debe duplicarlas');
              }

              /* Sin nombre se usa uno por defecto; las medidas se redondean a 0,1. */
              const fallback = CADE.Editor.saveSheetSize('   ', 640, 360);
              if (!fallback || fallback.name !== 'Medida 2' || fallback.id !== 'own-640x360') {
                throw new Error('La medida sin nombre debe recibir un nombre por defecto');
              }
              const rounded = CADE.Editor.saveSheetSize('Media', 250.04, 150.06);
              if (!rounded || rounded.width !== 250 || rounded.height !== 150.1 ||
                  rounded.id !== 'own-250x150_1') {
                throw new Error('Las medidas propias deben redondearse a 0,1: ' + JSON.stringify(rounded));
              }

              /* Medidas inválidas no se guardan; una estándar no se duplica. */
              if (CADE.Editor.saveSheetSize('Cero', 0, 200) !== null ||
                  CADE.Editor.saveSheetSize('Negativa', -10, 200) !== null) {
                throw new Error('Una medida sin ancho y alto positivos no debe guardarse');
              }
              const std = CADE.Editor.saveSheetSize('Mi A4', 297, 210);
              if (!std || std.id !== 'a4-h' || CADE.Editor.customSheetSizes().length !== 3) {
                throw new Error('Guardar unas medidas estándar debe devolver la hoja estándar');
              }

              /* Lista corrupta: se descartan entradas rotas, duplicadas y estándar. */
              window.localStorage.setItem(key, JSON.stringify([
                { id: 'x', name: 'Rota', width: -5, height: 100 },
                { name: 'Duplicada 1', width: 500, height: 200 },
                { name: 'Duplicada 2', width: 500, height: 200 },
                { name: 'A4 falsa', width: 297, height: 210 },
                { name: '   Medida del taller   ', width: '600', height: '400' }
              ]));
              const cleaned = CADE.Editor.customSheetSizes();
              if (cleaned.length !== 2 ||
                  cleaned[0].id !== 'own-500x200' || cleaned[0].name !== 'Duplicada 1' ||
                  cleaned[1].id !== 'own-600x400' || cleaned[1].name !== 'Medida del taller' ||
                  cleaned[1].width !== 600 || cleaned[1].height !== 400) {
                throw new Error('El saneo de las medidas guardadas no es correcto: ' +
                  JSON.stringify(cleaned));
              }

              /* Crear un cajetín con una medida propia guardada y exportarlo. */
              const base = CADE.io.project.normalize({
                format: 'mandolab',
                version: 1,
                meta: { name: 'Cuadro propio' },
                components: [
                  { id: 'g1', type: 'fuente-1f', x: 80, y: 120, label: 'G1' },
                  { id: 'h1', type: 'lampara', x: 420, y: 120, label: 'H1' }
                ],
                wires: []
              });
              CADE.Editor.load(base);
              const created = CADE.Editor.createSheet(new Date(2026, 11, 19), 'own-600x400');
              if (!created || created.width !== 600 || created.height !== 400 ||
                  created.title !== 'Cuadro propio' || created.date !== '19/12/2026') {
                throw new Error('El cajetín no nace con la medida propia elegida: ' +
                  JSON.stringify(created));
              }
              if (CADE.Editor.sheetSizeId(created) !== 'own-600x400') {
                throw new Error('La medida propia del cajetín no se reconoce');
              }
              const built = CADE.io.exporter.build(
                CADE.io.project.normalize(CADE.Editor.project()), { frame: true }
              );
              const ratio = built.width / built.height;
              if (Math.abs(ratio - 600 / 400) > 0.08 || built.svg.indexOf('600 × 400') === -1) {
                throw new Error('El marco no adopta la proporción de la medida propia: ' + ratio);
              }
              const page = CADE.io.pdfSvg.page(built.svg);
              if (page.width !== 841.89 || page.height !== 595.28) {
                throw new Error('La medida propia apaisada debe dar un PDF A4 horizontal');
              }

              /* Quitar la medida del selector no toca la hoja del proyecto. */
              if (!CADE.Editor.removeSheetSize('own-600x400') ||
                  CADE.Editor.removeSheetSize('own-600x400')) {
                throw new Error('Quitar una medida propia debe funcionar una sola vez');
              }
              if (CADE.Editor.customSheetSizes().some(function (item) {
                return item.id === 'own-600x400';
              })) {
                throw new Error('La medida quitada sigue en la lista');
              }
              if (CADE.Editor.project().meta.sheet.width !== 600 ||
                  CADE.Editor.project().meta.sheet.height !== 400 ||
                  CADE.Editor.sheetSizeId(CADE.Editor.project().meta.sheet) !== 'custom') {
                throw new Error('Quitar la medida no debe cambiar la hoja del proyecto');
              }
              if (CADE.Editor.sheetSize('own-500x200').width !== 500 ||
                  CADE.Editor.sheetSize('no-existe').id !== 'a4-h') {
                throw new Error('Editor.sheetSize debe encontrar la propia y caer en A4 horizontal');
              }
            } finally {
              if (backup === null) window.localStorage.removeItem(key);
              else window.localStorage.setItem(key, backup);
              CADE.Editor.reset();
            }

            return 'guardar, renombrar, sanear, crear y quitar medidas propias de hoja';
          }
        },
  );
})(window);
