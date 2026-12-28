/* ==========================================================================
   MandoLab · colores de conductor (fase 9)
   Traduce la máscara del motor (L1, L2, L3, N, PE) al color del cable.
   No toca el DOM: devuelve un nombre que el dibujo convierte en clase CSS.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine || {};
  const PHASE = engine.PHASE || { L1: 1, L2: 2, L3: 4, N: 8, PE: 16 };
  const PHASES = engine.PHASES || (PHASE.L1 | PHASE.L2 | PHASE.L3);

  const LABELS = {
    l1: 'Fase L1',
    l2: 'Fase L2',
    l3: 'Fase L3',
    n: 'Neutro',
    pe: 'Tierra (PE)',
    aire: 'Aire a presión',
    mixed: 'Fases mezcladas: revisa el cableado'
  };

  function bits(mask) {
    let count = 0;
    while (mask) {
      count += mask & 1;
      mask >>>= 1;
    }
    return count;
  }

  /* Nombre del conductor de un cable. Sin simulación no hay máscara y el
     cable se queda con su color normal. */
  function of(wire, snapshot) {
    if (!wire || !snapshot || typeof snapshot.maskOf !== 'function') return '';

    const reference = wire.from || wire.to;
    if (!reference) return '';

    if (snapshot.air && snapshot.air.tubes[wire.id]) return 'aire';

    const mask = snapshot.maskOf(reference.component, reference.terminal) || 0;
    if (!mask) return '';

    const phases = mask & PHASES;

    if (phases) {
      /* Dos fases, o fase con neutro o tierra, es un cortocircuito o una
         falta: se pinta en rojo para que se vea. */
      if (bits(phases) > 1) return 'mixed';
      if (mask & (PHASE.N | PHASE.PE)) return 'mixed';
      if (phases === PHASE.L1) return 'l1';
      if (phases === PHASE.L2) return 'l2';
      return 'l3';
    }

    if (mask & PHASE.PE) return 'pe';
    if (mask & PHASE.N) return 'n';
    return '';
  }

  function label(name) {
    return LABELS[name] || '';
  }

  /* Nombres que usa la leyenda del diálogo de ajustes. */
  const legend = [
    { name: 'l1', text: 'Fase L1' },
    { name: 'l2', text: 'Fase L2' },
    { name: 'l3', text: 'Fase L3' },
    { name: 'n', text: 'Neutro' },
    { name: 'pe', text: 'Tierra (PE)' },
    { name: 'aire', text: 'Aire a presión' }
  ];

  CADE.WireColors = {
    of: of,
    label: label,
    legend: legend
  };
})(window);
