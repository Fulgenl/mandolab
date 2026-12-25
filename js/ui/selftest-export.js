/* MandoLab · comprobaciones del editor: proyecto, cuadro de prueba y exportación (fase 66) */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };
  tests.checks.push(
        {
          name: 'Proyecto en JSON',
          run: function () {
            if (!CADE.io || !CADE.io.project) throw new Error('Falta CADE.io.project');

            const original = {
              format: 'mandolab',
              version: 1,
              meta: {
                name: 'Cuadro de prueba',
                created: '2026-01-01T00:00:00.000Z',
                modified: '2026-01-01T00:00:00.000Z'
              },
              view: { x: 40, y: 60, zoom: 1.25 },
              components: [
                {
                  id: 'c-1', type: 'bobina-contactor', x: 100, y: 80, rotation: 90,
                  label: 'KM1', device: 'KM1', props: {}
                }
              ],
              wires: [
                {
                  id: 'w-1', points: [[100, 60], [100, 40]],
                  from: { component: 'c-1', terminal: 'A1' }, to: null
                }
              ]
            };

            const text = CADE.io.project.serialize(original);
            const parsed = CADE.io.project.parse(text);

            if (parsed.components.length !== 1 || parsed.wires.length !== 1) {
              throw new Error('La ida y vuelta pierde piezas');
            }
            if (parsed.components[0].label !== 'KM1' || parsed.components[0].rotation !== 90) {
              throw new Error('La ida y vuelta pierde datos del componente');
            }
            if (parsed.view.zoom !== 1.25 || parsed.meta.name !== 'Cuadro de prueba') {
              throw new Error('La ida y vuelta pierde vista o nombre');
            }

            let rejected = 0;
            try { CADE.io.project.parse('{'); } catch (error) { rejected += 1; }
            try { CADE.io.project.parse('{"format":"otro"}'); } catch (error) { rejected += 1; }
            try {
              CADE.io.project.parse('{"format":"mandolab","version":9}');
            } catch (error) { rejected += 1; }

            if (rejected !== 3) throw new Error('No se rechazan archivos ajenos o de otra versión');

            const file = CADE.io.project.fileName('Cuadro de mando del taller', '.json');
            if (!/^[a-z0-9-]+\.json$/.test(file)) {
              throw new Error('Nombre de archivo no válido: ' + file);
            }

            return 'Ida y vuelta, validación y ' + file;
          }
        },
        {
          name: 'Exportación SVG',
          run: function () {
            if (!CADE.io || !CADE.io.exporter) throw new Error('Falta CADE.io.exporter');

            const project = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Cuadro de prueba' },
              components: [
                { id: 'c-1', type: 'lampara', x: 200, y: 200, label: 'H1' },
                { id: 'c-2', type: 'fuente-1f', x: 200, y: 320, label: 'G' }
              ],
              wires: [
                { id: 'w-1', points: [[200, 260], [200, 300]], from: null, to: null }
              ]
            });

            const built = CADE.io.exporter.build(project, { frame: true });
            const svg = built.svg;

            if (svg.indexOf('<svg') === -1 || svg.indexOf('</svg>') === -1) {
              throw new Error('El SVG no está completo');
            }
            if (svg.indexOf('NaN') !== -1 || svg.indexOf('undefined') !== -1) {
              throw new Error('El SVG contiene valores inválidos');
            }
            if (svg.indexOf('class="wire"') === -1) throw new Error('Faltan los cables');
            if (svg.indexOf('class="frame"') === -1) throw new Error('Falta el marco');
            if (svg.indexOf('Cuadro de prueba') === -1) throw new Error('Falta el nombre en el cajetín');
            if (!(built.width > 0 && built.height > 0)) throw new Error('Tamaño de exportación inválido');

            const plain = CADE.io.exporter.build(project, { frame: false }).svg;
            if (plain.indexOf('class="frame"') !== -1) {
              throw new Error('El marco debería ser opcional');
            }

            return 'SVG de ' + built.width + '×' + built.height + ' px, con marco opcional';
          }
        },
        {
          name: 'Exportación PDF',
          run: async function () {
            if (!CADE.io || !CADE.io.pdf || !CADE.io.exporter) {
              throw new Error('Falta el módulo de PDF');
            }
            if (typeof CADE.io.exportPdf !== 'function') {
              throw new Error('Falta la exportación a PDF');
            }

            const project = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Cuadro de prueba' },
              components: [
                { id: 'c-1', type: 'lampara', x: 200, y: 200, label: 'H1' },
                { id: 'c-2', type: 'fuente-1f', x: 200, y: 320, label: 'G' }
              ],
              wires: [
                { id: 'w-1', points: [[200, 260], [200, 300]], from: null, to: null }
              ]
            });

            const built = CADE.io.exporter.build(project, { frame: true });
            const blob = await CADE.io.exporter.pdf(
              built.svg, built.width, built.height, 1, 'Cuadro de prueba'
            );

            if (!blob || blob.type !== 'application/pdf') {
              throw new Error('No se generó un PDF');
            }

            const bytes = new Uint8Array(await blob.arrayBuffer());
            const head = String.fromCharCode.apply(null, bytes.slice(0, 8));
            if (head.indexOf('%PDF-1.4') !== 0) {
              throw new Error('Firma PDF incorrecta: ' + head);
            }

            const text = new TextDecoder('latin1').decode(bytes);
            if (text.indexOf('%%EOF') === -1) throw new Error('El PDF no termina bien');
            if (text.indexOf('/MediaBox [0 0 841.89 595.28]') === -1) {
              throw new Error('La hoja no es A4 horizontal');
            }
            if (text.indexOf('/Subtype /Image') !== -1) {
              throw new Error('El dibujo del PDF no debería ser una imagen');
            }
            if (text.indexOf(' Tj') === -1) throw new Error('El PDF no lleva el dibujo como texto');
            if (text.indexOf('Cuadro de prueba') === -1) {
              throw new Error('El cajetín no es texto buscable');
            }
            if (text.indexOf('/Title <FEFF') === -1) throw new Error('Falta el título del PDF');

            const tall = new TextDecoder('latin1').decode(CADE.io.pdf.build(
              { filter: 'FlateDecode', bytes: new Uint8Array([1]) }, 600, 1000, 'Prueba'
            ));
            if (tall.indexOf('/MediaBox [0 0 595.28 841.89]') === -1) {
              throw new Error('La hoja no es A4 vertical');
            }

            return 'PDF A4 de ' + Math.max(1, Math.round(bytes.length / 1024)) + ' KB';
          }
        },
        {
          name: 'El PDF dibuja con vectores',
          run: function () {
            if (!CADE.io.pdfSvg || !CADE.io.pdfPath) {
              throw new Error('Falta el conversor vectorial del PDF');
            }

            const project = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Vector' },
              components: [
                { id: 'g', type: 'fuente-1f', x: 80, y: 80, label: 'G1' },
                { id: 'h', type: 'lampara', x: 320, y: 80, label: 'H1' },
                { id: 'k', type: 'motor-3f', x: 120, y: 220, label: 'M1', rotation: 90 }
              ],
              wires: [
                { id: 'w1', points: [[100, 100], [100, 60], [320, 60]], from: null, to: null }
              ]
            });

            const built = CADE.io.exporter.build(project, { frame: true });
            const sheet = CADE.io.pdfSvg.page(built.svg);

            if (sheet.width !== 841.89 || sheet.height !== 595.28) {
              throw new Error('La hoja del dibujo no es A4 horizontal');
            }

            const content = sheet.content;
            if (content.indexOf(' Tj') === -1) throw new Error('El dibujo no lleva texto');
            if (content.indexOf('H1') === -1) throw new Error('La referencia no es buscable');
            if (content.indexOf(' m') === -1 || content.indexOf(' l') === -1) {
              throw new Error('El dibujo no lleva trazos');
            }
            if (content.indexOf(' c') === -1) {
              throw new Error('Faltan curvas en los círculos y los arcos');
            }
            if (content.indexOf(' cm') === -1) throw new Error('Falta el encuadre de la hoja');
            if (content.indexOf('/Im0') !== -1) throw new Error('El dibujo no debería usar una imagen');

            const parsed = CADE.io.pdfSvg.convert(built.svg);
            if (parsed.paths.length < 20) throw new Error('Faltan trazos en el dibujo');
            if (parsed.texts.length < 4) throw new Error('Faltan textos en el dibujo');

            const doc = new TextDecoder('latin1').decode(CADE.io.pdf.buildDocument(
              [sheet], 'Vector'
            ));
            if (doc.indexOf('/MediaBox [0 0 841.89 595.28]') === -1) {
              throw new Error('El documento no usa la hoja vectorial');
            }
            if (doc.indexOf('/XObject') !== -1) throw new Error('El documento sigue rasterizando');
            if (doc.indexOf('/F2') === -1) throw new Error('El texto no usa Helvetica');

            /* Una hoja alta gira a A4 vertical y los acentos llegan a WinAnsi. */
            const tall = CADE.io.pdfSvg.page('<svg xmlns="http://www.w3.org/2000/svg" ' +
              'viewBox="0 0 200 400"><rect x="10" y="10" width="180" height="380" ' +
              'fill="none" stroke="#1f2d34"/><text x="20" y="40">Se\u00f1al</text></svg>');
            if (tall.width !== 595.28 || tall.height !== 841.89) {
              throw new Error('La hoja del dibujo alto no es A4 vertical');
            }
            if (tall.content.indexOf('Se\u00f1al') === -1) {
              throw new Error('El texto acentuado no llega al PDF');
            }

            return 'Dibujo vectorial: ' + parsed.paths.length + ' trazos y ' +
              parsed.texts.length + ' textos, sin imagen';
          }
        },
        {
          name: 'Hoja de la lista en el PDF',
          run: function () {
            if (!CADE.io.pdfLista) throw new Error('Falta la hoja de la lista del PDF');
            if (typeof CADE.io.pdf.buildDocument !== 'function') {
              throw new Error('El PDF no sabe componer varias hojas');
            }

            const project = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Cuadro eléctrico' },
              components: [
                { id: 'c-1', type: 'lampara', x: 120, y: 120, label: 'H1' },
                { id: 'c-2', type: 'lampara', x: 120, y: 260, label: 'H2' },
                { id: 'c-3', type: 'fuente-1f', x: 360, y: 120, label: 'G1' },
                { id: 'c-4', type: 'fusible', x: 360, y: 260, label: 'F1' }
              ],
              wires: [
                { id: 'w-1', points: [[100, 100], [100, 60], [400, 60]], from: null, to: null },
                { id: 'w-2', points: [[200, 200], [300, 200]], from: null, to: null },
                { id: 'w-3', points: [[200, 300], [300, 300]], from: null, to: null }
              ]
            });

            const sheet = CADE.io.pdfLista.pages(project);
            if (!sheet.length) throw new Error('La lista no tiene hojas');
            if (sheet[0].width !== 595.28 || sheet[0].height !== 841.89) {
              throw new Error('La hoja de la lista no es A4 vertical');
            }
            if (sheet[0].content.indexOf('/F1') === -1 ||
                sheet[0].content.indexOf('Tj') === -1) {
              throw new Error('La hoja de la lista no lleva texto');
            }

            const doc = new TextDecoder('latin1').decode(CADE.io.pdf.buildDocument(
              [{ width: 800, height: 600, image: { filter: 'FlateDecode', bytes: new Uint8Array([1]) } }]
                .concat(sheet.map(function (page) {
                  return { width: page.width, height: page.height, content: page.content };
                })),
              'Cuadro eléctrico'
            ));

            if (doc.indexOf('/Count 2') === -1) throw new Error('El PDF no tiene dos hojas');
            if (doc.indexOf('/MediaBox [0 0 595.28 841.89]') === -1) {
              throw new Error('Falta la hoja A4 vertical de la lista');
            }
            if (doc.indexOf('/WinAnsiEncoding') === -1) {
              throw new Error('Falta la fuente WinAnsi del texto');
            }
            if (doc.indexOf('Cuadro eléctrico') === -1) {
              throw new Error('La lista no lleva el nombre del proyecto');
            }
            if (doc.indexOf('Lámpara') === -1) throw new Error('La lista no lleva las piezas');
            if (doc.indexOf('KM1') !== -1) throw new Error('La lista inventa piezas');

            const many = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Largo' },
              components: [
                { id: 'a', type: 'fuente-1f', x: 80, y: 80, label: 'G1' },
                { id: 'b', type: 'lampara', x: 320, y: 80, label: 'H1' }
              ],
              wires: Array.apply(null, { length: 70 }).map(function (_, index) {
                return {
                  id: 'w' + index,
                  points: [[100, 100 + index * 4], [320, 100 + index * 4]],
                  from: null,
                  to: null
                };
              })
            });
            const bulk = CADE.io.pdfLista.pages(many);
            if (bulk.length < 2) throw new Error('La lista larga no se reparte en hojas');
            if (bulk[1].content.indexOf('Longitud') === -1) {
              throw new Error('La hoja de continuación no repite las columnas');
            }
            if (bulk[1].content.indexOf('Página 2 de ') === -1) {
              throw new Error('La hoja de continuación no numera las páginas');
            }

            return 'Lista de ' + sheet.length + ' hoja(s) y ' + bulk.length +
              ' con 70 cables, como texto buscable';
          }
        },
        {
          name: 'Exportación en color',
          run: function () {
            if (!CADE.io || !CADE.io.exporter) throw new Error('Falta CADE.io.exporter');
            if (!CADE.engine || typeof CADE.engine.create !== 'function') {
              throw new Error('Falta el motor');
            }
            if (!CADE.WireColors) throw new Error('Falta CADE.WireColors');

            const project = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Color' },
              components: [
                { id: 'g1', type: 'fuente-1f', x: 80, y: 80, label: 'G1' },
                { id: 'h1', type: 'lampara', x: 400, y: 80, label: 'H1' }
              ],
              wires: [
                {
                  id: 'w1', points: [[120, 100], [400, 100]],
                  from: { component: 'g1', terminal: 'L' },
                  to: { component: 'h1', terminal: '1' }
                },
                {
                  id: 'w2', points: [[440, 100], [600, 100]],
                  from: { component: 'h1', terminal: '2' },
                  to: { component: 'g1', terminal: 'N' }
                }
              ]
            });

            const snapshot = CADE.engine.create(project).snapshot();
            const colored = CADE.io.exporter.build(project, {
              frame: false, color: true, snapshot: snapshot
            }).svg;

            if (colored.indexOf('class="wire cond-l1"') === -1) throw new Error('Falta la fase L1');
            if (colored.indexOf('class="wire cond-n"') === -1) throw new Error('Falta el neutro');

            const mono = CADE.io.exporter.build(project, { frame: false, color: false }).svg;
            if (mono.indexOf('class="wire cond-') !== -1) {
              throw new Error('El modo monocromo tiene color');
            }

            return 'Cables L1 y N en color; modo monocromo disponible';
          }
        },
  );
})(window);
