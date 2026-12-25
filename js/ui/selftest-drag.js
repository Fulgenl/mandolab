/* MandoLab · comprobaciones de arrastrar y soltar (fase 66) */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };
  tests.drag = [];

      /* Soltar un archivo (fase 34): el aviso aparece al arrastrar, se retira
         al salir y solo se abre un archivo cada vez. */
      tests.drag.push({
        name: 'Arrastrar un archivo se anuncia',
        run: function () {
          if (!CADE.Drop) throw new Error('Falta CADE.Drop');

          const several = CADE.Drop.first([{ name: 'primero.cad' }, { name: 'segundo.dxf' }]);
          if (!several.file || several.file.name !== 'primero.cad') {
            throw new Error('Con dos archivos debe quedarse el primero');
          }
          if (!/un archivo cada vez/i.test(several.error)) {
            throw new Error('No se avisa de que se abre solo uno');
          }

          const none = CADE.Drop.first([]);
          if (none.file || !none.error) {
            throw new Error('Sin archivos debe explicarse, no cargar nada');
          }

          CADE.Drop.init();

          const pick = function (type) {
            const event = new Event(type, { bubbles: true, cancelable: true });
            Object.defineProperty(event, 'dataTransfer', { value: { types: ['Files'] } });
            return event;
          };

          document.body.dispatchEvent(pick('dragenter'));

          const hint = document.getElementById('drop-hint');
          if (!hint || hint.hidden) throw new Error('El aviso no aparece al arrastrar');

          document.body.dispatchEvent(pick('dragleave'));
          if (!hint.hidden) throw new Error('El aviso no se retira al salir');

          return 'el aviso aparece y se retira, y se abre un archivo cada vez';
        }
      });

      /* Arrastrar una pieza de la paleta (fase 35): cae centrada en el
         cursor, queda seleccionada y se puede deshacer. */
      tests.drag.push({
        name: 'Arrastrar una pieza de la paleta',
        run: function () {
          if (!CADE.DragParts) throw new Error('Falta CADE.DragParts');
          if (!CADE.DragParts.accepts([CADE.DragParts.type])) {
            throw new Error('No se reconoce el arrastre de una pieza');
          }
          if (!CADE.DragParts.accepts(['text/plain'])) {
            throw new Error('El tipo de reserva no se reconoce');
          }
          if (CADE.DragParts.accepts(['Files'])) {
            throw new Error('Un archivo soltado no debe tratarse como pieza');
          }

          CADE.Editor.load(CADE.io.project.normalize({
            format: 'mandolab',
            version: 1,
            meta: { name: 'Arrastre de prueba' },
            components: [],
            wires: []
          }));

          const before = CADE.Editor.project().components.length;
          const dropped = CADE.DragParts.place('lampara', { x: 300, y: 200 });
          if (!dropped) throw new Error('No se colocó la pieza soltada');

          const def = CADE.Symbols.get('lampara');
          if (dropped.x + def.w / 2 !== 300 || dropped.y + def.h / 2 !== 200) {
            throw new Error('La pieza no queda centrada en el cursor: ' + dropped.x + ', ' + dropped.y);
          }
          if (CADE.Editor.project().components.length !== before + 1) {
            throw new Error('La pieza no entró en el proyecto');
          }
          if (CADE.Editor.selection().ids.indexOf(dropped.id) === -1) {
            throw new Error('La pieza soltada no queda seleccionada');
          }
          if (CADE.DragParts.place('no-existe', { x: 40, y: 40 }) !== null) {
            throw new Error('Se colocó un tipo que no existe');
          }

          CADE.Editor.undo();
          if (CADE.Editor.project().components.length !== before) {
            throw new Error('Deshacer no retira la pieza soltada');
          }

          return 'cae centrada, queda seleccionada y se deshace';
        }
      });
})(window);
