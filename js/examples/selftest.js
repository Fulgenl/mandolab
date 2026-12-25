/* ==========================================================================
   MandoLab · pruebas de los esquemas de ejemplo (fase 20)
   Comprueban que cada ejemplo está bien cableado y que, al simularlo, hace
   lo que promete su ficha. tests.html recoge estas pruebas.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  function assert(condition, message) {
    if (!condition) throw new Error(message);
  }

  function exampleById(id) {
    const example = CADE.Examples.find(id);
    assert(example, 'Falta el ejemplo «' + id + '»');
    return example;
  }

  function simOf(id) {
    return CADE.engine.create(exampleById(id).project);
  }

  function loadOf(snapshot, id) {
    return (snapshot.loads || []).filter(function (load) { return load.id === id; })[0];
  }

  /* 1. Estructura: todos los bornes de todos los cables existen de verdad. */
  function checkCatalogue() {
    const list = CADE.Examples.list();
    assert(list.length >= 10, 'Se esperaban al menos diez ejemplos');

    const ids = new Set();

    list.forEach(function (example) {
      assert(!ids.has(example.id), 'Ejemplo duplicado: ' + example.id);
      ids.add(example.id);

      const project = example.project;
      assert(project.format === 'mandolab', example.id + ': formato incorrecto');
      assert(project.components.length >= 4, example.id + ': muy pocos componentes');
      assert(project.wires.length >= 4, example.id + ': muy pocos cables');

      const components = {};
      project.components.forEach(function (component) {
        assert(!components[component.id], example.id + ': componente duplicado');
        components[component.id] = component;

        const symbol = CADE.Symbols.get(component.type);
        assert(symbol, example.id + ': tipo sin símbolo ' + component.type);
        assert(CADE.engine.devices.get(component.type),
          example.id + ': tipo sin modelo ' + component.type);
      });

      project.wires.forEach(function (wire) {
        [[wire.from, 'origen'], [wire.to, 'destino']].forEach(function (pair) {
          const end = pair[0];
          const component = end && components[end.component];
          assert(component, example.id + ': cable ' + wire.id + ' sin ' + pair[1]);

          const terminals = CADE.Symbols.get(component.type).terminals.map(function (t) {
            return t.id;
          });
          assert(terminals.indexOf(end.terminal) !== -1,
            example.id + ': cable ' + wire.id + ' en borne inexistente ' + end.terminal);
        });
      });

      /* En reposo ningún ejemplo debe inventar un cortocircuito. */
      const resting = CADE.engine.solve(project);
      assert(!resting.faults.some(function (fault) {
        return fault.kind === 'short-phase';
      }), example.id + ': cortocircuito con el circuito en reposo');
    });

    return list.length + ' ejemplos bien cableados';
  }

  /* Une los bornes que comparten cable: devuelve la red de cada borne. */
  function netsOf(project) {
    const parent = {};
    const key = function (end) { return end.component + ':' + end.terminal; };
    const root = function (name) {
      let current = name;
      while (parent[current]) current = parent[current];
      return current;
    };

    project.wires.forEach(function (wire) {
      const a = root(key(wire.from));
      const b = root(key(wire.to));
      if (a !== b) parent[a] = b;
    });

    return function (component, terminal) { return root(component + ':' + terminal); };
  }

  function segmentsOf(project, netOf) {
    const list = [];
    project.wires.forEach(function (wire) {
      wire.points.slice(1).forEach(function (b, index) {
        const a = wire.points[index];
        list.push({
          wire: wire.id,
          net: netOf(wire.from.component, wire.from.terminal),
          x1: Math.min(a[0], b[0]), x2: Math.max(a[0], b[0]),
          y1: Math.min(a[1], b[1]), y2: Math.max(a[1], b[1])
        });
      });
    });
    return list;
  }

  /* Dos tramos sobre la misma línea que comparten más de un punto. */
  function overlap(a, b) {
    const x = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1);
    const y = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
    return (x === 0 && y > 0 && a.x1 === a.x2 && b.x1 === b.x2) ||
      (y === 0 && x > 0 && a.y1 === a.y2 && b.y1 === b.y2);
  }

  /* 2. Dibujo: ningún cable entra en una pieza, ni siquiera en las suyas, ni
     toca un borne o un cable de otra red, que parecería una conexión. */
  function checkDrawing() {
    const Render = CADE.EditorRender;
    let count = 0;

    CADE.Examples.list().forEach(function (example) {
      const project = example.project;
      const netOf = netsOf(project);
      const segments = segmentsOf(project, netOf);
      count += project.wires.length;

      /* Los extremos escritos a mano deben caer justo en su borne. */
      project.wires.forEach(function (wire) {
        [[wire.from, wire.points[0]], [wire.to, wire.points[wire.points.length - 1]]].forEach(function (pair) {
          const component = project.components.filter(function (item) {
            return item.id === pair[0].component;
          })[0];
          const p = Render.terminalPoint(component, pair[0].terminal);
          assert(p.x === pair[1][0] && p.y === pair[1][1],
            example.id + ': el cable ' + wire.id + ' no llega a ' + pair[0].terminal);
        });
      });

      segments.forEach(function (s, index) {
        const name = example.id + ': el cable ' + s.wire;

        project.components.forEach(function (component) {
          const box = Render.bounds(component);
          assert(!(s.x1 < box.x + box.w && s.x2 > box.x && s.y1 < box.y + box.h && s.y2 > box.y),
            name + ' entra en ' + component.id);

          CADE.Symbols.get(component.type).terminals.forEach(function (terminal) {
            const p = Render.terminalPoint(component, terminal.id);
            const over = p.x >= s.x1 && p.x <= s.x2 && p.y >= s.y1 && p.y <= s.y2;
            assert(!over || netOf(component.id, terminal.id) === s.net,
              name + ' toca el borne ' + component.id + ':' + terminal.id);
          });
        });

        segments.slice(index + 1).forEach(function (other) {
          assert(s.net === other.net || !overlap(s, other), name + ' tapa a ' + other.wire);
        });
      });
    });

    return count + ' cables sin pisar piezas ni bornes ajenos';
  }

  /* 3. Comportamiento: cada ejemplo resuelve lo que anuncia su ficha. */
  function checkBehaviour() {
    /* Marcha y paro: el enclavamiento mantiene la bobina al soltar SB1. */
    const latched = simOf('marcha-paro');
    assert(!latched.snapshot().energized.h1, 'La lámpara debe empezar apagada');
    latched.setControl('sb1', { held: true });
    assert(latched.snapshot().energized.h1, 'SB1 debe encender la lámpara');
    latched.setControl('sb1', { held: false });
    assert(latched.snapshot().energized.k1, 'El contacto auxiliar debe mantener KM1');
    latched.setControl('sb0', { held: true });
    assert(!latched.snapshot().energized.k1, 'SB0 debe soltar KM1');

    /* Arranque directo: SB1 pone el motor en marcha. */
    const direct = simOf('arranque-directo');
    direct.setControl('sb1', { held: true });
    const running = direct.snapshot();
    assert(running.energized.m1, 'El arranque directo debe poner el motor en tensión');
    assert(running.direction.m1 === 1, 'El motor debe girar en el sentido de la red');

    /* Inversión: KM1 y KM2 giran en sentidos contrarios. */
    const reverse = simOf('inversion');
    reverse.setControl('sb1', { held: true });
    assert(reverse.snapshot().direction.m1 === 1, 'KM1 debe girar hacia delante');
    reverse.setControl('sb1', { held: false });
    reverse.setControl('sb0', { held: true });
    assert(!reverse.snapshot().energized.m1, 'SB0 debe parar el motor');
    reverse.setControl('sb0', { held: false });
    reverse.setControl('sb2', { held: true });
    assert(reverse.snapshot().direction.m1 === -1, 'KM2 debe invertir el giro');

    /* Horno: el termostato NC corta la resistencia al accionarlo. */
    const oven = simOf('horno');
    assert(oven.snapshot().energized.r1, 'La resistencia debe empezar encendida');
    oven.setControl('st1', { actuated: true });
    assert(!oven.snapshot().energized.r1, 'El termostato debe cortar la resistencia');
    oven.setControl('st1', { actuated: false });
    assert(oven.snapshot().energized.r1, 'Al rearmar el termostato vuelve la carga');

    /* Cuadro monofásico: Q2 enciende la lámpara. */
    const board = simOf('cuadro-monofasico');
    assert(!board.snapshot().energized.h1, 'La lámpara debe empezar apagada');
    board.setControl('q2', { closed: true });
    assert(board.snapshot().energized.h1, 'Q2 debe encender la lámpara');

    return 'Marcha-paro, arranque, inversión, termostato y cuadro responden';
  }

  /* 3. Segunda tanda (fase 31): estrella-triángulo, luz de escalera, depósito,
        compresor y paro de emergencia. */
  function checkSecondBatch() {
    /* Estrella-triángulo: arranca en estrella y pasa a triángulo con KT1. */
    const star = simOf('estrella-triangulo');
    star.setControl('sb1', { held: true });
    let running = star.snapshot();
    assert(running.energized.m1, 'El motor debe arrancar');
    assert(loadOf(running, 'm1').connection === 'estrella', 'Debe arrancar en estrella');
    star.release('sb1');
    star.advance(2300);
    running = star.snapshot();
    assert(running.energized.m1, 'El motor debe seguir en marcha tras la conmutación');
    assert(loadOf(running, 'm1').connection === 'triangulo', 'KT1 debe pasar a triángulo');
    assert(running.direction.m1 === 1, 'Debe girar en el sentido de la red');
    assert(!running.faults.some(function (fault) {
      return fault.kind === 'short-phase';
    }), 'La conmutación estrella-triángulo no debe inventar un cortocircuito');

    /* Luz de escalera: el temporizador a la desconexión la mantiene 2 s. */
    const stairs = simOf('luz-escalera');
    assert(!stairs.snapshot().energized.h1, 'La lámpara debe empezar apagada');
    stairs.setControl('sb1', { held: true });
    stairs.advance(150);
    assert(stairs.snapshot().energized.h1, 'SB1 debe encender la lámpara');
    stairs.release('sb1');
    assert(stairs.snapshot().energized.h1, 'El contacto temporizado debe mantenerla al soltar');
    stairs.advance(2200);
    assert(!stairs.snapshot().energized.h1, 'Al vencer el retardo la lámpara debe apagarse');

    /* Llenado de depósito: el flotador corta y no reabre solo. */
    const tank = simOf('llenado-deposito');
    assert(!tank.snapshot().energized.yv1, 'La electroválvula debe empezar cerrada');
    tank.setControl('sb1', { held: true });
    assert(tank.snapshot().energized.yv1, 'SB1 debe abrir la electroválvula');
    tank.release('sb1');
    assert(tank.snapshot().energized.yv1, 'El enclavamiento debe mantener el llenado');
    tank.setControl('sl1', { actuated: true });
    assert(!tank.snapshot().energized.yv1, 'El flotador debe cerrar la electroválvula');
    tank.setControl('sl1', { actuated: false });
    assert(!tank.snapshot().energized.yv1, 'Al bajar el nivel no debe reabrir sola');

    /* Compresor: el presostato para y vuelve a arrancar. */
    const compressor = simOf('compresor-presostato');
    assert(!compressor.snapshot().energized.m1, 'El motor debe empezar parado');
    compressor.setControl('q1', { closed: true });
    assert(compressor.snapshot().energized.m1, 'Q1 debe arrancar el compresor');
    compressor.setControl('sp1', { actuated: true });
    assert(!compressor.snapshot().energized.m1, 'El presostato debe parar el motor');
    compressor.setControl('sp1', { actuated: false });
    assert(compressor.snapshot().energized.m1, 'Al bajar la presión debe volver a arrancar');

    /* Paro de emergencia: la seta queda enclavada hasta rearmarla. */
    const emergency = simOf('paro-emergencia');
    emergency.setControl('q1', { closed: true });
    assert(emergency.snapshot().energized.m1, 'Q1 debe poner el motor en marcha');
    emergency.setControl('s0', { latched: true });
    assert(!emergency.snapshot().energized.m1, 'La seta debe cortar el motor');
    emergency.reset('s0');
    assert(emergency.snapshot().energized.m1, 'Al rearmar la seta debe volver la marcha');

    return 'Estrella-triángulo, escalera, depósito, compresor y seta responden';
  }

  /* 4. Galería (fase 62): familias y búsqueda sin acentos ni mayúsculas. */
  function checkGalleryFilter() {
    const list = CADE.Examples.list();
    const families = CADE.Examples.families(list);

    assert(families.length === 4, 'Se esperaban cuatro familias');
    assert(families[0] === 'Mando', 'El orden de las familias es el del catálogo');
    assert(families.indexOf('Protección') !== -1, 'Falta la familia Protección');

    /* Sin filtros se enseña el catálogo entero. */
    assert(CADE.Examples.filter(list, '', '').length === list.length,
      'Sin filtros no debe recortarse la galería');

    /* Familia exacta, escrita sin acentos ni mayúsculas. */
    const protection = CADE.Examples.filter(list, '', 'proteccion');
    assert(protection.length === 2, 'Protección debe tener dos ejemplos');
    assert(protection.every(function (entry) {
      return entry.family === 'Protección';
    }), 'El filtro de familia no debe mezclar familias');

    /* Texto por nombre y explicación, sin distinguir acentos. */
    assert(CADE.Examples.filter(list, 'PROTECCION', '').length === 2,
      'La búsqueda debe ignorar acentos y mayúsculas');
    assert(CADE.Examples.filter(list, 'termostato', '').length === 1,
      '«termostato» debe encontrar el horno');

    const motor = CADE.Examples.filter(list, 'motor', '');
    assert(motor.some(function (entry) {
      return entry.id === 'arranque-directo';
    }), '«motor» debe encontrar el arranque directo');

    /* Todas las palabras deben aparecer en la ficha. */
    const both = CADE.Examples.filter(list, 'motor seis', '');
    assert(both.length === 1 && both[0].id === 'estrella-triangulo',
      'Las palabras de la búsqueda se exigen todas');

    /* Familia y texto se combinan. */
    const mixed = CADE.Examples.filter(list, 'motor', 'Potencia');
    assert(mixed.length >= 1 && mixed.every(function (entry) {
      return entry.family === 'Potencia';
    }), 'La familia y la búsqueda deben combinarse');

    /* Sin coincidencias no se inventa nada. */
    assert(CADE.Examples.filter(list, 'zzz', '').length === 0,
      'Una búsqueda sin coincidencias debe quedar vacía');

    return 'Cuatro familias y el filtro de la galería responden';
  }

  CADE.Examples.tests = [
    { name: 'Esquemas de ejemplo bien cableados', run: checkCatalogue },
    { name: 'Los cables de los ejemplos no pisan nada', run: checkDrawing },
    { name: 'Los ejemplos hacen lo que anuncian', run: checkBehaviour },
    { name: 'La segunda tanda de ejemplos responde', run: checkSecondBatch },
    { name: 'La galería se busca y se filtra por familia', run: checkGalleryFilter }
  ];
})(window);
