/* ==========================================================================
   MandoLab · pruebas de la importación (fases 23 a 32)
   Un .cad y un .dxf escritos a mano comprueban que el lector reconoce las
   piezas, reconstruye los cables y avisa de lo que se queda fuera. tests.html
   recoge estas comprobaciones.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  function assert(condition, message) {
    if (!condition) throw new Error(message);
  }

  /* Registro de CADe SIMU: *id*clase#etiquetas*numeros#. Las casillas 8 y 9
     son el origen, la 21 y la 22 las redes de los dos primeros bornes. */
  function record(id, klass, label, pins, x, y, nets) {
    const labels = [label, ''].concat(pins).slice(0, 10);
    while (labels.length < 10) labels.push('');

    const nums = new Array(23).fill(0);
    nums[8] = x;
    nums[9] = y;
    nums[19] = 1;
    (nets || []).forEach(function (net, index) {
      if (index < 2) nums[21 + index] = net;
    });

    return '*' + id + '*' + klass + '#' + labels.join('#') + '*' + nums.join('*') + '#';
  }

  /* Cable de CADe SIMU: el segundo punto va en las casillas 10 y 11 y la red
     del cable en la 21. */
  function wire(id, net, x1, y1, x2, y2) {
    const labels = new Array(10).fill('');
    const nums = new Array(23).fill(0);
    nums[8] = x1;
    nums[9] = y1;
    nums[10] = x2;
    nums[11] = y2;
    nums[19] = 1;
    nums[21] = net;
    return '*' + id + '*4000#' + labels.join('#') + '*' + nums.join('*') + '#';
  }

  function cadSample() {
    return 'CADe_SIMU' +
      record(1, 3003, 'G1', ['L', 'N'], 40, 40, [5, 6]) +
      record(2, 9008, 'H1', ['1', '2'], 40, 120, [5, 6]) +
      record(3, 1000, '-M1', ['U1', 'V1', 'W1', 'PE'], 120, 40, [0, 0]) +
      record(4, 6010, 'Q9', [], 200, 40, [0, 0]) +
      '$$$';
  }

  /* 1. CADe SIMU: dos cargas, un motor sin cables y una clase sin traducir. */
  function checkCad() {
    const result = CADE.Cad.analyze(cadSample(), { name: 'Cuadro de prueba' });
    const project = result.project;

    assert(project.format === 'mandolab', 'El proyecto debe ser mandolab');
    assert(project.meta.name === 'Cuadro de prueba', 'El nombre no se aplicó');
    assert(result.report.components === 3, 'Se esperaban 3 piezas y hay ' +
      result.report.components);

    const source = project.components.find(function (item) { return item.label === 'G1'; });
    const lamp = project.components.find(function (item) { return item.label === 'H1'; });
    assert(source && source.type === 'fuente-1f', 'G1 debe ser una fuente monofásica');
    assert(lamp && lamp.type === 'lampara', 'H1 debe ser una lámpara');
    assert(result.report.wires === 2, 'Se esperaban 2 cables y hay ' + result.report.wires);

    /* Las dos redes del archivo unen los bornes L/N con 1/2 de la lámpara. */
    const pairs = project.wires.map(function (wire) {
      return wire.from.component + ':' + wire.from.terminal + '>' +
        wire.to.component + ':' + wire.to.terminal;
    });

    assert(project.wires.every(function (wire) {
      return wire.from && wire.to && wire.points.length >= 2;
    }), 'Cada cable debe tener extremos y trazado');

    assert(pairs.some(function (pair) {
      return pair.indexOf(lamp.id + ':1') !== -1 || pair.indexOf(lamp.id + ':2') !== -1;
    }), 'La lámpara debe quedar cableada: ' + pairs.join(' '));

    assert(result.report.omitted.length === 1 &&
      result.report.omitted[0].klass === 6010, 'La clase sin traducir debe avisarse');
    assert(result.report.unmatched === 3, 'El motor debe dejar tres bornes sin cable');

    /* El resultado se puede cargar y simular: la lámpara enciende. */
    const normalized = CADE.io.project.normalize(result.project);
    const sim = CADE.engine.create(normalized);
    const snapshot = sim.snapshot();
    assert(snapshot.energized[normalized.components[1].id], 'La lámpara debe quedar en tensión');

    return '3 piezas, 2 cables por red, 1 omitida y la lámpara enciende';
  }

  /* 2. Las tomas de línea del mando se convierten en fuente y dan tensión. */
  function checkTap() {
    const text = 'CADe_SIMU' +
      record(1, 3000, '-X', [], 40, 40, [0, 0]) +
      wire(2, 7, 40, 40, 40, 60) +
      record(3, 3001, '-X', [], 40, 100, [0, 0]) +
      wire(4, 8, 40, 100, 40, 120) +
      record(5, 9008, 'H1', ['1', '2'], 40, 60, [7, 8]) +
      '$$$';

    const result = CADE.Cad.analyze(text, { name: 'Mando' });
    const project = result.project;
    const tap = project.components.find(function (item) { return item.type === 'fuente-1f'; });
    const lamp = project.components.find(function (item) { return item.type === 'lampara'; });

    assert(tap, 'La toma de línea debe convertirse en una fuente');
    assert(!result.report.omitted.length, 'Las tomas no deben contarse como omitidas');
    assert(lamp, 'La lámpara debe importarse');

    const normalized = CADE.io.project.normalize(project);
    const sim = CADE.engine.create(normalized);
    const snapshot = sim.snapshot();
    assert(snapshot.energized[lamp.id], 'La lámpara de la toma debe quedar en tensión');

    return 'toma L/N convertida en fuente y lámpara en tensión';
  }

  /* 3. Un contacto auxiliar sin referencia hereda el contactor más cercano. */
  function checkContact() {
    const text = 'CADe_SIMU' +
      record(1, 9000, 'K1', ['A1', 'A2'], 40, 40, [0, 0]) +
      record(2, 9000, 'K2', ['A1', 'A2'], 300, 40, [0, 0]) +
      record(3, 7000, '', ['13', '14'], 280, 40, [0, 0]) +
      '$$$';

    const result = CADE.Cad.analyze(text, { name: 'Contactos' });
    const contact = result.project.components.find(function (item) {
      return item.type === 'contacto-aux-na';
    });

    assert(contact, 'El contacto auxiliar debe importarse');
    assert(contact.device === 'K2', 'El contacto debe heredar el contactor más cercano, no ' +
      contact.device);

    return 'contacto sin referencia asignado al contactor más cercano';
  }

  /* 6. Los dos contactos de un pulsador de CADe comparten cabezal. */
  function checkHead() {
    const text = 'CADe_SIMU' +
      record(1, 8001, 'B1', ['21', '22'], 40, 40, [10, 11]) +
      record(2, 8000, 'B1', ['13', '14'], 40, 90, [11, 12]) +
      '$$$';

    const result = CADE.Cad.analyze(text, { name: 'Cabezal' });
    const project = result.project;
    const nc = project.components.find(function (item) { return item.type === 'pulsador-nc'; });
    const na = project.components.find(function (item) { return item.type === 'pulsador-na'; });

    assert(nc && na, 'Los dos contactos del pulsador deben importarse');
    assert(nc.props.head === 'B1' && na.props.head === 'B1',
      'Los dos contactos deben compartir la marca de cabezal');
    assert(result.report.notes.some(function (note) {
      return note.indexOf('comparten cabezal') !== -1;
    }), 'El informe debe explicar que comparten cabezal');

    const sim = CADE.engine.create(project);
    sim.setControl(nc.id, { held: true });
    const held = sim.state().controls;
    assert(held[na.id].held === true,
      'Al pulsar el NC también debe accionarse el NA del mismo cabezal');

    sim.release(nc.id);
    assert(sim.state().controls[na.id].held === false,
      'Al soltar uno se sueltan los dos contactos');

    return 'pulsador NA + NC accionado con un solo cabezal';
  }

  /* 8. Detección, decodificación latin1 y nombre a partir del archivo. */
  function checkFormat() {
    assert(CADE.Import.detect('CADe_SIMU*0*1000#') === 'cad', 'No detecta CADe SIMU');
    assert(CADE.Import.detect('0\nSECTION\n2\nENTITIES\n') === 'dxf', 'No detecta DXF');
    assert(CADE.Import.detect('{"format":"mandolab"}') === 'json', 'No detecta MandoLab');
    assert(CADE.Import.detect('hola') === '', 'No debe aceptar un texto cualquiera');

    const latin = CADE.Import.decode(new Uint8Array([0x50, 0x69, 0xF1, 0x61]));
    assert(latin === 'Piña', 'Latin1 mal decodificado: ' + latin);

    const utf8 = CADE.Import.decode(new Uint8Array([0x50, 0x69, 0xC3, 0xB1, 0x61]));
    assert(utf8 === 'Piña', 'UTF-8 mal decodificado: ' + utf8);

    assert(CADE.Import.baseName('cuadro_taller.cad') === 'cuadro taller',
      'El nombre del archivo no se limpia');

    return 'CADe, DXF y JSON reconocidos; latin1 y UTF-8 sin acentos rotos';
  }

  /* 9. Los sensores de proceso de CADe (8008 NA y 8009 NC) conducen de
     verdad: el termostato cierra el circuito y el presostato lo abre. */
  function checkSensors() {
    const text = 'CADe_SIMU' +
      record(1, 3003, 'G1', ['L', 'N'], 40, 40, [10, 15]) +
      wire(2, 10, 40, 40, 40, 60) +
      record(3, 6006, 'QD1', [], 40, 60, [0, 0]) +
      wire(4, 11, 40, 78, 40, 100) +
      record(5, 6008, 'Q1', [], 40, 100, [0, 0]) +
      wire(6, 12, 40, 121, 40, 140) +
      record(7, 8008, 'ST1', ['13', '14'], 40, 140, [12, 13]) +
      record(8, 8009, 'SP1', ['21', '22'], 40, 180, [13, 14]) +
      record(9, 9008, 'H1', ['1', '2'], 40, 220, [14, 15]) +
      '$$$';

    const project = CADE.Cad.analyze(text, { name: 'Sensores' }).project;
    const termo = project.components.find(function (item) { return item.label === 'ST1'; });
    const presi = project.components.find(function (item) { return item.label === 'SP1'; });
    const lamp = project.components.find(function (item) { return item.label === 'H1'; });

    assert(termo && termo.type === 'termostato-na', '8008 debe ser un termostato NA');
    assert(presi && presi.type === 'presostato', '8009 debe ser un presostato');
    assert(lamp, 'La lámpara debe importarse');

    const normalized = CADE.io.project.normalize(project);
    const sim = CADE.engine.create(normalized);
    let snapshot = sim.snapshot();

    assert(!snapshot.energized[lamp.id], 'En reposo el termostato NA deja la lámpara apagada');

    snapshot = sim.setControl(termo.id, { actuated: true });
    assert(snapshot.energized[lamp.id],
      'Al cerrar el termostato NA la lámpara debe quedar en tensión');

    snapshot = sim.setControl(presi.id, { actuated: true });
    assert(!snapshot.energized[lamp.id],
      'Al abrir el presostato NC la lámpara debe apagarse');

    return 'termostato NA y presostato NC de CADe abren y cierran el circuito';
  }

  /* 10. El contacto NA 97-98 que CADe dibuja aparte sigue al térmico: cierra
     cuando su relé dispara y enciende el piloto de avería. */
  function checkThermalContact() {
    const text = 'CADe_SIMU' +
      record(1, 3003, 'G1', ['L', 'N'], 40, 40, [10, 15]) +
      record(2, 6007, 'F1', [], 400, 400, [0, 0]) +
      record(3, 8016, 'F1', ['97', '98'], 40, 80, [10, 11]) +
      record(4, 9008, 'H1', ['1', '2'], 40, 120, [11, 15]) +
      '$$$';

    const result = CADE.Cad.analyze(text, { name: 'Térmico' });
    const project = result.project;
    const relay = project.components.find(function (item) { return item.type === 'rele-termico'; });
    const contact = project.components.find(function (item) {
      return item.type === 'contacto-termico-na';
    });
    const lamp = project.components.find(function (item) { return item.label === 'H1'; });

    assert(relay && relay.label === 'F1', 'El relé térmico debe importarse');
    assert(contact, 'El contacto 97-98 debe importarse como contacto de disparo NA');
    assert(contact.device === 'F1', 'El 97-98 debe seguir al térmico F1, no a ' + contact.device);
    assert(result.report.notes.some(function (note) {
      return note.indexOf('97-98') !== -1;
    }), 'El informe debe explicar cómo se importa el 97-98');

    const normalized = CADE.io.project.normalize(project);
    const sim = CADE.engine.create(normalized);
    const relayId = normalized.components.find(function (item) {
      return item.type === 'rele-termico';
    }).id;

    assert(!sim.snapshot().energized[lamp.id], 'Con el térmico en reposo el piloto debe estar apagado');

    sim.trip(relayId);
    assert(sim.snapshot().energized[lamp.id],
      'Al disparar el térmico, su contacto 97-98 debe encender el piloto');

    return 'contacto 97-98 importado que cierra al disparar su térmico';
  }

  /* 11. Algunas cargas de CADe (la lámpara, por ejemplo) guardan en sus dos
     primeros bornes el id del cable que los toca, no el número de red. Hay que
     resolver ese id para que la lámpara no quede aislada. */
  function checkWireId() {
    const text = 'CADe_SIMU' +
      record(1, 3003, 'G1', ['L', 'N'], 40, 40, [5, 6]) +
      wire(2, 5, 40, 40, 40, 120) +
      wire(3, 6, 46, 40, 46, 60) +
      record(4, 9008, 'H1', ['1', '2'], 40, 120, [2, 3]) +
      '$$$';

    const result = CADE.Cad.analyze(text, { name: 'Cable de la lámpara' });
    const project = result.project;
    const lamp = project.components.find(function (item) { return item.label === 'H1'; });

    assert(lamp, 'La lámpara debe importarse');
    assert(result.report.unmatched === 0,
      'Los bornes de la lámpara deben resolverse sin quedar sueltos: ' + result.report.unmatched);

    const normalized = CADE.io.project.normalize(project);
    const sim = CADE.engine.create(normalized);
    assert(sim.snapshot().energized[lamp.id],
      'La lámpara debe quedar en tensión al resolver el id de sus cables');

    return 'lámpara de CADe conectada por el id de sus cables';
  }

  /* 12. Los bornes que la importación no puede casar quedan apuntados en la
     pieza: el informe los lista, el lienzo los marca y el aviso se retira en
     cuanto un cable toca el borne. */
  function checkIssues() {
    const text = 'CADe_SIMU' +
      record(1, 2001, 'K1', ['1', '2', '3', '4', '5', '6'], 400, 400, [0, 0]) +
      '$$$';

    const result = CADE.Cad.analyze(text, { name: 'Bornes sin casar' });
    const project = result.project;
    const contactor = project.components.find(function (item) { return item.label === 'K1'; });

    assert(contactor, 'El contactor debe importarse');
    assert(result.report.unmatched === 6,
      'Se esperaban 6 bornes sin casar y hay ' + result.report.unmatched);
    assert(result.report.issues.length === 1 && result.report.issues[0].label === 'K1',
      'El informe debe listar la pieza con bornes pendientes');
    assert(contactor.props.importUnmatched.length === 6,
      'La pieza debe recordar sus 6 bornes pendientes');

    const normalized = CADE.io.project.normalize(project);
    const copy = normalized.components.find(function (item) { return item.label === 'K1'; });
    assert(copy.props.importUnmatched.length === 6,
      'Guardar y abrir debe conservar los bornes pendientes');

    assert(CADE.Editor.importPending(copy, normalized).length === 6,
      'Todos los bornes deben seguir pendientes sin cables');

    normalized.wires.push({
      id: 'w-prueba',
      points: [[0, 0], [0, 20]],
      from: { component: copy.id, terminal: '1' },
      to: null
    });

    const pending = CADE.Editor.importPending(copy, normalized);
    assert(pending.length === 5 && pending.indexOf('1') === -1,
      'Al cablear el borne 1, el aviso debe quedarse solo con los otros cinco');

    return 'bornes sin casar marcados y retirados al cablearlos';
  }

  /* 16. Los trazos y anotaciones de la hoja (clases 4019, 20000 y 8 del .cad
     real) no son aparatos: el informe los cuenta aparte y no como piezas que
     se han quedado fuera. Una clase desconocida que no sea de hoja sigue
     avisándose como pieza omitida. */
  function checkSheet() {
    const text = 'CADe_SIMU' +
      record(1, 3003, 'G1', ['L', 'N'], 40, 40, [5, 6]) +
      record(2, 9008, 'H1', ['1', '2'], 40, 120, [5, 6]) +
      record(3, 4019, '', [], 0, 0, [0, 0]) +
      record(4, 20000, 'XXX', [], 341, 527, [0, 0]) +
      record(5, 8, '0', [], 66, 222, [0, 0]) +
      record(6, 6010, 'Q9', [], 200, 40, [0, 0]) +
      '$$$';

    const result = CADE.Cad.analyze(text, { name: 'Anotaciones' });
    const report = result.report;

    assert(report.components === 2, 'Las anotaciones no deben convertirse en piezas y hay ' +
      report.components);
    assert(report.omitted.length === 1 && report.omitted[0].klass === 6010,
      'Una clase desconocida que no es anotación debe seguir como pieza omitida');
    assert(report.annotations && report.annotations.length === 3,
      'El informe debe contar las tres clases de anotación aparte');

    const byClass = new Map();
    report.annotations.forEach(function (entry) { byClass.set(entry.klass, entry); });

    [4019, 20000, 8].forEach(function (klass) {
      const entry = byClass.get(klass);
      assert(entry, 'Falta la clase ' + klass + ' en las anotaciones');
      assert(entry.count === 1, 'La clase ' + klass + ' debe contar un elemento');
      assert(entry.name !== 'clase ' + klass, 'La clase ' + klass + ' debe tener nombre legible');
    });

    assert(byClass.get(20000).labels.indexOf('XXX') !== -1,
      'El texto de la anotación 20000 debe conservarse');
    assert(byClass.get(8).labels.length === 0,
      'La etiqueta «0» de la clase 8 no debe ensuciar el informe');
    assert(report.notes.some(function (note) {
      return note.indexOf('no son aparatos') !== -1;
    }), 'El informe debe explicar que las anotaciones no son aparatos');
    assert(CADE.CadMap.isSheet(4019) && CADE.CadMap.isSheet(20000) && CADE.CadMap.isSheet(8) &&
      !CADE.CadMap.isSheet(6010), 'CadMap debe distinguir las clases de hoja');

    const normalized = CADE.io.project.normalize(result.project);
    const sim = CADE.engine.create(normalized);
    const lamp = normalized.components.find(function (item) { return item.label === 'H1'; });
    assert(sim.snapshot().energized[lamp.id], 'La lámpara debe seguir en tensión');

    return '4019, 20000 y 8 aparte como anotaciones; 6010 sigue como pieza omitida';
  }

  /* Ayudas para el resto de archivos de pruebas. */
  CADE.Import.testKit = {
    assert: assert, record: record, wire: wire, cadSample: cadSample
  };

  CADE.Import.tests = [
    { name: 'Importar un .cad de CADe SIMU', run: checkCad },
    { name: 'Las tomas de línea dan tensión', run: checkTap },
    { name: 'Contacto sin referencia', run: checkContact },
    { name: 'Pulsador con un solo cabezal', run: checkHead },
    { name: 'Los sensores de proceso conducen', run: checkSensors },
    { name: 'El contacto 97-98 sigue al térmico', run: checkThermalContact },
    { name: 'La lámpara se conecta por el id de su cable', run: checkWireId },
    { name: 'Los bornes sin casar se marcan', run: checkIssues },
    { name: 'Las anotaciones de la hoja no son piezas perdidas', run: checkSheet },
    { name: 'Formatos, codificación y nombre', run: checkFormat }
  ];
})(window);
