/* ==========================================================================
   MandoLab · motor · pruebas de potencia
   Aparatos bipolares, motor de seis bornes e inversión de giro.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine;
  const comp = engine.testKit.comp;
  const project = engine.testKit.project;
  const wire = engine.testKit.wire;
  const assert = engine.testKit.assert;

  /* 14. Segunda tanda: interruptor, pulsador doble, flotador, protecciones
     bipolares y contacto de potencia de dos polos. */
  function checkBipolarBatch() {
    const types = [
      'interruptor', 'pulsador-doble', 'flotador',
      'magnetotermico-2p', 'diferencial-2p', 'contacto-potencia-2p'
    ];

    types.forEach(function (type) {
      assert(engine.devices.get(type), type + ': sin modelo');
      assert(CADE.Symbols.get(type), type + ': sin símbolo');
    });

    const double = engine.devices.get('pulsador-doble');
    assert(double.poles({}, {}, false).join() === '21,22',
      'El pulsador doble debe cerrar el NC en reposo');
    assert(double.poles({}, { held: true }, true).join() === '13,14',
      'Pulsado debe cerrar el NA y soltar el NC');

    const thermal = engine.devices.get('magnetotermico-2p');
    assert(thermal.poles({}, {}, false).length === 2,
      'El magnetotérmico bipolar cerrado debe conducir dos polos');
    assert(thermal.poles({}, { tripped: true }, true).length === 0,
      'Disparado debe abrir los dos polos');

    const differential = engine.devices.get('diferencial-2p');
    assert(differential.poles({}, {}, false).length === 2,
      'El diferencial bipolar debe conducir dos polos');

    const contact = engine.devices.get('contacto-potencia-2p');
    assert(contact.poles({}, {}, true).length === 2,
      'El contacto de potencia 2P accionado debe cerrar dos polos');

    /* Interruptor: empieza abierto y se queda en la posición elegida. */
    const switchSim = engine.create(project([
      comp('F1', 'fuente-1f'),
      comp('Q1', 'interruptor'),
      comp('H1', 'lampara')
    ], [
      wire('F1', 'L', 'Q1', '1'),
      wire('Q1', '2', 'H1', '1'),
      wire('H1', '2', 'F1', 'N')
    ]));
    assert(!switchSim.snapshot().energized.H1, 'El interruptor debe empezar abierto');
    switchSim.setControl('Q1', { closed: true });
    assert(switchSim.snapshot().energized.H1, 'Cerrado debe alimentar la lámpara');
    switchSim.setControl('Q1', { closed: false });
    assert(!switchSim.snapshot().energized.H1, 'Abierto debe cortar y quedarse así');

    /* Pulsador doble: el NC deja pasar en reposo y el NA cierra al pulsar. */
    const doubleSim = engine.create(project([
      comp('F1', 'fuente-1f'),
      comp('S1', 'pulsador-doble'),
      comp('H1', 'lampara')
    ], [
      wire('F1', 'L', 'S1', '21'),
      wire('S1', '22', 'H1', '1'),
      wire('H1', '2', 'F1', 'N')
    ]));
    assert(doubleSim.snapshot().energized.H1, 'El NC del pulsador doble deja pasar en reposo');
    doubleSim.setControl('S1', { held: true });
    assert(!doubleSim.snapshot().energized.H1, 'Pulsado abre el NC');

    /* Flotador: NC cerrado en reposo y abierto al alcanzar el nivel. */
    const floatSim = engine.create(project([
      comp('F1', 'fuente-1f'),
      comp('SL1', 'flotador'),
      comp('H1', 'lampara')
    ], [
      wire('F1', 'L', 'SL1', '21'),
      wire('SL1', '22', 'H1', '1'),
      wire('H1', '2', 'F1', 'N')
    ]));
    assert(floatSim.snapshot().energized.H1, 'El flotador en reposo debe dejar pasar');
    floatSim.setControl('SL1', { actuated: true });
    assert(!floatSim.snapshot().energized.H1, 'Al alcanzar el nivel debe abrir');

    /* Magnetotérmico bipolar: alimenta, dispara y rearma. */
    const protectSim = engine.create(project([
      comp('F1', 'fuente-1f'),
      comp('Q2', 'magnetotermico-2p'),
      comp('H1', 'lampara')
    ], [
      wire('F1', 'L', 'Q2', '1'),
      wire('Q2', '2', 'H1', '1'),
      wire('H1', '2', 'F1', 'N')
    ]));
    assert(protectSim.snapshot().energized.H1, 'El bipolar cerrado debe alimentar');
    protectSim.trip('Q2');
    assert(!protectSim.snapshot().energized.H1, 'Al disparar debe cortar la lámpara');
    protectSim.reset('Q2');
    assert(protectSim.snapshot().energized.H1, 'El rearme debe reponer el bipolar');

    /* Contacto de potencia 2P gobernado por su bobina. */
    const powerSim = engine.create(project([
      comp('F1', 'fuente-1f'),
      comp('KM1', 'bobina-contactor', { label: 'KM1', device: 'KM1' }),
      comp('C1', 'contacto-potencia-2p', { label: 'KM1', device: 'KM1' }),
      comp('H1', 'lampara')
    ], [
      wire('F1', 'L', 'KM1', 'A1'),
      wire('KM1', 'A2', 'F1', 'N'),
      wire('F1', 'L', 'C1', '1'),
      wire('C1', '2', 'H1', '1'),
      wire('H1', '2', 'C1', '3'),
      wire('C1', '4', 'F1', 'N')
    ]));
    assert(powerSim.snapshot().energized.H1, 'La bobina debe cerrar el contacto de potencia 2P');

    /* Diferencial bipolar: una falta fase-PE lo dispara y queda enclavado. */
    const groundSim = engine.create(project([
      comp('F1', 'fuente-1f'),
      comp('QD1', 'diferencial-2p'),
      comp('H1', 'lampara')
    ], [
      wire('F1', 'L', 'QD1', '1'),
      wire('QD1', '2', 'H1', '1'),
      wire('QD1', '2', 'F1', 'PE'),
      wire('H1', '2', 'F1', 'N')
    ]));
    groundSim.advance(200);
    assert(groundSim.state().controls.QD1.tripped,
      'La falta a tierra debe disparar el diferencial bipolar');

    return 'Interruptor, pulsador doble, flotador, bipolar y contacto 2P';
  }

  /* 15. Motor de seis bornes: estrella, triángulo y sentido de giro. */
  function checkMotor6B() {
    const model = engine.devices.get('motor-3f-6b');
    const symbol = CADE.Symbols.get('motor-3f-6b');
    assert(model && model.kind === 'motor3', 'El motor de 6 bornes debe ser trifásico');
    assert(symbol && symbol.terminals.length === 6,
      'El motor de 6 bornes debe dibujar sus seis terminales');

    /* Los tres bornes de línea alimentados; el cierre de los finales se añade. */
    function motorProject(extraWires) {
      return project([
        comp('F1', 'fuente-3f'),
        comp('M1', 'motor-3f-6b')
      ], [
        wire('F1', 'L1', 'M1', 'U1'),
        wire('F1', 'L2', 'M1', 'V1'),
        wire('F1', 'L3', 'M1', 'W1')
      ].concat(extraWires || []));
    }

    function loadOf(snapshot) {
      return snapshot.loads.filter(function (item) { return item.id === 'M1'; })[0];
    }

    /* Sin cerrar los finales no hay devanados: el motor no gira. */
    const open = engine.solve(motorProject());
    assert(loadOf(open).connection === 'abierta',
      'Sin unir U2, V2 y W2 la conexión debe estar abierta');
    assert(!open.energized.M1, 'Con los finales al aire el motor no debe girar');

    /* Estrella: el contactor de estrella une los tres finales. */
    const star = engine.solve(motorProject([
      wire('M1', 'U2', 'M1', 'V2'),
      wire('M1', 'V2', 'M1', 'W2')
    ]));
    assert(star.energized.M1, 'En estrella el motor debe girar');
    assert(loadOf(star).connection === 'estrella', 'Debe detectar la conexión en estrella');
    assert(star.direction.M1 === 1, 'L1-L2-L3 en U1-V1-W1 debe girar a derechas');
    assert(loadOf(star).direction === 1, 'La instantánea debe publicar el sentido de giro');
    assert(!star.faults.length, 'El punto de estrella no debe inventar un cortocircuito');

    /* Triángulo: cada final se une al borne de línea siguiente. */
    const delta = engine.solve(motorProject([
      wire('M1', 'U2', 'F1', 'L2'),
      wire('M1', 'V2', 'F1', 'L3'),
      wire('M1', 'W2', 'F1', 'L1')
    ]));
    assert(delta.energized.M1, 'En triángulo el motor debe girar');
    assert(loadOf(delta).connection === 'triangulo', 'Debe detectar la conexión en triángulo');
    assert(!delta.faults.length, 'El triángulo no debe inventar un cortocircuito');

    /* Cruzar dos fases invierte el giro. */
    const inverted = engine.solve(project([
      comp('F1', 'fuente-3f'),
      comp('M1', 'motor-3f-6b')
    ], [
      wire('F1', 'L1', 'M1', 'U1'),
      wire('F1', 'L3', 'M1', 'V1'),
      wire('F1', 'L2', 'M1', 'W1'),
      wire('M1', 'U2', 'M1', 'V2'),
      wire('M1', 'V2', 'M1', 'W2')
    ]));
    assert(inverted.direction.M1 === -1, 'Al cruzar dos fases debe invertirse el giro');

    return 'Motor de 6 bornes: estrella, triángulo y giro';
  }

  /* 16. Inversión de giro con un contactor inversor. */
  function checkReversing() {
    const model = engine.devices.get('contactor-inversor-3p');
    const symbol = CADE.Symbols.get('contactor-inversor-3p');
    assert(model && model.kind === 'contact', 'El contactor inversor debe ser un contacto');
    assert(symbol && symbol.terminals.length === 6,
      'El contactor inversor debe dibujar sus seis bornes');

    /* Mando mínimo: una bobina por contactor, alimentada desde la fuente
       monofásica. El motor se puede alimentar por KM1 (directo) o por KM2
       (inversor). */
    function starter(coils) {
      const components = [
        comp('G1', 'fuente-1f'),
        comp('F1', 'fuente-3f'),
        comp('KM1', 'contacto-potencia-3p', { device: 'KM1' }),
        comp('KM2', 'contactor-inversor-3p', { device: 'KM2' }),
        comp('M1', 'motor-3f')
      ];
      const wires = [
        wire('F1', 'L1', 'KM1', '1'),
        wire('F1', 'L2', 'KM1', '3'),
        wire('F1', 'L3', 'KM1', '5'),
        wire('KM1', '2', 'M1', 'U1'),
        wire('KM1', '4', 'M1', 'V1'),
        wire('KM1', '6', 'M1', 'W1'),
        wire('F1', 'L1', 'KM2', '1'),
        wire('F1', 'L2', 'KM2', '3'),
        wire('F1', 'L3', 'KM2', '5'),
        wire('KM2', '2', 'M1', 'U1'),
        wire('KM2', '4', 'M1', 'V1'),
        wire('KM2', '6', 'M1', 'W1')
      ];

      coils.forEach(function (device, index) {
        const id = 'K' + (index + 1);
        components.push(comp(id, 'bobina-contactor', { device: device }));
        wires.push(wire('G1', 'L', id, 'A1'));
        wires.push(wire('G1', 'N', id, 'A2'));
      });

      return project(components, wires);
    }

    /* KM1 cierra el contacto directo: el motor gira a derechas. */
    const forward = engine.solve(starter(['KM1']));
    assert(forward.energized.M1, 'Con KM1 el motor debe girar');
    assert(forward.direction.M1 === 1, 'KM1 debe mantener el orden L1-L2-L3');
    assert(!forward.faults.length, 'KM1 solo no debe provocar faltas');

    /* KM2 cierra el inversor: L2 y L3 llegan cambiadas. */
    const reverse = engine.solve(starter(['KM2']));
    assert(reverse.energized.M1, 'Con KM2 el motor debe girar');
    assert(reverse.direction.M1 === -1, 'El contactor inversor debe cambiar el giro');
    assert(!reverse.faults.length, 'El inversor solo no debe provocar faltas');

    /* Si los dos contactores cierran a la vez, dos fases se juntan en el motor. */
    const both = engine.solve(starter(['KM1', 'KM2']));
    assert(both.faults.some(function (fault) { return fault.kind === 'short-phase'; }),
      'Con los dos contactores cerrados debe avisarse de cortocircuito entre fases');

    return 'Contactor inversor: marcha directa, inversa y cruce de fases';
  }

  /* 17. Cortocircuitos: abre la protección más cercana, y solo esa. */
  function checkShortTrips() {
    function run(components, wires) {
      const sim = engine.create(project(components, wires));
      sim.advance(200);
      const controls = sim.state().controls;
      const open = Object.keys(controls).filter(function (id) {
        return controls[id].tripped || controls[id].blown;
      }).sort().join();
      return { sim: sim, open: open, faults: sim.snapshot().faults.length };
    }

    /* General y derivación en serie, con el corto detrás de la derivación. */
    const parts = [comp('G', 'fuente-1f'), comp('Q1', 'magnetotermico-2p'), comp('F1', 'fusible'),
      comp('F2', 'fusible'), comp('H1', 'lampara')];
    const wires = [wire('G', 'L', 'Q1', '1'), wire('G', 'N', 'Q1', '3'), wire('Q1', '2', 'F1', '1'),
      wire('Q1', '2', 'F2', '1'), wire('F2', '2', 'H1', '1'), wire('H1', '2', 'Q1', '4')];
    const near = run(parts, wires.concat([wire('F1', '2', 'Q1', '4')]));
    assert(near.open === 'F1' && !near.faults, 'Debe fundir solo F1: ' + near.open);
    assert(near.sim.snapshot().energized.H1, 'El resto del circuito debe seguir en marcha');
    near.sim.reset('F1');
    near.sim.advance(100);
    assert(near.sim.state().controls.F1.blown, 'Si el corto sigue, debe volver a abrir');

    /* El corto está antes de los fusibles: solo puede cortarlo Q1. */
    const main = run(parts, wires.concat([wire('Q1', '2', 'Q1', '4')]));
    assert(main.open === 'Q1' && !main.faults, 'Debe disparar solo Q1: ' + main.open);

    /* Entre dos fases con un fusible en cada una: pasa por los dos. */
    const both = run([comp('G', 'fuente-3f'), comp('F1', 'fusible'), comp('F2', 'fusible'), comp('F3', 'fusible')],
      [wire('G', 'L1', 'F1', '1'), wire('G', 'L2', 'F2', '1'), wire('G', 'L3', 'F3', '1'), wire('F1', '2', 'F2', '2')]);
    assert(both.open === 'F1,F2', 'Deben fundir F1 y F2: ' + both.open);

    /* Dos en paralelo: ninguno lo corta solo. */
    const twin = run([comp('G', 'fuente-1f'), comp('F1', 'fusible'), comp('F2', 'fusible'), comp('F3', 'fusible')],
      [wire('G', 'L', 'F1', '1'), wire('G', 'L', 'F2', '1'), wire('F1', '2', 'G', 'N'), wire('F2', '2', 'G', 'N'),
        wire('G', 'L', 'F3', '1')]);
    assert(twin.open === 'F1,F2', 'Deben abrir los dos en paralelo: ' + twin.open);

    /* Un diferencial no corta un cortocircuito: la falta sigue avisada. */
    const none = run([comp('G', 'fuente-1f'), comp('QD', 'diferencial-2p')],
      [wire('G', 'L', 'QD', '1'), wire('G', 'N', 'QD', '3'), wire('QD', '2', 'QD', '4')]);
    assert(none.open === '' && none.faults, 'Sin protección debe seguir el aviso');
    return 'Cinco cortocircuitos: abre la protección más cercana y el resto sigue';
  }

  engine.tests = engine.tests.concat([
    { name: 'Los cortocircuitos disparan su protección', run: checkShortTrips },
    { name: 'Interruptor, pulsador doble y protecciones bipolares', run: checkBipolarBatch },
    { name: 'Motor de 6 bornes y arranque estrella-triángulo', run: checkMotor6B },
    { name: 'Inversión de giro con contactor inversor', run: checkReversing }
  ]);
})(window);
