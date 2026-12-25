/* MandoLab · comprobaciones del editor: perfil de interfaz, entorno y tema (fase 66) */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };
  tests.checks.push(
        {
          name: 'Las medidas propias de hoja viajan en el perfil',
          run: function () {
            if (!CADE.Profile || !CADE.Sheets) {
              throw new Error('Falta CADE.Profile o CADE.Sheets');
            }

            const sheetsKey = CADE.Sheets.KEY || 'mandolab.hojas';
            const backupSheets = window.localStorage.getItem(sheetsKey);
            const savedShortcuts = CADE.Shortcuts.serialize();
            let changes = 0;
            const onChange = function () { changes += 1; };
            CADE.util.bus.on('sheets:change', onChange);

            try {
              window.localStorage.removeItem(sheetsKey);
              CADE.Sheets.save('Tablero del taller', 480, 300);
              CADE.Sheets.save('Eje', 640, 360);

              /* El perfil las lleva y sobreviven a JSON y normalización. */
              const profile = CADE.Profile.build();
              if (!Array.isArray(profile.sheets) || profile.sheets.length !== 2 ||
                  profile.sheets[0].id !== 'own-480x300' ||
                  profile.sheets[0].name !== 'Tablero del taller') {
                throw new Error('El perfil no lleva las medidas propias: ' + JSON.stringify(profile.sheets));
              }
              const plan = CADE.Profile.normalize(JSON.parse(CADE.Profile.toJson(profile)));
              if (!plan.ok || !Array.isArray(plan.sheets) || plan.sheets.length !== 2 ||
                  plan.sheets[1].id !== 'own-640x360') {
                throw new Error('Las medidas propias no sobreviven a la ida y vuelta');
              }

              /* Aplicar sustituye lo guardado y avisa al bus para refrescar la ficha. */
              CADE.Sheets.replace([]);
              if (CADE.Sheets.custom().length !== 0) {
                throw new Error('replace con lista vacía debe vaciar las medidas');
              }
              const before = changes;
              CADE.Profile.apply(plan);
              if (CADE.Sheets.custom().length !== 2 ||
                  CADE.Sheets.custom()[1].id !== 'own-640x360') {
                throw new Error('Aplicar el perfil no restaura las medidas propias');
              }
              if (changes <= before) {
                throw new Error('Cambiar las medidas debe avisar por el bus');
              }

              /* Lectura defensiva: rotas, estándar y duplicadas se descartan con aviso. */
              const mixed = CADE.Profile.normalize({
                format: 'mandolab-ajustes',
                version: 1,
                sheets: [
                  { name: 'Rota', width: 'x', height: 200 },
                  { name: 'A4', width: 297, height: 210 },
                  { name: 'Primera', width: 480, height: 300 },
                  { name: 'Otra', width: 480, height: 300 }
                ]
              });
              if (!mixed.ok || mixed.sheets.length !== 1 ||
                  mixed.sheets[0].name !== 'Primera' || mixed.sheets[0].id !== 'own-480x300') {
                throw new Error('La importación debe sanear las medidas: ' + JSON.stringify(mixed.sheets));
              }
              if (!mixed.ignored.some(function (item) { return /medida/.test(item); })) {
                throw new Error('Las medidas descartadas deben avisarse en ignored');
              }
              const notList = CADE.Profile.normalize({
                format: 'mandolab-ajustes', version: 1, sheets: 'nada'
              });
              if (!notList.ok || 'sheets' in notList || notList.ignored.indexOf('medidas propias de hoja') === -1) {
                throw new Error('Una lista que no es array debe ignorarse sin tocar lo guardado');
              }

              /* Un perfil anterior sin medidas no toca las guardadas; una lista con
                 entradas pero ninguna válida tampoco las borra; una lista vacía sí. */
              const old = CADE.Profile.normalize({
                format: 'mandolab-ajustes', version: 1, appearance: { theme: 'dark' }
              });
              if (!old.ok || 'sheets' in old) {
                throw new Error('Un perfil anterior no debe traer medidas propias');
              }
              CADE.Profile.apply(old);
              if (CADE.Sheets.custom().length !== 2) {
                throw new Error('Un perfil anterior no debe borrar las medidas guardadas');
              }
              const onlyBad = CADE.Profile.normalize({
                format: 'mandolab-ajustes', version: 1,
                sheets: [{ name: 'Mala', width: -1, height: 20 }]
              });
              if ('sheets' in onlyBad) {
                throw new Error('Una lista sin medidas válidas no debe vaciar lo guardado');
              }
              CADE.Profile.apply(onlyBad);
              if (CADE.Sheets.custom().length !== 2) {
                throw new Error('Un perfil con medidas rotas no debe borrar las guardadas');
              }
              CADE.Profile.apply(CADE.Profile.normalize({
                format: 'mandolab-ajustes', version: 1, sheets: []
              }));
              if (CADE.Sheets.custom().length !== 0) {
                throw new Error('Una lista vacía explícita debe vaciar las medidas guardadas');
              }
            } finally {
              CADE.util.bus.off('sheets:change', onChange);
              if (backupSheets === null) window.localStorage.removeItem(sheetsKey);
              else window.localStorage.setItem(sheetsKey, backupSheets);
              CADE.Shortcuts.apply(savedShortcuts);
            }

            return 'las medidas propias viajan, se sustituyen y las inválidas se descartan';
          }
        },
        {
          name: 'El perfil recuerda los paneles plegados',
          run: function () {
            if (!CADE.Profile || !CADE.Panels) {
              throw new Error('Falta CADE.Profile o CADE.Panels');
            }

            CADE.Panels.init();
            const key = CADE.Panels.KEY || 'mandolab.paneles';
            let backup = null;
            try {
              backup = window.localStorage.getItem(key);
            } catch (error) {
              backup = null;
            }
            let changes = 0;
            const onChange = function () { changes += 1; };
            CADE.util.bus.on('panels:change', onChange);

            try {
              CADE.Panels.set('palette', true);
              CADE.Panels.set('inspector', true);
              CADE.Panels.set('palette', false);

              /* El perfil lleva el estado de los dos paneles y sobrevive a la ida y vuelta. */
              const profile = CADE.Profile.build();
              if (!profile.panels || profile.panels.palette !== 'closed' ||
                  profile.panels.inspector !== 'open') {
                throw new Error('El perfil no lleva los paneles: ' + JSON.stringify(profile.panels));
              }
              const plan = CADE.Profile.normalize(JSON.parse(CADE.Profile.toJson(profile)));
              if (!plan.ok || !plan.panels || plan.panels.palette !== 'closed' ||
                  plan.panels.inspector !== 'open') {
                throw new Error('Los paneles no sobreviven a la ida y vuelta');
              }

              /* Aplicar sustituye el estado, actualiza los atributos y avisa una sola vez. */
              CADE.Panels.set('palette', true);
              CADE.Panels.set('inspector', false);
              const before = changes;
              CADE.Profile.apply(plan);
              if (CADE.Panels.isOpen('palette') || !CADE.Panels.isOpen('inspector')) {
                throw new Error('Aplicar el perfil no restaura los paneles');
              }
              if (document.documentElement.getAttribute('data-palette') !== 'closed' ||
                  document.documentElement.getAttribute('data-inspector') !== 'open') {
                throw new Error('Los atributos de los paneles no se actualizan');
              }
              const stored = JSON.parse(window.localStorage.getItem(key) || '{}');
              if (stored.palette !== 'closed' || stored.inspector !== 'open') {
                throw new Error('El estado de los paneles no se guarda al importar');
              }
              if (changes - before !== 1) {
                throw new Error('Importar los paneles debe avisar una sola vez');
              }

              /* Lectura defensiva: lo roto se avisa y no cambia nada; lo parcial aplica lo válido. */
              const notObj = CADE.Profile.normalize({
                format: 'mandolab-ajustes', version: 1, panels: 'nada'
              });
              if (!notObj.ok || 'panels' in notObj ||
                  notObj.ignored.indexOf('estado de los paneles') === -1) {
                throw new Error('Unos paneles que no son objeto deben ignorarse');
              }
              const onlyBad = CADE.Profile.normalize({
                format: 'mandolab-ajustes', version: 1, panels: { palette: 'raro' }
              });
              if ('panels' in onlyBad || onlyBad.ignored.indexOf('estado de los paneles') === -1) {
                throw new Error('Un estado raro no debe cambiar los paneles');
              }
              const mixed = CADE.Profile.normalize({
                format: 'mandolab-ajustes', version: 1,
                panels: { palette: 'closed', inspector: 'raro' }
              });
              if (!mixed.panels || mixed.panels.palette !== 'closed' || 'inspector' in mixed.panels ||
                  mixed.ignored.indexOf('estado de los paneles') === -1) {
                throw new Error('Los paneles válidos deben aplicarse y los rotos avisarse');
              }
              CADE.Panels.set('palette', true);
              CADE.Panels.set('inspector', false);
              CADE.Profile.apply(mixed);
              if (CADE.Panels.isOpen('palette') || CADE.Panels.isOpen('inspector')) {
                throw new Error('Aplicar los paneles parciales no debe mover los que faltan');
              }

              /* Un perfil anterior sin paneles no toca cómo están; un objeto vacío tampoco. */
              const old = CADE.Profile.normalize({
                format: 'mandolab-ajustes', version: 1, appearance: { theme: 'dark' }
              });
              if ('panels' in old) throw new Error('Un perfil anterior no debe traer paneles');
              CADE.Panels.set('palette', false);
              CADE.Panels.set('inspector', true);
              CADE.Profile.apply(old);
              if (CADE.Panels.isOpen('palette') || !CADE.Panels.isOpen('inspector')) {
                throw new Error('Un perfil anterior no debe tocar los paneles');
              }
              const empty = CADE.Profile.normalize({
                format: 'mandolab-ajustes', version: 1, panels: {}
              });
              if ('panels' in empty) throw new Error('Un objeto vacío no debe cambiar los paneles');
              if (Object.keys(CADE.Panels.sanitize(null)).length !== 0) {
                throw new Error('sanitize debe devolver un objeto limpio');
              }
            } finally {
              CADE.util.bus.off('panels:change', onChange);
              try {
                CADE.Panels.set('palette', true);
                CADE.Panels.set('inspector', true);
                if (backup === null) window.localStorage.removeItem(key);
                else window.localStorage.setItem(key, backup);
              } catch (error) {
                // Sin almacenamiento no hay nada que restaurar.
              }
            }

            return 'los paneles viajan en el perfil, se sustituyen y lo roto no cambia nada';
          }
        },
        {
          name: 'Eventos de puntero',
          run: function () {
            if (!('PointerEvent' in window)) throw new Error('Sin PointerEvent');
            return 'Ratón, táctil y lápiz';
          }
        },
        {
          name: 'JavaScript moderno (ES2020)',
          run: function () {
            const value = new Function(
              'const data = { a: { b: 2 } }; return data?.a?.b ?? 0;'
            )();
            if (value !== 2) throw new Error('El encadenamiento opcional no funcionó');
            return 'Encadenamiento opcional y operador ??';
          }
        },
        {
          name: 'Tema del sistema',
          run: function () {
            if (typeof window.matchMedia !== 'function') throw new Error('Sin matchMedia');
            return 'Detección de tema claro/oscuro';
          }
        },
  );
})(window);
