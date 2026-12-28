/* ==========================================================================
   MandoLab · datos opcionales del proyecto
   Longitud y sección de los cables y programa del autómata: lo que project.js
   necesita para validarlos al abrir un archivo.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const PROGRAM_MAX = 4000;
  const RANGE = { length: [0.1, 5000], section: [0.5, 400] };

  /* Textos cortos salvo el programa, que lleva varias líneas. */
  function text(key, value) {
    return key === 'program'
      ? value.replace(/\r\n?/g, '\n').slice(0, PROGRAM_MAX)
      : value.slice(0, 80);
  }

  function inside(value, range) {
    const number = Number(value);
    return Number.isFinite(number) && number >= range[0] && number <= range[1]
      ? Math.round(number * 100) / 100 : 0;
  }

  /* Se conservan los datos a medias: la longitud puede llegar antes que la
     sección. Sin ninguno de los dos no hay nada que guardar. */
  function cable(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const length = inside(raw.length, RANGE.length);
    const section = inside(raw.section, RANGE.section);
    if (!length && !section) return null;
    const out = { material: raw.material === 'al' ? 'al' : 'cu' };
    if (length) out.length = length;
    if (section) out.section = section;
    return out;
  }

  function measure(points) {
    return points.slice(1).reduce(function (sum, point, i) {
      return sum + Math.hypot(point[0] - points[i][0], point[1] - points[i][1]);
    }, 0);
  }

  /* Al partir un cable con un borne, cada trozo se lleva su parte de metros. */
  function splitCable(wire, first, second) {
    const data = cable(wire.cable);
    if (!data) return;
    const a = measure(first.points);
    const b = measure(second.points);
    const share = a + b > 0 ? a / (a + b) : 0.5;
    first.cable = cable(Object.assign({}, data, { length: (data.length || 0) * share })) || undefined;
    second.cable = cable(Object.assign({}, data, { length: (data.length || 0) * (1 - share) })) || undefined;
  }

  CADE.ProjectExtra = { text: text, cable: cable, splitCable: splitCable, RANGE: RANGE };
})(window);
