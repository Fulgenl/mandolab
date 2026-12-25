/* ==========================================================================
   MandoLab · pruebas del DXF (fases 23, 27, 28, 30, 42, 44 y 49)
   Un DXF escrito a mano comprueba el mapeo de bloques, el ATTRIB como
   referencia, el cable enganchado, el giro del INSERT, que cada cable sigue
   en su borne cuando la separación mueve la pieza, que un cable dibujado a
   trozos vuelve a conducir, que la comba de una polilínea se convierte en
   puntos que siguen el arco, que un tramo que muere en mitad de otro se une
   con un borne (y un cruce no) y que las entidades ARC y CIRCLE sueltas se
   convierten en cables curvos. Se cargan después de importar-selftest.js y
   se suman a CADE.Import.tests.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  function assert(condition, message) {
    if (!condition) throw new Error(message);
  }

  function dxfSample() {
    const lines = [
      '0', 'SECTION',
      '2', 'ENTITIES',
      '0', 'INSERT',
      '2', 'LAMPARA_PILOTO',
      '10', '100',
      '20', '100',
      '0', 'ATTRIB',
      '2', 'REF',
      '1', 'H9',
      '0', 'SEQEND',
      '0', 'INSERT',
      '2', 'ARBOL',
      '10', '260',
      '20', '100',
      '0', 'LINE',
      '10', '100',
      '20', '100',
      '11', '100',
      '21', '180',
      '0', 'ENDSEC',
      '0', 'EOF'
    ];

    return lines.join('\n');
  }

  /* 7. DXF: el nombre del bloque decide el tipo y el ATTRIB da la referencia. */
  function checkDxf() {
    const result = CADE.Dxf.analyze(dxfSample(), { name: 'Plano de prueba' });
    const project = result.project;

    assert(project.components.length === 1, 'Se esperaba 1 bloque traducible');
    assert(project.components[0].type === 'lampara', 'LAMPARA debe ser una lámpara');
    assert(project.components[0].label === 'H9', 'La referencia debe venir del ATTRIB');
    assert(project.wires.length === 1, 'Se esperaba 1 cable');
    assert(project.wires[0].points.length >= 2, 'El cable debe tener trazado');
    assert(result.report.omitted.length === 1 &&
      result.report.omitted[0].name === 'ARBOL', 'El bloque desconocido debe avisarse');

    const normalized = CADE.io.project.normalize(project);
    assert(normalized.components.length === 1, 'El DXF debe normalizarse sin perder piezas');

    return '1 lámpara dibujada, 1 cable y 1 bloque sin traducir avisado';
  }

  function turnedSample() {
    const lines = [
      '0', 'SECTION',
      '2', 'ENTITIES',
      '0', 'INSERT',
      '2', 'MOTOR',
      '10', '100',
      '20', '100',
      '50', '90',
      '0', 'INSERT',
      '2', 'MOTOR',
      '10', '400',
      '20', '100',
      '50', '270',
      '0', 'INSERT',
      '2', 'MOTOR',
      '10', '700',
      '20', '100',
      '50', '45',
      '0', 'ENDSEC',
      '0', 'EOF'
    ];

    return lines.join('\n');
  }

  /* 8. El giro del INSERT se respeta en cuartos de vuelta. */
  function checkTurn() {
    const result = CADE.Dxf.analyze(turnedSample(), { name: 'Giros' });
    const motors = result.project.components;

    assert(motors.length === 3, 'Se esperaban 3 bloques MOTOR');

    /* 90° de CAD (Y hacia arriba) son 270° de MandoLab (Y hacia abajo). */
    assert(motors[0].rotation === 270, '90° de CAD deben quedar en 270°; hay ' +
      motors[0].rotation);
    assert(motors[1].rotation === 90, '270° de CAD deben quedar en 90°; hay ' +
      motors[1].rotation);

    /* El motor mide 80×100 y girado ocupa 100×80. */
    const box = CADE.EditorRender.bounds(motors[0]);
    assert(box.w === 100 && box.h === 80, 'El motor girado debe ocupar 100×80 y ocupa ' +
      box.w + '×' + box.h);

    /* Girar no saca los bornes de la rejilla. */
    motors.forEach(function (motor) {
      CADE.EditorRender.terminalPoints(motor).forEach(function (point) {
        assert(point.x % 20 === 0 && point.y % 20 === 0,
          'El borne ' + point.terminal + ' de un motor girado queda fuera de la rejilla');
      });
    });

    /* 45° se redondea al cuarto de vuelta más cercano y se avisa. */
    assert(motors[2].rotation === 270, '45° debe redondearse a 90° de CAD; hay ' +
      motors[2].rotation);
    assert(result.report.notes.some(function (note) {
      return note.indexOf('redondearon') !== -1;
    }), 'El informe debe avisar del ángulo redondeado');
    assert(result.report.notes.some(function (note) {
      return note.indexOf('Se respetó el giro de 3') !== -1;
    }), 'El informe debe contar los bloques girados');

    return '3 bloques girados: 90° y 270° respetados y 45° redondeado con aviso';
  }

  function movedSample() {
    const lines = [
      '0', 'SECTION',
      '2', 'ENTITIES',
      /* Dos lámparas casi en la misma vertical: la separación moverá una. */
      '0', 'INSERT', '2', 'LAMPARA', '10', '100', '20', '100',
      '0', 'LINE', '10', '100', '20', '108', '11', '100', '21', '100',
      '0', 'INSERT', '2', 'LAMPARA', '10', '100', '20', '140',
      '0', 'LINE', '10', '100', '20', '132', '11', '100', '21', '140',
      '0', 'ENDSEC', '0', 'EOF'
    ];

    return lines.join('\n');
  }

  function pointOf(component, terminal) {
    return CADE.EditorRender.terminalPoint(component, terminal);
  }

  function areaOf(a, b) {
    const width = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const height = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return Math.max(0, width) * Math.max(0, height);
  }

  /* 9. El cable conserva su borne aunque la separación mueva la pieza. */
  function checkMovedWires() {
    const result = CADE.Dxf.analyze(movedSample(), { name: 'Solape' });
    const project = result.project;
    const lamps = project.components;

    assert(lamps.length === 2 && project.wires.length === 2,
      'Se esperaban 2 lámparas y 2 cables');

    /* La separación tuvo que mover una lámpara para no pisarlas. */
    const a = CADE.EditorRender.bounds(lamps[0]);
    const b = CADE.EditorRender.bounds(lamps[1]);
    assert(areaOf(a, b) === 0, 'Las dos lámparas deben quedar separadas');

    /* Cable 1: nace en el borne 1 (arriba) de la primera lámpara, no en el 2. */
    const first = project.wires[0];
    assert(first.from && first.from.component === lamps[0].id &&
      first.from.terminal === '1', 'El primer cable debe colgar del borne 1 de LA1; cuelga de ' +
      (first.from ? first.from.terminal : 'ninguno'));
    const top = pointOf(lamps[0], '1');
    assert(first.points[0][0] === top.x && first.points[0][1] === top.y,
      'El primer cable debe empezar en el borne actual de LA1');

    /* Cable 2: su lámpara no se movió, así que mantiene borne y trazo. */
    const second = project.wires[1];
    assert(second.from && second.from.component === lamps[1].id &&
      second.from.terminal === '2', 'El segundo cable debe colgar del borne 2 de LA2');
    const bottom = pointOf(lamps[1], '2');
    assert(second.points[0][0] === bottom.x && second.points[0][1] === bottom.y,
      'El segundo cable debe empezar en el borne de LA2');

    assert(result.report.bound === 2, 'Los dos cables deben quedar enganchados');
    assert(result.report.notes.some(function (note) {
      return note.indexOf('Se rehizo el trazo de 1 cable') !== -1;
    }), 'El informe debe contar el cable que siguió a su pieza');

    return '2 lámparas separadas y cada cable en el borne donde se dibujó';
  }

  function polylinesSample() {
    const lines = [
      '0', 'SECTION',
      '2', 'ENTITIES',
      /* Una pieza para que el plano sea importable. */
      '0', 'INSERT', '2', 'LAMPARA', '10', '500', '20', '100',
      /* Polilínea clásica abierta: POLYLINE + VERTEX + SEQEND. */
      '0', 'POLYLINE', '66', '1', '70', '0',
      '0', 'VERTEX', '10', '100', '20', '100',
      '0', 'VERTEX', '10', '100', '20', '160',
      '0', 'VERTEX', '10', '160', '20', '160',
      '0', 'SEQEND',
      /* Polilínea clásica cerrada: el último tramo vuelve al primer vértice. */
      '0', 'POLYLINE', '66', '1', '70', '1',
      '0', 'VERTEX', '10', '220', '20', '100',
      '0', 'VERTEX', '10', '280', '20', '100',
      '0', 'VERTEX', '10', '250', '20', '160',
      '0', 'SEQEND',
      /* LWPOLYLINE cerrada. */
      '0', 'LWPOLYLINE', '90', '3', '70', '1',
      '10', '340', '20', '100',
      '10', '400', '20', '100',
      '10', '370', '20', '160',
      '0', 'ENDSEC', '0', 'EOF'
    ];

    return lines.join('\n');
  }

  /* 10. Polilíneas clásicas y cerradas: no se pierde ningún cable. */
  function checkPolylines() {
    const result = CADE.Dxf.analyze(polylinesSample(), { name: 'Polilíneas' });
    const wires = result.project.wires;

    assert(wires.length === 3, 'Se esperaban 3 cables y hay ' + wires.length);

    assert(wires[0].points.length === 3,
      'La polilínea clásica abierta debe tener 3 puntos y tiene ' + wires[0].points.length);

    assert(wires[1].points.length === 4,
      'La polilínea clásica cerrada debe tener 4 puntos y tiene ' + wires[1].points.length);
    assert(wires[1].points[0][0] === wires[1].points[3][0] &&
      wires[1].points[0][1] === wires[1].points[3][1],
      'La polilínea cerrada debe terminar en su primer punto');

    assert(wires[2].points.length === 4,
      'La LWPOLYLINE cerrada debe tener 4 puntos y tiene ' + wires[2].points.length);
    assert(wires[2].points[0][0] === wires[2].points[3][0] &&
      wires[2].points[0][1] === wires[2].points[3][1],
      'La LWPOLYLINE cerrada debe terminar en su primer punto');

    return '3 cables: clásica abierta, clásica cerrada y LWPOLYLINE cerrada';
  }

  /* Un cable dibujado como varios LINE seguidos, con su codo. */
  function segmentedSample() {
    const lines = [
      '0', 'SECTION',
      '2', 'ENTITIES',
      /* Dos TEXT vacíos fijan la caja del dibujo: la escala sale exacta. */
      '0', 'TEXT', '1', '', '10', '0', '20', '0',
      '0', 'TEXT', '1', '', '10', '200', '20', '140',
      '0', 'INSERT', '2', 'FUENTE', '10', '100', '20', '70',
      '0', 'INSERT', '2', 'LAMPARA', '10', '180', '20', '70',
      /* L1 hasta el borne 1 de la lámpara, en tres tramos. */
      '0', 'LINE', '10', '108', '20', '84', '11', '108', '21', '120',
      '0', 'LINE', '10', '108', '20', '120', '11', '180', '21', '120',
      '0', 'LINE', '10', '180', '20', '120', '11', '180', '21', '76',
      /* N hasta el borne 2, también en tres tramos. */
      '0', 'LINE', '10', '108', '20', '60', '11', '108', '21', '20',
      '0', 'LINE', '10', '108', '20', '20', '11', '180', '21', '20',
      '0', 'LINE', '10', '180', '20', '20', '11', '180', '21', '60',
      '0', 'ENDSEC', '0', 'EOF'
    ];

    return lines.join('\n');
  }

  /* 11. Seis LINE seguidas son dos cables y encienden la lámpara. */
  function checkSegmented() {
    const result = CADE.Dxf.analyze(segmentedSample(), { name: 'Tramos' });
    const project = result.project;

    assert(project.components.length === 2, 'Se esperaban fuente y lámpara');
    assert(project.wires.length === 2, 'Los seis tramos deben unirse en 2 cables y salen ' +
      project.wires.length);

    /* Cada cable tiene sus dos extremos en un borne. */
    project.wires.forEach(function (wire) {
      assert(wire.from && wire.to, 'Cada cable unido debe tener los dos extremos enganchados');
    });
    assert(result.report.bound === 4, 'Los cuatro extremos deben quedar enganchados y hay ' +
      result.report.bound);
    assert(result.report.free === 0, 'No debe quedar ningún extremo suelto');

    /* El cable va de fase a un borne y de neutro al otro, no de cable a cable. */
    const source = project.components.find(function (item) { return item.type === 'fuente-3f'; });
    const lamp = project.components.find(function (item) { return item.type === 'lampara'; });
    assert(source && lamp, 'La fuente y la lámpara deben importarse');

    const ends = project.wires.map(function (wire) {
      return [wire.from, wire.to];
    });
    const toLamp = ends.filter(function (pair) {
      return pair.some(function (end) { return end.component === lamp.id; }) &&
        pair.some(function (end) { return end.component === source.id; });
    });
    assert(toLamp.length === 2, 'Los dos cables deben unir la fuente con la lámpara');

    const normalized = CADE.io.project.normalize(project);
    const sim = CADE.engine.create(normalized);
    const snapshot = sim.snapshot();
    assert(snapshot.energized[lamp.id], 'La lámpara debe quedar en tensión tras unir los tramos');

    return 'seis tramos unidos en dos cables y la lámpara en tensión';
  }

  /* Ayudas para el resto de archivos de pruebas. */
  CADE.Import.dxfKit = {
    assert: assert, pointOf: pointOf, areaOf: areaOf
  };

  CADE.Import.tests = (CADE.Import.tests || []).concat([
    { name: 'Importar un DXF ASCII', run: checkDxf },
    { name: 'El DXF respeta el giro', run: checkTurn },
    { name: 'El cable sigue a su pieza', run: checkMovedWires },
    { name: 'Polilíneas clásicas y cerradas', run: checkPolylines },
    { name: 'El cable dibujado a trozos conduce', run: checkSegmented }
  ]);
})(window);
