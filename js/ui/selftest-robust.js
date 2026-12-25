/* MandoLab · comprobaciones de textos importados y robustez (fase 68) */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };

  function assert(condition, message) {
    if (!condition) throw new Error(message);
  }

  function project(components, wires) {
    return { format: 'mandolab', version: 1, meta: { name: 'Prueba' }, components: components, wires: wires };
  }

  function part(id, type, x, y) {
    return { id: id, type: type, x: x, y: y, rotation: 0, label: id, device: id, props: {} };
  }

  function wire(id, a, ta, b, tb) {
    return { id: id, points: [[0, 0], [20, 0]], from: { component: a, terminal: ta }, to: { component: b, terminal: tb } };
  }

  function checkTexts() {
    const dxf = ['999', 'comentario', '0', 'SECTION', '2', 'ENTITIES',
      '0', 'INSERT', '2', 'LÁMPARA', '10', '100', '20', '100',
      '0', 'TEXT', '1', 'H7', '10', '104', '20', '104', '40', '3',
      '0', 'MTEXT', '3', '{\\fArial|b1;Cuadro}\\P', '1', 'Motor 5%%d \\S1/2;', '10', '300', '20', '300', '40', '4',
      '0', 'INSERT', '2', 'MOTOR', '10', '300', '20', '200',
      '0', 'ENDSEC', '0', 'EOF'].join('\n');
    assert(CADE.Import.detect(dxf) === 'dxf', 'Un DXF que empieza con comentarios debe reconocerse');
    const result = CADE.Dxf.analyze(dxf, {});
    const notes = CADE.io.project.normalize(result.project).notes;
    assert(result.project.components[0].label === 'H7', 'El texto corto junto al bloque es su referencia');
    assert(notes.length === 1 && notes[0].text === 'Cuadro\nMotor 5° 1/2',
      'El MTEXT debe entrar como una nota sin marcas de formato: ' + JSON.stringify(notes));
    assert(result.report.texts === 1, 'El informe debe contar la nota');

    const row = function (id, klass, label, x, y) {
      return '*' + id + '*' + klass + '#' + label + '#########*' +
        [0, 0, 0, 0, 0, 0, 0, 0, x, y, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0].join('*') + '#';
    };
    const cad = CADE.Cad.analyze('CADe_SIMU' + row(1, 9008, '-H1', 40, 40) +
      row(2, 20000, 'Bomba del pozo', 70, 40) + row(3, 20000, 'XXX', 90, 90), {});
    assert(cad.project.notes.length === 1 && cad.project.notes[0].text === 'Bomba del pozo',
      'El rótulo del .cad debe entrar como nota y «XXX» no');
    return 'DXF y .cad: los textos entran como notas y las referencias siguen en su pieza';
  }

  function checkBlocks() {
    const expected = {
      MAGNETOTERMICO: 'magnetotermico', 'RELÉ_TÉRMICO': 'rele-termico', GUARDAMOTOR: 'guardamotor',
      BOBINA_CONTACTOR: 'bobina-contactor', CONTACTOR: 'contacto-potencia-3p', PULSADOR_NC: 'pulsador-nc',
      PULSADOR_MARCHA: 'pulsador-na', INTERRUPTOR_DIFERENCIAL: 'diferencial', INTERRUPTOR: 'interruptor',
      SETA: 'seta-emergencia', MOTOR_1F: 'motor-1f', MOTOR: 'motor-3f', ARBOL: null
    };
    Object.keys(expected).forEach(function (name) {
      const type = CADE.DxfParse.blockType(name);
      assert(type === expected[name], name + ' debe ser ' + expected[name] + ' y es ' + type);
      assert(!type || CADE.Symbols.has(type), 'El tipo ' + type + ' no existe en el catálogo');
    });
    return Object.keys(expected).length + ' nombres de bloque bien traducidos';
  }

  function checkFile() {
    const clean = CADE.io.project.normalize(project(
      [part('a', 'lampara', 40, 40), part('a', 'lampara', 200, 40), part('b', 'no-existe', 0, 0)],
      [wire('w', 'a', '1', 'a', '99'), wire('w', 'zz', '1', 'a', '2'),
        { id: 'corto', points: [[40, 40]], from: { component: 'a', terminal: '1' }, to: { component: 'a', terminal: '2' } }]
    ));
    assert(clean.components.length === 2, 'Una pieza de tipo desconocido no debe quedarse oculta');
    assert(clean.components[0].id !== clean.components[1].id, 'Dos piezas no pueden compartir id');
    assert(clean.wires[0].from && !clean.wires[0].to && !clean.wires[1].from,
      'Un extremo a un borne que no existe debe quedar libre');
    assert(clean.wires.length === 3 && clean.wires[2].points.length === 2,
      'Un cable conectado de un solo punto debe conservarse');
    return 'ids repetidos, tipos desconocidos y extremos rotos se corrigen al abrir';
  }

  function checkTouching() {
    const Editor = CADE.Editor;
    const Render = CADE.EditorRender;
    Editor.load(CADE.io.project.normalize(project(
      [part('H1', 'lampara', 100, 100), part('H2', 'lampara', 100, 300)], [wire('w', 'H1', '2', 'H2', '1')]
    )));
    const a = Render.terminalPoint(Editor.findComponent('H1'), '2');
    const b = Render.terminalPoint(Editor.findComponent('H2'), '1');
    Editor.applySelection(['H2']);
    Editor.nudge(a.x - b.x, a.y - b.y);
    /* Sin lienzo (tests.html) nadie dibuja: los cables se ajustan a mano. */
    Editor.syncWires();
    const touching = Editor.project().wires[0].points;
    assert(touching.length === 2 && touching[0][1] === touching[1][1], 'Los dos bornes deben coincidir');
    assert(CADE.io.project.parse(CADE.io.project.serialize(Editor.project())).wires.length === 1,
      'El cable entre dos bornes que se tocan no debe perderse al guardar');
    Editor.nudge(0, 100);
    Editor.syncWires();
    const moved = Editor.project().wires[0].points;
    const end = Render.terminalPoint(Editor.findComponent('H2'), '1');
    assert(moved[moved.length - 1][1] === end.y, 'Al separar las piezas el cable debe seguir a su borne');

    /* Deshacer con el reloj en marcha no deja al motor con el esquema viejo. */
    Editor.applySelection(['H2']);
    Editor.deleteSelection();
    CADE.Simulation.init();
    CADE.Simulation.play();
    Editor.undo();
    CADE.Simulation.play();
    const active = Object.keys(CADE.Simulation.state().sim.snapshot.active).length;
    CADE.Simulation.stop();
    Editor.reset();
    assert(active === 2, 'Tras deshacer se simula el esquema actual, no el anterior');
    return 'el cable sobrevive a dos bornes juntos y deshacer renueva el motor';
  }

  function checkSelective() {
    const parts = [part('G', 'fuente-1f', 0, 0), part('D1', 'diferencial-2p', 0, 0), part('D2', 'diferencial-2p', 0, 0),
      part('X1', 'borne', 0, 0), part('X2', 'borne', 0, 0)];
    const base = [wire('1', 'G', 'L', 'D1', '1'), wire('2', 'G', 'L', 'D2', '1'),
      wire('3', 'D1', '2', 'X1', '1'), wire('4', 'D2', '2', 'X2', '1')];
    const run = function (extra) {
      const sim = CADE.engine.create(project(parts, base.concat(extra)));
      sim.advance(200);
      const controls = sim.state().controls;
      return [Boolean(controls.D1.tripped), Boolean(controls.D2.tripped)].join();
    };
    assert(run([wire('5', 'X1', '1', 'G', 'PE')]) === 'true,false', 'Solo debe saltar el diferencial de la falta');
    assert(run([wire('5', 'G', 'L', 'G', 'PE')]) === 'false,false', 'Una falta aguas arriba no la ve ninguno');
    assert(run([wire('5', 'X1', '1', 'G', 'PE'), wire('6', 'X2', '1', 'X1', '1')]) === 'true,true',
      'En paralelo sobre la misma falta saltan los dos');
    return 'cada diferencial solo dispara por lo que cuelga de él';
  }

  /* Cada pieza con una bobina y una lámpara, en los cuatro giros: el cable no
     entra en ninguna de las dos ni pisa sus otros bornes. */
  function checkOwnPieces() {
    const Editor = CADE.Editor;
    const Render = CADE.EditorRender;
    let count = 0;

    try {
      ['pulsador-na', 'fuente-1f', 'magnetotermico', 'bobina-contactor'].forEach(function (type) {
        [0, 90, 180, 270].forEach(function (rotation) {
          [[400, 0], [400, 300], [0, 300], [-300, 200]].forEach(function (shift) {
            const a = Object.assign(part('a', type, 600, 400), { rotation: rotation });
            const b = part('b', 'bobina-contactor', 600 + shift[0], 400 + shift[1]);
            const wires = CADE.Symbols.get(type).terminals.map(function (terminal, index) {
              return wire('w' + index, 'a', terminal.id, 'b', index % 2 ? 'A2' : 'A1');
            });
            Editor.load(CADE.io.project.normalize(project([a, b], wires)));
            Editor.syncWires();

            Editor.project().wires.forEach(function (item) {
              const ends = [item.points[0], item.points[item.points.length - 1]].map(String);
              const rects = Editor.ownRects(['a', 'b']).filter(function (rect) {
                return !rect.pin || ends.indexOf(String([rect.x + 1, rect.y + 1])) === -1;
              });
              assert(!Render.pathHitsObstacles(item.points, rects),
                type + ' a ' + rotation + '° entra en su pieza: ' + JSON.stringify(item.points));
              count += 1;
            });
          });
        });
      });
    } finally {
      Editor.reset();
    }

    return count + ' cables rodean las dos piezas que unen';
  }

  /* Sobre un borne, lo que se ve antes del clic es el cable que queda. */
  function checkPreview() {
    const Editor = CADE.Editor;
    const core = Editor._core;

    try {
      Editor.load(CADE.io.project.normalize(project(
        [part('a', 'pulsador-na', 200, 60), part('b', 'bobina-contactor', 400, 60)], [])));
      core.startWiring('a', '14');
      core.state.wiring.target = { component: 'b', terminal: 'A1' };
      const seen = Editor.wiringPreview().map(function (point) { return [point.x, point.y]; });
      core.finishWiring('b', 'A1');
      const made = Editor.project().wires[0].points;
      assert(JSON.stringify(seen) === JSON.stringify(made),
        'La vista previa no coincide: ' + JSON.stringify([seen, made]));
      return 'Vista previa y cable final: los mismos ' + made.length + ' puntos';
    } finally {
      Editor.reset();
    }
  }

  /* Los bornes 13 y 21 del final de carrera estaban 20 px más adentro: al
     abrir un archivo de entonces el cable se recorta y conserva sus codos. */
  function checkOldEnds() {
    const Editor = CADE.Editor;
    const item = wire('w', 'a', 'L', 'b', '13');
    item.points = [[120, 100], [200, 100], [200, 60], [240, 60], [240, 140], [320, 140]];

    try {
      Editor.load(CADE.io.project.normalize(project(
        [part('a', 'fuente-1f', 40, 60), part('b', 'final-carrera', 300, 100)], [item])));
      Editor.syncWires();
      const points = Editor.project().wires[0].points;
      assert(points.length === 6 && String(points[2]) === '200,60' && String(points[5]) === '300,140',
        'Se han perdido los codos: ' + JSON.stringify(points));
      return 'El cable se recorta hasta el borne nuevo sin perder sus codos';
    } finally {
      Editor.reset();
    }
  }

  tests.checks.push(
    { name: 'Los textos importados son notas', run: checkTexts },
    { name: 'Nombres de bloque del DXF', run: checkBlocks },
    { name: 'Un archivo dañado se corrige al abrir', run: checkFile },
    { name: 'Bornes juntos y deshacer simulando', run: checkTouching },
    { name: 'El diferencial solo ve su circuito', run: checkSelective },
    { name: 'Un cable no atraviesa las piezas que une', run: checkOwnPieces },
    { name: 'La vista previa es el cable final', run: checkPreview },
    { name: 'Un extremo recortado conserva sus codos', run: checkOldEnds }
  );
})(window);
