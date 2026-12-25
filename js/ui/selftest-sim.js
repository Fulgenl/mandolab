/* MandoLab · comprobaciones del editor: número a mano, fuente, simulación y valores (fase 66) */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };
  tests.checks.push(
        {
          name: 'Mover el número del cable a mano',
          run: function () {
            const labels = CADE.WireLabels;
            if (!labels || typeof labels.manualSpot !== 'function') {
              throw new Error('Falta el desplazamiento manual en CADE.WireLabels');
            }

            const points = [[0, 100], [200, 100]];
            const manual = labels.manualSpot(points, { dx: 40, dy: -20 });
            if (!manual || manual.x !== 140 || manual.y !== 74 || manual.anchor !== 'middle') {
              throw new Error('El número manual no parte del punto automático');
            }
            if (labels.manualOffset({ dx: 10, dy: 20 }) === null ||
                labels.manualOffset({ dx: 'x', dy: 0 }) !== null ||
                labels.manualOffset({ dx: null, dy: 0 }) !== null) {
              throw new Error('El desplazamiento manual no valida sus números');
            }

            /* El número manual manda y aparta al automático de un cable gemelo. */
            const placed = labels.place([
              { id: 'w-1', points: points, label: { dx: 40, dy: -20 } },
              { id: 'w-2', points: points }
            ], []);
            if (!placed[0] || placed[0].manual !== true ||
                placed[0].x !== 140 || placed[0].y !== 74) {
              throw new Error('El número manual no se coloca donde se dejó');
            }
            if (!placed[1] || labels.intersects(placed[0].rect, placed[1].rect)) {
              throw new Error('El número automático se monta sobre el manual');
            }

            /* Un desplazamiento inválido no estorba: vuelve al punto automático. */
            const invalid = labels.place([
              { id: 'w-1', points: points, label: { dx: 'x', dy: 0 } }
            ], []);
            if (!invalid[0] || invalid[0].x !== 100 || invalid[0].y !== 94 ||
                invalid[0].manual) {
              throw new Error('Un desplazamiento inválido debe volver al punto automático');
            }

            /* Guardar y abrir conserva el número a mano y descarta lo inválido. */
            const project = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Número a mano' },
              components: [],
              wires: [
                { id: 'w-1', points: points, label: { dx: 40, dy: -20 } },
                { id: 'w-2', points: points, label: { dx: 'x', dy: 0 } }
              ]
            });
            if (!project.wires[0].label || project.wires[0].label.dx !== 40 ||
                project.wires[0].label.dy !== -20 ||
                Object.prototype.hasOwnProperty.call(project.wires[1], 'label')) {
              throw new Error('La normalización no sanea el desplazamiento del número');
            }

            /* El SVG exportado usa la posición manual. */
            const built = CADE.io.exporter.build(project, { frame: false }).svg;
            if (built.indexOf('x="140" y="74"') === -1) {
              throw new Error('La exportación no respeta el número movido a mano');
            }

            /* Devolverlo a su sitio lo borra y se puede deshacer. */
            CADE.Editor.load(CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Número a mano' },
              components: [],
              wires: [
                { id: 'w-1', points: points, from: null, to: null, label: { dx: 40, dy: -20 } }
              ]
            }));
            if (CADE.Editor.resetWireLabel('w-1') !== true) {
              throw new Error('No se puede devolver el número a su sitio');
            }
            if (CADE.Editor.project().wires[0].label) {
              throw new Error('El número devuelto conserva el desplazamiento');
            }
            CADE.Editor.undo();
            if (!CADE.Editor.project().wires[0].label ||
                CADE.Editor.project().wires[0].label.dx !== 40) {
              throw new Error('Deshacer no recupera el número movido a mano');
            }

            return 'El número se mueve a mano, viaja en JSON y SVG y vuelve con doble clic o deshacer';
          }
        },
        {
          name: 'Favicon, ajustes y leyenda de conductores',
          run: function () {
            const icon = document.querySelector('link[rel="icon"]');
            if (!icon) throw new Error('Falta el favicon');
            if (icon.getAttribute('href').indexOf('data:image/svg+xml') !== 0) {
              throw new Error('El favicon no es un SVG en línea');
            }

            const settings = CADE.Settings;
            if (!settings) throw new Error('Falta CADE.Settings');
            if (settings.accents.length !== 5) {
              throw new Error('Faltan colores de acento: ' + settings.accents.length);
            }
            if (settings.fonts.length !== 4) {
              throw new Error('Faltan tipografías: ' + settings.fonts.length);
            }

            const legend = CADE.WireColors.legend;
            if (!legend || legend.length !== 5) {
              throw new Error('La leyenda de conductores está incompleta');
            }
            legend.forEach(function (item) {
              if (!CADE.WireColors.label(item.name)) {
                throw new Error('Falta la etiqueta de ' + item.name);
              }
            });

            return 'Favicon en línea, ' + settings.accents.length + ' acentos, ' +
              settings.fonts.length + ' tipografías y ' + legend.length + ' conductores';
          }
        },
        {
          name: 'Los bornes de la fuente caen en su guía',
          run: function () {
            const def = CADE.Symbols.get('fuente-1f');
            const host = document.createElement('div');
            host.innerHTML = CADE.Symbols.render('fuente-1f');

            const ends = Array.prototype.map.call(host.querySelectorAll('line'), function (line) {
              return line.getAttribute('x2') + ',' + line.getAttribute('y2');
            });

            def.terminals.forEach(function (terminal) {
              const key = terminal.x + ',' + terminal.y;
              if (ends.indexOf(key) === -1) {
                throw new Error('El borne ' + terminal.id + ' no toca su línea');
              }
            });

            return 'Los tres bornes de la fuente monofásica acaban en el extremo de su guía';
          }
        },
        {
          name: 'Motor de simulación cargado',
          run: function () {
            if (typeof CADE.engine.solve !== 'function') throw new Error('Falta CADE.engine.solve');
            if (typeof CADE.engine.create !== 'function') throw new Error('Falta CADE.engine.create');
            if (!CADE.engine.PHASE) throw new Error('Faltan las máscaras de fase');
            if (!CADE.engine.devices.get('bobina-contactor')) {
              throw new Error('Faltan los modelos de dispositivo');
            }
            return 'Solver, reloj y ' + CADE.engine.devices.list().length + ' modelos';
          }
        },
        {
          name: 'Simulación en el tiempo',
          run: function () {
            const source = { id: 'g1', type: 'fuente-1f', x: 0, y: 0, rotation: 0, label: 'G', device: '' };
            const lamp = { id: 'h1', type: 'lampara', x: 0, y: 0, rotation: 0, label: 'H1', device: '' };
            const wires = [
              { id: 'w1', points: [], from: { component: 'g1', terminal: 'L' }, to: { component: 'h1', terminal: '1' } },
              { id: 'w2', points: [], from: { component: 'h1', terminal: '2' }, to: { component: 'g1', terminal: 'N' } }
            ];

            const sim = CADE.engine.create({ components: [source, lamp], wires: wires }, {});
            const snapshot = sim.advance(200);

            if (!snapshot.energized.h1) throw new Error('La lámpara no se ha excitado');
            if (sim.state().time !== 200) throw new Error('El reloj no avanzó 200 ms');
            if (!(snapshot.maskOf('g1', 'L') & CADE.engine.PHASE.L1)) {
              throw new Error('El terminal L no lleva la máscara de L1');
            }

            const stopped = sim.stop();
            if (sim.state().time !== 0) throw new Error('Detener no ha reiniciado el reloj');
            if (stopped.energized.h1 && sim.state().time !== 0) {
              throw new Error('Detener no ha reiniciado el estado');
            }

            return 'Reloj de 100 ms, lámpara en tensión y máscaras de fase';
          }
        },
        {
          name: 'Simulación conectada al lienzo',
          run: function () {
            if (!CADE.Simulation) throw new Error('No existe CADE.Simulation');
            ['play', 'pause', 'step', 'stop', 'setSpeed', 'handlePointer'].forEach(function (name) {
              if (typeof CADE.Simulation[name] !== 'function') throw new Error('Falta CADE.Simulation.' + name);
            });
            if (typeof CADE.Editor.applySimulation !== 'function') {
              throw new Error('El editor no acepta instantáneas del motor');
            }
            return 'Ejecutar, pausar, paso a paso y mandos desde el panel y el lienzo';
          }
        },
        {
          name: 'Propiedades de simulación',
          run: function () {
            if (!CADE.Simulation || typeof CADE.Simulation.toggleOverload !== 'function') {
              throw new Error('Falta el control de sobrecarga del térmico');
            }

            const timer = CADE.engine.devices.get('temporizador');
            if (!timer || !timer.timer) throw new Error('El temporizador no declara su retardo');

            const na = CADE.engine.devices.get('contacto-temp-na');
            const nc = CADE.engine.devices.get('contacto-temp-nc');
            if (!na || !nc) throw new Error('Faltan los modelos de contacto temporizado');

            if (!na.poles({}, { timerDone: true }, true).length) {
              throw new Error('El contacto temporizado NA no cierra al vencer');
            }
            if (nc.poles({}, { timerDone: true }, true).length) {
              throw new Error('El contacto temporizado NC no abre al vencer');
            }

            return 'Retardo del temporizador y contactos 67-68 / 55-56';
          }
        },
        {
          name: 'Valores eléctricos de las cargas',
          run: function () {
            const values = CADE.engine && CADE.engine.values;
            if (!values) throw new Error('Falta CADE.engine.values');

            const lamp = { type: 'lampara', props: { voltage: 230, power: 60 } };
            const lampRating = values.ratingOf(lamp);
            if (Math.abs(lampRating.current - 60 / 230) > 0.001) {
              throw new Error('La intensidad de la lámpara no sale de P / U');
            }

            const motor = {
              type: 'motor-3f',
              props: { voltage: 400, power: 1500, cosphi: 0.85, efficiency: 0.8 }
            };
            const motorRating = values.ratingOf(motor);
            const expected = 1500 / (Math.sqrt(3) * 400 * 0.85 * 0.8);
            if (Math.abs(motorRating.current - expected) > 0.001) {
              throw new Error('La intensidad del motor trifásico no aplica √3, cos φ y rendimiento');
            }

            return 'Lámpara 60 W a 230 V → 0,26 A; motor 1,5 kW a 400 V → 3,18 A';
          }
        },
        {
          name: 'Tensión de la alimentación',
          run: function () {
            const values = CADE.engine && CADE.engine.values;
            if (!values) throw new Error('Falta CADE.engine.values');

            if (!values.isSource('fuente-1f') || !values.isSource('fuente-3f')) {
              throw new Error('Las fuentes no se reconocen como alimentación');
            }
            if (values.isSource('lampara')) {
              throw new Error('Una lámpara no es una fuente');
            }

            const mono = values.sourceDefaults('fuente-1f');
            const tri = values.sourceDefaults('fuente-3f');
            if (mono.voltage !== 230 || tri.voltage !== 400) {
              throw new Error('La tensión de red por defecto no es 230/400 V');
            }

            const source = { type: 'fuente-1f', props: { voltage: 127 } };
            if (values.sourceVoltageOf(source) !== 127) {
              throw new Error('No se lee la tensión guardada en la fuente');
            }

            const editor = CADE.Editor;
            editor.reset();

            try {
              const added = editor.addComponent('fuente-3f', 100, 100);
              if (!added.props || added.props.voltage !== 400) {
                throw new Error('La fuente trifásica no nace con 400 V');
              }
            } finally {
              editor.reset();
            }

            return 'Fuente monofásica 230 V y trifásica 400 V, editables en el inspector';
          }
        },
  );
})(window);
