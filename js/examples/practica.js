/* ==========================================================================
   MandoLab · retos de práctica
   Cada reto parte de un ejemplo conocido al que le falta un cable. La
   comprobación no mira el dibujo: ejecuta el circuito con el motor sin
   interfaz y acciona sus mandos en el orden que pide el reto.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const STORE = 'mandolab.practica';

  function fail(why) {
    return { ok: false, why: why };
  }

  function noFault(snapshot) {
    return !snapshot.faults || snapshot.faults.length === 0;
  }

  /* Reto 1: falta el cable que cierra la rama del contacto auxiliar. */
  function checkLatch(id, project) {
    const sim = CADE.engine.create(project, {});
    let snap = sim.snapshot();
    if (!noFault(snap)) return fail('El esquema tiene un cortocircuito: revísalo antes de comprobar el reto.');

    sim.setControl('sb1', { held: true });
    snap = sim.snapshot();
    if (!snap.energized.k1 || !snap.energized.h1) {
      return fail('Con SB1 pulsado, KM1 y H1 deberían encenderse.');
    }

    sim.setControl('sb1', { held: false });
    snap = sim.snapshot();
    if (!snap.energized.k1 || !snap.energized.h1) {
      return fail('Al soltar SB1 se apagan: falta el contacto que mantiene el enclavamiento.');
    }

    sim.setControl('sb0', { held: true });
    snap = sim.snapshot();
    if (snap.energized.k1 || snap.energized.h1) return fail('SB0 debe apagar KM1 y H1.');

    return { ok: true, message: 'KM1 y H1 se mantienen al soltar SB1; SB0 los apaga.' };
  }

  /* Reto 2: falta un extremo de la rama de enclavamiento del contactor. */
  function checkMotor(id, project) {
    const sim = CADE.engine.create(project, {});
    let snap = sim.snapshot();
    if (!noFault(snap)) return fail('El esquema tiene un cortocircuito: revísalo antes de comprobar el reto.');

    sim.setControl('sb1', { held: true });
    snap = sim.snapshot();
    if (!snap.energized.k1 || !snap.energized.m1) {
      return fail('Con SB1 pulsado, KM1 y M1 deberían ponerse en marcha.');
    }

    sim.setControl('sb1', { held: false });
    snap = sim.snapshot();
    if (!snap.energized.k1 || !snap.energized.m1) {
      return fail('Al soltar SB1, el motor se para: falta cerrar la rama de enclavamiento.');
    }

    sim.setControl('sb0', { held: true });
    snap = sim.snapshot();
    if (snap.energized.k1 || snap.energized.m1) return fail('SB0 debe parar KM1 y M1.');

    return { ok: true, message: 'M1 se mantiene al soltar SB1; SB0 lo para.' };
  }

  /* Reto 3: el polo de potencia del contactor no tiene neutro. */
  function checkOven(id, project) {
    const sim = CADE.engine.create(project, {});
    let snap = sim.snapshot();
    if (!noFault(snap)) return fail('El esquema tiene un cortocircuito: revísalo antes de comprobar el reto.');

    if (!snap.energized.k1 || !snap.energized.r1) {
      return fail('En reposo, KM1 debe cerrar y R1 calentar.');
    }

    sim.setControl('st1', { actuated: true });
    snap = sim.snapshot();
    if (snap.energized.r1) return fail('Al accionar ST1, R1 debe apagarse.');

    sim.setControl('st1', { actuated: false });
    snap = sim.snapshot();
    if (!snap.energized.r1) return fail('Al soltar ST1, R1 debe volver a calentar.');

    return { ok: true, message: 'R1 calienta, se apaga con ST1 y vuelve al soltar el termostato.' };
  }

  const LIST = [
    {
      id: 'enclavamiento',
      base: 'marcha-paro',
      drop: ['w6'],
      name: 'Reto 1 · Enclavamiento',
      goal: 'Consigue que KM1 y H1 sigan encendidos al soltar SB1, y que SB0 los apague.',
      hint: 'Une el borne 14 del contacto KM1 (ka1) con el borne 14 de SB1. Así el contacto queda en paralelo con el pulsador de marcha.',
      check: checkLatch
    },
    {
      id: 'arranque-directo',
      base: 'arranque-directo',
      drop: ['w17'],
      name: 'Reto 2 · Arranque directo',
      goal: 'Haz que el motor M1 se mantenga en marcha al soltar SB1 y que SB0 lo pare.',
      hint: 'Falta un cable en la rama del contacto auxiliar KM1 (ka1). Únelo entre SB1:13 y ka1:13, o entre ka1:14 y SB1:14.',
      check: checkMotor
    },
    {
      id: 'horno',
      base: 'horno',
      drop: ['w5'],
      name: 'Reto 3 · Horno con termostato',
      goal: 'Haz que R1 caliente en reposo, se apague al accionar ST1 y vuelva a calentar al soltar ST1.',
      hint: 'El contactor KM1 ya mueve su polo de potencia, pero al polo le falta el neutro. Une G1:N con km1:3.',
      check: checkOven
    }
  ];

  function find(id) {
    return LIST.filter(function (entry) { return entry.id === id; })[0] || null;
  }

  /* Proyecto nuevo con los cables del reto quitados. */
  function build(id) {
    const entry = find(id);
    const example = entry && CADE.Examples ? CADE.Examples.find(entry.base) : null;
    if (!entry || !example) return null;

    const project = example.project;
    project.wires = project.wires.filter(function (wire) {
      return entry.drop.indexOf(wire.id) === -1;
    });
    project.meta = Object.assign({}, project.meta, { name: 'Práctica: ' + entry.name });
    return project;
  }

  function list() {
    return LIST.map(function (entry) {
      return {
        id: entry.id, base: entry.base, name: entry.name, goal: entry.goal, hint: entry.hint
      };
    });
  }

  /* Comprueba el proyecto indicado, no el ejemplo original: así vale tanto
     para el botón como para las pruebas sin interfaz. */
  function check(id, project) {
    const entry = find(id);
    if (!entry) return fail('Ese reto no existe.');
    if (!project || !Array.isArray(project.components) || !Array.isArray(project.wires)) {
      return fail('No hay un esquema que comprobar.');
    }
    try {
      return entry.check(id, project);
    } catch (error) {
      return fail('No se pudo ejecutar el circuito: ' + (error && error.message ? error.message : 'error'));
    }
  }

  function readDone() {
    try {
      const raw = JSON.parse(global.localStorage.getItem(STORE) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw.filter(function (id) { return Boolean(find(id)); });
    } catch (error) {
      return [];
    }
  }

  function writeDone(list) {
    try { global.localStorage.setItem(STORE, JSON.stringify(list)); } catch (error) { /* sin memoria */ }
    return list;
  }

  function done() { return readDone(); }

  function mark(id) {
    const current = readDone();
    if (find(id) && current.indexOf(id) === -1) current.push(id);
    return writeDone(current);
  }

  function clearDone() { return writeDone([]); }

  CADE.Practice = {
    list: list,
    find: find,
    build: build,
    check: check,
    done: done,
    mark: mark,
    clearDone: clearDone
  };
})(window);
