/* MandoLab · comprobaciones de las medidas y del sentido de la corriente */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine;
  const tests = CADE.Tests = CADE.Tests || { checks: [] };

  function comp(id, type, props) {
    return { id: id, type: type, x: 0, y: 0, rotation: 0, label: id, device: id, props: props || {} };
  }

  /* 'G:L>S:13' une el borne L de G con el 13 de S. */
  function wires(list) {
    return list.map(function (text, index) {
      const ends = text.split('>').map(function (end) {
        const parts = end.split(':');
        return { component: parts[0], terminal: parts[1] };
      });
      return { id: 'w' + index, points: [[0, 0], [20, 0]], from: ends[0], to: ends[1] };
    });
  }

  function near(value, expected, what) {
    if (Math.abs(value - expected) > Math.max(0.005, expected * 0.005)) {
      throw new Error(what + ': ' + value.toFixed(3) + ' en vez de ' + expected);
    }
  }

  function measure(project) {
    return engine.medidas.compute(project, engine.solve(project, {}));
  }

  tests.checks.push(
    {
      name: 'Medidas y sentido en fase y neutro',
      run: function () {
        const result = measure({
          components: [comp('G', 'fuente-1f'), comp('A', 'lampara'), comp('B', 'lampara')],
          /* El cable del neutro de A está dibujado desde la fuente: va al revés. */
          wires: wires(['G:L>A:1', 'G:N>A:2', 'A:1>B:1', 'B:2>A:2'])
        });
        const w = result.wires;
        near(w.w0.current, 120 / 230, 'Fase común');
        near(w.w1.current, 120 / 230, 'Neutro común');
        near(w.w2.current, 60 / 230, 'Derivación');
        near(w.w0.voltage, 230, 'Tensión de fase');
        near(w.w1.voltage, 0, 'Tensión del neutro');
        near(result.loads.A[0].ohms, 881.67, 'Resistencia de la lámpara');
        const sense = [w.w0.direction, w.w1.direction, w.w2.direction, w.w3.direction].join(' ');
        if (sense !== '1 -1 1 1') throw new Error('Sentidos: ' + sense);
        return '0,52 A en el tronco y 0,26 A en cada rama; el neutro vuelve a la fuente';
      }
    },
    {
      name: 'Medidas trifásicas, estrella y triángulo',
      run: function () {
        const supply = ['G:L1>M:U1', 'G:L2>M:V1', 'G:L3>M:W1'];
        const motor = function (links) {
          return measure({
            components: [comp('G', 'fuente-3f'), comp('M', 'motor-3f-6b')],
            wires: wires(supply.concat(links))
          });
        };
        const star = motor(['M:U2>M:V2', 'M:V2>M:W2']);
        const delta = motor(['M:U2>M:V1', 'M:V2>M:W1', 'M:W2>M:U1']);
        const line = 1500 / (Math.sqrt(3) * 400 * 0.85 * 0.8);
        near(delta.wires.w0.current, line, 'Línea en triángulo');
        near(star.wires.w0.current, line / 3, 'Línea en estrella');
        near(star.loads.M[0].voltage, 400 / Math.sqrt(3), 'Devanado en estrella');
        near(delta.loads.M[0].voltage, 400, 'Devanado en triángulo');
        near(star.wires.w3.current, line / 3, 'Puente de estrella');
        return 'En estrella la línea lleva un tercio que en triángulo';
      }
    },
    {
      name: 'Sin circuito cerrado no hay corriente',
      run: function () {
        const open = {
          components: [comp('G', 'fuente-1f'), comp('S', 'pulsador-na'), comp('H', 'lampara')],
          wires: wires(['G:L>S:13', 'S:14>H:1', 'H:2>G:N'])
        };
        const w = measure(open).wires;
        if (w.w0.current || w.w0.direction || w.w2.current) throw new Error('Circula con el contacto abierto');
        near(w.w0.voltage, 230, 'Tensión hasta el contacto');
        const short = measure({ components: open.components, wires: wires(['G:L>G:N']) });
        if (!short.fault || Object.keys(short.wires).length) throw new Error('Mide en cortocircuito');
        return 'El cable tiene tensión pero 0 A; en cortocircuito no se inventan medidas';
      }
    },
    {
      name: 'Dos lámparas en serie se encienden a medias',
      run: function () {
        const project = {
          components: [comp('G', 'fuente-1f'), comp('A', 'lampara'), comp('B', 'lampara')],
          wires: wires(['G:L>A:1', 'A:2>B:1', 'B:2>G:N'])
        };
        const snapshot = engine.solve(project, {});
        if (!snapshot.energized.A || !snapshot.energized.B) throw new Error('La serie no se enciende');
        const result = engine.medidas.compute(project, snapshot);
        near(result.loads.A[0].voltage, 115, 'Tensión de cada lámpara');
        near(result.loads.B[0].voltage, 115, 'Tensión de la segunda');
        near(result.loads.A[0].current, 115 / result.loads.A[0].ohms, 'Intensidad de la serie');
        near(result.loads.A[0].current, result.loads.B[0].current, 'Misma intensidad en las dos');
        near(result.wires.w1.current, result.loads.A[0].current, 'El cable del medio lleva la serie');
        if (!result.wires.w1.direction) throw new Error('El cable del medio no se mueve');

        /* Una serie que no llega a ningún potencial de vuelta no conduce. */
        const open = {
          components: [comp('G', 'fuente-1f'), comp('A', 'lampara'), comp('B', 'lampara')],
          wires: wires(['G:L>A:1', 'A:2>B:1'])
        };
        const idle = engine.solve(open, {});
        if (idle.energized.A || idle.energized.B) throw new Error('Enciende una serie abierta');
        /* Dos bobinas en serie no se dan por buenas: el mando no cambia. */
        const coils = {
          components: [comp('G', 'fuente-1f'), comp('K1', 'bobina-contactor'), comp('K2', 'bobina-contactor')],
          wires: wires(['G:L>K1:A1', 'K1:A2>K2:A1', 'K2:A2>G:N'])
        };
        const control = engine.solve(coils, {});
        if (control.energized.K1 || control.energized.K2) throw new Error('Dos bobinas en serie se activan');
        return '115 V y 0,13 A en cada lámpara; la serie abierta no conduce';
      }
    }
  );
})(window);
