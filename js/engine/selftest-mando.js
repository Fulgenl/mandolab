/* MandoLab · comprobaciones del motor: componentes de la fase 72 */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine;
  const tests = CADE.Tests = CADE.Tests || { checks: [] };

  function comp(id, type, device) {
    return { id: id, type: type, x: 0, y: 0, rotation: 0, label: device || id, device: device || id, props: {} };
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

  function expect(condition, message) {
    if (!condition) throw new Error(message);
  }

  tests.checks.push(
    {
      name: 'Selector 1-0-2 y contacto conmutado',
      run: function () {
        const project = {
          components: [comp('G', 'fuente-1f'), comp('SA', 'selector-3p'), comp('K', 'bobina-contactor', 'KA1'),
            comp('H2', 'lampara'), comp('C', 'contacto-conmutado', 'KA1'), comp('R', 'lampara'), comp('A', 'lampara')],
          wires: wires(['G:L>SA:13', 'G:L>SA:23', 'SA:14>K:A1', 'K:A2>G:N', 'SA:24>H2:1', 'H2:2>G:N',
            'G:L>C:11', 'C:12>R:1', 'C:14>A:1', 'R:2>G:N', 'A:2>G:N'])
        };
        const lit = function (position) {
          const on = engine.solve(project, { SA: { position: position } }).energized;
          return ['K', 'H2', 'R', 'A'].filter(function (id) { return on[id]; }).join(' ');
        };
        expect(lit(0) === 'R', 'En 0: ' + lit(0));
        expect(lit(1) === 'K A', 'En 1: ' + lit(1));
        expect(lit(2) === 'H2 R', 'En 2: ' + lit(2));
        expect(engine.solve(project, { SA: { position: 2 } }).active.SA === 2, 'El dibujo no sabe la posición');
        return 'Tres posiciones y cambio de 12 a 14';
      }
    },
    {
      name: 'El guardamotor dispara y mueve sus contactos',
      run: function () {
        const project = {
          components: [comp('G', 'fuente-3f'), comp('Q', 'guardamotor', 'Q1'), comp('M', 'motor-3f'),
            comp('NC', 'contacto-termico-nc', 'Q1'), comp('NA', 'contacto-termico-na', 'Q1'),
            comp('HV', 'lampara'), comp('HR', 'lampara'), comp('S', 'pulsador-na')],
          wires: wires(['G:L1>Q:1', 'G:L2>Q:3', 'G:L3>Q:5', 'Q:2>M:U1', 'Q:4>M:V1', 'Q:6>M:W1',
            'G:L1>NC:95', 'NC:96>HV:1', 'G:L1>NA:97', 'NA:98>HR:1', 'HV:2>G:N', 'HR:2>G:N',
            'Q:2>S:13', 'S:14>Q:4'])
        };
        const on = function (sim) {
          const state = sim.snapshot().energized;
          return ['M', 'HV', 'HR'].filter(function (id) { return state[id]; }).join(' ');
        };
        const sim = engine.create(project);
        expect(on(sim) === 'M HV', 'En reposo: ' + on(sim));
        sim.setControl('Q', { overload: true });
        sim.advance(5200);
        expect(on(sim) === 'HR', 'Tras la sobrecarga: ' + on(sim));
        sim.reset('Q');
        expect(on(sim) === 'M HV', 'Al rearmar: ' + on(sim));
        sim.setControl('S', { held: true });
        sim.advance(200);
        expect(sim.state().controls.Q.tripped && on(sim) === 'HR', 'No corta el cortocircuito');
        return 'Sobrecarga, rearme y cortocircuito';
      }
    },
    {
      name: 'Magnetotérmico unipolar y sensores NA',
      run: function () {
        ['presostato-na', 'flotador-na', 'detector'].forEach(function (type) {
          const project = {
            components: [comp('G', 'fuente-1f'), comp('Q', 'magnetotermico-1p'), comp('B', type), comp('H', 'lampara')],
            wires: wires(['G:L>Q:1', 'Q:2>B:13', 'B:14>H:1', 'H:2>G:N'])
          };
          expect(!engine.solve(project, {}).energized.H, type + ' debe empezar abierto');
          expect(engine.solve(project, { B: { actuated: true } }).energized.H, type + ' debe cerrar');
          expect(!engine.solve(project, { B: { actuated: true }, Q: { tripped: true } }).energized.H, 'Q no corta');
          expect(engine.devices.isSensor(type), type + ' no conmuta con un clic');
        });
        return 'Presostato, flotador y detector';
      }
    }
  );
})(window);
