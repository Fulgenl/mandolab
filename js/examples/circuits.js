/* ==========================================================================
   MandoLab · esquemas de ejemplo (fase 20, ampliados en la 31)
   Circuitos ya cableados que se abren como copia para mirar, probar y
   modificar. Este archivo guarda las ayudas de montaje y la primera tanda;
   la segunda vive en circuits-mas.js y se registra con CADE.Examples.add;
   la búsqueda y las familias de la galería, en filtro.js (fase 62).
   Solo datos: ni DOM ni simulación. Las posiciones están en la rejilla de
   20 px y los cables guardan un par de puntos provisionales; el editor
   reconstruye la ruta limpia al cargar el proyecto.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  const GRID = 20;
  const FORMAT = 'mandolab';
  const VERSION = 1;

  /* Propiedades de partida: las mismas que al colocar la pieza desde la
     paleta (valores de placa de las cargas y tensión de red de las fuentes). */
  function propsOf(type, extra) {
    const values = CADE.engine && CADE.engine.values;
    const base = values ? Object.assign({}, values.defaults(type), values.sourceDefaults(type)) : {};
    return Object.assign(base, extra || {});
  }

  function part(id, type, x, y, options) {
    const opts = options || {};

    return {
      id: id,
      type: type,
      x: x,
      y: y,
      rotation: 0,
      label: opts.label || '',
      device: opts.device || '',
      props: propsOf(type, opts.props)
    };
  }

  /* Dos puntos distintos de los bornes: al cargar, syncWires ve que la ruta
     no coincide y la reconstruye esquivando las piezas. Un ejemplo puede
     traer sus propios puntos (por ejemplo, para un tramo recto a mano). */
  function wire(id, from, fromTerminal, to, toTerminal, points) {
    return {
      id: id,
      points: points || [[0, 0], [GRID, 0]],
      from: { component: from, terminal: fromTerminal },
      to: { component: to, terminal: toTerminal },
      auto: !points
    };
  }

  function findComponent(project, id) {
    return project.components.filter(function (component) {
      return component.id === id;
    })[0] || null;
  }

  /* Ruta inicial limpia para los ejemplos que la piden. Se calcula con la
     geometría del editor y solo las piezas como obstáculos: sin las guías
     suaves de otros cables, el esquema no se abre con rodeos largos por
     esquivar conductores que van a la misma red. Los puntos quedan fijos,
     así que mover una pieza sigue rehaciendo su cable como siempre. */
  function routed(project) {
    const Render = CADE.EditorRender;
    if (!Render || !CADE.Symbols || !Render.route) return project;

    project.wires.forEach(function (item) {
      const auto = item.auto;
      delete item.auto;
      if (!auto) return;

      const from = findComponent(project, item.from.component);
      const to = findComponent(project, item.to.component);
      if (!from || !to) return;

      const start = Render.terminalPoint(from, item.from.terminal);
      const end = Render.terminalPoint(to, item.to.terminal);
      if (!start || !end) return;

      const obstacles = project.components.filter(function (component) {
        return component !== from && component !== to;
      }).map(function (component) {
        const box = Render.bounds(component);
        return { x: box.x, y: box.y, w: box.w, h: box.h + 18 };
      });

      const path = Render.route(start, end, obstacles);
      item.points = [[start.x, start.y]].concat(path.map(function (point) {
        return [point.x, point.y];
      }));
    });

    return project;
  }

  function project(name, components, wires) {
    const now = new Date().toISOString();

    return {
      format: FORMAT,
      version: VERSION,
      meta: { name: name, created: now, modified: now },
      view: { x: 60, y: 40, zoom: 1 },
      components: components,
      wires: wires
    };
  }

  /* 1. Marcha y paro: el contacto auxiliar de KM1 mantiene la bobina cuando
     se suelta el pulsador de marcha. Una lámpara indica que hay tensión. */
  function marchaParo() {
    return routed(project('Marcha y paro', [
      part('g1', 'fuente-1f', 40, 60, { label: 'G1' }),
      part('sb0', 'pulsador-nc', 240, 20, { label: 'SB0' }),
      part('sb1', 'pulsador-na', 400, 20, { label: 'SB1' }),
      part('k1', 'bobina-contactor', 620, 20, { label: 'KM1', device: 'KM1' }),
      part('ka1', 'contacto-aux-na', 400, 160, { label: 'KM1', device: 'KM1' }),
      part('ka2', 'contacto-aux-na', 240, 300, { label: 'KM1', device: 'KM1' }),
      part('h1', 'lampara', 460, 300, { label: 'H1' })
    ], [
      wire('w1', 'g1', 'L', 'sb0', '21', [[120, 100], [180, 100], [180, 60], [240, 60]]),
      wire('w2', 'sb0', '22', 'sb1', '13'),
      wire('w3', 'sb1', '14', 'k1', 'A1', [[480, 60], [580, 60], [580, 0], [660, 0], [660, 20]]),
      wire('w4', 'k1', 'A2', 'g1', 'N'),
      wire('w5', 'sb1', '13', 'ka1', '13'),
      wire('w6', 'ka1', '14', 'sb1', '14'),
      wire('w7', 'g1', 'L', 'ka2', '13', [[120, 100], [180, 100], [180, 340], [240, 340]]),
      wire('w8', 'ka2', '14', 'h1', '1',
        [[320, 340], [400, 340], [400, 280], [480, 280], [480, 300]]),
      wire('w9', 'h1', '2', 'g1', 'N')
    ]));
  }

  /* 2. Arranque directo: potencia en columna (fuente, magnetotérmico,
     contactor, térmico y motor) y mando a la derecha con enclavamiento. */
  function arranqueDirecto() {
    return routed(project('Arranque directo', [
      part('f1', 'fuente-3f', 40, 120, { label: 'F1' }),
      part('q1', 'magnetotermico', 200, 120, { label: 'Q1' }),
      part('km1', 'contacto-potencia-3p', 200, 240, { label: 'KM1', device: 'KM1' }),
      part('f2', 'rele-termico', 180, 400, { label: 'F2' }),
      part('m1', 'motor-3f', 200, 600, { label: 'M1' }),

      part('g1', 'fuente-1f', 340, 40, { label: 'G1' }),
      part('sb0', 'pulsador-nc', 460, 40, { label: 'SB0' }),
      part('sb1', 'pulsador-na', 620, 40, { label: 'SB1' }),
      part('k1', 'bobina-contactor', 780, 80, { label: 'KM1', device: 'KM1' }),
      part('ka1', 'contacto-aux-na', 620, 200, { label: 'KM1', device: 'KM1' })
    ], [
      /* Las tres fases suben a un carril por encima del magnetotérmico y
         bajan a su borne, así que ningún cable cruza el símbolo. */
      wire('w1', 'f1', 'L1', 'q1', '1', [[120, 140], [160, 140], [160, 60], [220, 60], [220, 120]]),
      wire('w2', 'f1', 'L2', 'q1', '3', [[120, 180], [180, 180], [180, 80], [240, 80], [240, 120]]),
      wire('w3', 'f1', 'L3', 'q1', '5', [[120, 220], [140, 220], [140, 100], [260, 100], [260, 120]]),
      wire('w4', 'q1', '2', 'km1', '1'),
      wire('w5', 'q1', '4', 'km1', '3'),
      wire('w6', 'q1', '6', 'km1', '5'),

      /* Del contactor al térmico los bornes están desfasados 20 px: cada
         fase baja en escalera para no rozar la de al lado. */
      wire('w7', 'km1', '2', 'f2', '1', [[220, 340], [220, 350], [200, 350], [200, 400]]),
      wire('w8', 'km1', '4', 'f2', '3', [[240, 340], [240, 360], [220, 360], [220, 400]]),
      wire('w9', 'km1', '6', 'f2', '5', [[260, 340], [260, 380], [240, 380], [240, 400]]),
      wire('w10', 'f2', '2', 'm1', 'U1', [[200, 520], [200, 560], [220, 560], [220, 600]]),
      wire('w11', 'f2', '4', 'm1', 'V1', [[220, 520], [220, 540], [240, 540], [240, 600]]),
      wire('w12', 'f2', '6', 'm1', 'W1', [[240, 520], [240, 530], [260, 530], [260, 600]]),

      wire('w13', 'g1', 'L', 'sb0', '21'),
      wire('w14', 'sb0', '22', 'sb1', '13'),
      wire('w15', 'sb1', '14', 'k1', 'A1'),
      wire('w16', 'k1', 'A2', 'g1', 'N', [[820, 160], [820, 180], [440, 180], [440, 120], [420, 120]]),
      wire('w17', 'sb1', '13', 'ka1', '13', [[620, 80], [600, 80], [600, 240], [620, 240]]),
      wire('w18', 'ka1', '14', 'sb1', '14', [[700, 240], [720, 240], [720, 80], [700, 80]])
    ]));
  }

  /* 3. Marcha y marcha atrás: cada bobina lleva el contacto NC de la otra en
     serie (enclavamiento) y su propio contacto NA en paralelo con el pulsador.
     KM2 es un contactor inversor. El mando va en dos filas y la potencia
     debajo, con las tres fases subiendo por tres carriles distintos. */
  function inversion() {
    return routed(project('Marcha y marcha atrás', [
      /* Mando, primera fila: paro, marcha, enclavamiento de KM2 y bobina. */
      part('g1', 'fuente-1f', 40, 40, { label: 'G1' }),
      part('sb0', 'pulsador-nc', 200, 40, { label: 'SB0' }),
      part('sb1', 'pulsador-na', 360, 40, { label: 'SB1' }),
      part('ka1', 'contacto-aux-nc', 520, 40, { label: 'KM2', device: 'KM2' }),
      part('k1', 'bobina-contactor', 680, 80, { label: 'KM1', device: 'KM1' }),
      part('ka3', 'contacto-aux-na', 360, 200, { label: 'KM1', device: 'KM1' }),

      /* Mando, segunda fila: marcha atrás, enclavamiento de KM1 y bobina. */
      part('sb2', 'pulsador-na', 360, 300, { label: 'SB2' }),
      part('ka2', 'contacto-aux-nc', 520, 300, { label: 'KM1', device: 'KM1' }),
      part('k2', 'bobina-contactor', 680, 340, { label: 'KM2', device: 'KM2' }),
      part('ka4', 'contacto-aux-na', 360, 400, { label: 'KM2', device: 'KM2' }),

      /* Potencia: fuente, los dos contactores en paralelo y el motor. */
      part('f1', 'fuente-3f', 40, 620, { label: 'F1' }),
      part('km1', 'contacto-potencia-3p', 220, 640, { label: 'KM1', device: 'KM1' }),
      part('km2', 'contactor-inversor-3p', 400, 640, { label: 'KM2', device: 'KM2' }),
      part('m1', 'motor-3f', 300, 860, { label: 'M1' })
    ], [
      wire('w1', 'g1', 'L', 'sb0', '21'),
      wire('w2', 'sb0', '22', 'sb1', '13'),
      wire('w3', 'sb0', '22', 'sb2', '13', [[280, 80], [300, 80], [300, 340], [360, 340]]),
      wire('w4', 'sb1', '14', 'ka1', '21'),
      wire('w5', 'ka1', '22', 'k1', 'A1'),
      wire('w6', 'k1', 'A2', 'g1', 'N',
        [[720, 160], [720, 180], [160, 180], [160, 120], [120, 120]]),
      wire('w7', 'sb2', '14', 'ka2', '21'),
      wire('w8', 'ka2', '22', 'k2', 'A1'),
      wire('w9', 'k2', 'A2', 'k1', 'A2', [[720, 420], [780, 420], [780, 180], [720, 180], [720, 160]]),

      /* Contactos en paralelo con cada pulsador de marcha. */
      wire('w10', 'sb1', '13', 'ka3', '13', [[360, 80], [340, 80], [340, 240], [360, 240]]),
      wire('w11', 'ka3', '14', 'sb1', '14', [[440, 240], [460, 240], [460, 80], [440, 80]]),
      wire('w12', 'sb2', '13', 'ka4', '13', [[360, 340], [340, 340], [340, 440], [360, 440]]),
      wire('w13', 'ka4', '14', 'sb2', '14', [[440, 440], [460, 440], [460, 340], [440, 340]]),

      /* Potencia: las tres fases suben a un carril por encima de los
         contactores, para que KM1 y KM2 reciban la misma red sin pisarse. */
      wire('w14', 'f1', 'L1', 'km1', '1',
        [[120, 640], [160, 640], [160, 560], [240, 560], [240, 640]]),
      wire('w15', 'f1', 'L2', 'km1', '3',
        [[120, 680], [200, 680], [200, 540], [260, 540], [260, 640]]),
      wire('w16', 'f1', 'L3', 'km1', '5',
        [[120, 720], [180, 720], [180, 520], [280, 520], [280, 640]]),
      wire('w17', 'f1', 'L1', 'km2', '1',
        [[120, 640], [160, 640], [160, 560], [420, 560], [420, 640]]),
      wire('w18', 'f1', 'L2', 'km2', '3',
        [[120, 680], [200, 680], [200, 540], [440, 540], [440, 640]]),
      wire('w19', 'f1', 'L3', 'km2', '5',
        [[120, 720], [180, 720], [180, 520], [460, 520], [460, 640]]),

      /* Los dos contactores alimentan los mismos tres bornes del motor: KM2
         cruza dos fases dentro del símbolo, por eso gira al revés. */
      wire('w20', 'km1', '2', 'm1', 'U1', [[240, 740], [240, 800], [320, 800], [320, 860]]),
      wire('w21', 'km1', '4', 'm1', 'V1', [[260, 740], [260, 780], [340, 780], [340, 860]]),
      wire('w22', 'km1', '6', 'm1', 'W1', [[280, 740], [280, 760], [360, 760], [360, 860]]),
      wire('w23', 'km2', '2', 'm1', 'U1', [[420, 740], [420, 820], [320, 820], [320, 860]]),
      wire('w24', 'km2', '4', 'm1', 'V1', [[440, 740], [440, 840], [340, 840], [340, 860]]),
      wire('w25', 'km2', '6', 'm1', 'W1', [[460, 740], [460, 800], [360, 800], [360, 860]])
    ]));
  }

  /* 4. Horno con termostato: el contacto NC mantiene la bobina mientras no se
     alcanza la consigna; al accionar el sensor, se corta la resistencia.
     El mando va arriba y la potencia debajo, con fase y neutro por carriles
     separados. */
  function horno() {
    return routed(project('Horno con termostato', [
      part('g1', 'fuente-1f', 60, 60, { label: 'G1' }),
      part('st1', 'termostato', 260, 40, { label: 'ST1' }),
      part('k1', 'bobina-contactor', 460, 80, { label: 'KM1', device: 'KM1' }),
      part('km1', 'contacto-potencia-2p', 260, 260, { label: 'KM1', device: 'KM1' }),
      part('r1', 'resistencia', 460, 400, { label: 'R1' })
    ], [
      wire('w1', 'g1', 'L', 'st1', '21', [[140, 100], [240, 100], [240, 80], [260, 80]]),
      wire('w2', 'st1', '22', 'k1', 'A1'),
      wire('w3', 'k1', 'A2', 'g1', 'N',
        [[500, 160], [160, 160], [160, 140], [140, 140]]),
      wire('w4', 'g1', 'L', 'km1', '1', [[140, 100], [200, 100], [200, 180], [280, 180], [280, 260]]),
      wire('w5', 'g1', 'N', 'km1', '3', [[140, 140], [180, 140], [180, 200], [300, 200], [300, 260]]),
      wire('w6', 'km1', '2', 'r1', '1', [[280, 360], [280, 380], [480, 380], [480, 400]]),
      wire('w7', 'km1', '4', 'r1', '2', [[300, 360], [300, 500], [480, 500], [480, 480]])
    ]));
  }

  /* 5. Cuadro monofásico: diferencial, magnetotérmico, interruptor y lámpara.
     Es el esquema mínimo de una vivienda, con los dos polos protegidos y los
     aparatos en cascada, como en un cuadro de verdad. */
  function cuadroMonofasico() {
    return routed(project('Cuadro monofásico', [
      part('g1', 'fuente-1f', 60, 60, { label: 'G1' }),
      part('qd1', 'diferencial-2p', 160, 220, { label: 'QD1' }),
      part('q1', 'magnetotermico-2p', 240, 440, { label: 'Q1' }),
      part('q2', 'interruptor', 280, 640, { label: 'Q2' }),
      part('h1', 'lampara', 340, 780, { label: 'H1' })
    ], [
      wire('w1', 'g1', 'L', 'qd1', '1', [[140, 100], [180, 100], [180, 220]]),
      wire('w2', 'g1', 'N', 'qd1', '3', [[140, 140], [200, 140], [200, 220]]),
      wire('w3', 'qd1', '2', 'q1', '1', [[180, 340], [180, 440], [260, 440]]),
      wire('w4', 'qd1', '4', 'q1', '3', [[200, 340], [200, 420], [280, 420], [280, 440]]),
      wire('w5', 'q1', '2', 'q2', '1', [[260, 540], [260, 680], [280, 680]]),
      wire('w6', 'q2', '2', 'h1', '1'),
      wire('w7', 'h1', '2', 'q1', '4',
        [[360, 860], [400, 860], [400, 560], [280, 560], [280, 540]])
    ]));
  }

  const LIST = [
    {
      id: 'marcha-paro',
      name: 'Marcha y paro con enclavamiento',
      family: 'Mando',
      text: 'Un pulsador arranca el contactor y otro lo para. El contacto auxiliar mantiene la bobina al soltar SB1, y H1 avisa de que hay tensión.',
      build: marchaParo
    },
    {
      id: 'arranque-directo',
      name: 'Arranque directo de un motor',
      family: 'Potencia',
      text: 'Fuente trifásica, magnetotérmico, contactor, relé térmico y motor, con su circuito de mando. Pulsa F5 y acciona SB1: el motor arranca y se mantiene.',
      build: arranqueDirecto
    },
    {
      id: 'inversion',
      name: 'Marcha y marcha atrás',
      family: 'Potencia',
      text: 'Dos contactores enclavados entre sí: KM1 gira a un lado y KM2, con el contactor inversor, al otro. Prueba SB1, para con SB0 y prueba SB2.',
      build: inversion
    },
    {
      id: 'horno',
      name: 'Horno con termostato',
      family: 'Proceso',
      text: 'El termostato NC mantiene la resistencia encendida hasta que se alcanza la consigna. Acciona ST1 y verás cómo se corta la carga.',
      build: horno
    },
    {
      id: 'cuadro-monofasico',
      name: 'Cuadro monofásico con diferencial',
      family: 'Protección',
      text: 'Diferencial, magnetotérmico, interruptor y lámpara: el cuadro mínimo de una vivienda. Cierra Q2 en el panel o en el lienzo y se enciende H1.',
      build: cuadroMonofasico
    }
  ];

  /* Cada consulta devuelve un proyecto nuevo: modificar el ejemplo cargado no
     ensucia la definición y volver a abrirlo parte siempre del original. */
  function all() {
    return LIST.map(function (entry) {
      const built = entry.build();

      return {
        id: entry.id,
        name: entry.name,
        family: entry.family,
        text: entry.text,
        components: built.components.length,
        wires: built.wires.length,
        project: built
      };
    });
  }

  function find(id) {
    const entry = LIST.filter(function (item) { return item.id === id; })[0];
    if (!entry) return null;

    return {
      id: entry.id,
      name: entry.name,
      family: entry.family,
      text: entry.text,
      project: entry.build()
    };
  }

  CADE.Examples = {
    list: all,
    find: find,
    count: function () { return LIST.length; },
    /* La segunda tanda (fase 31) se registra desde circuits-mas.js. */
    add: function (entries) {
      (entries || []).forEach(function (entry) { LIST.push(entry); });
      return LIST.length;
    },
    kit: { propsOf: propsOf, part: part, wire: wire, project: project, routed: routed }
  };
})(window);
