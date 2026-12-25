/* MandoLab · comprobaciones de las páginas y los enlaces (fase 71) */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };

  function expect(condition, message) {
    if (!condition) throw new Error(message);
  }

  function part(id, type, x, y, label) {
    return { id: id, type: type, x: x, y: y, rotation: 0, label: label || id, device: label || id, props: {} };
  }

  function wire(id, a, b) {
    return {
      id: id, points: [[0, 0], [20, 0]],
      from: { component: a[0], terminal: a[1] }, to: { component: b[0], terminal: b[1] }
    };
  }

  /* Fuente, pulsador y bobina en la primera página; su contacto y una lámpara
     en la segunda. La fase y el neutro pasan de una a otra con enlaces. */
  function sample() {
    return CADE.io.project.normalize({
      format: 'mandolab', version: 2, page: 0, meta: { name: 'Dos páginas' },
      components: [
        part('G1', 'fuente-1f', 40, 60), part('SB1', 'pulsador-na', 200, 60),
        part('K', 'bobina-contactor', 320, 140, 'KM1'),
        part('EL', 'enlace', 200, 200, 'L'), part('EN', 'enlace', 200, 260, 'N')
      ],
      wires: [
        wire('w1', ['G1', 'L'], ['SB1', '13']), wire('w2', ['SB1', '14'], ['K', 'A1']),
        wire('w3', ['K', 'A2'], ['G1', 'N']), wire('w4', ['G1', 'L'], ['EL', '1']),
        wire('w5', ['G1', 'N'], ['EN', '1'])
      ],
      pages: [{ id: 'a', name: 'Mando' }, {
        id: 'b', name: 'Señalización',
        components: [
          part('FL', 'enlace', 40, 60, 'L'), part('FN', 'enlace', 40, 260, 'N'),
          part('C', 'contacto-aux-na', 160, 60, 'KM1'), part('H1', 'lampara', 300, 140)
        ],
        wires: [
          wire('v1', ['FL', '1'], ['C', '13']), wire('v2', ['C', '14'], ['H1', '1']),
          wire('v3', ['H1', '2'], ['FN', '1'])
        ],
        notes: [{ id: 'n1', x: 0, y: 0, text: 'Pilotos' }]
      }]
    });
  }

  tests.checks.push(
    {
      name: 'Las páginas se guardan y se recuperan enteras',
      run: function () {
        const Pages = CADE.Pages;
        const format = CADE.io.project;
        const project = sample();
        expect(Pages.count(project) === 2 && Pages.whole(project).components.length === 9, 'Faltan piezas');

        Pages.activate(project, 1);
        expect(project.components.length === 4 && project.notes.length === 1, 'No activa la segunda página');
        expect(Pages.wireOffset(project) === 5, 'La numeración no sigue entre páginas');
        const back = format.parse(format.serialize(project));
        expect(back.version === 2 && back.page === 1 && back.components.length === 4, 'No vuelve igual');
        expect(Pages.whole(back).wires.length === 8, 'Se pierden cables al guardar');
        expect(Pages.nameOf(back, 1) === 'Señalización', 'Se pierde el nombre');

        Pages.removeCurrent(back);
        expect(!back.pages && back.components.length === 5, 'Al quitar una página debe quedar la otra');
        expect(JSON.parse(format.serialize(back)).version === 1, 'Con una página se guarda como versión 1');
        return 'Ida y vuelta, numeración seguida, quitar y versión del archivo';
      }
    },
    {
      name: 'Los ids repetidos entre páginas no cruzan los cables',
      run: function () {
        const clash = CADE.io.project.normalize({
          format: 'mandolab', version: 2, page: 0,
          components: [part('A', 'lampara', 0, 0)], wires: [],
          pages: [{ name: 'Uno' }, {
            name: 'Dos', components: [part('A', 'lampara', 0, 0, 'H2'), part('B', 'borne', 100, 0)],
            wires: [wire('w', ['A', '1'], ['B', '1'])]
          }]
        });
        const page = clash.pages[1];
        expect(page.components[0].id !== 'A', 'No renombra la pieza repetida');
        expect(page.wires[0].from.component === page.components[0].id, 'El cable no sigue a su pieza');
        return 'El cable sigue a la pieza renombrada';
      }
    },
    {
      name: 'Un enlace une páginas y el mando actúa entre ellas',
      run: function () {
        const project = sample();
        const all = CADE.Pages.whole(project);
        const idle = CADE.engine.solve(all, {});
        const on = CADE.engine.solve(all, { SB1: { held: true } }, idle);
        expect(!idle.energized.H1, 'La lámpara no debe lucir en reposo');
        expect(on.energized.K && on.energized.H1, 'La lámpara de la otra página no se enciende');

        expect(!CADE.Review.check(project).length, 'La revisión no debería avisar: ' +
          CADE.Review.check(project).map(function (item) { return item.title; }).join(', '));
        project.pages[1].components[0].label = project.pages[1].components[0].device = 'X';
        const titles = CADE.Review.check(project).map(function (item) { return item.title; });
        expect(titles.indexOf('Enlace sin pareja') !== -1, 'No ve el enlace sin pareja');
        return 'Contacto y lámpara en otra página, y aviso del enlace suelto';
      }
    },
    {
      name: 'Las referencias y la exportación nombran la página',
      run: function () {
        const project = sample();
        const refs = CADE.io.exporter.build(project, { frame: true, refs: true, numbers: true }).svg;
        expect(/NA 13-14 · pág\. 2/.test(refs), 'La bobina no dice en qué página está su contacto');
        expect(/Pág\. 1 de 2/.test(refs), 'El cajetín no lleva la página');

        const second = CADE.io.exporter.build(CADE.Pages.at(project, 1), { frame: true, numbers: true }).svg;
        expect(/Pág\. 2 de 2/.test(second) && project.page === 0, 'No dibuja la otra página');
        expect(/>6<\/text>/.test(second), 'Los cables de la segunda página siguen la cuenta');
        return 'Página del contacto, cajetín y numeración';
      }
    },
    {
      name: 'El editor cambia, deshace y renombra entre páginas',
      run: function () {
        const Editor = CADE.Editor;
        const before = CADE.io.project.serialize(Editor.project());
        try {
          Editor.load(sample());
          expect(Editor.goPage(1) && Editor.findComponent('H1'), 'No cambia de página');
          expect(!Editor.canUndo || !Editor.canUndo(), 'Cambiar de página no se deshace');
          Editor.goPage(0);
          Editor.updateComponent('K', { label: 'KM7' });
          const contact = Editor.whole().components.find(function (item) { return item.id === 'C'; });
          expect(contact.device === 'KM7', 'El contacto de la otra página no sigue a su bobina');

          Editor.goTo('H1');
          expect(Editor.project().page === 1, 'Ir a una pieza debe abrir su página');
          Editor.removePage();
          expect(!Editor.project().pages, 'No quita la página');
          Editor.undo();
          expect(Editor.whole().components.length === 9, 'Deshacer no recupera la página');
          return 'Cambiar, renombrar, localizar, quitar y deshacer';
        } finally {
          Editor.load(CADE.io.project.parse(before));
        }
      }
    }
  );
})(window);
