/* ==========================================================================
   MandoLab · más esquemas de ejemplo (fase 31)
   Segunda tanda de circuitos ya cableados: arranque estrella-triángulo, luz
   de escalera con temporizador, llenado de depósito con flotador, compresor
   con presostato y paro de emergencia con seta. Solo datos: ni DOM ni
   simulación. Las piezas y los cables se montan con las ayudas de
   circuits.js (CADE.Examples.kit), así que las posiciones siguen la rejilla
   de 20 px. La ruta de cada cable se calcula al construir el ejemplo con
   kit.routed: esquiva las piezas y deja los puntos fijos, de modo que el
   esquema se abre limpio y mover una pieza sigue rehaciendo su cable.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  if (!CADE.Examples || !CADE.Examples.kit) return;

  const kit = CADE.Examples.kit;
  const part = kit.part;
  const wire = kit.wire;
  const project = kit.project;

  /* 6. Arranque estrella-triángulo: KM1 da la potencia, KM3 cierra el punto
     de estrella y KM2 lo pasa a triángulo. KT1 temporiza el cambio a los 2 s
     y los contactos NC de cada contactor impiden que cierren a la vez. */
  function estrellaTriangulo() {
    return kit.routed(project('Arranque estrella-triángulo', [
      /* Potencia en columna: fuente, magnetotérmico, KM1 y térmico. */
      part('f1', 'fuente-3f', 40, 40, { label: 'F1' }),
      part('q1', 'magnetotermico', 220, 40, { label: 'Q1' }),
      part('km1', 'contacto-potencia-3p', 220, 200, { label: 'KM1', device: 'KM1' }),
      part('f2', 'rele-termico', 200, 360, { label: 'F2' }),

      /* El motor de seis bornes, con KM2 (triángulo) a su derecha y KM3
         (estrella) debajo, para que los tres finales bajen limpios. */
      part('m1', 'motor-3f-6b', 200, 600, { label: 'M1' }),
      part('km2', 'contacto-potencia-3p', 420, 600, { label: 'KM2', device: 'KM2' }),
      part('km3', 'contacto-potencia-3p', 200, 860, { label: 'KM3', device: 'KM3' }),

      /* Mando en cuatro filas: arranque, paralelos, estrella y triángulo. */
      part('g1', 'fuente-1f', 560, 40, { label: 'G1' }),
      part('sb0', 'pulsador-nc', 700, 40, { label: 'SB0' }),
      part('sb1', 'pulsador-na', 820, 40, { label: 'SB1' }),
      part('k1', 'bobina-contactor', 960, 40, { label: 'KM1', device: 'KM1' }),

      part('ka1', 'contacto-aux-na', 800, 200, { label: 'KM1', device: 'KM1' }),
      part('kt1', 'temporizador', 940, 200, {
        label: 'KT1', device: 'KT1', props: { preset: 2000 }
      }),

      part('ktnc', 'contacto-temp-nc', 700, 340, { label: 'KT1', device: 'KT1' }),
      part('km2nc', 'contacto-aux-nc', 820, 340, { label: 'KM2', device: 'KM2' }),
      part('k3', 'bobina-contactor', 960, 340, { label: 'KM3', device: 'KM3' }),

      part('ktno', 'contacto-temp-na', 700, 480, { label: 'KT1', device: 'KT1' }),
      part('km3nc', 'contacto-aux-nc', 820, 480, { label: 'KM3', device: 'KM3' }),
      part('k2', 'bobina-contactor', 960, 480, { label: 'KM2', device: 'KM2' })
    ], [
      /* Potencia: fuente, magnetotérmico, KM1, térmico y bornes de línea. */
      wire('w1', 'f1', 'L1', 'q1', '1', [[120, 60], [140, 60], [140, 20], [240, 20], [240, 40]]),
      wire('w2', 'f1', 'L2', 'q1', '3', [[120, 100], [160, 100], [160, 0], [260, 0], [260, 40]]),
      wire('w3', 'f1', 'L3', 'q1', '5', [[120, 140], [180, 140], [180, -20], [280, -20], [280, 40]]),
      wire('w4', 'q1', '2', 'km1', '1'),
      wire('w5', 'q1', '4', 'km1', '3'),
      wire('w6', 'q1', '6', 'km1', '5'),
      wire('w7', 'km1', '2', 'f2', '1', [[240, 300], [240, 310], [220, 310], [220, 360]]),
      wire('w8', 'km1', '4', 'f2', '3', [[260, 300], [260, 330], [240, 330], [240, 360]]),
      wire('w9', 'km1', '6', 'f2', '5', [[280, 300], [280, 350], [260, 350], [260, 360]]),
      wire('w10', 'f2', '2', 'm1', 'U1', [[220, 480], [220, 600]]),
      wire('w11', 'f2', '4', 'm1', 'V1', [[240, 480], [240, 520], [260, 520], [260, 600]]),
      wire('w12', 'f2', '6', 'm1', 'W1', [[260, 480], [260, 500], [300, 500], [300, 600]]),

      /* Triángulo: KM2 cruza los finales con los bornes de línea
         (U2-V1, V2-W1 y W2-U1). Los finales salen hacia abajo en tres
         carriles distintos y suben al otro lado del contactor. */
      wire('w13', 'm1', 'U2', 'km2', '2', [[220, 740], [220, 760], [440, 760], [440, 700]]),
      wire('w14', 'km2', '1', 'm1', 'V1', [[440, 600], [440, 580], [260, 580], [260, 600]]),
      wire('w15', 'm1', 'V2', 'km2', '4', [[260, 740], [260, 780], [460, 780], [460, 700]]),
      wire('w16', 'km2', '3', 'm1', 'W1', [[460, 600], [460, 560], [300, 560], [300, 600]]),
      wire('w17', 'm1', 'W2', 'km2', '6', [[300, 740], [300, 800], [480, 800], [480, 700]]),
      wire('w18', 'km2', '5', 'm1', 'U1', [[480, 600], [480, 540], [220, 540], [220, 600]]),

      /* Estrella: KM3 une U2, V2 y W2 en un mismo punto bajo el motor. */
      wire('w19', 'm1', 'U2', 'km3', '1', [[220, 740], [220, 860]]),
      wire('w20', 'm1', 'V2', 'km3', '3', [[260, 740], [260, 820], [240, 820], [240, 860]]),
      wire('w21', 'm1', 'W2', 'km3', '5', [[300, 740], [300, 840], [260, 840], [260, 860]]),
      wire('w22', 'km3', '2', 'km3', '4', [[220, 960], [240, 960]]),
      wire('w23', 'km3', '4', 'km3', '6', [[240, 960], [260, 960]]),

      /* Mando: arranque, paro, bobina de KM1 y enclavamiento. Los retornos al
         neutro bajan por el pasillo de la derecha hasta el bus de x = 660. */
      wire('w24', 'g1', 'L', 'sb0', '21'),
      wire('w25', 'sb0', '22', 'sb1', '13'),
      wire('w26', 'sb1', '14', 'k1', 'A1',
        [[900, 80], [920, 80], [920, 20], [1000, 20], [1000, 40]]),
      wire('w27', 'k1', 'A2', 'g1', 'N', [[1000, 120], [1000, 160], [660, 160], [660, 120], [640, 120]]),
      wire('w28', 'sb1', '13', 'ka1', '13'),
      wire('w29', 'ka1', '14', 'sb1', '14'),

      /* Temporizador KT1 en paralelo con la bobina de KM1. */
      wire('w30', 'sb1', '14', 'kt1', 'A1'),
      wire('w31', 'kt1', 'A2', 'g1', 'N',
        [[980, 280], [980, 300], [1060, 300], [1060, 160], [660, 160], [660, 120], [640, 120]]),

      /* Estrella: KT1 NC (cerrado hasta vencer) y el NC de KM2. */
      wire('w32', 'kt1', 'A1', 'ktnc', '55',
        [[980, 200], [920, 200], [920, 320], [680, 320], [680, 380], [700, 380]]),
      wire('w33', 'ktnc', '56', 'km2nc', '21'),
      wire('w34', 'km2nc', '22', 'k3', 'A1',
        [[900, 380], [940, 380], [940, 320], [1000, 320], [1000, 340]]),
      wire('w35', 'k3', 'A2', 'g1', 'N',
        [[1000, 420], [1000, 450], [660, 450], [660, 120], [640, 120]]),

      /* Triángulo: KT1 NA (cierra al vencer) y el NC de KM3. */
      wire('w36', 'kt1', 'A1', 'ktno', '67',
        [[980, 200], [920, 200], [920, 320], [680, 320], [680, 520], [700, 520]]),
      wire('w37', 'ktno', '68', 'km3nc', '21'),
      wire('w38', 'km3nc', '22', 'k2', 'A1',
        [[900, 520], [940, 520], [940, 470], [1000, 470], [1000, 480]]),
      wire('w39', 'k2', 'A2', 'g1', 'N',
        [[1000, 560], [1000, 600], [660, 600], [660, 120], [640, 120]])
    ]));
  }

  /* 7. Luz de escalera: el pulsador arranca el temporizador a la
     desconexión y la lámpara se alimenta por el contacto temporizado NA.
     Al soltar, el contacto sigue cerrado hasta que vence el retardo. */
  function luzEscalera() {
    return kit.routed(project('Luz de escalera', [
      part('g1', 'fuente-1f', 60, 60, { label: 'G1' }),
      part('sb1', 'pulsador-na', 220, 60, { label: 'SB1' }),
      part('kt1', 'temporizador', 400, 60, {
        label: 'KT1', device: 'KT1', props: { mode: 'desconexion', preset: 2000 }
      }),
      part('h1', 'lampara', 600, 60, { label: 'H1' }),
      part('ktno', 'contacto-temp-na', 220, 220, { label: 'KT1', device: 'KT1' })
    ], [
      wire('w1', 'g1', 'L', 'sb1', '13'),
      wire('w2', 'sb1', '14', 'kt1', 'A1',
        [[300, 100], [360, 100], [360, 40], [440, 40], [440, 60]]),
      wire('w3', 'kt1', 'A2', 'g1', 'N',
        [[440, 140], [440, 180], [160, 180], [160, 140], [140, 140]]),
      wire('w4', 'g1', 'L', 'ktno', '67', [[140, 100], [180, 100], [180, 260], [220, 260]]),
      wire('w5', 'ktno', '68', 'h1', '1', [[300, 260], [560, 260], [560, 40], [620, 40], [620, 60]]),
      wire('w6', 'h1', '2', 'g1', 'N',
        [[620, 140], [620, 200], [160, 200], [160, 140], [140, 140]])
    ]));
  }

  /* 8. Llenado de depósito: SB1 arranca la electroválvula y el contacto
     auxiliar la mantiene. El flotador NC abre al alcanzar el nivel y corta
     la maniobra; al bajar el agua no vuelve sola, hay que dar a SB1. */
  function llenadoDeposito() {
    return kit.routed(project('Llenado de depósito', [
      part('g1', 'fuente-1f', 60, 60, { label: 'G1' }),
      part('sb0', 'pulsador-nc', 220, 60, { label: 'SB0' }),
      part('sb1', 'pulsador-na', 340, 60, { label: 'SB1' }),
      part('sl1', 'flotador', 460, 60, { label: 'SL1' }),
      part('k1', 'bobina-contactor', 600, 60, { label: 'KM1', device: 'KM1' }),
      part('ka1', 'contacto-aux-na', 320, 220, { label: 'KM1', device: 'KM1' }),
      part('km1', 'contacto-potencia-2p', 440, 300, { label: 'KM1', device: 'KM1' }),
      part('yv1', 'electrovalvula', 420, 460, { label: 'YV1' })
    ], [
      wire('w1', 'g1', 'L', 'sb0', '21'),
      wire('w2', 'sb0', '22', 'sb1', '13'),
      wire('w3', 'sb1', '14', 'sl1', '21'),
      wire('w4', 'sl1', '22', 'k1', 'A1', [[540, 100], [580, 100], [580, 40], [640, 40], [640, 60]]),
      wire('w5', 'k1', 'A2', 'g1', 'N',
        [[640, 140], [640, 180], [160, 180], [160, 140], [140, 140]]),
      wire('w6', 'sb1', '13', 'ka1', '13'),
      wire('w7', 'ka1', '14', 'sb1', '14'),

      /* Fase y neutro bajan por carriles distintos para no confundirse: el
         segundo rodea la electroválvula por la derecha. */
      wire('w8', 'g1', 'L', 'km1', '1',
        [[140, 100], [200, 100], [200, 200], [460, 200], [460, 300]]),
      wire('w9', 'g1', 'N', 'km1', '3',
        [[140, 140], [160, 140], [160, 180], [480, 180], [480, 300]]),
      wire('w10', 'km1', '2', 'yv1', 'A1', [[460, 400], [460, 460]]),
      wire('w11', 'km1', '4', 'yv1', 'A2',
        [[480, 400], [520, 400], [520, 580], [460, 580], [460, 540]])
    ]));
  }

  /* 9. Compresor: el interruptor Q1 arma el circuito y el presostato NC
     mantiene la bobina mientras la presión no llega a la consigna. Al
     accionarlo, el motor para; al soltarlo, vuelve a arrancar. */
  function compresor() {
    return kit.routed(project('Compresor con presostato', [
      part('g1', 'fuente-1f', 60, 60, { label: 'G1' }),
      part('q1', 'interruptor', 220, 60, { label: 'Q1' }),
      part('sp1', 'presostato', 340, 60, { label: 'SP1' }),
      part('k1', 'bobina-contactor', 500, 60, { label: 'KM1', device: 'KM1' }),
      part('km1', 'contacto-potencia-2p', 440, 300, { label: 'KM1', device: 'KM1' }),
      part('m1', 'motor-1f', 420, 460, { label: 'M1' })
    ], [
      wire('w1', 'g1', 'L', 'q1', '1'),
      wire('w2', 'q1', '2', 'sp1', '21'),
      wire('w3', 'sp1', '22', 'k1', 'A1', [[420, 100], [460, 100], [460, 40], [540, 40], [540, 60]]),
      wire('w4', 'k1', 'A2', 'g1', 'N',
        [[540, 140], [540, 180], [160, 180], [160, 140], [140, 140]]),

      wire('w5', 'g1', 'L', 'km1', '1',
        [[140, 100], [200, 100], [200, 200], [460, 200], [460, 300]]),
      wire('w6', 'g1', 'N', 'km1', '3',
        [[140, 140], [160, 140], [160, 180], [480, 180], [480, 300]]),
      wire('w7', 'km1', '2', 'm1', 'U1', [[460, 400], [460, 460]]),
      wire('w8', 'km1', '4', 'm1', 'U2',
        [[480, 400], [520, 400], [520, 580], [460, 580], [460, 560]])
    ]));
  }

  /* 10. Paro de emergencia: la seta NC va antes del interruptor Q1. Al
     accionarla queda enclavada y corta la bobina; al rearmarla desde el
     panel, si Q1 sigue cerrado, la marcha vuelve. */
  function paroEmergencia() {
    return kit.routed(project('Paro de emergencia', [
      part('g1', 'fuente-1f', 60, 60, { label: 'G1' }),
      part('s0', 'seta-emergencia', 220, 60, { label: 'S0' }),
      part('q1', 'interruptor', 340, 60, { label: 'Q1' }),
      part('k1', 'bobina-contactor', 500, 60, { label: 'KM1', device: 'KM1' }),
      part('km1', 'contacto-potencia-2p', 440, 300, { label: 'KM1', device: 'KM1' }),
      part('m1', 'motor-1f', 420, 460, { label: 'M1' })
    ], [
      wire('w1', 'g1', 'L', 's0', '21'),
      wire('w2', 's0', '22', 'q1', '1'),
      wire('w3', 'q1', '2', 'k1', 'A1', [[420, 100], [460, 100], [460, 40], [540, 40], [540, 60]]),
      wire('w4', 'k1', 'A2', 'g1', 'N',
        [[540, 140], [540, 180], [160, 180], [160, 140], [140, 140]]),

      wire('w5', 'g1', 'L', 'km1', '1',
        [[140, 100], [200, 100], [200, 200], [460, 200], [460, 300]]),
      wire('w6', 'g1', 'N', 'km1', '3',
        [[140, 140], [160, 140], [160, 180], [480, 180], [480, 300]]),
      wire('w7', 'km1', '2', 'm1', 'U1', [[460, 400], [460, 460]]),
      wire('w8', 'km1', '4', 'm1', 'U2',
        [[480, 400], [520, 400], [520, 580], [460, 580], [460, 560]])
    ]));
  }

  CADE.Examples.add([
    {
      id: 'estrella-triangulo',
      name: 'Arranque estrella-triángulo',
      family: 'Potencia',
      text: 'El motor de seis bornes arranca en estrella y, a los 2 s, KT1 lo pasa a triángulo. Pulsa F5 y acciona SB1: la conexión se ve en la lista de cargas.',
      build: estrellaTriangulo
    },
    {
      id: 'luz-escalera',
      name: 'Luz de escalera con temporizador',
      family: 'Mando',
      text: 'SB1 enciende la lámpara y el temporizador a la desconexión la mantiene 2 s. Suéltalo y verás cómo se apaga sola al vencer el retardo.',
      build: luzEscalera
    },
    {
      id: 'llenado-deposito',
      name: 'Llenado de depósito con flotador',
      family: 'Proceso',
      text: 'SB1 abre la electroválvula y el contacto auxiliar la mantiene. Al accionar el flotador, el nivel alcanzado corta el llenado.',
      build: llenadoDeposito
    },
    {
      id: 'compresor-presostato',
      name: 'Compresor con presostato',
      family: 'Proceso',
      text: 'Cierra Q1 y el motor arranca; cuando el presostato alcanza la consigna, abre y lo para. Al soltarlo vuelve a arrancar solo.',
      build: compresor
    },
    {
      id: 'paro-emergencia',
      name: 'Paro de emergencia con seta',
      family: 'Protección',
      text: 'La seta NC corta la maniobra al accionarla y queda enclavada. Rearmarla desde el panel devuelve la marcha, con Q1 cerrado.',
      build: paroEmergencia
    }
  ]);
})(window);
