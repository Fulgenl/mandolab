/* ==========================================================================
   MandoLab · pruebas del trazado importado
   Árbol de cables, columnas, carriles, rejilla y enrutado del .cad.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const assert = CADE.Import.testKit.assert;
  const record = CADE.Import.testKit.record;
  const wire = CADE.Import.testKit.wire;

  /* 4. Cada red se cablea con el árbol de menos recorrido, no por altura. */
  function checkChain() {
    const text = 'CADe_SIMU' +
      record(1, 5000, 'F2', [], 40, 40, [12, 0]) +
      record(2, 5000, 'F3', [], 160, 40, [12, 0]) +
      record(3, 5000, 'F4', [], 100, 60, [12, 0]) +
      '$$$';

    const result = CADE.Cad.analyze(text, { name: 'Cadena' });
    const project = result.project;
    const middle = project.components.find(function (item) { return item.label === 'F4'; });
    const left = project.components.find(function (item) { return item.label === 'F2'; });
    const right = project.components.find(function (item) { return item.label === 'F3'; });

    assert(project.wires.length === 2, 'La red de tres bornes debe dar dos cables y da ' +
      project.wires.length);
    assert(middle && left && right, 'Las tres piezas deben importarse');

    /* F4 es el más cercano a los otros dos, así que queda en medio del árbol. */
    const touching = project.wires.filter(function (item) {
      return item.from.component === middle.id || item.to.component === middle.id;
    }).length;
    assert(touching === 2, 'La red debe unirse por el borne más cercano y F4 toca ' + touching);

    /* Los dos extremos no se cablean entre sí: sobra recorrido. */
    const far = project.wires.some(function (item) {
      const ends = [item.from.component, item.to.component];
      return ends.indexOf(left.id) !== -1 && ends.indexOf(right.id) !== -1;
    });
    assert(!far, 'La red no debe cablear el par más lejano si hay un borne en medio');

    project.wires.forEach(function (item) {
      for (let index = 1; index < item.points.length; index += 1) {
        const a = item.points[index - 1];
        const b = item.points[index];
        assert(a[0] === b[0] || a[1] === b[1], 'Los cables importados deben ser ortogonales');
      }
    });

    return 'red de tres bornes unida con el árbol de menos recorrido y tramos ortogonales';
  }

  /* 5. Las columnas que el original tenía muy separadas se acercan. */
  function checkColumns() {
    const text = 'CADe_SIMU' +
      record(1, 5000, 'F1', [], 40, 40, [10, 11]) +
      record(2, 8001, 'B0', ['21', '22'], 400, 40, [11, 12]) +
      '$$$';

    const result = CADE.Cad.analyze(text, { name: 'Columnas' });
    const boxes = result.project.components.map(function (item) {
      return CADE.EditorRender.bounds(item);
    });

    boxes.sort(function (a, b) { return a.x - b.x; });
    const gap = boxes[1].x - (boxes[0].x + boxes[0].w);

    assert(gap >= 40, 'Dos columnas no pueden pisarse: hueco de ' + gap);
    assert(gap <= 120, 'Una columna lejana debe acercarse hasta 120 px: hueco de ' + gap);

    return 'columna lejana acercada a ' + gap + ' px';
  }

  /* 6. Dos redes que caen en la misma altura no comparten el mismo tramo. */
  function checkLanes() {
    const text = 'CADe_SIMU' +
      record(1, 5000, 'F2', [], 40, 40, [12, 0]) +
      record(2, 5000, 'F3', [], 100, 40, [13, 0]) +
      record(3, 5000, 'F4', [], 160, 40, [12, 0]) +
      record(4, 5000, 'F5', [], 220, 40, [13, 0]) +
      '$$$';

    const project = CADE.Cad.analyze(text, { name: 'Carriles' }).project;

    assert(project.wires.length === 2, 'Deben salir dos cables y salen ' + project.wires.length);

    const segments = [];
    project.wires.forEach(function (wire) {
      for (let index = 1; index < wire.points.length; index += 1) {
        segments.push({ wire: wire.id, a: wire.points[index - 1], b: wire.points[index] });
      }
    });

    segments.forEach(function (s, index) {
      segments.slice(index + 1).forEach(function (t) {
        if (s.wire === t.wire) return;
        const sFlat = s.a[1] === s.b[1];
        const tFlat = t.a[1] === t.b[1];
        if (sFlat !== tFlat) return;

        if (sFlat) {
          if (Math.abs(s.a[1] - t.a[1]) > 1) return;
          const lo = Math.max(Math.min(s.a[0], s.b[0]), Math.min(t.a[0], t.b[0]));
          const hi = Math.min(Math.max(s.a[0], s.b[0]), Math.max(t.a[0], t.b[0]));
          assert(hi - lo <= 4, 'Dos cables se montan en el mismo tramo horizontal');
        } else {
          if (Math.abs(s.a[0] - t.a[0]) > 1) return;
          const lo = Math.max(Math.min(s.a[1], s.b[1]), Math.min(t.a[1], t.b[1]));
          const hi = Math.min(Math.max(s.a[1], s.b[1]), Math.max(t.a[1], t.b[1]));
          assert(hi - lo <= 4, 'Dos cables se montan en el mismo tramo vertical');
        }
      });
    });

    return 'dos redes a la misma altura buscan carriles distintos';
  }

  /* 7. Piezas y bornes caen siempre en múltiplos de 20 px. */
  function checkGrid() {
    const text = 'CADe_SIMU' +
      record(1, 5003, 'F1', ['1', '2'], 40, 40, [10, 11]) +
      record(2, 2001, 'K1', ['1', '2'], 40, 60, [11, 12]) +
      '$$$';

    const project = CADE.Cad.analyze(text, { name: 'Rejilla' }).project;

    project.components.forEach(function (component) {
      assert(component.x % 20 === 0 && component.y % 20 === 0,
        component.label + ' queda fuera de la rejilla en (' + component.x + ', ' + component.y + ')');

      CADE.EditorRender.terminalPoints(component).forEach(function (point) {
        assert(point.x % 20 === 0 && point.y % 20 === 0,
          'El borne ' + point.terminal + ' de ' + component.label + ' no cae en la rejilla');
      });
    });

    return 'piezas y bornes del esquema importado en la rejilla de 20 px';
  }

  /* 5. El cable importado esquiva las piezas que quedan en medio. */
  function checkSkirt() {
    const text = 'CADe_SIMU' +
      record(1, 5000, 'F1', [], 40, 40, [10, 11]) +
      record(2, 9008, 'H1', ['1', '2'], 120, 20, [0, 0]) +
      record(3, 8001, 'B0', ['21', '22'], 240, 60, [11, 12]) +
      '$$$';

    const result = CADE.Cad.analyze(text, { name: 'Esquiva' });
    const project = result.project;
    const lamp = project.components.find(function (item) { return item.label === 'H1'; });
    const wire = project.wires.find(function (item) {
      return item.from.component !== lamp.id && item.to.component !== lamp.id;
    });

    assert(wire, 'Debe existir el cable entre el fusible y el pulsador');
    assert(lamp, 'La lámpara intermedia debe importarse');

    const box = CADE.EditorRender.bounds(lamp);
    const crosses = wire.points.some(function (point, index) {
      if (!index) return false;
      const a = wire.points[index - 1];
      const x1 = Math.min(a[0], point[0]);
      const x2 = Math.max(a[0], point[0]);
      const y1 = Math.min(a[1], point[1]);
      const y2 = Math.max(a[1], point[1]);
      return x2 > box.x + 2 && x1 < box.x + box.w - 2 &&
        y2 > box.y + 2 && y1 < box.y + box.h - 2;
    });

    assert(!crosses, 'El cable no debe cruzar la lámpara que hay en medio');

    return 'cable importado que rodea la pieza intermedia';
  }

  /* 15. El enrutado en rejilla aparta el cable de los tramos de otra red y
     deja que los de la misma red compartan carril; todos los tramos son
     ortogonales y caen en la rejilla de 20 px. */
  function checkRouteNets() {
    const start = { x: 100, y: 100 };
    const end = { x: 300, y: 100 };
    const taken = [{ a: { x: 100, y: 100 }, b: { x: 300, y: 100 }, net: 1 }];

    const own = CADE.CadRoute.route(start, end, [], taken, 1);
    assert(own.length === 1 && own[0].x === 300 && own[0].y === 100,
      'La misma red debe poder ir recta por el tramo ocupado');

    const other = CADE.CadRoute.route(start, end, [], taken, 2);
    const full = [start].concat(other);
    assert(full.length > 2, 'Otra red debe apartarse del tramo ocupado');
    assert(!CADE.CadRoute.pathCrosses(start, other, taken, 2),
      'El cable de otra red se monta sobre el tramo ocupado');

    for (let index = 1; index < full.length; index += 1) {
      const a = full[index - 1];
      const b = full[index];
      assert(a.x === b.x || a.y === b.y,
        'Tramo en diagonal en (' + a.x + ',' + a.y + ')-(' + b.x + ',' + b.y + ')');
      assert(b.x % 20 === 0 && b.y % 20 === 0, 'Punto fuera de la rejilla');
    }

    /* Integración: dos redes en la misma fila de fusibles, con bornes en la
       rejilla y tramos ortogonales. */
    const text = 'CADe_SIMU' +
      record(1, 5000, 'F2', [], 40, 40, [12, 0]) +
      record(2, 5000, 'F3', [], 100, 40, [13, 0]) +
      record(3, 5000, 'F4', [], 160, 40, [12, 0]) +
      record(4, 5000, 'F5', [], 220, 40, [13, 0]) +
      '$$$';
    const project = CADE.Cad.analyze(text, { name: 'Redes' }).project;
    assert(project.wires.length === 2, 'Deben salir dos cables y salen ' + project.wires.length);

    const byId = new Map();
    project.components.forEach(function (item) { byId.set(item.id, item); });
    project.wires.forEach(function (wire, index) {
      const number = index + 1;
      wire.points.forEach(function (point) {
        assert(point[0] % 20 === 0 && point[1] % 20 === 0,
          'El cable ' + number + ' sale de la rejilla');
      });
      for (let i = 1; i < wire.points.length; i += 1) {
        const a = wire.points[i - 1];
        const b = wire.points[i];
        assert(a[0] === b[0] || a[1] === b[1],
          'El cable ' + number + ' tiene un tramo en diagonal');
      }
      const from = wire.from ? byId.get(wire.from.component) : null;
      const to = wire.to ? byId.get(wire.to.component) : null;
      if (from) {
        const point = CADE.EditorRender.terminalPoint(from, wire.from.terminal);
        assert(point.x === wire.points[0][0] && point.y === wire.points[0][1],
          'El cable ' + number + ' no empieza en su borne');
      }
      if (to) {
        const point = CADE.EditorRender.terminalPoint(to, wire.to.terminal);
        const last = wire.points[wire.points.length - 1];
        assert(point.x === last[0] && point.y === last[1],
          'El cable ' + number + ' no acaba en su borne');
      }
    });

    return 'otra red se aparta, la misma comparte carril y todo queda ortogonal en la rejilla';
  }

  CADE.Import.tests = CADE.Import.tests.concat([
    { name: 'Cables en árbol por cercanía', run: checkChain },
    { name: 'Las columnas lejanas se acercan', run: checkColumns },
    { name: 'Los cables buscan carriles distintos', run: checkLanes },
    { name: 'Piezas y bornes en la rejilla', run: checkGrid },
    { name: 'El cable esquiva las piezas', run: checkSkirt },
    { name: 'El enrutado en rejilla aparta las redes', run: checkRouteNets }
  ]);
})(window);
