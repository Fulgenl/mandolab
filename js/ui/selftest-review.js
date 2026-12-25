/* MandoLab · comprobaciones de la revisión, los contactos y las capas (fase 69) */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };

  function example(index) {
    return CADE.io.project.normalize(CADE.Examples.list()[index].project);
  }

  function titles(project) {
    return CADE.Review.check(project).map(function (item) { return item.title; });
  }

  function expect(condition, message) {
    if (!condition) throw new Error(message);
  }

  tests.checks.push(
    {
      name: 'La revisión encuentra los descuidos',
      run: function () {
        CADE.Examples.list().forEach(function (entry) {
          const found = titles(CADE.io.project.normalize(entry.project));
          expect(!found.length, entry.name + ' no debería avisar: ' + found.join(', '));
        });

        const loose = example(0);
        const removed = loose.wires.pop();
        expect(removed && titles(loose).indexOf('Borne sin cable') !== -1, 'No ve un borne suelto');

        const orphan = example(0);
        const coil = orphan.components.find(function (c) { return c.type === 'bobina-contactor'; });
        coil.device = coil.label = 'KM9';
        const found = titles(orphan);
        expect(found.indexOf('Contacto sin bobina') !== -1, 'No ve el contacto sin bobina');
        expect(found.indexOf('Bobina sin contactos') !== -1, 'No ve la bobina sin contactos');
        expect(CADE.Review.check(orphan)[0].level === 'fallo', 'Los fallos van delante');

        const twice = example(2);
        const coils = twice.components.filter(function (c) { return c.type === 'bobina-contactor'; });
        coils[1].label = coils[1].device = coils[0].label;
        expect(titles(twice).indexOf('Referencia repetida') !== -1, 'No ve la referencia repetida');

        const dark = example(0);
        dark.components = dark.components.filter(function (c) { return c.type !== 'fuente-1f'; });
        expect(titles(dark).indexOf('Sin alimentación') !== -1, 'No ve que falta la fuente');
        return 'Ejemplos limpios; bornes, bobinas, contactos, nombres y fuente';
      }
    },
    {
      name: 'Cada bobina lista sus contactos',
      run: function () {
        const project = example(2);
        const layout = CADE.CrossRefs.layout(project, true);
        const ids = Object.keys(layout);
        expect(ids.length === 2, 'Deben ser dos bobinas con contactos: ' + ids.length);

        ids.forEach(function (id) {
          expect(layout[id].contacts.length === 3, 'Cada contactor tiene tres contactos');
          project.wires.forEach(function (wire) {
            for (let i = 1; i < wire.points.length; i += 1) {
              const a = wire.points[i - 1];
              const b = wire.points[i];
              expect(!CADE.WireLabels.intersects(layout[id].box, {
                x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]),
                w: Math.abs(a[0] - b[0]) + 1, h: Math.abs(a[1] - b[1]) + 1
              }), 'La lista pisa un cable');
            }
          });
        });

        const framed = CADE.io.exporter.build(project, { frame: true, refs: true }).svg;
        const plain = CADE.io.exporter.build(project, { frame: false, refs: true }).svg;
        const none = CADE.io.exporter.build(project, { frame: true, refs: false }).svg;
        expect(/NA 13-14 · [A-Z]\d/.test(framed) && /class="zone"/.test(framed), 'Falta la zona con marco');
        expect(/NA 13-14</.test(plain) && !/class="zone"/.test(plain), 'Sin marco no hay zonas');
        expect(!/class="xref"/.test(none), 'Sin referencias no se listan');
        return 'Contactos sin pisar cables y con su zona al exportar';
      }
    },
    {
      name: 'El lienzo solo redibuja lo que cambia',
      run: function () {
        const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        const item = function (id, x) { return { id: id, html: '<rect data-id="' + id + '" x="' + x + '"/>' }; };
        const order = function () {
          return Array.from(layer.children).map(function (n) { return n.dataset.id + n.getAttribute('x'); }).join(' ');
        };
        const update = CADE.Layers.update;

        update(layer, [item('a', 1), item('b', 2), item('c', 3)]);
        const kept = layer.children[0];
        expect(update(layer, [item('a', 1), item('b', 9), item('c', 3)]) === 1, 'Debe cambiar uno');
        expect(order() === 'a1 b9 c3' && layer.children[0] === kept, 'Rehizo un elemento igual');
        update(layer, [item('c', 3), item('a', 1)]);
        expect(order() === 'c3 a1', 'No respeta el orden: ' + order());
        update(layer, [item('d', 4), item('c', 3), item('e', 5), item('a', 1)]);
        expect(order() === 'd4 c3 e5 a1', 'No inserta en su sitio: ' + order());
        update(layer, []);
        expect(!layer.children.length, 'No vacía la capa');
        return 'Cambiar, reordenar, insertar y vaciar';
      }
    }
  );
})(window);
