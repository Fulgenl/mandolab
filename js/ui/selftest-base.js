/* MandoLab · comprobaciones del editor: base, catálogo y símbolos (fase 66) */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };
  tests.checks.push(
        {
          name: 'Hoja de estilos cargada',
          run: function () {
            const accent = getComputedStyle(document.body).getPropertyValue('--accent').trim();
            if (!accent) throw new Error('No se encontró el token --accent');
            return 'Tokens CSS disponibles (' + accent + ')';
          }
        },
        {
          name: 'Módulos base cargados',
          run: function () {
            const expected = ['Catalog', 'Symbols', 'Canvas', 'Palette', 'Layout', 'Panels', 'Settings', 'Shortcuts', 'Profile', 'Editor', 'EditorRender', 'WireColors', 'Simulation', 'SimPanel', 'Inspector', 'Archive', 'PartsList', 'CadMap', 'CadParse', 'CadLayout', 'CadLanes', 'CadRoute', 'Cad', 'DxfParse', 'DxfJunctions', 'DxfWires', 'Dxf', 'Import', 'engine', 'io'];
            const missing = expected.filter(function (name) { return !CADE[name]; });
            if (missing.length) throw new Error('Faltan: ' + missing.join(', '));
            return expected.length + ' módulos disponibles';
          }
        },
        {
          name: 'Catálogo coherente',
          run: function () {
            if (!CADE.Catalog) throw new Error('No existe CADE.Catalog');
            const count = CADE.Catalog.count();
            const categories = CADE.Catalog.categories.length;
            if (count !== 49) throw new Error('Se esperaban 49 componentes y hay ' + count);
            if (categories !== 6) throw new Error('Se esperaban 6 categorías y hay ' + categories);

            const types = new Set();
            CADE.Catalog.all().forEach(function (item) {
              if (!item.type || !item.name || !item.hint) {
                throw new Error('Componente incompleto: ' + item.type);
              }
              if (types.has(item.type)) throw new Error('Tipo duplicado: ' + item.type);
              types.add(item.type);
            });
            return count + ' componentes en ' + categories + ' categorías, sin duplicados';
          }
        },
        {
          name: 'SVG y coordenadas',
          run: function () {
            if (typeof SVGSVGElement === 'undefined') throw new Error('Sin soporte de SVG');
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            if (typeof svg.createSVGPoint !== 'function') throw new Error('Sin createSVGPoint');
            return 'SVG inline con coordenadas de usuario';
          }
        },
        {
          name: 'Canvas 2D',
          run: function () {
            const canvas = document.createElement('canvas');
            const context = canvas.getContext && canvas.getContext('2d');
            if (!context) throw new Error('Sin contexto 2D; no se podría exportar a PNG');
            return 'Disponible para la exportación a PNG y PDF';
          }
        },
        {
          name: 'Símbolos del catálogo',
          run: function () {
            if (!CADE.Symbols) throw new Error('No existe CADE.Symbols');

            const items = CADE.Catalog.all();
            const defs = CADE.Symbols.list();
            if (defs.length !== items.length) {
              throw new Error('Hay ' + defs.length + ' símbolos para ' + items.length + ' componentes');
            }

            items.forEach(function (item) {
              const def = CADE.Symbols.get(item.type);
              if (!def) throw new Error('Falta el símbolo de ' + item.type);
              if (def.w % 20 !== 0 || def.h % 20 !== 0) {
                throw new Error('Tamaño fuera de rejilla en ' + item.type);
              }
              if (!def.terminals.length) throw new Error('Sin terminales en ' + item.type);

              def.terminals.forEach(function (t) {
                if (t.x % 20 !== 0 || t.y % 20 !== 0) {
                  throw new Error('Terminal fuera de rejilla en ' + item.type + ': ' + t.id);
                }
                if (t.x < 0 || t.x > def.w || t.y < 0 || t.y > def.h) {
                  throw new Error('Terminal fuera de límites en ' + item.type + ': ' + t.id);
                }
              });

              const mark = CADE.Symbols.render(item.type, { active: true, terminals: true });
              if (!/^<svg[\s\S]+<\/svg>$/.test(mark) || mark.indexOf('NaN') !== -1) {
                throw new Error('SVG inválido en ' + item.type);
              }
            });

            return defs.length + ' símbolos válidos, terminales en rejilla de 20 px';
          }
        },
        {
          name: 'Editor de esquemas',
          run: function () {
            if (!CADE.Editor || typeof CADE.Editor.arm !== 'function') throw new Error('No existe CADE.Editor');
            if (typeof CADE.Editor.undo !== 'function') throw new Error('Falta el historial');
            if (typeof CADE.Editor.copySelection !== 'function') throw new Error('Falta copiar');
            if (typeof CADE.Editor.pasteClipboard !== 'function') throw new Error('Falta pegar');
            if (typeof CADE.Editor.selectAll !== 'function') throw new Error('Falta seleccionar todo');
            if (typeof CADE.Editor.nudge !== 'function') throw new Error('Falta mover con el teclado');
            if (!CADE.EditorRender) throw new Error('Falta el dibujo del editor');
            return 'Proyecto, dibujo y gestos en módulos separados';
          }
        },
  );
})(window);
