/* ==========================================================================
   MandoLab · pruebas de la importación: lo aprendido de planos reales (fase 73)
   Ventilador monofásico, protecciones de cuatro polos, pilotos con ids viejos,
   referencias en minúsculas y huecos del propio dibujo.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };

  function expect(condition, message) {
    if (!condition) throw new Error(message);
  }

  function entry(id, klass, labels, x, y, rest) {
    const names = labels.slice(0, 10);
    while (names.length < 10) names.push('');
    const nums = new Array(23).fill(0);
    nums[8] = x;
    nums[9] = y;
    nums[19] = 1;
    Object.keys(rest || {}).forEach(function (key) { nums[key] = rest[key]; });
    return '*' + id + '*' + klass + '#' + names.join('#') + '*' + nums.join('*') + '#';
  }

  function part(id, klass, label, x, y, nets) {
    return entry(id, klass, [label], x, y, { 21: (nets || [])[0] || 0, 22: (nets || [])[1] || 0 });
  }

  function wire(id, net, x1, y1, x2, y2) {
    return entry(id, 4000, [], x1, y1, { 10: x2, 11: y2, 21: net });
  }

  function read(body, tail) {
    return CADE.Cad.analyze('CADe_SIMU' + body + (tail || '$$$'), { name: 'Plano' });
  }

  function find(project, label, type) {
    return project.components.find(function (item) {
      return item.label === label && (!type || item.type === type);
    });
  }

  /* Bornes unidos por un cable, como «Q1·2>KM3·1». */
  function links(project) {
    const name = function (end) {
      const owner = project.components.find(function (item) { return item.id === end.component; });
      return owner.label + '·' + end.terminal;
    };
    return project.wires.map(function (item) { return [name(item.from), name(item.to)].sort().join('>'); });
  }

  tests.checks.push(
    {
      name: 'CADe: ventilador, contactor 2P y magnetotérmico 4P',
      run: function () {
        const result = read(
          part(1, 3007, 'X', 0, 0) + part(2, 6012, 'Q1', 0, 12) + part(3, 2000, 'KM3', 0, 42) +
          part(4, 1002, 'V', 0, 66) + part(5, 1050, 'R', 60, 60, [21, 22]) +
          wire(10, 1, 0, 0, 0, 12) + wire(11, 2, 6, 0, 6, 12) + wire(12, 3, 12, 0, 12, 12) + wire(13, 4, 18, 0, 18, 12) +
          wire(14, 5, 0, 33, 0, 42) + wire(15, 6, 6, 33, 6, 42) + wire(16, 7, 0, 54, 0, 66) +
          wire(17, 8, 6, 54, 6, 60) + wire(18, 8, 6, 60, 12, 60) + wire(19, 8, 12, 60, 12, 66) +
          wire(20, 21, 60, 50, 60, 60) + wire(21, 22, 78, 50, 78, 60));
        expect(!result.report.omitted.length, 'No debe quedar ninguna pieza fuera');
        const all = links(result.project);
        ['Q1·7>X·N', 'KM3·1>Q1·2', 'KM3·2>V·U1', 'KM3·4>V·U2'].forEach(function (pair) {
          expect(all.indexOf(pair) !== -1, 'Falta ' + pair + ' en ' + all.join(' '));
        });
        expect(find(result.project, 'R', 'resistencia'), 'La resistencia debe importarse');
        return 'Cuatro clases nuevas con sus bornes';
      }
    },
    {
      name: 'CADe: el magnetotérmico se casa por su sitio',
      run: function () {
        const body = function (dx) {
          return part(1, 3007, 'X', 0, 0) + part(2, 6009, 'Q2', dx, 12) +
            wire(10, 1, 0, 0, 0, 15) + wire(11, 2, 6, 0, 6, 15) + wire(12, 3, 12, 0, 12, 15);
        };
        const straight = read(body(0));
        const moved = read(body(3));
        [straight, moved].forEach(function (result) {
          expect(links(result.project).indexOf('Q2·1>X·L1') !== -1, 'Q2 no queda alimentado');
        });
        const warns = function (result) {
          return result.report.notes.some(function (note) { return note.indexOf('corrido un paso') !== -1; });
        };
        expect(!warns(straight) && warns(moved), 'Solo se avisa si está corrido');
        return 'Recto y corrido un paso, con aviso';
      }
    },
    {
      name: 'CADe: manda el dibujo sobre un id de cable viejo',
      run: function () {
        const result = read(
          part(1, 3003, 'G1', 0, 0, [1, 2]) + part(2, 9008, 'H1', 0, 30, [12, 12]) +
          wire(10, 1, 0, 0, 0, 30) + wire(11, 2, 6, 0, 6, 42) + wire(12, 2, 6, 42, 0, 42));
        expect(links(result.project).sort().join(' ') === 'G1·L>H1·1 G1·N>H1·2',
          'El piloto queda mal unido: ' + links(result.project).join(' '));
        return 'El piloto va a los cables que toca';
      }
    },
    {
      name: 'CADe: huecos del plano, minúsculas y hoja sin medida',
      run: function () {
        const result = read(
          part(1, 6007, 'RT1', 200, 200) + part(2, 8017, 'rt1', 0, 0) + part(3, 8009, 'PRESO', 0, 15) +
          part(4, 9000, 'KM1', 60, 0) + wire(10, 1, 0, -9, 0, 0) + wire(11, 2, 0, 27, 0, 40) +
          wire(12, 3, 60, 12, 60, 20) + wire(13, 4, 40, 20, 80, 20),
          '$$$*1*1*1*2*4*0*0*0*0*  0*  0&&&**   **04-dic.-20***1   *Cuadro.cad   *0***$$$&&&');
        const relay = find(result.project, 'RT1', 'rele-termico');
        expect(result.project.components.length === 3, 'El 95-96 «rt1» debe fundirse con RT1');
        expect(relay.props.importUnmatched.indexOf('96') !== -1, 'El 96 queda pendiente');
        const notes = result.report.notes.join(' ');
        expect(/PRESO · 21 y RT1 · 96|RT1 · 96 y PRESO · 21/.test(notes), 'No dice dónde está el hueco: ' + notes);
        expect(/sin punto de unión: KM1 · A2/.test(notes), 'No ve el cable sin punto de unión');
        const sheet = result.project.meta.sheet;
        expect(!sheet.width && !sheet.height && sheet.title === 'Cuadro', 'Hoja inventada: ' + JSON.stringify(sheet));
        return 'Se explica el hueco sin inventar la conexión';
      }
    }
  );
})(window);
