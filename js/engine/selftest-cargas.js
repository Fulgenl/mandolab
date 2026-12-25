/* ==========================================================================
   MandoLab · motor · pruebas de cargas y sensores
   Valores de placa, cargas, seta, seccionador y sensores de proceso.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine;
  const comp = engine.testKit.comp;
  const project = engine.testKit.project;
  const wire = engine.testKit.wire;
  const assert = engine.testKit.assert;

  /* 11. Valores de placa e intensidad nominal de lámparas y motores. */
  function checkLoadValues() {
    const values = engine.values;
    assert(values, 'Falta el módulo de valores de placa');

    const lamp = comp('H1', 'lampara', { props: { voltage: 230, power: 60 } });
    const lampRating = values.ratingOf(lamp);
    assert(Math.abs(lampRating.current - 60 / 230) < 0.001,
      'La lámpara debe calcular I = P / U');

    const motor = comp('M1', 'motor-3f', {
      props: { voltage: 400, power: 1500, cosphi: 0.85, efficiency: 0.8 }
    });
    const motorRating = values.ratingOf(motor);
    const expected = 1500 / (Math.sqrt(3) * 400 * 0.85 * 0.8);
    assert(Math.abs(motorRating.current - expected) < 0.001,
      'El motor trifásico debe aplicar √3, cos φ y rendimiento');

    const p = project([comp('F1', 'fuente-1f'), lamp], [
      wire('F1', 'L', 'H1', '1'),
      wire('H1', '2', 'F1', 'N')
    ]);
    const snapshot = engine.solve(p);
    const load = snapshot.loads.filter(function (item) { return item.id === 'H1'; })[0];

    assert(load && load.energized, 'La lámpara debe quedar excitada');
    assert(load.voltage === 230 && load.power === 60, 'La carga debe llevar sus valores de placa');
    assert(Math.abs(load.current - lampRating.current) < 0.001,
      'La instantánea debe publicar la intensidad nominal');

    const off = engine.solve(project([lamp], []));
    const offLoad = off.loads.filter(function (item) { return item.id === 'H1'; })[0];
    assert(offLoad && offLoad.current === 0, 'Sin tensión la intensidad debe ser cero');
    return 'Lámpara y motor con tensión, potencia e intensidad nominal';
  }

  /* 12. Fusible trifásico, seccionador, seta y cargas nuevas. */
  function checkNewDevices() {
    const fuse = engine.devices.get('fusible-3p');
    assert(fuse && fuse.poles({}, {}, false).length === 3, 'El fusible 3P debe cerrar tres polos');
    assert(fuse.poles({}, { blown: true }, false).length === 0, 'Fundido debe abrir los tres polos');

    const switchModel = engine.devices.get('seccionador-3p');
    assert(switchModel.poles({}, { closed: true }, true).length === 3,
      'El seccionador cerrado debe conducir los tres polos');
    assert(switchModel.poles({}, { closed: false }, false).length === 0,
      'El seccionador abierto no debe conducir');

    const setaModel = engine.devices.get('seta-emergencia');
    assert(setaModel.poles({}, { latched: false }, false).length === 1,
      'La seta en reposo debe mantener el NC cerrado');
    assert(setaModel.poles({}, { latched: true }, true).length === 0,
      'La seta enclavada debe abrir el NC');

    const pf = project([
      comp('F1', 'fuente-1f'),
      comp('F3', 'fusible-3p'),
      comp('H1', 'lampara')
    ], [
      wire('F1', 'L', 'F3', '1'),
      wire('F3', '2', 'H1', '1'),
      wire('H1', '2', 'F1', 'N')
    ]);
    const fuseSim = engine.create(pf);
    assert(fuseSim.snapshot().energized.H1, 'El fusible cerrado debe alimentar la lámpara');
    fuseSim.setControl('F3', { blown: true });
    assert(!fuseSim.snapshot().energized.H1, 'El fusible fundido debe cortar la lámpara');
    fuseSim.reset('F3');
    assert(fuseSim.snapshot().energized.H1, 'El rearme debe reponer el fusible');
    fuseSim.trip('F3');
    assert(!fuseSim.snapshot().energized.H1, 'El botón de fundir debe abrir el fusible');

    const pq = project([
      comp('F1', 'fuente-1f'),
      comp('Q1', 'seccionador-3p'),
      comp('H1', 'lampara')
    ], [
      wire('F1', 'L', 'Q1', '1'),
      wire('Q1', '2', 'H1', '1'),
      wire('H1', '2', 'F1', 'N')
    ]);
    const switchSim = engine.create(pq);
    assert(!switchSim.snapshot().energized.H1, 'El seccionador debe empezar abierto');
    switchSim.setControl('Q1', { closed: true });
    assert(switchSim.snapshot().energized.H1, 'Al cerrar el seccionador debe pasar la fase');

    const ps = project([
      comp('F1', 'fuente-1f'),
      comp('S0', 'seta-emergencia'),
      comp('H1', 'lampara')
    ], [
      wire('F1', 'L', 'S0', '21'),
      wire('S0', '22', 'H1', '1'),
      wire('H1', '2', 'F1', 'N')
    ]);
    const setaSim = engine.create(ps);
    assert(setaSim.snapshot().energized.H1, 'La seta en reposo debe dejar pasar');
    setaSim.setControl('S0', { latched: true });
    assert(!setaSim.snapshot().energized.H1, 'La seta enclavada debe cortar');
    setaSim.reset('S0');
    assert(setaSim.snapshot().energized.H1, 'El rearme debe cerrar la seta');

    const pl = project([
      comp('F1', 'fuente-1f'),
      comp('HA1', 'zumbador'),
      comp('R1', 'resistencia'),
      comp('YV1', 'electrovalvula')
    ], [
      wire('F1', 'L', 'HA1', '1'), wire('HA1', '2', 'F1', 'N'),
      wire('F1', 'L', 'R1', '1'), wire('R1', '2', 'F1', 'N'),
      wire('F1', 'L', 'YV1', 'A1'), wire('YV1', 'A2', 'F1', 'N')
    ]);
    const loadSnapshot = engine.solve(pl);
    assert(loadSnapshot.energized.HA1 && loadSnapshot.energized.R1 &&
      loadSnapshot.energized.YV1, 'Las tres cargas nuevas deben excitarse');
    assert(loadSnapshot.loads.filter(function (item) { return item.energized; }).length === 3,
      'Las tres cargas nuevas deben aparecer en la instantánea');
    return 'Fusible 3P, seccionador, seta enclavada y tres cargas nuevas';
  }

  /* 13. Termostato y presostato: NC en reposo y abierto al alcanzar la consigna. */
  function checkSensors() {
    ['termostato', 'presostato'].forEach(function (type) {
      const model = engine.devices.get(type);
      assert(model && model.kind === 'manual', type + ': debe ser un mando manual');
      assert(model.poles({}, {}, false).length === 1, type + ': NC cerrado en reposo');
      assert(model.poles({}, { actuated: true }, true).length === 0,
        type + ': debe abrir el NC al accionarlo');
    });

    function sensorCircuit(id, type) {
      return project([
        comp('F1', 'fuente-1f'),
        comp(id, type),
        comp('H1', 'lampara')
      ], [
        wire('F1', 'L', id, '21'),
        wire(id, '22', 'H1', '1'),
        wire('H1', '2', 'F1', 'N')
      ]);
    }

    const thermostat = engine.create(sensorCircuit('ST1', 'termostato'));
    assert(thermostat.snapshot().energized.H1, 'El termostato en reposo debe dejar pasar');
    thermostat.setControl('ST1', { actuated: true });
    assert(!thermostat.snapshot().energized.H1, 'Al alcanzar la temperatura debe abrir');
    thermostat.reset('ST1');
    assert(thermostat.snapshot().energized.H1, 'El rearme debe cerrar el termostato');

    const pressure = engine.create(sensorCircuit('SP1', 'presostato'));
    assert(pressure.snapshot().energized.H1, 'El presostato en reposo debe dejar pasar');
    pressure.setControl('SP1', { actuated: true });
    assert(!pressure.snapshot().energized.H1, 'Al alcanzar la presión debe abrir');
    pressure.reset('SP1');
    assert(pressure.snapshot().energized.H1, 'El rearme debe cerrar el presostato');

    return 'Termostato y presostato NC: apertura por consigna y rearme';
  }

  engine.tests = engine.tests.concat([
    { name: 'Valores de placa de las cargas', run: checkLoadValues },
    { name: 'Fusible 3P, seccionador, seta y cargas nuevas', run: checkNewDevices },
    { name: 'Termostato y presostato', run: checkSensors }
  ]);
})(window);
