/* MandoLab · comprobaciones de caída de tensión y cortocircuito */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine;
  const tests = CADE.Tests = CADE.Tests || { checks: [] };

  function comp(id, type, props) {
    return { id: id, type: type, x: 0, y: 0, rotation: 0, label: id, device: id, props: props || {} };
  }

  function wires(list, cable) {
    return list.map(function (text, index) {
      const ends = text.split('>').map(function (end) {
        const parts = end.split(':');
        return { component: parts[0], terminal: parts[1] };
      });
      return { id: 'w' + index, points: [[0, 0], [20, 0]], from: ends[0], to: ends[1], cable: cable };
    });
  }

  function near(value, expected, what) {
    if (!(Math.abs(value - expected) <= Math.max(0.005, expected * 0.002))) {
      throw new Error(what + ': ' + value + ' en vez de ' + expected);
    }
  }

  function calc(project) {
    return engine.cables.compute(project, engine.solve(project, {}));
  }

  function heater(icc, cable) {
    return {
      components: [comp('G', 'fuente-1f', icc ? { icc: icc } : {}),
        comp('R', 'resistencia', { voltage: 230, power: 2300 })],
      wires: wires(['G:L>R:1', 'G:N>R:2'], cable)
    };
  }

  const CU = { length: 50, section: 2.5, material: 'cu' };

  tests.checks.push(
    {
      name: 'Caída de tensión en ida y vuelta',
      run: function () {
        const result = calc(heater(0, CU));
        /* 50 m de 2,5 mm² a 70 °C: 0,4167 Ω por hilo; 230 V sobre 23 + 0,8333 Ω. */
        near(result.wires.w0.ohms, 50 / 120, 'Resistencia del hilo');
        near(result.wires.w0.current, 9.6503, 'Intensidad');
        near(result.loads.R.drop, 8.042, 'Caída');
        near(result.loads.R.percent, 3.4965, 'Porcentaje');
        if (result.loads.R.over) throw new Error('3,5 % no pasa del 5 %');
        const far = calc(heater(0, { length: 120, section: 2.5, material: 'cu' }));
        if (!far.loads.R.over) throw new Error('No avisa por encima del 5 %');
        return '8,04 V (3,50 %)';
      }
    },
    {
      name: 'Un cable sin datos sigue siendo ideal',
      run: function () {
        const result = calc(heater(0, undefined));
        near(result.loads.R.drop, 0, 'Caída sin datos');
        if (result.known || result.missing !== 2) throw new Error('Cuenta mal los cables');
        if (result.faults.R.max !== null) throw new Error('Inventa una corriente de cortocircuito');
        return 'Sin inventar valores';
      }
    },
    {
      name: 'Cortocircuito máximo y mínimo',
      run: function () {
        let fault = calc(heater(0, CU)).faults.R;
        near(fault.max, 338.1, 'Máxima sin Icc de origen');
        near(fault.min, 262.2, 'Mínima sin Icc de origen');
        fault = calc(heater(6, CU)).faults.R;
        near(fault.max, 337.56, 'Máxima con 6 kA');
        near(fault.min, 250.12, 'Mínima con 6 kA');
        near(calc(heater(6, undefined)).faults.R.max, 6000, 'En bornes de la fuente');
        return '338 A máx. · 262 A mín.';
      }
    },
    {
      name: 'Cables en línea trifásica y en paralelo',
      run: function () {
        const project = {
          components: [comp('G', 'fuente-3f'), comp('M', 'motor-3f')],
          wires: wires(['G:L1>M:U1', 'G:L2>M:V1', 'G:L3>M:W1'], { length: 30, section: 6, material: 'cu' })
        };
        let result = calc(project);
        near(result.faults.M.max, 1.05 * 400 / Math.sqrt(3) / (30 / 336), 'Trifásica máxima');
        near(result.wires.w0.current, result.wires.w2.current, 'Equilibrio de fases');
        const one = result.wires.w0.ohms;

        project.wires = project.wires.concat(wires(['G:L1>M:U1'], CU).map(function (wire) {
          wire.id = 'p';
          return wire;
        }));
        result = calc(project);
        near(result.wires.p.drop, result.wires.w0.drop, 'Misma caída en paralelo');
        near(result.wires.p.current * result.wires.p.ohms, result.wires.w0.current * one, 'Reparto');
        return 'Tres fases y reparto en paralelo';
      }
    }
  );
})(window);
