/* MandoLab · comprobaciones del autómata y de la neumática */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine;
  const tests = CADE.Tests = CADE.Tests || { checks: [] };

  function comp(id, type, props) {
    return { id: id, type: type, x: 0, y: 0, rotation: 0, label: id, device: id, props: props || {} };
  }

  function wires(list) {
    return list.map(function (text, index) {
      const ends = text.split('>').map(function (end) {
        const parts = end.split(':');
        return { component: parts[0], terminal: parts[1] };
      });
      return { id: 'w' + index, points: [[0, 0], [20, 0]], from: ends[0], to: ends[1] };
    });
  }

  function must(ok, text) { if (!ok) throw new Error(text); }

  function plc(program) {
    return engine.create({
      components: [comp('G', 'fuente-1f'), comp('A', 'automata', { program: program }),
        comp('S1', 'interruptor'), comp('S2', 'interruptor'), comp('H', 'lampara')],
      wires: wires(['G:L>A:L', 'G:N>A:N', 'G:L>S1:1', 'S1:2>A:I1', 'G:L>S2:1', 'S2:2>A:I2',
        'G:L>A:C', 'A:Q1>H:1', 'G:N>H:2'])
    });
  }

  function lit(sim) { return Boolean(sim.snapshot().energized.H); }

  tests.checks.push(
    {
      name: 'Autómata: marcha, paro y enclavamiento',
      run: function () {
        const sim = plc('Q1 = (I1 OR Q1) AND NOT I2');
        sim.advance(300);
        must(!lit(sim), 'Arranca solo');
        sim.setControl('S1', { closed: true });
        sim.advance(200);
        must(lit(sim), 'No arranca con I1');
        sim.setControl('S1', { closed: false });
        sim.advance(200);
        must(lit(sim), 'No se mantiene');
        sim.setControl('S2', { closed: true });
        sim.advance(200);
        must(!lit(sim), 'No para con I2');
        return 'Q1 por el común C';
      }
    },
    {
      name: 'Autómata: temporizadores y contador',
      run: function () {
        let sim = plc('T1 = TON(I1, 2s)\nQ1 = T1');
        sim.setControl('S1', { closed: true });
        sim.advance(1500);
        must(!lit(sim), 'TON se adelanta');
        sim.advance(1000);
        must(lit(sim), 'TON no llega');

        sim = plc('T1 = TOF(I1, 1 s)\nQ1 = T1');
        sim.setControl('S1', { closed: true });
        sim.advance(200);
        sim.setControl('S1', { closed: false });
        sim.advance(600);
        must(lit(sim), 'TOF corta antes de tiempo');
        sim.advance(800);
        must(!lit(sim), 'TOF no corta');

        sim = plc('T1 = TP(I1, 500ms)\nQ1 = T1');
        sim.setControl('S1', { closed: true });
        sim.advance(200);
        must(lit(sim), 'TP no empieza');
        sim.advance(1500);
        must(!lit(sim), 'TP se repite sin nuevo flanco');

        sim = plc('C1 = CTU(I1, I2, 3)\nQ1 = C1');
        for (let i = 0; i < 3; i += 1) {
          must(!lit(sim), 'Cuenta de más');
          sim.setControl('S1', { closed: true });
          sim.advance(200);
          sim.setControl('S1', { closed: false });
          sim.advance(200);
        }
        must(lit(sim), 'No llega a tres');
        return 'TON, TOF, TP y CTU';
      }
    },
    {
      name: 'Autómata: errores del programa',
      run: function () {
        const bad = ['Q1 = I1 AND', 'I1 = Q1', 'Q9 = I1', 'T1 = I1', 'Q1 = (I1', 'Q1 = I1 I2',
          'C1 = CTU(I1, I2, 0)', 'SET T1 = I1', 'T1 = TON(I1, 0s)', 'Q1 = <b>'];
        bad.forEach(function (line) {
          must(engine.plcLang.parse(line).errors.length === 1, 'Acepta «' + line + '»');
        });
        must(engine.plcLang.parse('Q1 = I1\nQ1 = I2').errors[0].line === 2, 'Acepta una salida repetida');
        must(!engine.plcLang.parse('q1 = (i1 O q1) Y NO i2 // nota\n\nSET M1 = I1 + I2 * /I3').errors.length,
          'No entiende las palabras en castellano');
        const sim = plc('Q1 = 1\nQ2 = I1 AND');
        sim.advance(300);
        must(!lit(sim), 'Ejecuta un programa con errores');
        return bad.length + ' líneas rechazadas';
      }
    },
    {
      name: 'Neumática: doble efecto con 5/2 y finales de carrera',
      run: function () {
        const sim = engine.create({
          components: [comp('P', 'compresor'), comp('V', 'valvula-52-palanca'),
            comp('A', 'cilindro-doble', { stroke: 1000, sensorIn: 'S1', sensorOut: 'S2' }),
            comp('S1', 'final-carrera'), comp('S2', 'final-carrera')],
          wires: wires(['P:1>V:1', 'V:4>A:1', 'V:2>A:2'])
        });
        const pos = function () { return Number(sim.state().controls.A.pos) || 0; };
        must(sim.state().controls.S1.actuated, 'El final de carrera de reposo no está pisado');
        sim.advance(500);
        must(pos() === 0, 'Se mueve solo');
        sim.setControl('V', { actuated: true });
        sim.advance(500);
        must(pos() > 0.4 && pos() < 0.6, 'Velocidad equivocada: ' + pos());
        must(!sim.state().controls.S1.actuated && !sim.state().controls.S2.actuated, 'Finales de carrera a medias');
        sim.advance(700);
        must(pos() === 1 && sim.state().controls.S2.actuated, 'No llega al final');
        must(sim.snapshot().air.tubes.w1 && !sim.snapshot().air.tubes.w2, 'Presión en el tubo equivocado');
        sim.setControl('V', { actuated: false });
        sim.advance(1300);
        must(pos() === 0, 'No vuelve');
        return 'Sale y entra en 1 s';
      }
    },
    {
      name: 'Neumática: simple efecto, regulador y fuga',
      run: function () {
        const parts = [comp('P', 'compresor'), comp('V', 'valvula-32-pulsador'),
          comp('R', 'regulador-caudal', { open: 25 }), comp('A', 'cilindro-simple', { stroke: 1000 })];
        const sim = engine.create({
          components: parts, wires: wires(['P:1>V:1', 'V:2>R:2', 'R:1>A:1'])
        });
        const pos = function () { return Number(sim.state().controls.A.pos) || 0; };
        sim.setControl('V', { held: true });
        sim.advance(1000);
        must(pos() === 1, 'El antirretorno no deja entrar el aire libre');
        sim.release('V');
        sim.advance(1000);
        must(Math.abs(pos() - 0.75) < 0.03, 'El regulador no frena el retorno: ' + pos());
        const leak = engine.create({ components: parts.slice(0, 2), wires: wires(['P:1>V:1']) });
        leak.setControl('V', { held: true });
        must(leak.snapshot().air.leak, 'No detecta la fuga');
        return 'Retorno frenado al 25 %';
      }
    },
    {
      name: 'Neumática: electroválvulas por nombre',
      run: function () {
        const make = function (type) {
          return engine.create({
            components: [comp('G', 'fuente-1f'), comp('S1', 'interruptor'), comp('S2', 'interruptor'),
              comp('Y1', 'electrovalvula'), comp('Y2', 'electrovalvula'),
              Object.assign(comp('V', type, { coil12: 'Y2' }), { device: 'Y1' })],
            wires: wires(['G:L>S1:1', 'S1:2>Y1:A1', 'G:N>Y1:A2', 'G:L>S2:1', 'S2:2>Y2:A1', 'G:N>Y2:A2'])
          });
        };
        const on = function (sim) { return Boolean(sim.snapshot().active.V); };
        const pulse = function (sim, id) {
          sim.setControl(id, { closed: true });
          sim.advance(200);
          const now = on(sim);
          sim.setControl(id, { closed: false });
          sim.advance(200);
          return now;
        };
        const mono = make('valvula-52-electro');
        must(pulse(mono, 'S1') && !on(mono), 'La monoestable no vuelve por muelle');
        const memory = make('valvula-52-biestable');
        pulse(memory, 'S1');
        must(on(memory), 'La biestable no recuerda');
        pulse(memory, 'S2');
        must(!on(memory), 'La biestable no vuelve con la otra bobina');
        return 'Monoestable y biestable';
      }
    }
  );
})(window);
