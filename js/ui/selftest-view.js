/* MandoLab · comprobaciones del editor: solapes, mandos, colores y numeración de cables (fase 66) */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };
  tests.checks.push(
        {
          name: 'Las piezas solapadas se avisan',
          run: function () {
            const editor = CADE.Editor;
            const project = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Solapes' },
              components: [
                { id: 'a1', type: 'lampara', x: 100, y: 100, label: 'H1' },
                { id: 'a2', type: 'lampara', x: 120, y: 140, label: 'H2' },
                /* Pegada por el borde a la anterior: todavía se lee. */
                { id: 'a3', type: 'lampara', x: 160, y: 140, label: 'H3' },
                /* Lejos de todas. */
                { id: 'a4', type: 'lampara', x: 400, y: 100, label: 'H4' },
                /* Alto y estrecho: al girarlo cambia el área que ocupa. */
                { id: 'a5', type: 'magnetotermico', x: 500, y: 300, label: 'Q1' },
                { id: 'a6', type: 'lampara', x: 585, y: 310, label: 'H6' }
              ],
              wires: []
            });

            editor.load(project);

            try {
              const marked = editor.overlapIds();

              if (marked.indexOf('a1') === -1 || marked.indexOf('a2') === -1) {
                throw new Error('Dos piezas encima deben marcarse');
              }

              ['a3', 'a4', 'a5', 'a6'].forEach(function (id) {
                if (marked.indexOf(id) !== -1) {
                  throw new Error('Tocar el borde o estar lejos no es solape: ' + id);
                }
              });

              /* Al separarlas, el aviso desaparece solo. */
              editor.updateComponent('a2', { x: 300, y: 300 });
              if (editor.overlapIds().length) throw new Error('El aviso no se retiró al separarlas');

              /* Girar cambia el rectángulo: ahora sí pisa a la lámpara vecina. */
              editor.updateComponent('a5', { rotation: 90 });
              const rotated = editor.overlapIds();
              if (rotated.indexOf('a5') === -1 || rotated.indexOf('a6') === -1) {
                throw new Error('Al girar, el rectángulo nuevo debe contar: ' + rotated);
              }

              const html = CADE.EditorRender.componentMarkup(
                editor.findComponent('a5'), false, { overlap: true }
              );
              if (html.indexOf('is-overlap') === -1 || html.indexOf('overlap-box') === -1) {
                throw new Error('La pieza solapada debe dibujar su marco');
              }
            } finally {
              editor.reset();
            }

            return 'Marca las piezas que se pisan, cuenta el giro y se retira al separarlas';
          }
        },
        {
          name: 'Los mandos se anuncian al seleccionarlos',
          run: function () {
            const editor = CADE.Editor;
            const project = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Mandos' },
              components: [
                { id: 'q1', type: 'interruptor', x: 100, y: 100, label: 'Q1' },
                { id: 'h1', type: 'lampara', x: 300, y: 100, label: 'H1' }
              ],
              wires: []
            });

            editor.load(project);

            try {
              const switchHtml = CADE.EditorRender.componentMarkup(
                editor.findComponent('q1'), false, {}
              );

              if (switchHtml.indexOf('is-mando') === -1) {
                throw new Error('El interruptor debe marcarse como mando');
              }

              if (switchHtml.indexOf('<title>') === -1 || switchHtml.indexOf('clic') === -1) {
                throw new Error('El mando debe explicar en su tooltip cómo se acciona');
              }

              const lampHtml = CADE.EditorRender.componentMarkup(
                editor.findComponent('h1'), false, {}
              );

              if (lampHtml.indexOf('is-mando') !== -1) {
                throw new Error('Una lámpara no es un mando');
              }

              let status = '';
              const off = CADE.bus.on('editor:status', function (payload) {
                status = payload.text;
              });
              editor.selectOnly('q1');
              off();

              if (status.indexOf('un clic') === -1) {
                throw new Error('La barra de estado no explica cómo se acciona: ' + status);
              }
            } finally {
              editor.reset();
            }

            return 'Tooltip en el lienzo y pista en la barra para interruptor, pulsador y sensores';
          }
        },
        {
          name: 'Color de cable según el conductor',
          run: function () {
            const project = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Conductores' },
              components: [
                { id: 'c-1', type: 'fuente-1f', x: 100, y: 100, label: 'G1' },
                { id: 'c-2', type: 'fuente-1f', x: 300, y: 100, label: 'G2' }
              ],
              wires: [
                {
                  id: 'w-l', points: [[140, 120], [340, 120]],
                  from: { component: 'c-1', terminal: 'L' },
                  to: { component: 'c-2', terminal: 'L' }
                },
                {
                  id: 'w-n', points: [[140, 160], [340, 160]],
                  from: { component: 'c-1', terminal: 'N' },
                  to: { component: 'c-2', terminal: 'N' }
                },
                {
                  id: 'w-pe', points: [[140, 200], [340, 200]],
                  from: { component: 'c-1', terminal: 'PE' },
                  to: { component: 'c-2', terminal: 'PE' }
                }
              ]
            });

            const snapshot = CADE.engine.solve(project, {}, null);
            const colors = CADE.WireColors;

            if (!colors) throw new Error('Falta CADE.WireColors');
            if (colors.of(project.wires[0], snapshot) !== 'l1') {
              throw new Error('La fase no se pinta como L1');
            }
            if (colors.of(project.wires[1], snapshot) !== 'n') {
              throw new Error('El neutro no se pinta como N');
            }
            if (colors.of(project.wires[2], snapshot) !== 'pe') {
              throw new Error('La tierra no se pinta como PE');
            }
            if (colors.of(project.wires[0], null) !== '') {
              throw new Error('Sin simulación no debe haber color de conductor');
            }
            if (!colors.label('pe')) throw new Error('Falta la etiqueta del conductor');

            return 'Fase L1, neutro y tierra reciben su color; sin simulación, ninguno';
          }
        },
        {
          name: 'Flujo animado en los cables',
          run: function () {
            const render = CADE.EditorRender;
            const wire = { id: 'w-1', points: [[0, 0], [100, 0]] };

            const current = { voltage: 230, current: 0.26, direction: 1, angle: 0 };
            const live = render.wireMarkup(wire, false, true, 'l1', 1, null, current);
            if (live.indexOf('wire-flow') === -1) {
              throw new Error('El cable con corriente no lleva la guía animada');
            }
            const back = render.wireMarkup(wire, false, true, 'n', 1, null,
              { voltage: 0, current: 0.26, direction: -1, angle: 0 });
            if (back.indexOf('is-reverse') === -1) throw new Error('El retorno no se invierte');
            if (render.wireMarkup(wire, false, true, 'l1').indexOf('wire-flow') !== -1) {
              throw new Error('En tensión sin corriente no debe haber flujo');
            }

            const rest = render.wireMarkup(wire, false, false, '');
            if (rest.indexOf('wire-flow') !== -1) {
              throw new Error('Sin simulación no debe haber flujo');
            }

            const earth = render.wireMarkup(wire, false, false, 'pe');
            if (earth.indexOf('wire-flow') !== -1) {
              throw new Error('La tierra no debe llevar flujo animado');
            }

            return 'Solo se mueven los puntos donde pasa corriente y en su sentido';
          }
        },
        {
          name: 'Ajustes de acento, letra y cables',
          run: function () {
            const settings = CADE.Settings;
            if (!settings) throw new Error('Falta CADE.Settings');

            const root = document.documentElement;
            const previous = {
              accent: root.getAttribute('data-accent'),
              font: root.getAttribute('data-font'),
              wires: root.getAttribute('data-wire-colors')
            };

            try {
              settings.setAccent('azul', false);
              if (root.getAttribute('data-accent') !== 'azul') {
                throw new Error('El acento no se aplica');
              }

              settings.setFont('humanista', false);
              if (root.getAttribute('data-font') !== 'humanista') {
                throw new Error('La tipografía no se aplica');
              }

              settings.setWireColors(false, false);
              if (settings.wireColors() !== false) {
                throw new Error('El color de cables no se desactiva');
              }
              if (root.getAttribute('data-wire-colors') !== 'mono') {
                throw new Error('Falta el atributo de cables en mono');
              }

              const accent = getComputedStyle(root).getPropertyValue('--accent').trim();
              if (!accent) throw new Error('El navegador no resuelve el token de acento');
            } finally {
              settings.setAccent(previous.accent || 'teal', false);
              settings.setFont(previous.font || 'sistema', false);
              settings.setWireColors(previous.wires !== 'mono', false);
            }

            return 'Acento, tipografía y color de cables se aplican al instante';
          }
        },
        {
          name: 'Los cables llevan su número',
          run: function () {
            const render = CADE.EditorRender;
            const project = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Numeración' },
              components: [],
              wires: [
                { id: 'w-1', points: [[100, 100], [180, 100]], from: null, to: null },
                { id: 'w-2', points: [[300, 40], [300, 140]], from: null, to: null }
              ]
            });

            const first = render.wireMarkup(project.wires[0], false, false, '', 1);
            if (first.indexOf('class="wire-number"') === -1) {
              throw new Error('El cable 1 no lleva número');
            }
            if (!/>1<\/text>/.test(first)) throw new Error('El número del cable no es 1');
            if (first.indexOf('Cable 1') === -1) {
              throw new Error('El tooltip no recuerda el número');
            }

            const horizontal = render.wireLabelPoint([{ x: 100, y: 100 }, { x: 180, y: 100 }]);
            if (horizontal.x !== 140 || horizontal.y !== 94 || horizontal.anchor !== 'middle') {
              throw new Error('El número no se centra sobre el tramo horizontal');
            }

            const vertical = render.wireLabelPoint([{ x: 300, y: 40 }, { x: 300, y: 140 }]);
            if (vertical.x !== 308 || vertical.y !== 93 || vertical.anchor !== 'start') {
              throw new Error('El número no se aparta del tramo vertical');
            }

            if (render.wireMarkup(project.wires[0], false, false, '', null)
              .indexOf('wire-number') !== -1) {
              throw new Error('Sin número no debe dibujarse la etiqueta');
            }

            /* El mismo número que la lista de piezas y cables. */
            const inventory = CADE.PartsList.inventory(project);
            if (inventory.wires[0].number !== 1 || inventory.wires[1].number !== 2) {
              throw new Error('La lista numera los cables de otra forma');
            }

            /* La exportación numera igual y el PDF escribe el número. */
            const built = CADE.io.exporter.build(project, { frame: false });
            if (built.svg.indexOf('class="wire-number"') === -1 ||
                built.svg.indexOf('>2</text>') === -1) {
              throw new Error('El SVG exportado no numera los cables');
            }
            const sheet = CADE.io.pdfSvg.page(built.svg);
            if (sheet.content.indexOf('(1) Tj') === -1) {
              throw new Error('El PDF no escribe el número del cable');
            }

            const settings = CADE.Settings;
            const root = document.documentElement;
            const previous = root.getAttribute('data-wire-numbers');

            try {
              settings.setWireNumbers(false, false);
              if (settings.wireNumbers() !== false ||
                  root.getAttribute('data-wire-numbers') !== 'off') {
                throw new Error('La casilla de numeración no se apaga');
              }
              const plain = CADE.io.exporter.build(project, { frame: false }).svg;
              if (plain.indexOf('class="wire-number"') !== -1) {
                throw new Error('La exportación no respeta los números ocultos');
              }
            } finally {
              settings.setWireNumbers(previous !== 'off', false);
            }

            return 'Cable 1 y 2 en el lienzo, la lista, el SVG y el PDF';
          }
        },
        {
          name: 'El número del cable esquiva el dibujo',
          run: function () {
            const labels = CADE.WireLabels;
            const render = CADE.EditorRender;
            if (!labels || typeof labels.place !== 'function') {
              throw new Error('Falta CADE.WireLabels');
            }

            const horizontal = [{ id: 'w-1', points: [[0, 100], [200, 100]] }];
            const bare = labels.place(horizontal, []);
            if (!bare[0] || bare[0].x !== 100 || bare[0].y !== 94 ||
                bare[0].anchor !== 'middle') {
              throw new Error('Sin obstáculos el número no va al centro del tramo');
            }

            /* Una pieza justo encima del centro aparta el número. */
            const obstacle = { x: 90, y: 80, w: 20, h: 20 };
            const moved = labels.place(horizontal, [obstacle]);
            if (moved[0].x === 100 || labels.intersects(moved[0].rect, obstacle)) {
              throw new Error('El número no se aparta de la pieza');
            }

            /* Otro cable por encima obliga a escribir debajo del propio. */
            const pair = labels.place([
              { id: 'w-1', points: [[0, 100], [200, 100]] },
              { id: 'w-2', points: [[0, 94], [200, 94]] }
            ], []);
            if (pair[0].y !== 112 || pair[0].x !== 100) {
              throw new Error('El número no se aparta del otro cable');
            }

            /* Dos cables iguales no comparten número encima del mismo tramo. */
            const twins = labels.place([
              { id: 'w-1', points: [[0, 100], [200, 100]] },
              { id: 'w-2', points: [[0, 100], [200, 100]] }
            ], []);
            if (twins[1].x === twins[0].x ||
                labels.intersects(twins[0].rect, twins[1].rect)) {
              throw new Error('Dos números se montan uno sobre otro');
            }

            /* El punto se puede pasar al marcado y la exportación lo respeta. */
            const custom = render.wireMarkup(
              { id: 'w-1', points: [[0, 100], [200, 100]] }, false, false, '', 1,
              { x: 42, y: 48, anchor: 'end' }
            );
            if (custom.indexOf('x="42" y="48" text-anchor="end"') === -1) {
              throw new Error('El marcado no usa el punto indicado');
            }

            const project = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Números sin choques' },
              components: [],
              wires: [
                { id: 'w-1', points: [[0, 100], [200, 100]], from: null, to: null },
                { id: 'w-2', points: [[0, 100], [200, 100]], from: null, to: null }
              ]
            });
            const built = CADE.io.exporter.build(project, { frame: false }).svg;
            if (built.indexOf('>1</text>') === -1 ||
                built.indexOf('x="70" y="94"') === -1) {
              throw new Error('La exportación no aparta el número del segundo cable');
            }

            return 'El número se aparta de piezas, cables y otros números';
          }
        },
        {
          name: 'Lecturas de medidas movibles y ocultables',
          run: function () {
            const render = CADE.EditorRender;
            const wire = { id: 'w-1', points: [[0, 100], [200, 100]] };
            const current = { voltage: 230, current: 0.26, direction: 1, angle: 0 };
            const base = render.wireMarkup(wire, false, true, 'l1', 1, null, current);
            if (base.indexOf('wire-measure" x="100" y="112"') === -1) {
              throw new Error('La lectura no parte del centro del tramo');
            }
            const moved = render.wireMarkup(Object.assign({}, wire, { measure: { dx: 20, dy: -10 } }),
              false, true, 'l1', 1, null, current);
            if (moved.indexOf('wire-measure is-manual" x="120" y="102"') === -1) {
              throw new Error('La lectura no se mueve a mano');
            }
            const hidden = render.wireMarkup(Object.assign({}, wire, { measure: { hidden: true } }),
              false, true, 'l1', 1, null, current);
            if (hidden.indexOf('wire-measure is-hidden') === -1) throw new Error('La lectura oculta no se marca');
            if (base.indexOf('is-hidden') !== -1) throw new Error('Sin ocultar no debe llevar la clase');

            const project = CADE.io.project.normalize({
              format: 'mandolab', version: 1, meta: { name: 'Lecturas' }, components: [],
              wires: [
                { id: 'w-1', points: [[0, 100], [200, 100]], measure: { dx: 20, dy: -10, hidden: true } },
                { id: 'w-2', points: [[0, 100], [200, 100]], measure: { dx: 'x', dy: 0 } },
                { id: 'w-3', points: [[0, 100], [200, 100]], measure: { hidden: 'sí' } }
              ]
            });
            const first = project.wires[0].measure;
            if (!first || first.dx !== 20 || first.dy !== -10 || first.hidden !== true) {
              throw new Error('No guarda la lectura movida y oculta');
            }
            if (project.wires[1].measure || project.wires[2].measure) {
              throw new Error('Acepta ajustes de lectura sin sentido');
            }

            /* Editor: doble clic oculta o muestra y el botón recupera todas. */
            const Editor = CADE.Editor;
            Editor.load(project);
            if (Editor.toggleWireMeasure('w-1') !== false || Editor.findWire('w-1').measure.hidden) {
              throw new Error('No vuelve a mostrar la lectura oculta');
            }
            if (Editor.toggleWireMeasure('w-1') !== true) throw new Error('No oculta la lectura');
            if (Editor.clearHiddenMeasures() !== 1 || Editor.findWire('w-1').measure.hidden) {
              throw new Error('No recupera todas las ocultas');
            }
            if (Editor.findWire('w-1').measure.dx !== 20) {
              throw new Error('Al recuperar pierde el desplazamiento manual');
            }
            Editor.reset();
            return 'Se arrastra, se oculta con doble clic y se recupera sin perder su sitio';
          }
        },
  );
})(window);
