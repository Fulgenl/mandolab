/* ==========================================================================
   MandoLab · motor de simulación (fase 3)
   Punto de entrada del motor. Los módulos de red, dispositivos, solver y
   simulación se cargan antes que este archivo y cuelgan su API de CADE.engine.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine = CADE.engine || {};

  engine.version = '0.32.0';
  engine.ready = true;
  engine.phase = 32;
})(window);
