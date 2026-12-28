/* ==========================================================================
   MandoLab · pruebas de cables, autómata y neumática en el programa
   Los tres ejemplos nuevos, el guardado de sus datos, la vista de contactos y
   la revisión. tests.html las recoge con las demás de los ejemplos.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  function assert(condition, message) {
    if (!condition) throw new Error(message);
  }

  function projectOf(id) { return CADE.Examples.find(id).project; }

  function checkExamples() {
    const long = CADE.engine.create(projectOf('linea-larga'));
    long.setControl('s1', { closed: true });
    const drops = CADE.engine.cables.of(projectOf('linea-larga'), long.snapshot());
    assert(drops.loads.h1.over && drops.loads.h2.percent > drops.loads.h1.percent,
      'Los dos focos deben pasar del límite y H2 caer más');
    assert(drops.faults.h2.max < drops.faults.h1.max, 'El cortocircuito debe bajar con la distancia');

    const plc = CADE.engine.create(projectOf('marcha-automata'));
    const push = function (id) {
      plc.setControl(id, { held: true });
      plc.advance(200);
      plc.setControl(id, { held: false });
      plc.advance(200);
    };
    push('sb1');
    assert(plc.snapshot().energized.k1 && !plc.snapshot().energized.h1, 'SB1 debe dejar KM1 en marcha');
    assert(plc.snapshot().energized.h2, 'KM1 debe encender H2');
    plc.advance(3200);
    assert(plc.snapshot().energized.h1, 'H1 debe encender a los 3 s');
    push('sb2');
    assert(!plc.snapshot().energized.k1 && !plc.snapshot().energized.h1, 'SB2 debe pararlo todo');

    const air = CADE.engine.create(projectOf('vaiven-cilindro'));
    air.setControl('s1', { closed: true });
    let out = 0;
    let back = 0;
    let was = 0;
    for (let i = 0; i < 200; i += 1) {
      air.advance(50);
      const pos = air.snapshot().detail.a1.pos;
      if (pos === 1 && was < 1) out += 1;
      if (pos === 0 && was > 0) back += 1;
      was = pos;
    }
    assert(out >= 2 && back >= 2, 'El cilindro debe ir y venir solo: ' + out + ' / ' + back);
    assert(!air.snapshot().air.leak, 'El vaivén no debe perder aire');
    return 'Línea larga, autómata y vaivén';
  }

  function checkSaving() {
    const wire = { points: [[0, 0], [100, 0]], cable: { length: 25, section: 2.5, material: 'al' } };
    const plc = { id: 'p', type: 'automata', x: 0, y: 0, props: { program: '// ' + 'x'.repeat(200) + '\nQ1 = I1' } };
    const read = CADE.io.project.normalize({
      format: 'mandolab', version: 1, meta: { name: 'x' }, components: [plc], wires: [wire]
    });
    assert(JSON.stringify(read.wires[0].cable) === JSON.stringify({ material: 'al', length: 25, section: 2.5 }),
      'El cable pierde sus datos al abrir');
    assert(/Q1 = I1$/.test(read.components[0].props.program), 'El programa se recorta al abrir');
    assert(CADE.ProjectExtra.cable({ length: -1, section: 'x' }) === null, 'Acepta datos sin sentido');

    const first = { points: [[0, 0], [25, 0]] };
    const second = { points: [[25, 0], [100, 0]] };
    CADE.ProjectExtra.splitCable(wire, first, second);
    assert(first.cable.length === 6.25 && second.cable.length === 18.75, 'Al partir el cable no se reparten los metros');
    return 'Cables y programas se guardan enteros';
  }

  function checkLadder() {
    const program = CADE.engine.plcLang.compile('Q1 = NOT (I1 AND I2) AND I3\nT1 = TON(Q1, 2s)');
    const idle = CADE.Ladder.svg(program.rungs, null);
    assert(idle.indexOf('is-live') === -1, 'Parado no debe iluminar nada');
    assert((idle.match(/class="ld-mark/g) || []).length === 4, 'Faltan contactos en el dibujo');
    const live = CADE.Ladder.svg(program.rungs, { I2: false, I1: true, I3: true, Q1: true });
    assert(/ld-out is-live/.test(live), 'La salida activa no se ilumina');
    return 'Serie, paralelo y negados';
  }

  function checkReview() {
    ['linea-larga', 'marcha-automata', 'vaiven-cilindro'].forEach(function (id) {
      const issues = CADE.Review.check(projectOf(id));
      assert(!issues.length, id + ': ' + issues.map(function (item) {
        return item.title + ' ' + item.detail;
      }).join(' | '));
    });
    const broken = projectOf('vaiven-cilindro');
    broken.components.find(function (item) { return item.id === 'v1'; }).device = 'YV9';
    assert(CADE.Review.check(broken).some(function (item) { return item.title === 'Válvula sin bobina'; }),
      'No avisa de una válvula sin bobina');
    const wrong = projectOf('marcha-automata');
    wrong.components.find(function (item) { return item.id === 'a1'; }).props.program = 'Q9 = I1';
    assert(CADE.Review.check(wrong).some(function (item) { return item.title === 'Error en el programa'; }),
      'No avisa de un programa con errores');
    return 'Ejemplos limpios y descuidos avisados';
  }

  CADE.Examples.tests.push(
    { name: 'Ejemplos de cables, autómata y neumática', run: checkExamples },
    { name: 'Guardado de cables y programas', run: checkSaving },
    { name: 'Vista de contactos del autómata', run: checkLadder },
    { name: 'Revisión de autómata y neumática', run: checkReview }
  );
})(window);
