/* ==========================================================================
   MandoLab · pruebas de curvas y uniones del DXF
   Arcos de polilínea, ARC y CIRCLE sueltos y tramos en T.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const assert = CADE.Import.dxfKit.assert;
  const pointOf = CADE.Import.dxfKit.pointOf;

  /* Dos polilíneas con un cuarto de vuelta: una LWPOLYLINE, cuyo 42 va detrás
     de su vértice, y una clásica, cuyo 42 va dentro del VERTEX. La comba es
     la tangente de un cuarto del ángulo: 0,4142 son 90°. */
  function arcsSample() {
    const lines = [
      '0', 'SECTION',
      '2', 'ENTITIES',
      '0', 'INSERT', '2', 'LAMPARA', '10', '700', '20', '150',
      '0', 'LWPOLYLINE', '90', '2', '70', '0',
      '10', '100', '20', '100',
      '42', '0.4142135623730951',
      '10', '300', '20', '100',
      '0', 'POLYLINE', '66', '1', '70', '0',
      '0', 'VERTEX', '10', '100', '20', '300', '42', '0.4142135623730951',
      '0', 'VERTEX', '10', '300', '20', '300',
      '0', 'SEQEND',
      '0', 'ENDSEC', '0', 'EOF'
    ];

    return lines.join('\n');
  }

  /* 12. La comba de una polilínea se convierte en puntos que siguen el arco. */
  function checkArcs() {
    const result = CADE.Dxf.analyze(arcsSample(), { name: 'Arcos' });
    const wires = result.project.wires;

    assert(wires.length === 2, 'Se esperaban 2 cables y hay ' + wires.length);

    wires.forEach(function (wire, index) {
      assert(wire.points.length > 2, 'El cable ' + (index + 1) + ' debe seguir el arco y solo ' +
        'tiene ' + wire.points.length + ' puntos');
    });

    /* El arco se separa de la cuerda y lo hace hacia el mismo lado en los dos:
       la comba positiva lo deja por debajo de la recta. */
    wires.forEach(function (wire, index) {
      const first = wire.points[0];
      const last = wire.points[wire.points.length - 1];
      const base = Math.min(first[1], last[1]);
      const low = Math.max.apply(null, wire.points.map(function (point) { return point[1]; }));
      assert(low - base > 40, 'El arco del cable ' + (index + 1) + ' debe separarse de la cuerda ' +
        'y solo se separa ' + (low - base) + ' px');
    });

    assert(result.report.arcs === 2, 'El informe debe contar 2 arcos y cuenta ' +
      result.report.arcs);
    assert(result.report.notes.some(function (note) {
      return note.indexOf('arco(s)') !== -1;
    }), 'El informe debe explicar los arcos convertidos');

    return 'LWPOLYLINE y POLYLINE con arco: 2 cables que siguen la curva';
  }

  /* Un cable dibujado como un tramo largo con una rama que muere en su mitad:
     la T se une con un borne. */
  function junctionSample() {
    const lines = [
      '0', 'SECTION',
      '2', 'ENTITIES',
      '0', 'TEXT', '1', '', '10', '0', '20', '0',
      '0', 'TEXT', '1', '', '10', '200', '20', '140',
      '0', 'INSERT', '2', 'FUENTE', '10', '100', '20', '70',
      '0', 'INSERT', '2', 'LAMPARA', '10', '180', '20', '70',
      /* L1 baja y sigue de largo: la rama de la lámpara muere en su mitad. */
      '0', 'LINE', '10', '108', '20', '84', '11', '108', '21', '120',
      '0', 'LINE', '10', '108', '20', '120', '11', '200', '21', '120',
      '0', 'LINE', '10', '180', '20', '120', '11', '180', '21', '76',
      /* N, directo al borne 2 de la lámpara. */
      '0', 'LINE', '10', '108', '20', '60', '11', '180', '21', '60',
      '0', 'ENDSEC', '0', 'EOF'
    ];

    return lines.join('\n');
  }

  /* 13. Un tramo que muere en mitad de otro se une con un borne. */
  function checkTJunction() {
    const result = CADE.Dxf.analyze(junctionSample(), { name: 'T' });
    const project = result.project;

    assert(result.report.junctions === 1, 'El informe debe contar 1 unión y cuenta ' +
      result.report.junctions);
    assert(result.report.notes.some(function (note) {
      return note.indexOf('borne(s) de unión') !== -1;
    }), 'El informe debe explicar el borne de unión');

    const borne = project.components.find(function (item) { return item.type === 'borne'; });
    assert(borne, 'La T debe traer un borne de unión');

    /* Su borne 1 se queda justo en el punto donde se dibujó la T. */
    const seat = pointOf(borne, '1');
    assert(seat.x === 1000 && seat.y === 200, 'El borne 1 debe caer en el punto de unión ' +
      '(1000, 200) y cae en (' + seat.x + ', ' + seat.y + ')');

    assert(project.wires.length === 4, 'Se esperaban 4 cables (el tramo partido en dos, la ' +
      'rama y N) y hay ' + project.wires.length);

    /* Las dos mitades del tramo y la rama acaban en el mismo borne: la T. */
    const atBorne = project.wires.filter(function (wire) {
      return (wire.from && wire.from.component === borne.id) ||
        (wire.to && wire.to.component === borne.id);
    });
    assert(atBorne.length === 3, 'Tres ramas deben acabar en el borne y acaban ' + atBorne.length);
    atBorne.forEach(function (wire) {
      const ends = [wire.from, wire.to].filter(function (end) {
        return end && end.component === borne.id;
      });
      ends.forEach(function (end) {
        assert(end.terminal === '1', 'Las ramas deben llegar al borne 1 del borne de unión');
      });
    });

    /* Y la lámpara se enciende: la T conduce. */
    const lamp = project.components.find(function (item) { return item.type === 'lampara'; });
    const normalized = CADE.io.project.normalize(project);
    const sim = CADE.engine.create(normalized);
    const snapshot = sim.snapshot();
    assert(snapshot.energized[lamp.id], 'La lámpara debe quedar en tensión a través de la T');

    /* Un cruce en aspa no es una unión: cada cable sigue a lo suyo. */
    const cross = CADE.Dxf.analyze(crossingSample(), { name: 'Cruce' });
    assert(cross.report.junctions === 0, 'Un cruce no debe crear uniones y crea ' +
      cross.report.junctions);
    assert(!cross.project.components.some(function (item) { return item.type === 'borne'; }),
      'Un cruce no debe añadir un borne de unión');
    assert(cross.project.wires.length === 2, 'El cruce deben ser 2 cables y son ' +
      cross.project.wires.length);

    return 'T unida por un borne con la lámpara en tensión; el cruce no se une';
  }

  /* Dos cables que se cortan por la mitad: no comparten ningún extremo. */
  function crossingSample() {
    const lines = [
      '0', 'SECTION',
      '2', 'ENTITIES',
      '0', 'TEXT', '1', '', '10', '0', '20', '0',
      '0', 'TEXT', '1', '', '10', '200', '20', '140',
      '0', 'INSERT', '2', 'LAMPARA', '10', '180', '20', '70',
      '0', 'LINE', '10', '108', '20', '84', '11', '220', '21', '84',
      '0', 'LINE', '10', '160', '20', '20', '11', '160', '21', '140',
      '0', 'ENDSEC', '0', 'EOF'
    ];

    return lines.join('\n');
  }

  /* Un ARC de cuarto de vuelta y un CIRCLE completo, sueltos, junto a una
     lámpara lejos de ellos. El arco va de 0° a 90° con centro en (200, 300)
     y radio 80; el círculo tiene centro (450, 300) y radio 70. */
  function curvesSample() {
    const lines = [
      '0', 'SECTION',
      '2', 'ENTITIES',
      '0', 'INSERT', '2', 'LAMPARA', '10', '700', '20', '300',
      '0', 'ARC', '10', '200', '20', '300', '40', '80', '50', '0', '51', '90',
      '0', 'CIRCLE', '10', '450', '20', '300', '40', '70',
      '0', 'ENDSEC', '0', 'EOF'
    ];

    return lines.join('\n');
  }

  /* 14. Las entidades ARC y CIRCLE sueltas se convierten en cables curvos. */
  function checkCurves() {
    const result = CADE.Dxf.analyze(curvesSample(), { name: 'Curvas' });
    const wires = result.project.wires;

    assert(result.project.components.length === 1, 'Se esperaba 1 lámpara');
    assert(wires.length === 2, 'Se esperaban 2 cables (un ARC y un CIRCLE) y hay ' +
      wires.length);

    /* El arco: varios puntos, extremos distintos y separado de su cuerda. */
    const arc = wires[0].points;
    assert(arc.length > 2, 'El ARC debe seguir la curva y solo tiene ' + arc.length + ' puntos');
    const first = arc[0];
    const last = arc[arc.length - 1];
    assert(first[0] !== last[0] || first[1] !== last[1],
      'Un ARC abierto no debe terminar donde empieza');
    const chord = Math.hypot(last[0] - first[0], last[1] - first[1]);
    let high = 0;
    arc.forEach(function (point) {
      const base = Math.abs((last[0] - first[0]) * (first[1] - point[1]) -
        (first[0] - point[0]) * (last[1] - first[1])) / chord;
      high = Math.max(high, base);
    });
    assert(high > 40, 'El ARC debe separarse de su cuerda y solo se separa ' + high + ' px');

    /* El círculo: cerrado, con su primer punto repetido al final. */
    const circle = wires[1].points;
    assert(circle.length > 8, 'El CIRCLE debe tener varios puntos y tiene ' + circle.length);
    assert(circle[0][0] === circle[circle.length - 1][0] &&
      circle[0][1] === circle[circle.length - 1][1],
    'El CIRCLE debe terminar en su primer punto');

    assert(result.report.arcs === 0, 'El informe no debe contar arcos de polilínea y cuenta ' +
      result.report.arcs);
    assert(result.report.curves === 2, 'El informe debe contar 2 curvas sueltas y cuenta ' +
      result.report.curves);
    assert(result.report.notes.some(function (note) {
      return note.indexOf('ARC o CIRCLE') !== -1;
    }), 'El informe debe explicar los arcos y círculos convertidos');

    return 'ARC y CIRCLE sueltos: 2 cables curvos, el círculo cerrado y el arco separado de la cuerda';
  }

  CADE.Import.tests = CADE.Import.tests.concat([
    { name: 'Los arcos de las polilíneas', run: checkArcs },
    { name: 'Los tramos en T se unen', run: checkTJunction },
    { name: 'Los arcos y círculos sueltos', run: checkCurves }
  ]);
})(window);
