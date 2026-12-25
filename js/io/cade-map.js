/* ==========================================================================
   MandoLab · equivalencias de CADe SIMU (fases 23 a 32)
   Traduce las clases numéricas del archivo .cad a los tipos del catálogo de
   MandoLab. Cada clase declara sus bornes en orden y a qué terminal de nuestro
   símbolo va cada uno. La lista es corta y explícita a propósito: si una clase
   no está aquí, el importador la omite y lo dice, en vez de inventarse un
   aparato.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  /* Los seis bornes de los aparatos de potencia: tres arriba (1-3-5) y tres
     abajo (2-4-6), en el mismo orden que dibuja CADe SIMU. */
  const SIX = [
    ['1', '1'], ['3', '3'], ['5', '5'],
    ['2', '2'], ['4', '4'], ['6', '6']
  ];

  /* Coordenadas de los bornes dentro del símbolo de CADe SIMU, en su rejilla
     de 3 unidades. Se usan para casar el borne con el extremo del cable; en
     los aparatos de dos bornes se prefiere el número de red que guarda el
     propio archivo, así que su coordenada es solo un respaldo. */
  const OFFSETS = {
    1000: [[0, 0], [6, 0], [12, 0], [18, 0]],
    1002: [[0, 0], [12, 0], [18, 0]],
    1050: [[0, 0], [18, 0]],
    2000: [[0, 0], [6, 0], [0, 12], [6, 12]],
    2001: [[0, 0], [6, 0], [12, 0], [0, 12], [6, 12], [12, 12]],
    3003: [[0, 0], [6, 0]],
    3005: [[0, 0], [6, 0], [12, 0], [18, 0]],
    3006: [[0, 0], [6, 0], [12, 0], [18, 0]],
    3007: [[0, 0], [6, 0], [12, 0], [18, 0], [24, 0]],
    5000: [[0, 0], [0, 15]],
    5003: [[0, 0], [6, 0], [12, 0], [0, 12], [6, 12], [12, 12]],
    6007: [[0, 0], [6, 0], [12, 0], [0, 12], [6, 12], [12, 12]],
    6009: [[0, 0], [6, 0], [12, 0], [0, 21], [6, 21], [12, 21]],
    6012: [[0, 0], [6, 0], [12, 0], [18, 0], [0, 21], [6, 21], [12, 21], [18, 21]],
    6006: [[0, 0], [6, 0], [12, 0], [18, 0], [0, 18], [6, 18], [12, 18], [18, 18]],
    6008: [[0, 0], [6, 0], [0, 21], [6, 21]],
    7000: [[0, 0], [0, 12]],
    7001: [[0, 0], [0, 12]],
    8000: [[0, 0], [0, 12]],
    8001: [[0, 0], [0, 12]],
    8008: [[0, 0], [0, 12]],
     8009: [[0, 0], [0, 12]],
     8016: [[0, 0], [0, 12]],
     8017: [[0, 0], [0, 12]],
    9000: [[0, 0], [0, 12]],
    9008: [[0, 0], [0, 12]]
  };

  /* Hay planos con el magnetotérmico colocado un paso a la derecha de sus
     cables. Si ningún borne de una fila toca nada, se prueba con este corrimiento
     y el informe lo dice. */
  const SHIFTS = { 6009: [-3, 0] };

  /* Clases conocidas. `pins` va en el mismo orden que OFFSETS. Cuando el
     terminal de MandoLab es null, el borne existe en el dibujo de origen pero
     no en nuestro símbolo: se ignora con aviso. */
  const CLASSES = {
    /* Alimentación */
    3003: { type: 'fuente-1f', prefix: 'G', pins: [['L', 'L'], ['N', 'N']] },
    3011: { type: 'fuente-1f', prefix: 'G', pins: [['L', 'L'], ['N', 'N'], ['PE', 'PE']] },
    3005: { type: 'fuente-3f', prefix: 'G', pins: [['L1', 'L1'], ['L2', 'L2'], ['L3', 'L3'], ['PE', 'PE']] },
    3006: { type: 'fuente-3f', prefix: 'G', pins: [['L1', 'L1'], ['L2', 'L2'], ['L3', 'L3'], ['N', 'N']] },
    3007: { type: 'fuente-3f', prefix: 'G', pins: [['L1', 'L1'], ['L2', 'L2'], ['L3', 'L3'], ['N', 'N'], ['PE', 'PE']] },

    /* Potencia */
    1000: { type: 'motor-3f', prefix: 'M', pins: [['U1', 'U1'], ['V1', 'V1'], ['W1', 'W1'], ['PE', null]] },
    1002: { type: 'motor-1f', prefix: 'M', pins: [['U1', 'U1'], ['V1', 'U2'], ['PE', null]] },
    1050: { type: 'resistencia', prefix: 'R', pins: [['1', '1'], ['2', '2']] },
    2000: { type: 'contacto-potencia-2p', prefix: 'KM', pins: [['1', '1'], ['3', '3'], ['2', '2'], ['4', '4']] },
    2001: { type: 'contacto-potencia-3p', prefix: 'KM', pins: SIX },
    6007: { type: 'rele-termico', prefix: 'F', pins: SIX },
    6009: { type: 'magnetotermico', prefix: 'Q', pins: SIX },
    /* Magnetotérmico tetrapolar: tres fases y neutro. */
    6012: { type: 'magnetotermico-4p', prefix: 'Q', pins: [
      ['1', '1'], ['3', '3'], ['5', '5'], ['7', '7'],
      ['2', '2'], ['4', '4'], ['6', '6'], ['8', '8']
    ] },
    /* Interruptor diferencial tetrapolar: cuatro polos, 1-3-5-7 / 2-4-6-8. */
    6006: { type: 'diferencial', prefix: 'QD', pins: [
      ['1', '1'], ['3', '3'], ['5', '5'], ['7', '7'],
      ['2', '2'], ['4', '4'], ['6', '6'], ['8', '8']
    ] },
    /* Magnetotérmico bipolar: fase y neutro. */
    6008: { type: 'magnetotermico-2p', prefix: 'Q', pins: [['1', '1'], ['3', '3'], ['2', '2'], ['4', '4']] },
    5003: { type: 'fusible-3p', prefix: 'F', pins: SIX },
    5000: { type: 'fusible', prefix: 'F', pins: [['1', '1'], ['2', '2']] },

    /* Mando */
    7000: { type: 'contacto-aux-na', prefix: 'KM', pins: [['13', '13'], ['14', '14']] },
    7001: { type: 'contacto-aux-nc', prefix: 'KM', pins: [['11', '21'], ['12', '22']] },
    8000: { type: 'pulsador-na', prefix: 'SB', pins: [['13', '13'], ['14', '14']] },
    8001: { type: 'pulsador-nc', prefix: 'SB', pins: [['11', '21'], ['12', '22']] },
    8008: { type: 'termostato-na', prefix: 'ST', pins: [['13', '13'], ['14', '14']] },
    8009: { type: 'presostato', prefix: 'SP', pins: [['11', '21'], ['12', '22']] },
    /* Como en 7000/7001 y 8000/8001, la clase par es el NA y la impar el NC. */
    8016: { type: 'contacto-termico-na', prefix: 'F', pins: [['97', '97'], ['98', '98']] },
    8017: { type: 'contacto-termico-nc', prefix: 'F', pins: [['95', '95'], ['96', '96']] },
    9000: { type: 'bobina-contactor', prefix: 'KM', pins: [['A1', 'A1'], ['A2', 'A2']] },

    /* Cargas */
    9008: { type: 'lampara', prefix: 'H', pins: [['1', '1'], ['2', '2']] }
  };

  const WIRES = [4000, 4009, 4010, 4018];
  const JUNCTIONS = [1, 4001];

  /* Las tomas de línea no son un aparato: son el punto del que cuelga el
     circuito de mando. CADe las dibuja como un borne con una letra (L, N o
     PE). Se convierten en una fuente monofásica para que el mando tenga
     tensión, en vez de perderse como una clase desconocida. */
  const TAPS = { 3000: 'L', 3001: 'N', 3002: 'PE' };

  /* Clases que no son aparatos eléctricos: trazos, textos y marcas de la hoja
     que CADe guarda junto a los cables. Se cuentan aparte en el informe para
     no hacer creer que se ha perdido una pieza. */
  const SHEET = {
    8: 'anotación de la hoja',
    4019: 'trazo auxiliar de la hoja',
    20000: 'texto o rótulo suelto'
  };

  /* Nombres legibles para el informe, sin depender del catálogo. */
  const NAMES = {
    3000: 'toma de línea L', 3001: 'toma de neutro N', 3002: 'toma de tierra PE',
    3004: 'fuente L1-L2-L3', 3008: 'borne +', 3009: 'borne −',
    4000: 'cable', 4001: 'punto de unión', 4009: 'cable', 4010: 'cable',
    5001: 'fusible', 5002: 'fusible', 5005: 'fusible', 6000: 'protección',
    6006: 'interruptor diferencial', 6008: 'magnetotérmico bipolar',
    6010: 'magnetotérmico', 6011: 'protección',
    7002: 'contacto auxiliar', 7006: 'contacto auxiliar', 7010: 'contacto auxiliar',
    8002: 'pulsador', 8006: 'pulsador', 8008: 'termostato NA',
    8009: 'presostato', 8014: 'pulsador', 8016: 'contacto NA del térmico',
    9001: 'bobina', 9002: 'bobina', 9003: 'bobina', 9004: 'bobina',
    9005: 'bobina', 9006: 'bobina', 9007: 'bobina'
  };

  function info(klass) {
    return CLASSES[klass] || null;
  }

  function offsets(klass) {
    return OFFSETS[klass] || null;
  }

  function isWire(klass) {
    return WIRES.indexOf(klass) !== -1;
  }

  function isJunction(klass) {
    return JUNCTIONS.indexOf(klass) !== -1;
  }

  function tapKind(klass) {
    return TAPS[klass] || null;
  }

  /* Un aparato de dos bornes puede apoyarse en el número de red que guarda el
     propio .cad, aunque su dibujo venga girado. */
  function isTwoPin(klass) {
    const entry = info(klass);
    return Boolean(entry && entry.pins.length === 2);
  }

  function isSheet(klass) {
    return Object.prototype.hasOwnProperty.call(SHEET, klass);
  }

  function name(klass) {
    return NAMES[klass] || SHEET[klass] || 'clase ' + klass;
  }

  /* Quita el guion de las referencias de CADe SIMU («-KM1» → «KM1»). */
  function cleanLabel(value) {
    return String(value == null ? '' : value)
      .replace(/^[\s\-+]+/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 24);
  }

  /* Valores de placa y tensión de red: los mismos de partida que al colocar
     la pieza a mano. El .cad no los guarda, así que el informe lo advierte. */
  function propsFor(type) {
    const values = CADE.engine && CADE.engine.values;
    if (!values) return {};

    if (typeof values.isSource === 'function' && values.isSource(type)) {
      return values.sourceDefaults(type);
    }

    const base = typeof values.defaults === 'function' ? values.defaults(type) : {};
    return Object.assign({}, base);
  }

  CADE.CadMap = {
    classes: CLASSES,
    info: info,
    offsets: offsets,
    shift: function (klass) { return SHIFTS[klass] || null; },
    isWire: isWire,
    isJunction: isJunction,
    isTap: function (klass) { return Boolean(TAPS[klass]); },
    isSheet: isSheet,
    isTwoPin: isTwoPin,
    name: name,
    cleanLabel: cleanLabel,
    propsFor: propsFor,
    tapKind: tapKind
  };
})(window);
