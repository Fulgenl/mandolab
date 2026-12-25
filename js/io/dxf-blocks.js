/* ==========================================================================
   MandoLab · nombre de bloque de un DXF → tipo de pieza (fase 68)
   Cada programa nombra sus bloques a su manera, así que se busca por palabras,
   sin acentos, mayúsculas ni separadores. Lo más concreto va delante: un
   «MAGNETOTERMICO» contiene «TERMICO» y un «GUARDAMOTOR» contiene «MOTOR».
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  const SINGLE = /\b(1F|1P|MONOF\w*)\b/;
  const TWO_POLES = /\b(2P|BIPOLAR|1P ?N)\b/;
  const CLOSED = /\b(NC|NF|CERRADO|PARO|PARADA|STOP)\b/;
  const OPEN = /\b(NA|NO|ABIERTO)\b/;

  /* [expresión, tipo] o [expresión, función que afina según el nombre]. */
  const RULES = [
    [/GUARDAMOTOR/, 'guardamotor'],
    [/DIFERENCIAL/, function (name) {
      return TWO_POLES.test(name) ? 'diferencial-2p' : 'diferencial';
    }],
    [/MAGNETO|DISJUNTOR|DISYUNTOR|DISJONCTEUR|BREAKER|AUTOMATICO/, function (name) {
      if (TWO_POLES.test(name)) return 'magnetotermico-2p';
      if (/\b(4P|3P ?N|TETRAPOLAR)\b/.test(name)) return 'magnetotermico-4p';
      return /\b(1P|UNIPOLAR)\b/.test(name) ? 'magnetotermico-1p' : 'magnetotermico';
    }],
    [/TERMOSTATO/, function (name) {
      return OPEN.test(name) ? 'termostato-na' : 'termostato';
    }],
    [/PRESOSTATO/, function (name) {
      return OPEN.test(name) ? 'presostato-na' : 'presostato';
    }],
    [/FLOTADOR|BOYA/, function (name) {
      return OPEN.test(name) ? 'flotador-na' : 'flotador';
    }],
    [/DETECTOR|INDUCTIVO|PROXIMIDAD/, 'detector'],
    [/CONTACTO? CONMUTADO/, 'contacto-conmutado'],
    [/SECCIONADOR/, 'seccionador-3p'],
    [/TERMICO|THERMIQUE/, 'rele-termico'],
    [/CONTACTO? TEMP/, function (name) {
      return CLOSED.test(name) ? 'contacto-temp-nc' : 'contacto-temp-na';
    }],
    [/TEMPORIZADOR|\bTIMER\b/, 'temporizador'],
    [/BOBINA|\bCOIL\b/, 'bobina-contactor'],
    [/INVERSOR/, 'contactor-inversor-3p'],
    [/CONTACTOR|CONTACTEUR|CONTACTO? (DE )?POTENCIA/, 'contacto-potencia-3p'],
    [/CONTACT/, function (name) {
      return CLOSED.test(name) ? 'contacto-aux-nc' : 'contacto-aux-na';
    }],
    [/EMERGENCIA|\bSETA\b/, 'seta-emergencia'],
    [/PULSADOR DOBLE/, 'pulsador-doble'],
    [/PULSADOR|BOTON|PULSE/, function (name) {
      return CLOSED.test(name) ? 'pulsador-nc' : 'pulsador-na';
    }],
    [/\bPARO\b/, 'pulsador-nc'],
    [/SELECTOR/, function (name) {
      return /\b3 ?(P|POS\w*)\b/.test(name) ? 'selector-3p' : 'selector-2p';
    }],
    [/INTERRUPTOR/, 'interruptor'],
    [/FINAL/, 'final-carrera'],
    [/FUSIBLE|\bFUSE/, function (name) {
      return /\b(3P|TRIF\w*|TRIPOLAR)\b/.test(name) ? 'fusible-3p' : 'fusible';
    }],
    [/VALVULA/, 'electrovalvula'],
    [/LAMPARA|LAMP|PILOTO/, 'lampara'],
    [/ZUMBADOR|TIMBRE/, 'zumbador'],
    [/RESISTENCIA/, 'resistencia'],
    [/MOTOR|MOTEUR/, function (name) {
      if (SINGLE.test(name)) return 'motor-1f';
      return /\b(6B|6 BORNES)\b/.test(name) ? 'motor-3f-6b' : 'motor-3f';
    }],
    [/FUENTE|SOURCE|ALIMENT/, function (name) {
      return SINGLE.test(name) ? 'fuente-1f' : 'fuente-3f';
    }],
    [/BORNE/, 'borne']
  ];

  function clean(name) {
    return String(name == null ? '' : name)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, ' ')
      .trim();
  }

  function blockType(name) {
    const text = clean(name);
    const rule = RULES.find(function (entry) { return entry[0].test(text); });
    if (!rule) return null;
    return typeof rule[1] === 'function' ? rule[1](text) : rule[1];
  }

  CADE.DxfBlocks = { blockType: blockType };
})(window);
