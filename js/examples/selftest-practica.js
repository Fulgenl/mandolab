/* ==========================================================================
   MandoLab · pruebas de los retos de práctica
   Cada reto debe fallar mientras le falte su cable y aprobarse al devolvérselo.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };

  function assert(condition, message) {
    if (!condition) throw new Error(message);
  }

  function restored(id) {
    const practice = CADE.Practice;
    const entry = practice.find(id);
    const original = CADE.Examples.find(entry.base).project;
    const project = practice.build(id);
    const have = new Set(project.wires.map(function (wire) { return wire.id; }));
    original.wires.forEach(function (wire) {
      if (!have.has(wire.id)) project.wires.push(JSON.parse(JSON.stringify(wire)));
    });
    return project;
  }

  tests.checks.push({
    name: 'Retos de práctica: cada uno falla sin su cable y aprueba al completarlo',
    run: function () {
      const practice = CADE.Practice;
      assert(practice && typeof practice.build === 'function', 'Falta CADE.Practice');
      const list = practice.list();
      assert(list.length === 3, 'Se esperaban tres retos');

      list.forEach(function (entry) {
        const incomplete = practice.build(entry.id);
        assert(incomplete && incomplete.wires.length > 0, entry.id + ': no construye el reto');
        const before = practice.check(entry.id, incomplete);
        assert(before.ok === false && before.why, entry.id + ': debería suspender sin el cable');

        const after = practice.check(entry.id, restored(entry.id));
        assert(after.ok === true && after.message, entry.id + ': debería aprobar con el cable: ' + after.why);
      });

      const previous = practice.done().slice();
      try {
        practice.clearDone();
        assert(practice.done().length === 0, 'No borra el progreso');
        practice.mark('horno');
        practice.mark('horno');
        practice.mark('inventado');
        assert(practice.done().length === 1 && practice.done()[0] === 'horno', 'No guarda solo los retos válidos');
        practice.clearDone();
        assert(practice.done().length === 0, 'No limpia el progreso guardado');
      } finally {
        practice.clearDone();
        previous.forEach(function (id) { practice.mark(id); });
      }

      return 'Enclavamiento, arranque directo y horno se corrigen ejecutando el circuito';
    }
  });
})(window);
