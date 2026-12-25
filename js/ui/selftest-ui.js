/* MandoLab · comprobaciones del editor: cableado guiado, unión en T, paneles, atajos y perfil (fase 66) */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };
  tests.checks.push(
        {
          name: 'Cableado guiado: bornes libres y ocupados',
          run: function () {
            if (typeof CADE.Editor.wiredTerminals !== 'function') {
              throw new Error('Falta Editor.wiredTerminals');
            }

            CADE.Editor.load(CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Cableado guiado' },
              components: [
                { id: 'c1', type: 'bobina-contactor', x: 100, y: 100, label: 'KM1', device: 'KM1' },
                { id: 'c2', type: 'lampara', x: 300, y: 100, label: 'H1' }
              ],
              wires: [
                {
                  id: 'w1', points: [[100, 100], [300, 100]],
                  from: { component: 'c1', terminal: 'A1' },
                  to: { component: 'c2', terminal: '1' }
                }
              ]
            }));

            /* Solo los bornes tocados por un cable cuentan como ocupados. */
            const taken = CADE.Editor.wiredTerminals();
            if (!taken.has('c1:A1') || !taken.has('c2:1')) {
              throw new Error('Los bornes cableados no se reconocen');
            }
            if (taken.has('c1:A2') || taken.has('c2:2')) {
              throw new Error('Un borne libre aparece como ocupado');
            }

            const bobina = CADE.Editor.findComponent('c1');
            const lampara = CADE.Editor.findComponent('c2');

            /* Con un cable en curso desde A2, la bobina marca su origen y el
               resto de bornes libres llevan anillo. */
            const guide = { origin: { component: 'c1', terminal: 'A2' }, taken: taken };
            const bobinaHtml = CADE.EditorRender.terminalsMarkup(bobina, [], guide);
            if (bobinaHtml.indexOf('terminal-ring is-origin') === -1 ||
                bobinaHtml.indexOf('terminal-dot is-origin') === -1) {
              throw new Error('El borne de origen del cable no se marca');
            }

            /* En la lámpara, el borne 1 (con cable) se atenúa y el 2 (libre)
               lleva anillo. */
            const lamparaHtml = CADE.EditorRender.terminalsMarkup(lampara, [], guide);
            if (lamparaHtml.indexOf('terminal-dot is-taken') === -1) {
              throw new Error('El borne con cable no se atenúa');
            }
            if (lamparaHtml.indexOf('terminal-dot is-free') === -1 ||
                lamparaHtml.indexOf('terminal-ring') === -1) {
              throw new Error('El borne libre no se destaca');
            }
            if (lamparaHtml.indexOf('ya tiene cable') === -1 ||
                lamparaHtml.indexOf('libre') === -1) {
              throw new Error('El tooltip no explica el estado del borne');
            }

            /* Sin cable en curso no se resalta ningún borne. */
            const plain = CADE.EditorRender.terminalsMarkup(lampara, [], null);
            if (plain.indexOf('terminal-ring') !== -1 ||
                plain.indexOf('is-free') !== -1 || plain.indexOf('is-taken') !== -1) {
              throw new Error('Sin cable en curso no debe haber guía');
            }

            /* La barra de estado avisa de la guía mientras se cablea. */
            return 'Los bornes libres se rodean y los ocupados se atenúan';
          }
        },
        {
          name: 'Cablear en T sobre un cable',
          run: function () {
            if (typeof CADE.Editor.junctionPlan !== 'function' ||
                typeof CADE.Editor.junctionApply !== 'function') {
              throw new Error('Falta la unión en T del editor');
            }

            CADE.Editor.load(CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Unión en T' },
              components: [
                { id: 'g1', type: 'fuente-1f', x: 100, y: 100, label: 'G1' },
                { id: 'h1', type: 'lampara', x: 400, y: 100, label: 'H1' }
              ],
              wires: [
                {
                  id: 'w1',
                  points: [[180, 140], [180, 100], [420, 100]],
                  from: { component: 'g1', terminal: 'L' },
                  to: { component: 'h1', terminal: '1' }
                },
                {
                  id: 'wn',
                  points: [[420, 180], [180, 180]],
                  from: { component: 'h1', terminal: '2' },
                  to: { component: 'g1', terminal: 'N' }
                }
              ]
            }));

            /* El clic cae a 4 px del tramo horizontal: el punto se pega a la
               rejilla y la unión se prepara sin tocar nada todavía. */
            const info = CADE.Editor.junctionPlan('w1', { x: 300, y: 104 });
            if (!info) throw new Error('No se encuentra el punto de la unión');
            if (info.point.x !== 300 || info.point.y !== 100) {
              throw new Error('El punto de unión no cae en la rejilla');
            }
            if (info.rotation !== 270 && info.rotation !== 90) {
              throw new Error('El borne no se aparta de un cable horizontal');
            }
            if (CADE.Editor.project().wires.length !== 2 ||
                CADE.Editor.project().components.length !== 2) {
              throw new Error('Preparar la unión no debe tocar el esquema');
            }

            const junction = CADE.Editor.junctionApply(info);
            if (!junction || junction.type !== 'borne') {
              throw new Error('No se colocó el borne de unión');
            }

            const point = CADE.EditorRender.terminalPoint(junction, '1');
            if (!point || point.x !== 300 || point.y !== 100) {
              throw new Error('El borne 1 no cae en el punto de unión');
            }

            const wires = CADE.Editor.project().wires;
            if (wires.length !== 3) throw new Error('El cable no se partió en dos');

            const halves = wires.filter(function (wire) {
              return (wire.from && wire.from.component === junction.id) ||
                (wire.to && wire.to.component === junction.id);
            });
            if (halves.length !== 2) throw new Error('Las dos mitades no acaban en el borne');
            halves.forEach(function (wire) {
              const end = wire.from && wire.from.component === junction.id ? wire.from : wire.to;
              if (end.terminal !== '1') {
                throw new Error('Una mitad no acaba en el borne 1');
              }
            });
            if (!halves.some(function (wire) {
              return wire.from && wire.from.component === 'g1' && wire.from.terminal === 'L';
            }) || !halves.some(function (wire) {
              return wire.to && wire.to.component === 'h1' && wire.to.terminal === '1';
            })) {
              throw new Error('Las mitades no conservan los extremos del cable');
            }

            /* La tercera rama es el cable que estaba en curso: termina también
               en el borne 1 y la lámpara sigue en tensión. */
            wires.push({
              id: 'wt',
              points: [[180, 140], [300, 140], [300, 100]],
              from: { component: 'g1', terminal: 'L' },
              to: { component: junction.id, terminal: '1' }
            });

            const snapshot = CADE.engine.solve(CADE.Editor.project(), {}, null);
            if (!snapshot.energized.h1) {
              throw new Error('La lámpara no se enciende a través de la unión');
            }
            if (!(snapshot.maskOf(junction.id, '1') & CADE.engine.PHASE.L1)) {
              throw new Error('El borne 1 no lleva la fase');
            }

            /* Ni en el extremo del cable ni junto a un terminal real se
               inventa una unión: ahí manda el terminal. */
            const secondHalf = halves.filter(function (wire) {
              return wire.to && wire.to.component === 'h1';
            })[0];
            if (CADE.Editor.junctionPlan(secondHalf.id, { x: 320, y: 100 })) {
              throw new Error('La unión no debe nacer junto a otro borne');
            }
            if (CADE.Editor.junctionPlan('w1', { x: 300, y: 500 })) {
              throw new Error('Fuera de un cable no hay unión');
            }

            return 'El cable se parte en dos y las tres ramas conducen por el borne 1';
          }
        },
        {
          name: 'Los paneles se pliegan y se recuerdan',
          run: function () {
            if (!CADE.Panels) throw new Error('Falta CADE.Panels');

            CADE.Panels.init();

            const key = 'mandolab.paneles';
            let saved = null;
            try {
              saved = window.localStorage.getItem(key);
            } catch (error) {
              saved = null;
            }

            function stored() {
              try {
                return JSON.parse(window.localStorage.getItem(key) || '{}');
              } catch (error) {
                return {};
              }
            }

            try {
              /* Se parte de los dos abiertos, sin tocar lo que hubiera. */
              CADE.Panels.set('palette', true);
              CADE.Panels.set('inspector', true);

              CADE.Panels.set('palette', false);
              if (document.documentElement.getAttribute('data-palette') !== 'closed') {
                throw new Error('El catálogo no se pliega');
              }
              if (CADE.Panels.isOpen('palette')) {
                throw new Error('El catálogo sigue abierto');
              }

              const afterClose = stored();
              if (afterClose.palette !== 'closed' || afterClose.inspector !== 'open') {
                throw new Error('El estado no se guarda en el navegador');
              }

              CADE.Panels.toggle('palette');
              if (!CADE.Panels.isOpen('palette')) {
                throw new Error('El catálogo no vuelve a abrirse');
              }
              if (document.documentElement.getAttribute('data-palette') !== 'open') {
                throw new Error('El atributo del catálogo no se actualiza');
              }

              /* Los dos paneles son independientes: plegar uno no toca el otro. */
              CADE.Panels.toggle('inspector');
              if (CADE.Panels.isOpen('inspector')) {
                throw new Error('Las propiedades no se pliegan');
              }
              if (!CADE.Panels.isOpen('palette')) {
                throw new Error('Plegar las propiedades cerró el catálogo');
              }
              if (document.documentElement.getAttribute('data-inspector') !== 'closed') {
                throw new Error('El atributo de las propiedades no se actualiza');
              }
            } finally {
              CADE.Panels.set('palette', true);
              CADE.Panels.set('inspector', true);
              try {
                if (saved === null) window.localStorage.removeItem(key);
                else window.localStorage.setItem(key, saved);
              } catch (error) {
                // Sin almacenamiento no hay nada que restaurar.
              }
            }

            return 'Cada panel se pliega solo, el lienzo gana el sitio y el estado se guarda';
          }
        },
        {
          name: 'Atajos: normalización y conflictos',
          run: function () {
            if (!CADE.Shortcuts) throw new Error('Falta CADE.Shortcuts');

            /* No se tocan los atajos del usuario: se guardan, se prueban los de
               fábrica y se devuelven al terminar. */
            const saved = CADE.Shortcuts.serialize();

            try {
              CADE.Shortcuts.reset();

              if (CADE.Shortcuts.normalizeBinding('ctrl + shift + z') !== 'Ctrl+Shift+Z') {
                throw new Error('No se normaliza Ctrl+Mayús+Z');
              }
              if (CADE.Shortcuts.normalizeBinding('supr') !== 'Delete') {
                throw new Error('No se traduce Supr');
              }
              if (CADE.Shortcuts.normalizeBinding('ctrl+') !== null) {
                throw new Error('Se aceptó una combinación sin tecla');
              }
              if (CADE.Shortcuts.bindingOf('guardar') !== 'Ctrl+S') {
                throw new Error('El atajo de guardar no es el de siempre');
              }

              const action = CADE.Shortcuts.actionFor({
                key: 's', ctrlKey: true, altKey: false, shiftKey: false
              });
              if (action !== 'guardar') throw new Error('Ctrl+S no resuelve a guardar');

              const conflict = CADE.Shortcuts.set('guardar', 'Ctrl+O');
              if (conflict.ok || conflict.reason !== 'conflict' || conflict.withId !== 'abrir') {
                throw new Error('No se detectó el conflicto con abrir');
              }

              const reserved = CADE.Shortcuts.set('guardar', 'Escape');
              if (reserved.ok || reserved.reason !== 'reserved') {
                throw new Error('No se rechazó una tecla reservada');
              }

              const custom = CADE.Shortcuts.set('guardar', 'Ctrl+Shift+G');
              if (!custom.ok || CADE.Shortcuts.bindingOf('guardar') !== 'Ctrl+Shift+G') {
                throw new Error('No se guardó el atajo personalizado');
              }

              CADE.Shortcuts.reset();
              if (CADE.Shortcuts.bindingOf('guardar') !== 'Ctrl+S') {
                throw new Error('Restablecer no devuelve el atajo de siempre');
              }
            } finally {
              CADE.Shortcuts.apply(saved);
            }

            return 'Ctrl+Mayús+Z, Supr, conflicto y tecla reservada';
          }
        },
        {
          name: 'Perfil de interfaz: ida y vuelta',
          run: function () {
            if (!CADE.Profile) throw new Error('Falta CADE.Profile');

            const saved = CADE.Shortcuts.serialize();

            try {
              CADE.Shortcuts.reset();

              const profile = CADE.Profile.build();
              if (profile.format !== 'mandolab-ajustes' || profile.version !== 1) {
                throw new Error('La cabecera del perfil no es válida');
              }
              if (!profile.shortcuts || !profile.shortcuts.guardar) {
                throw new Error('El perfil no lleva los atajos');
              }

              const plan = CADE.Profile.normalize(JSON.parse(CADE.Profile.toJson(profile)));
              if (!plan.ok) throw new Error('El perfil propio no se valida');
              if (plan.appearance.accent !== CADE.Settings.accent()) {
                throw new Error('El acento no sobrevive a la ida y vuelta');
              }
              if (plan.shortcuts.guardar !== 'Ctrl+S') {
                throw new Error('El atajo de guardar no sobrevive');
              }

              const foreign = CADE.Profile.normalize({ format: 'mandolab', version: 1 });
              if (foreign.ok) throw new Error('Se aceptó un proyecto como perfil');

              const future = CADE.Profile.normalize({ format: 'mandolab-ajustes', version: 2 });
              if (future.ok) throw new Error('Se aceptó un perfil de otra versión');
            } finally {
              CADE.Shortcuts.apply(saved);
            }

            return 'Tema, aspecto y atajos viajan; lo ajeno se rechaza';
          }
        },
  );
})(window);
