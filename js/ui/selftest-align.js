/* MandoLab · comprobaciones del editor: alinear, piezas del dispositivo y encuadrar (fase 66) */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };
  tests.checks.push(
        {
          name: 'Alinear y distribuir las piezas seleccionadas',
          run: function () {
            if (typeof CADE.Editor.alignSelection !== 'function' ||
                typeof CADE.Editor.distributeSelection !== 'function') {
              throw new Error('Falta la alineación del editor');
            }

            const load = function (components) {
              CADE.Editor.load(CADE.io.project.normalize({
                format: 'mandolab',
                version: 1,
                meta: { name: 'Alinear de prueba' },
                components: components,
                wires: []
              }));
            };
            const find = function (id) { return CADE.Editor.findComponent(id); };
            const Render = CADE.EditorRender;

            load([
              { id: 'c-1', type: 'lampara', x: 100, y: 100, rotation: 0, label: 'H1', props: {} },
              { id: 'c-2', type: 'lampara', x: 300, y: 180, rotation: 0, label: 'H2', props: {} },
              { id: 'c-3', type: 'lampara', x: 540, y: 420, rotation: 90, label: 'H3', props: {} }
            ]);

            /* Con una pieza no se alinea ni se distribuye; con dos solo se alinea. */
            CADE.Editor.applySelection(['c-1']);
            if (CADE.Editor.alignSelection('left') !== false ||
                CADE.Editor.distributeSelection('horizontal') !== false) {
              throw new Error('Una sola pieza no se alinea ni se distribuye');
            }
            CADE.Editor.applySelection(['c-1', 'c-2']);
            if (CADE.Editor.distributeSelection('horizontal') !== false) {
              throw new Error('Distribuir necesita al menos tres piezas');
            }
            if (CADE.Editor.alignSelection('raro') !== false) {
              throw new Error('Un borde desconocido no debe alinear');
            }

            /* Alinear a la izquierda usa la caja rotada y se deshace de una vez. */
            CADE.Editor.applySelection(['c-1', 'c-2', 'c-3']);
            if (CADE.Editor.alignSelection('left') !== true) {
              throw new Error('No se alineó a la izquierda');
            }
            if (find('c-1').x !== 100 || find('c-2').x !== 100 || find('c-3').x !== 100) {
              throw new Error('Las piezas no comparten la X mínima');
            }
            if (find('c-1').y !== 100 || find('c-2').y !== 180 || find('c-3').y !== 420) {
              throw new Error('Alinear en horizontal no debe tocar la Y');
            }
            if (CADE.Editor.alignSelection('left') !== false) {
              throw new Error('Repetir una alineación sin cambios no debe mover nada');
            }
            CADE.Editor.undo();
            if (find('c-2').x !== 300 || find('c-3').x !== 540) {
              throw new Error('Deshacer no devuelve la alineación entera');
            }
            CADE.Editor.redo();
            if (find('c-2').x !== 100) throw new Error('Rehacer no reaplica la alineación');
            CADE.Editor.undo();

            /* A la derecha: cada borde derecho coincide con el máximo del grupo. */
            const boxes = ['c-1', 'c-2', 'c-3'].map(function (id) {
              return { id: id, box: Render.bounds(find(id)) };
            });
            const maxRight = Math.max.apply(null, boxes.map(function (item) {
              return item.box.x + item.box.w;
            }));
            if (CADE.Editor.alignSelection('right') !== true) {
              throw new Error('No se alineó a la derecha');
            }
            boxes.forEach(function (item) {
              const component = find(item.id);
              if (component.x + item.box.w !== maxRight) {
                throw new Error('La pieza ' + item.id + ' no toca el borde derecho');
              }
            });
            CADE.Editor.undo();

            /* Abajo: cada borde inferior coincide con el máximo del grupo. */
            const maxBottom = Math.max.apply(null, boxes.map(function (item) {
              return item.box.y + item.box.h;
            }));
            if (CADE.Editor.alignSelection('bottom') !== true) {
              throw new Error('No se alineó abajo');
            }
            boxes.forEach(function (item) {
              const component = find(item.id);
              if (component.y + item.box.h !== maxBottom) {
                throw new Error('La pieza ' + item.id + ' no toca el borde inferior');
              }
            });
            CADE.Editor.undo();

            /* Centrar en horizontal: el centro queda a menos de medio paso. */
            const minX = Math.min.apply(null, boxes.map(function (item) { return item.box.x; }));
            const maxX = Math.max.apply(null, boxes.map(function (item) {
              return item.box.x + item.box.w;
            }));
            if (CADE.Editor.alignSelection('hcenter') !== true) {
              throw new Error('No se alineó al centro horizontal');
            }
            boxes.forEach(function (item) {
              const component = find(item.id);
              const center = component.x + item.box.w / 2;
              if (Math.abs(center - (minX + maxX) / 2) > 10) {
                throw new Error('La pieza ' + item.id + ' no queda centrada');
              }
              if (component.x !== Render.snap((minX + maxX - item.box.w) / 2)) {
                throw new Error('El centro no cae en la rejilla');
              }
            });
            CADE.Editor.undo();

            /* Distribuir en horizontal: primera y última quietas, la del medio en el hueco. */
            load([
              { id: 'c-1', type: 'lampara', x: 100, y: 100, rotation: 0, label: 'H1', props: {} },
              { id: 'c-2', type: 'lampara', x: 300, y: 180, rotation: 0, label: 'H2', props: {} },
              { id: 'c-3', type: 'lampara', x: 540, y: 420, rotation: 0, label: 'H3', props: {} }
            ]);
            CADE.Editor.selectAll();
            if (CADE.Editor.distributeSelection('horizontal') !== true) {
              throw new Error('No se distribuyó en horizontal');
            }
            if (find('c-1').x !== 100 || find('c-2').x !== 320 || find('c-3').x !== 540) {
              throw new Error('El reparto horizontal no deja huecos iguales');
            }
            if (find('c-2').y !== 180) throw new Error('Distribuir en horizontal no toca la Y');
            if (CADE.Editor.distributeSelection('horizontal') !== false) {
              throw new Error('Repetir el reparto sin cambios no debe mover nada');
            }
            CADE.Editor.undo();
            if (find('c-2').x !== 300) throw new Error('Deshacer no devuelve el reparto');

            /* Distribuir en vertical: misma cuenta sobre la Y. */
            if (CADE.Editor.distributeSelection('vertical') !== true) {
              throw new Error('No se distribuyó en vertical');
            }
            if (find('c-1').y !== 100 || find('c-2').y !== 260 || find('c-3').y !== 420) {
              throw new Error('El reparto vertical no deja huecos iguales');
            }
            if (find('c-2').x !== 300) throw new Error('Distribuir en vertical no toca la X');
            CADE.Editor.undo();
            if (find('c-2').y !== 180) throw new Error('Deshacer no devuelve el reparto vertical');
            if (CADE.Editor.distributeSelection('diagonal') !== false) {
              throw new Error('Un eje desconocido no debe distribuir');
            }

            return 'alinea a los bordes, reparte con huecos iguales y se deshace de una vez';
          }
        },
        {
          name: 'Ver las piezas del mismo dispositivo',
          run: function () {
            if (typeof CADE.Editor.devicePeers !== 'function' ||
                typeof CADE.Editor.deviceIds !== 'function' ||
                typeof CADE.Editor.deviceKeyOf !== 'function' ||
                typeof CADE.Editor.selectDevice !== 'function') {
              throw new Error('Falta la agrupación por dispositivo del editor');
            }

            CADE.Editor.load(CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Dispositivo de prueba' },
              components: [
                { id: 'c-1', type: 'bobina-contactor', x: 100, y: 100, rotation: 0, label: 'KM1', device: 'KM1', props: {} },
                { id: 'c-2', type: 'contacto-aux-na', x: 260, y: 100, rotation: 0, label: 'KM1', device: 'KM1', props: {} },
                { id: 'c-3', type: 'contacto-aux-nc', x: 420, y: 100, rotation: 0, label: 'KM1', device: 'km1', props: {} },
                { id: 'c-4', type: 'lampara', x: 100, y: 260, rotation: 0, label: 'H1', device: null, props: {} },
                { id: 'c-5', type: 'pulsador-na', x: 260, y: 260, rotation: 0, label: 'B1', device: 'B1', props: { head: 'B1' } },
                { id: 'c-6', type: 'pulsador-nc', x: 420, y: 260, rotation: 0, label: 'B1', device: 'B1', props: { head: 'B1' } },
                { id: 'c-7', type: 'lampara', x: 580, y: 260, rotation: 0, label: 'H2', device: null, props: {} },
                { id: 'c-8', type: 'pulsador-na', x: 260, y: 420, rotation: 0, label: 'B2', device: 'B2', props: { head: 'B2' } }
              ],
              wires: []
            }));

            const find = function (id) { return CADE.Editor.findComponent(id); };
            const idsOf = function (component) {
              return CADE.Editor.deviceIds(component).slice().sort();
            };

            /* La clave ignora mayúsculas y espacios; el cabezal manda. */
            if (CADE.Editor.deviceKeyOf(find('c-1')) !== 'KM1' ||
                CADE.Editor.deviceKeyOf(find('c-3')) !== 'KM1' ||
                CADE.Editor.deviceKeyOf({ device: '  km1 ' }) !== 'KM1') {
              throw new Error('La clave del dispositivo no se normaliza');
            }
            if (CADE.Editor.deviceKeyOf(find('c-4')) !== '' ||
                CADE.Editor.deviceKeyOf({ device: 'KM9', props: { head: ' b2 ' } }) !== 'B2') {
              throw new Error('El cabezal debe mandar y una pieza suelta no inventa clave');
            }

            /* Bobina y contactos de KM1 forman un solo grupo; la lámpara no. */
            const group = idsOf(find('c-1'));
            if (group.length !== 3 || group[0] !== 'c-1' || group[1] !== 'c-2' || group[2] !== 'c-3') {
              throw new Error('KM1 debe agrupar bobina y dos contactos');
            }
            if (CADE.Editor.devicePeers(find('c-4')).length !== 0 ||
                CADE.Editor.deviceIds(find('c-7')).length !== 0) {
              throw new Error('Las piezas sin dispositivo no deben agruparse entre sí');
            }

            /* Pulsador importado: los dos contactos comparten cabezal. */
            const head = idsOf(find('c-5'));
            if (head.length !== 2 || head[0] !== 'c-5' || head[1] !== 'c-6') {
              throw new Error('El cabezal compartido debe agrupar los dos pulsadores');
            }
            if (CADE.Editor.selectDevice('c-8') !== false) {
              throw new Error('Una pieza sin hermanas no debe seleccionar un grupo');
            }

            /* El marcado resalta a la hermana con un marco propio. */
            const peerMarkup = CADE.EditorRender.componentMarkup(find('c-2'), false, { peer: true });
            if (peerMarkup.indexOf('is-device-peer') === -1 ||
                peerMarkup.indexOf('device-peer-box') === -1) {
              throw new Error('La pieza hermana no lleva el marco de dispositivo');
            }
            const plainMarkup = CADE.EditorRender.componentMarkup(find('c-2'), false, {});
            if (plainMarkup.indexOf('is-device-peer') !== -1 ||
                plainMarkup.indexOf('device-peer-box') !== -1) {
              throw new Error('Una pieza sin resaltado no debe llevar el marco de dispositivo');
            }

            /* Seleccionar el grupo no apunta historial ni emite cambio. */
            CADE.Editor.applySelection(['c-1']);
            const changes = [];
            const off = CADE.bus.on('editor:change', function () { changes.push(1); });
            const count = CADE.Editor.selectDevice('c-1');
            off();

            if (count !== 3) throw new Error('Seleccionar el dispositivo debe devolver sus tres piezas');
            const picked = CADE.Editor.selectedComponents().map(function (item) { return item.id; }).sort();
            if (picked.length !== 3 || picked[0] !== 'c-1' || picked[1] !== 'c-2' || picked[2] !== 'c-3') {
              throw new Error('La selección del grupo no es la de sus tres piezas');
            }
            if (CADE.Editor.state.history.past.length !== 0 || changes.length !== 0) {
              throw new Error('Seleccionar el dispositivo no debe tocar el historial ni el proyecto');
            }
            if (CADE.Editor.selectDevice(find('c-5')) !== 2) {
              throw new Error('El cabezal compartido debe seleccionar sus dos piezas');
            }
            CADE.Editor.reset();

            return 'agrupa por dispositivo y cabezal, resalta a las hermanas y las selecciona sin historial';
          }
        },
        {
          name: 'Encuadrar la selección en la vista',
          run: function () {
            if (typeof CADE.Editor.selectionBox !== 'function' ||
                typeof CADE.Editor.frameSelection !== 'function' ||
                typeof CADE.Canvas.fitBox !== 'function' ||
                typeof CADE.Canvas.fitView !== 'function') {
              throw new Error('Falta el encuadre de la selección');
            }

            CADE.Editor.load(CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Encuadre de prueba' },
              components: [
                { id: 'c-1', type: 'lampara', x: 100, y: 100, rotation: 0, label: 'H1', props: {} },
                { id: 'c-2', type: 'lampara', x: 400, y: 300, rotation: 90, label: 'H2', props: {} }
              ],
              wires: [
                { id: 'w-1', points: [[100, 100], [100, 40], [500, 40], [500, 180]], from: null, to: null }
              ]
            }));

            const bounds = CADE.EditorRender.bounds;
            const near = function (a, b, what) {
              if (Math.abs(a - b) > 0.001) throw new Error(what + ': ' + a + ' ≠ ' + b);
            };

            /* Sin selección no hay caja ni encuadre. */
            if (CADE.Editor.selectionBox() !== null ||
                CADE.Editor.frameSelection() !== false) {
              throw new Error('Sin selección no debe haber caja ni encuadre');
            }

            /* Una pieza: su rectángulo ya rotado. */
            CADE.Editor.applySelection(['c-1']);
            const one = CADE.Editor.selectionBox();
            const b1 = bounds(CADE.Editor.findComponent('c-1'));
            if (!one) throw new Error('La pieza seleccionada no tiene caja');
            near(one.x, b1.x, 'x de la pieza');
            near(one.y, b1.y, 'y de la pieza');
            near(one.width, b1.w, 'ancho de la pieza');
            near(one.height, b1.h, 'alto de la pieza');

            CADE.Editor.applySelection(['c-2']);
            const rotated = CADE.Editor.selectionBox();
            const b2 = bounds(CADE.Editor.findComponent('c-2'));
            if (!rotated || Math.abs(rotated.width - b2.w) > 0.001 ||
                Math.abs(rotated.height - b2.h) > 0.001) {
              throw new Error('La caja de la pieza girada no respeta su rectángulo rotado');
            }

            /* Un cable: todos sus puntos. */
            CADE.Editor.applySelection(['w-1']);
            const wire = CADE.Editor.selectionBox();
            if (!wire || wire.x !== 100 || wire.y !== 40 ||
                wire.width !== 400 || wire.height !== 140) {
              throw new Error('La caja del cable no abarca todo su recorrido');
            }

            /* Selección mixta: la unión de piezas y cables. */
            CADE.Editor.applySelection(['c-1', 'c-2', 'w-1']);
            const all = CADE.Editor.selectionBox();
            const expected = {
              x: Math.min(b1.x, b2.x, 100),
              y: Math.min(b1.y, b2.y, 40),
              right: Math.max(b1.x + b1.w, b2.x + b2.w, 500),
              bottom: Math.max(b1.y + b1.h, b2.y + b2.h, 180)
            };
            if (!all) throw new Error('La selección mixta no tiene caja');
            near(all.x, expected.x, 'x de la selección');
            near(all.y, expected.y, 'y de la selección');
            near(all.width, expected.right - expected.x, 'ancho de la selección');
            near(all.height, expected.bottom - expected.y, 'alto de la selección');

            /* Vista de encuadre: zoom limitado a 2, margen de 64 y centrado. */
            const view = CADE.Canvas.fitView(
              { x: 100, y: 50, width: 200, height: 100 }, 1000, 800, { padding: 64 });
            if (!view) throw new Error('Una caja válida debe dar vista');
            near(view.zoom, 2, 'zoom limitado');
            near(view.x, 100, 'x centrada');
            near(view.y, 200, 'y centrada');

            const wide = CADE.Canvas.fitView(
              { x: 0, y: 0, width: 200, height: 100 }, 1000, 800, { maxZoom: 1 });
            near(wide.zoom, 1, 'zoom máximo propio');
            near(wide.x, 400, 'x con zoom 1');
            near(wide.y, 350, 'y con zoom 1');

            const small = CADE.Canvas.fitView(
              { x: 0, y: 0, width: 1000, height: 500 }, 400, 300, {});
            near(small.zoom, 272 / 1000, 'zoom para caber');
            near(small.x, 64, 'x con margen');
            near(small.y, 82, 'y con margen');

            /* Un punto conserva el zoom recibido y solo se centra. */
            const point = CADE.Canvas.fitView(
              { x: 300, y: 200, width: 0, height: 0 }, 1000, 800, { zoom: 1.5 });
            near(point.zoom, 1.5, 'zoom de un punto');
            near(point.x, 50, 'x de un punto');
            near(point.y, 100, 'y de un punto');

            /* Cajas inválidas y lienzo sin área: no dan vista y devuelven false. */
            if (CADE.Canvas.fitView(null, 1000, 800) !== null ||
                CADE.Canvas.fitView({ x: 0, y: 0, width: -5, height: 10 }, 1000, 800) !== null ||
                CADE.Canvas.fitView({ x: 0, y: 0, width: 10, height: 10 }, 0, 800) !== null) {
              throw new Error('Una caja o un área inválidos no deben dar vista');
            }
            if (CADE.Canvas.fitBox({ x: 0, y: 0, width: 10, height: 10 }) !== false) {
              throw new Error('Sin área, fitBox debe devolver false');
            }

            /* Encuadrar no apunta historial ni emite editor:change. */
            const past = CADE.Editor.state.history.past.length;
            const changes = [];
            const off = CADE.bus.on('editor:change', function () { changes.push(1); });
            const framed = CADE.Editor.frameSelection();
            off();
            if (framed !== false || changes.length !== 0 ||
                CADE.Editor.state.history.past.length !== past) {
              throw new Error('El encuadre no debe tocar el historial ni emitir cambios');
            }

            CADE.Editor.reset();
            return 'encuadra pieza, cable y selección mixta con la caja rotada y sin historial';
          }
        }
  );
})(window);
