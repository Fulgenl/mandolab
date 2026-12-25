/* MandoLab · comprobaciones del editor: geometría, copiar/pegar, deshacer y cables (fase 66) */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };
  tests.checks.push(
        {
          name: 'Geometría del editor',
          run: function () {
            const render = CADE.EditorRender;
            const component = {
              id: 'prueba', type: 'contacto-potencia-3p',
              x: 100, y: 100, rotation: 0, label: 'KM1'
            };

            const rest = render.terminalPoint(component, '1');
            if (rest.x !== 120 || rest.y !== 100) {
              throw new Error('Terminal mal posicionado en reposo');
            }

            component.rotation = 90;
            const turned = render.terminalPoint(component, '1');
            if (turned.x !== 200 || turned.y !== 120) {
              throw new Error('La rotación descoloca los terminales');
            }

            const box = render.bounds(component);
            if (box.w !== 100 || box.h !== 80) {
              throw new Error('El área rotada no intercambia ancho y alto');
            }

            const markup = render.componentMarkup(component, false);
            if (markup.indexOf('component-hit') === -1) {
              throw new Error('El componente no tiene caja de agarre');
            }

            const path = render.orthogonalize([
              { x: 0, y: 0 }, { x: 60, y: 20 }, { x: 60, y: 100 }
            ]);

            for (let index = 1; index < path.length; index += 1) {
              if (path[index].x !== path[index - 1].x && path[index].y !== path[index - 1].y) {
                throw new Error('Hay un tramo diagonal en el cable');
              }
            }

            return 'Rotación y cables ortogonales sobre rejilla de 20 px';
          }
        },
        {
          name: 'Copiar, pegar y seleccionar todo',
          run: function () {
            const editor = CADE.Editor;
            const project = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Copia de prueba' },
              components: [
                { id: 'c-1', type: 'fuente-1f', x: 100, y: 100, label: 'G' },
                { id: 'c-2', type: 'lampara', x: 300, y: 100, label: 'H1' }
              ],
              wires: [
                {
                  id: 'w-1',
                  points: [[100, 120], [300, 120]],
                  from: { component: 'c-1', terminal: 'L' },
                  to: { component: 'c-2', terminal: '1' }
                }
              ]
            });

            editor.load(project);

            try {
              if (editor.selectAll() !== 3) {
                throw new Error('Seleccionar todo no coge componentes y cables');
              }
              if (editor.copySelection() !== 3) {
                throw new Error('La copia no incluye el cable entre las piezas');
              }
              if (editor.pasteClipboard() !== 3) {
                throw new Error('No se pegaron las tres piezas');
              }

              const after = editor.project();
              if (after.components.length !== 4 || after.wires.length !== 2) {
                throw new Error('El pegado duplica mal los elementos');
              }
              if (after.components[2].id === 'c-1') {
                throw new Error('El pegado reutiliza identificadores');
              }
              if (after.components[2].x !== 140 || after.components[2].y !== 140) {
                throw new Error('El pegado no se desplaza 40 px');
              }
              if (after.wires[1].from.component !== after.components[2].id ||
                  after.wires[1].to.component !== after.components[3].id) {
                throw new Error('El cable pegado no apunta a las copias');
              }

              editor.undo();
              if (editor.project().components.length !== 2) {
                throw new Error('Deshacer no retira el pegado');
              }
            } finally {
              editor.reset();
            }

            return 'Copia componentes y cables internos, los pega desplazados y se deshace';
          }
        },
        {
          name: 'Deshacer agrupado',
          run: function () {
            const editor = CADE.Editor;
            const project = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Historial de prueba' },
              components: [
                {
                  id: 'c-1', type: 'bobina-contactor', x: 100, y: 100,
                  label: 'KM1', device: 'KM1'
                }
              ],
              wires: []
            });

            editor.load(project);

            try {
              editor.updateComponent('c-1', { label: 'KM2' });
              editor.updateComponent('c-1', { label: 'KM3' });
              if (editor.project().components[0].label !== 'KM3') {
                throw new Error('La edición no se aplica');
              }

              editor.undo();
              if (editor.project().components[0].label !== 'KM1') {
                throw new Error('Los dos retoques no comparten una sola instantánea');
              }

              editor.applySelection(['c-1']);
              editor.nudge(20, 0);
              editor.nudge(20, 0);
              if (editor.project().components[0].x !== 140) {
                throw new Error('Los pasos no mueven el componente');
              }

              editor.undo();
              if (editor.project().components[0].x !== 100) {
                throw new Error('Los pasos seguidos no se deshacen juntos');
              }
            } finally {
              editor.reset();
            }

            return 'Retoques y pasos seguidos se deshacen de una vez, no letra a letra';
          }
        },
        {
          name: 'El cable sigue a la pieza sin escalones',
          run: function () {
            const editor = CADE.Editor;
            const project = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Cable al mover' },
              components: [
                { id: 'c-1', type: 'fuente-1f', x: 100, y: 100, label: 'G' },
                { id: 'c-2', type: 'lampara', x: 400, y: 300, label: 'H1' }
              ],
              wires: [
                {
                  id: 'w-1',
                  points: [[100, 120], [400, 320]],
                  from: { component: 'c-1', terminal: 'L' },
                  to: { component: 'c-2', terminal: '1' }
                }
              ]
            });

            editor.load(project);

            try {
              editor.updateComponent('c-2', { x: 520, y: 380 });
              editor.syncWires();

              const wire = editor.project().wires[0];
              const start = CADE.EditorRender.terminalPoint(editor.findComponent('c-1'), 'L');
              const end = CADE.EditorRender.terminalPoint(editor.findComponent('c-2'), '1');

              if (wire.points.length > 3) {
                throw new Error('La ruta conserva codos viejos: ' + wire.points.length + ' puntos');
              }

              const first = wire.points[0];
              const last = wire.points[wire.points.length - 1];

              if (first[0] !== start.x || first[1] !== start.y) {
                throw new Error('El cable no empieza en su terminal');
              }
              if (last[0] !== end.x || last[1] !== end.y) {
                throw new Error('El cable no termina en su terminal');
              }

              for (let i = 1; i < wire.points.length; i += 1) {
                const a = wire.points[i - 1];
                const b = wire.points[i];
                if (a[0] !== b[0] && a[1] !== b[1]) {
                  throw new Error('Queda un tramo diagonal');
                }
              }
            } finally {
              editor.reset();
            }

            return 'Al mover una pieza, el cable se redibuja en dos tramos limpios';
          }
        },
        {
          name: 'El cable rodea las piezas',
          run: function () {
            const render = CADE.EditorRender;
            const from = { x: 0, y: 0 };
            const to = { x: 200, y: 200 };
            const obstacles = [
              { x: 180, y: -10, w: 40, h: 60 },
              { x: -10, y: 180, w: 60, h: 40 }
            ];

            const path = [{ x: from.x, y: from.y }].concat(render.route(from, to, obstacles));

            for (let index = 1; index < path.length; index += 1) {
              const a = path[index - 1];
              const b = path[index];

              if (a.x !== b.x && a.y !== b.y) {
                throw new Error('La ruta elegida tiene un tramo diagonal');
              }

              obstacles.forEach(function (rect) {
                const x1 = Math.min(a.x, b.x);
                const x2 = Math.max(a.x, b.x);
                const y1 = Math.min(a.y, b.y);
                const y2 = Math.max(a.y, b.y);

                if (x1 < rect.x + rect.w && x2 > rect.x &&
                    y1 < rect.y + rect.h && y2 > rect.y) {
                  throw new Error('La ruta cruza una pieza');
                }
              });
            }

            if (path.length < 4) {
              throw new Error('La ruta no rodeó los obstáculos: ' + path.length + ' puntos');
            }

            return 'Con dos piezas en medio, elige una ruta en Z que las esquiva';
          }
        },
        {
          name: 'El cable se aparta al colocar una pieza',
          run: function () {
            const editor = CADE.Editor;
            const project = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Cable debajo' },
              components: [
                { id: 'g1', type: 'fuente-1f', x: 100, y: 100, label: 'G1' },
                { id: 'h1', type: 'lampara', x: 500, y: 100, label: 'H1' },
                { id: 'f1', type: 'rele-termico', x: 300, y: 80, label: 'F1' }
              ],
              wires: [
                {
                  id: 'w1',
                  points: [[180, 140], [520, 100]],
                  from: { component: 'g1', terminal: 'L' },
                  to: { component: 'h1', terminal: '1' }
                }
              ]
            });

            editor.load(project);
            editor.syncWires();

            try {
              const wire = editor.project().wires[0];
              const box = CADE.EditorRender.bounds(editor.findComponent('f1'));
              let hits = 0;

              for (let index = 1; index < wire.points.length; index += 1) {
                const a = wire.points[index - 1];
                const b = wire.points[index];
                const x1 = Math.min(a[0], b[0]);
                const x2 = Math.max(a[0], b[0]);
                const y1 = Math.min(a[1], b[1]);
                const y2 = Math.max(a[1], b[1]);

                if (x1 < box.x + box.w && x2 > box.x &&
                    y1 < box.y + box.h && y2 > box.y) hits += 1;
              }

              if (hits) throw new Error('El cable se quedó debajo de la pieza');
            } finally {
              editor.reset();
            }

            return 'Un cable guardado bajo una pieza se redibuja al abrir el esquema';
          }
        },
  );
})(window);
