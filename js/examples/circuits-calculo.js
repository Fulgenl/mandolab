/* ==========================================================================
   MandoLab · ejemplos de cables, autómata y neumática
   Solo datos, montados con las ayudas de circuits.js. Los recorridos van
   escritos a mano para que ningún cable pise una pieza.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  if (!CADE.Examples || !CADE.Examples.kit) return;

  const kit = CADE.Examples.kit;
  const part = kit.part;
  const wire = kit.wire;

  /* Cable con metros y sección, para que cuente en el cálculo. */
  function line(length, item) {
    item.cable = { length: length, section: 1.5, material: 'cu' };
    return item;
  }

  /* Dos focos de 500 W en una línea de 1,5 mm² demasiado larga. */
  function lineaLarga() {
    return kit.routed(kit.project('Caída de tensión en una línea larga', [
      part('g1', 'fuente-1f', 40, 80, { label: 'G1', props: { icc: 6 } }),
      part('q1', 'magnetotermico-2p', 200, 40, { label: 'Q1' }),
      part('s1', 'interruptor', 300, 120, { label: 'S1' }),
      part('h1', 'lampara', 460, 220, { label: 'H1', props: { power: 500 } }),
      part('h2', 'lampara', 660, 220, { label: 'H2', props: { power: 500 } })
    ], [
      line(2, wire('w1', 'g1', 'L', 'q1', '1', [[120, 120], [160, 120], [160, 20], [220, 20], [220, 40]])),
      line(2, wire('w2', 'g1', 'N', 'q1', '3', [[120, 160], [180, 160], [180, 0], [240, 0], [240, 40]])),
      line(5, wire('w3', 'q1', '2', 's1', '1', [[220, 140], [220, 160], [300, 160]])),
      line(60, wire('w4', 's1', '2', 'h1', '1', [[380, 160], [480, 160], [480, 220]])),
      line(60, wire('w5', 'h1', '1', 'h2', '1', [[480, 220], [480, 200], [680, 200], [680, 220]])),
      line(65, wire('w6', 'q1', '4', 'h1', '2', [[240, 140], [240, 340], [480, 340], [480, 300]])),
      line(60, wire('w7', 'h1', '2', 'h2', '2', [[480, 300], [480, 320], [680, 320], [680, 300]]))
    ]));
  }

  /* El enclavamiento y el retardo están en el programa, no en el cableado. */
  function marchaAutomata() {
    const program = '// SB1 pone en marcha, SB2 para\nQ1 = (I1 OR Q1) AND NOT I2\n' +
      'T1 = TON(Q1, 3s)\nQ2 = T1';
    return kit.routed(kit.project('Marcha y paro con autómata', [
      part('g1', 'fuente-1f', 40, 180, { label: 'G1' }),
      part('sb2', 'pulsador-na', 200, 0, { label: 'SB2' }),
      part('sb1', 'pulsador-na', 200, 80, { label: 'SB1' }),
      part('a1', 'automata', 260, 260, { label: 'PLC1', props: { program: program } }),
      part('k1', 'bobina-contactor', 360, 460, { label: 'KM1', device: 'KM1' }),
      part('h1', 'lampara', 500, 460, { label: 'H1' }),
      part('ka1', 'contacto-aux-na', 640, 100, { label: 'KM1', device: 'KM1' }),
      part('h2', 'lampara', 780, 180, { label: 'H2' })
    ], [
      wire('w1', 'g1', 'L', 'a1', 'L', [[120, 220], [280, 220], [280, 260]]),
      wire('w2', 'g1', 'N', 'a1', 'N', [[120, 260], [180, 260], [180, 240], [320, 240], [320, 260]]),
      wire('w3', 'g1', 'L', 'sb1', '13', [[120, 220], [160, 220], [160, 120], [200, 120]]),
      wire('w4', 'sb1', '13', 'sb2', '13', [[200, 120], [160, 120], [160, 40], [200, 40]]),
      wire('w5', 'sb1', '14', 'a1', 'I1', [[280, 120], [360, 120], [360, 260]]),
      wire('w6', 'sb2', '14', 'a1', 'I2', [[280, 40], [400, 40], [400, 260]]),
      wire('w7', 'g1', 'L', 'a1', 'C', [[120, 220], [140, 220], [140, 420], [360, 420], [360, 380]]),
      wire('w8', 'a1', 'Q1', 'k1', 'A1', [[400, 380], [400, 460]]),
      wire('w9', 'a1', 'Q2', 'h1', '1', [[440, 380], [440, 420], [520, 420], [520, 460]]),
      wire('w10', 'k1', 'A2', 'g1', 'N',
        [[400, 540], [400, 580], [180, 580], [180, 260], [120, 260]]),
      wire('w11', 'h1', '2', 'k1', 'A2', [[520, 540], [520, 580], [400, 580], [400, 540]]),
      wire('w12', 'sb2', '13', 'ka1', '13',
        [[200, 40], [160, 40], [160, -40], [600, -40], [600, 140], [640, 140]]),
      wire('w13', 'ka1', '14', 'h2', '1', [[720, 140], [800, 140], [800, 180]]),
      wire('w14', 'h2', '2', 'h1', '2', [[800, 260], [800, 580], [520, 580], [520, 540]])
    ]));
  }

  /* Vaivén: cada final de carrera manda la bobina del movimiento contrario. */
  function vaivenCilindro() {
    return kit.routed(kit.project('Vaivén de un cilindro', [
      part('g1', 'fuente-1f', 40, 60, { label: 'G1' }),
      part('s1', 'interruptor', 180, 60, { label: 'S1' }),
      part('sq1', 'final-carrera', 320, 60, { label: 'SQ1', device: 'SQ1' }),
      part('yv1', 'electrovalvula', 500, 60, { label: 'YV1', device: 'YV1' }),
      part('sq2', 'final-carrera', 320, 240, { label: 'SQ2', device: 'SQ2' }),
      part('yv2', 'electrovalvula', 500, 240, { label: 'YV2', device: 'YV2' }),
      part('c1', 'compresor', 680, 480, { label: 'C1' }),
      part('u1', 'unidad-aire', 760, 400, { label: 'U1' }),
      part('v1', 'valvula-52-biestable', 840, 260, {
        label: 'V1', device: 'YV1', props: { coil12: 'YV2' }
      }),
      part('r1', 'regulador-caudal', 840, 120, { label: 'R1', props: { open: 60 } }),
      part('r2', 'regulador-caudal', 1000, 120, { label: 'R2', props: { open: 60 } }),
      part('a1', 'cilindro-doble', 880, 0, {
        label: 'A1', props: { stroke: 1000, sensorIn: 'SQ1', sensorOut: 'SQ2' }
      })
    ], [
      wire('w1', 'g1', 'L', 's1', '1', [[120, 100], [180, 100]]),
      wire('w2', 's1', '2', 'sq1', '13', [[260, 100], [320, 100]]),
      wire('w3', 's1', '2', 'sq2', '13', [[260, 100], [280, 100], [280, 280], [320, 280]]),
      wire('w4', 'sq1', '14', 'yv1', 'A1', [[420, 100], [460, 100], [460, 40], [540, 40], [540, 60]]),
      wire('w5', 'sq2', '14', 'yv2', 'A1', [[420, 280], [460, 280], [460, 220], [540, 220], [540, 240]]),
      wire('w6', 'g1', 'N', 'yv2', 'A2',
        [[120, 140], [160, 140], [160, 400], [540, 400], [540, 320]]),
      wire('w7', 'yv1', 'A2', 'yv2', 'A2',
        [[540, 140], [540, 160], [640, 160], [640, 400], [540, 400], [540, 320]]),
      wire('w8', 'c1', '1', 'u1', '1', [[720, 480], [720, 440], [760, 440]]),
      wire('w9', 'u1', '2', 'v1', '1', [[880, 440], [960, 440], [960, 340]]),
      wire('w10', 'v1', '4', 'r1', '2', [[940, 260], [940, 240], [880, 240], [880, 200]]),
      wire('w11', 'v1', '2', 'r2', '2', [[980, 260], [980, 240], [1040, 240], [1040, 200]]),
      wire('w12', 'r1', '1', 'a1', '1', [[880, 120], [880, 100], [900, 100], [900, 80]]),
      wire('w13', 'r2', '1', 'a1', '2', [[1040, 120], [1040, 100], [980, 100], [980, 80]])
    ]));
  }

  CADE.Examples.add([
    {
      id: 'linea-larga',
      name: 'Caída de tensión en una línea larga',
      family: 'Cálculo',
      text: 'Cierra S1 y abre «Cálculo de cables»: los dos focos pasan del 3 %. Sube la sección a 4 mm² y verás cómo baja la caída.',
      build: lineaLarga
    },
    {
      id: 'marcha-automata',
      name: 'Marcha y paro con autómata',
      family: 'Autómatas',
      text: 'SB1 arranca y SB2 para. El enclavamiento y el retardo de 3 s de H1 están en el programa: selecciona PLC1 y pulsa «Programar».',
      build: marchaAutomata
    },
    {
      id: 'vaiven-cilindro',
      name: 'Vaivén de un cilindro',
      family: 'Neumática',
      text: 'Cierra S1 y el cilindro va y viene solo: cada final de carrera da la orden contraria. Cambia la apertura de R1 y R2 para frenarlo.',
      build: vaivenCilindro
    }
  ]);
})(window);
