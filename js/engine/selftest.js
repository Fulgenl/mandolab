/* ==========================================================================
   MandoLab · motor · pruebas automáticas
   Circuitos mínimos que se resuelven de verdad: mando con enclavamiento,
   protecciones, motor trifásico, temporizadores y oscilación.
   tests.html recoge estas pruebas tal cual.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine = CADE.engine || {};

  let wireSeq = 0;

  function comp(id, type, extra) {
    const base = { id: id, type: type, x: 0, y: 0, rotation: 0, label: '', device: '' };
    Object.keys(extra || {}).forEach(function (key) { base[key] = extra[key]; });
    return base;
  }

  function project(components, wires) {
    return {
      format: 'mandolab',
      version: 1,
      components: components,
      wires: wires || []
    };
  }

  function wire(from, fromTerminal, to, toTerminal) {
    wireSeq += 1;
    return {
      id: 'w-' + wireSeq,
      points: [],
      from: { component: from, terminal: fromTerminal },
      to: { component: to, terminal: toTerminal }
    };
  }

  function assert(condition, message) {
    if (!condition) throw new Error(message);
  }

  /* 1. Todos los tipos del catálogo tienen modelo y terminales coherentes. */
  function checkModels() {
    const items = CADE.Catalog.all();
    const missing = items.filter(function (item) {
      return !engine.devices.get(item.type);
    });
    assert(!missing.length, 'Sin modelo: ' + missing.map(function (i) { return i.type; }).join(', '));

    items.forEach(function (item) {
      const model = engine.devices.get(item.type);
      const symbol = CADE.Symbols.get(item.type);
      const ids = symbol.terminals.map(function (t) { return t.id; });

      (model.load || []).forEach(function (terminal) {
        assert(ids.indexOf(terminal) >= 0, item.type + ': carga en terminal inexistente ' + terminal);
      });

      Object.keys(model.source || {}).forEach(function (terminal) {
        assert(ids.indexOf(terminal) >= 0, item.type + ': fuente en terminal inexistente ' + terminal);
        assert(engine.PHASE[model.source[terminal]], item.type + ': fase desconocida ' + model.source[terminal]);
      });

      if (typeof model.poles === 'function') {
        [false, true].forEach(function (active) {
          const pairs = model.poles(comp('x', item.type), { tripped: false }, active);
          (pairs || []).forEach(function (pair) {
            assert(ids.indexOf(pair[0]) >= 0 && ids.indexOf(pair[1]) >= 0,
              item.type + ': polo con terminal inexistente ' + pair.join('-'));
          });
        });
      }
    });

    const expected = engine.devices.list().length;
    assert(expected === items.length, 'Hay ' + expected + ' modelos para ' + items.length + ' componentes');
    return items.length + ' modelos coherentes con los símbolos';
  }

  /* 2. Marcha-paro con contacto de autoenclavamiento. */
  function checkLatch() {
    const p = project([
      comp('F1', 'fuente-1f'),
      comp('S1', 'pulsador-na'),
      comp('S0', 'pulsador-nc'),
      comp('KM1', 'bobina-contactor', { device: 'KM1' }),
      comp('KA1', 'contacto-aux-na', { device: 'KM1' })
    ], [
      wire('F1', 'L', 'S1', '13'),
      wire('S1', '14', 'S0', '21'),
      wire('S0', '22', 'KM1', 'A1'),
      wire('KM1', 'A2', 'F1', 'N'),
      wire('S1', '13', 'KA1', '13'),
      wire('KA1', '14', 'S1', '14')
    ]);

    const sim = engine.create(p);
    assert(!sim.snapshot().energized.KM1, 'La bobina no debe empezar energizada');

    sim.setControl('S1', { held: true });
    assert(sim.snapshot().energized.KM1, 'Al pulsar marcha debe energizarse la bobina');

    sim.release('S1');
    assert(sim.snapshot().energized.KM1, 'Al soltar marcha debe mantenerse enclavada');

    sim.setControl('S0', { held: true });
    assert(!sim.snapshot().energized.KM1, 'Paro debe desenergizar la bobina');

    sim.release('S0');
    assert(!sim.snapshot().energized.KM1, 'Al soltar paro no debe rearrancar');
    assert(sim.snapshot().stable, 'El circuito debe estabilizarse');
    return 'Marcha, enclavamiento y paro correctos';
  }

  /* 3. Falta fase-tierra: el diferencial dispara y queda enclavado. */
  function checkGround() {
    const p = project([
      comp('F1', 'fuente-1f'),
      comp('QD', 'diferencial'),
      comp('H', 'lampara')
    ], [
      wire('F1', 'L', 'QD', '1'),
      wire('QD', '2', 'H', '1'),
      wire('H', '2', 'F1', 'N'),
      wire('QD', '2', 'F1', 'PE')
    ]);

    const sim = engine.create(p);
    assert(sim.snapshot().groundFault, 'Debe detectarse la falta fase-tierra');
    assert(sim.snapshot().energized.H, 'Con el diferencial cerrado la lámpara debe lucir');

    sim.advance(100);
    assert(sim.state().controls.QD.tripped, 'El diferencial debe disparar');
    assert(!sim.snapshot().energized.H, 'Al abrir, la lámpara debe apagarse');
    assert((sim.snapshot().maskOf('QD', '2') & CADE.engine.PHASES) === 0,
      'Aguas abajo del diferencial no debe quedar ninguna fase');

    const latched = sim.state().controls.QD.tripped;
    sim.reset('QD');
    assert(latched && !sim.state().controls.QD.tripped, 'El rearme debe ser manual');
    return 'Disparo por fase-PE, apertura y rearme manual';
  }

  /* 4. Cortocircuito entre dos fases. */
  function checkShort() {
    const p = project([
      comp('F3', 'fuente-3f')
    ], [
      wire('F3', 'L1', 'F3', 'L2')
    ]);

    const snapshot = engine.solve(p);
    assert(snapshot.shortFault, 'Debe avisarse del cortocircuito');
    assert(snapshot.faults.some(function (f) { return f.kind === 'short-phase'; }),
      'La falta debe ser entre fases');
    return 'Cortocircuito L1-L2 detectado';
  }

  /* 5. Sentido de giro del motor trifásico. */
  function checkDirection() {
    const forward = project([
      comp('F3', 'fuente-3f'),
      comp('M1', 'motor-3f')
    ], [
      wire('F3', 'L1', 'M1', 'U1'),
      wire('F3', 'L2', 'M1', 'V1'),
      wire('F3', 'L3', 'M1', 'W1')
    ]);

    const reverse = project([
      comp('F3', 'fuente-3f'),
      comp('M1', 'motor-3f')
    ], [
      wire('F3', 'L1', 'M1', 'V1'),
      wire('F3', 'L2', 'M1', 'U1'),
      wire('F3', 'L3', 'M1', 'W1')
    ]);

    const direct = engine.solve(forward);
    const inverted = engine.solve(reverse);

    assert(direct.energized.M1, 'El motor debe quedar excitado');
    assert(direct.direction.M1 === 1, 'L1-L2-L3 debe girar a derechas');
    assert(inverted.direction.M1 === -1, 'Al cruzar dos fases debe invertirse el giro');
    return 'Giro directo (+1) e invertido (−1)';
  }

  /* 6. Temporizador a la conexión y a la desconexión. */
  function checkTimer() {
    function build() {
      return project([
        comp('F1', 'fuente-1f'),
        comp('S1', 'pulsador-na'),
        comp('KT', 'temporizador')
      ], [
        wire('F1', 'L', 'S1', '13'),
        wire('S1', '14', 'KT', 'A1'),
        wire('KT', 'A2', 'F1', 'N')
      ]);
    }

    const onDelay = engine.create(build());
    onDelay.setControl('KT', { preset: 1000, mode: 'conexion' });
    onDelay.setControl('S1', { held: true });

    onDelay.advance(500);
    assert(!onDelay.state().timers.KT.done, 'A la conexión no debe vencer antes de tiempo');
    onDelay.advance(600);
    assert(onDelay.state().timers.KT.done, 'A la conexión debe vencer al cumplir el tiempo');

    const offDelay = engine.create(build());
    offDelay.setControl('KT', { preset: 1000, mode: 'desconexion' });
    offDelay.setControl('S1', { held: true });
    offDelay.advance(100);
    assert(offDelay.state().timers.KT.done, 'A la desconexión debe estar activo con la bobina');

    offDelay.release('S1');
    offDelay.advance(500);
    assert(offDelay.state().timers.KT.done, 'A la desconexión debe mantenerse durante el retardo');
    offDelay.advance(600);
    assert(!offDelay.state().timers.KT.done, 'A la desconexión debe caer al agotar el retardo');
    return 'Retardo a la conexión y a la desconexión con tiempo simulado';
  }

  /* 7. Contactos temporizados NA y NC, a la conexión y a la desconexión. */
  function checkTimedContacts() {
    function build(contactType, terminals) {
      return project([
        comp('F1', 'fuente-1f'),
        comp('S1', 'pulsador-na'),
        comp('KT', 'temporizador', { device: 'KT' }),
        comp('K1', contactType, { device: 'KT' }),
        comp('H1', 'lampara')
      ], [
        wire('F1', 'L', 'S1', '13'),
        wire('S1', '14', 'KT', 'A1'),
        wire('KT', 'A2', 'F1', 'N'),
        wire('F1', 'L', 'K1', terminals[0]),
        wire('K1', terminals[1], 'H1', '1'),
        wire('H1', '2', 'F1', 'N')
      ]);
    }

    const na = engine.create(build('contacto-temp-na', ['67', '68']));
    na.setControl('KT', { preset: 1000, mode: 'conexion' });
    na.setControl('S1', { held: true });
    na.advance(500);
    assert(!na.snapshot().energized.H1, 'El contacto NA no debe cerrar antes del retardo');
    na.advance(600);
    assert(na.snapshot().energized.H1, 'El contacto NA debe cerrar al vencer el retardo');
    assert(na.snapshot().active.K1, 'El contacto NA temporizado debe dibujarse accionado');

    const nc = engine.create(build('contacto-temp-nc', ['55', '56']));
    nc.setControl('KT', { preset: 1000, mode: 'conexion' });
    nc.setControl('S1', { held: true });
    assert(nc.snapshot().energized.H1, 'El contacto NC debe empezar cerrado');
    nc.advance(1100);
    assert(!nc.snapshot().energized.H1, 'El contacto NC debe abrir al vencer el retardo');
    assert(nc.snapshot().active.K1, 'El contacto NC temporizado debe dibujarse accionado');

    const off = engine.create(build('contacto-temp-na', ['67', '68']));
    off.setControl('KT', { preset: 1000, mode: 'desconexion' });
    off.setControl('S1', { held: true });
    off.advance(100);
    assert(off.snapshot().energized.H1, 'A la desconexión debe cerrar con la bobina');
    off.release('S1');
    off.advance(500);
    assert(off.snapshot().energized.H1, 'A la desconexión debe mantenerse durante el retardo');
    off.advance(600);
    assert(!off.snapshot().energized.H1, 'A la desconexión debe abrir al agotar el retardo');
    return 'Contactos temporizados NA y NC en ambos modos';
  }

  /* 8. Relé térmico: sobrecarga temporizada y contacto 95-96. */
  function checkThermal() {
    const p = project([
      comp('F1', 'fuente-1f'),
      comp('F2', 'rele-termico'),
      comp('H1', 'lampara'),
      comp('H2', 'lampara')
    ], [
      wire('F1', 'L', 'F2', '1'),
      wire('F2', '2', 'H1', '1'),
      wire('H1', '2', 'F1', 'N'),
      wire('F1', 'L', 'F2', '95'),
      wire('F2', '96', 'H2', '1'),
      wire('H2', '2', 'F1', 'N')
    ]);

    const sim = engine.create(p);
    assert(sim.snapshot().energized.H1, 'El polo debe alimentar la carga');
    assert(sim.snapshot().energized.H2, 'El contacto 95-96 debe estar cerrado en reposo');

    sim.setControl('F2', { preset: 1000, overload: true });
    sim.advance(500);
    assert(!sim.state().controls.F2.tripped, 'No debe disparar antes de tiempo');

    sim.advance(600);
    assert(sim.state().controls.F2.tripped, 'La sobrecarga debe disparar al cumplir el tiempo');
    assert(!sim.snapshot().energized.H1, 'Al disparar debe abrir los polos');
    assert(!sim.snapshot().energized.H2, 'Al disparar debe abrir el contacto 95-96');
    return 'Sobrecarga temporizada y apertura de 95-96';
  }

  /* 9. Un contacto NC gobernado por su propia bobina oscila. */
  function checkOscillation() {
    const p = project([
      comp('F1', 'fuente-1f'),
      comp('KM1', 'bobina-contactor', { device: 'KM1' }),
      comp('KA1', 'contacto-aux-nc', { device: 'KM1' })
    ], [
      wire('F1', 'L', 'KM1', 'A1'),
      wire('KM1', 'A2', 'KA1', '21'),
      wire('KA1', '22', 'F1', 'N')
    ]);

    const snapshot = engine.solve(p);
    assert(snapshot.oscillation, 'Debe avisarse de la oscilación, no quedarse en silencio');
    return 'Oscilación detectada en ' + snapshot.cycles + ' ciclos';
  }

  /* 10. Los mandos y las protecciones reflejan su estado visual (pulsado,
     posición, accionado, disparado). Protege la firma
     active(componente, control, entorno). */
  function checkManualStates() {
    const p = project([
      comp('S1', 'pulsador-na'),
      comp('SA1', 'selector-2p'),
      comp('SQ1', 'final-carrera'),
      comp('F1', 'fusible'),
      comp('Q1', 'magnetotermico'),
      comp('F2', 'rele-termico')
    ]);

    const rest = engine.solve(p, {});
    assert(!rest.active.S1 && !rest.active.SA1 && !rest.active.SQ1,
      'En reposo los mandos deben estar inactivos');
    assert(!rest.active.F1 && !rest.active.Q1 && !rest.active.F2,
      'En reposo las protecciones deben estar inactivas');

    const actuated = engine.solve(p, {
      S1: { held: true },
      SA1: { position: 1 },
      SQ1: { actuated: true },
      F1: { blown: true },
      Q1: { tripped: true },
      F2: { tripped: true }
    });
    assert(actuated.active.S1, 'El pulsador pulsado debe dibujarse activo');
    assert(actuated.active.SA1, 'El selector en posición 1 debe dibujarse activo');
    assert(actuated.active.SQ1, 'El final de carrera accionado debe dibujarse activo');
    assert(actuated.active.F1, 'El fusible fundido debe dibujarse activo');
    assert(actuated.active.Q1, 'El magnetotérmico disparado debe dibujarse activo');
    assert(actuated.active.F2, 'El relé térmico disparado debe dibujarse activo');
    return 'Mandos y protecciones reflejan su estado';
  }

  /* Ayudas para el resto de archivos de pruebas. */
  engine.testKit = {
    comp: comp, project: project, wire: wire, assert: assert
  };

  engine.tests = [
    { name: 'Modelo de dispositivos', run: checkModels },
    { name: 'Mando con enclavamiento', run: checkLatch },
    { name: 'Diferencial y falta a tierra', run: checkGround },
    { name: 'Cortocircuito entre fases', run: checkShort },
    { name: 'Sentido de giro trifásico', run: checkDirection },
    { name: 'Temporizador a la conexión y a la desconexión', run: checkTimer },
    { name: 'Contactos temporizados NA y NC', run: checkTimedContacts },
    { name: 'Relé térmico y contacto 95-96', run: checkThermal },
    { name: 'Detección de oscilación', run: checkOscillation },
    { name: 'Estado visual de los mandos', run: checkManualStates }
  ];
})(window);
