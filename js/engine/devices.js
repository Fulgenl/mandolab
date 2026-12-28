/* ==========================================================================
   MandoLab · motor · modelo de dispositivos
   Qué hace cada tipo de componente: si conduce, qué carga representa y cómo
   se deriva su estado (pulsado, disparado, bobina energizada...).
   Sin DOM y sin depender del editor.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine = CADE.engine || {};

  /* Los terminales se toman del símbolo para que modelo y dibujo no divergan. */
  function terminalsOf(type) {
    const def = CADE.Symbols && CADE.Symbols.get(type);
    return def ? def.terminals.map(function (t) { return t.id; }) : [];
  }

  /* Cada modelo declara:
     - kind: source · manual · coil · contact · protection · lamp · motor · motor3 · joint ·
       plc (plc.js) · air (neumatica.js)
     - source: terminal -> fase (solo fuentes)
     - load: par de terminales que forman una carga (bobina, lámpara, motor)
     - active(componente, control, entorno) -> estado visual
     - poles(componente, control, activo) -> pares que unen nodos ahora
  */
  const MODELS = {
    'fuente-1f': {
      kind: 'source',
      source: { L: 'L1', N: 'N', PE: 'PE' }
    },
    'fuente-3f': {
      kind: 'source',
      source: { L1: 'L1', L2: 'L2', L3: 'L3', N: 'N', PE: 'PE' }
    },

    'fusible': {
      kind: 'protection',
      active: function (component, control) { return Boolean(control.blown); },
      poles: function (component, control) { return control.blown ? [] : [['1', '2']]; }
    },
    'fusible-3p': {
      kind: 'protection',
      active: function (component, control) { return Boolean(control.blown); },
      poles: function (component, control) {
        return control.blown ? [] : [['1', '2'], ['3', '4'], ['5', '6']];
      }
    },
    'magnetotermico': {
      kind: 'protection',
      active: function (component, control) { return Boolean(control.tripped); },
      poles: function (component, control) {
        return control.tripped ? [] : [['1', '2'], ['3', '4'], ['5', '6']];
      }
    },
    'magnetotermico-1p': {
      kind: 'protection',
      active: function (component, control) { return Boolean(control.tripped); },
      poles: function (component, control) { return control.tripped ? [] : [['1', '2']]; }
    },
    /* Dispara por sobrecarga, como el térmico, y por cortocircuito. */
    'guardamotor': {
      kind: 'protection',
      thermal: true,
      active: function (component, control) { return Boolean(control.tripped); },
      poles: function (component, control) {
        return control.tripped ? [] : [['1', '2'], ['3', '4'], ['5', '6']];
      }
    },
    'magnetotermico-2p': {
      kind: 'protection',
      active: function (component, control) { return Boolean(control.tripped); },
      poles: function (component, control) {
        return control.tripped ? [] : [['1', '2'], ['3', '4']];
      }
    },
    'magnetotermico-4p': {
      kind: 'protection',
      active: function (component, control) { return Boolean(control.tripped); },
      poles: function (component, control) {
        return control.tripped ? [] : [['1', '2'], ['3', '4'], ['5', '6'], ['7', '8']];
      }
    },
    'diferencial': {
      kind: 'protection',
      active: function (component, control) { return Boolean(control.tripped); },
      poles: function (component, control) {
        return control.tripped ? []
          : [['1', '2'], ['3', '4'], ['5', '6'], ['7', '8']];
      }
    },
    'diferencial-2p': {
      kind: 'protection',
      active: function (component, control) { return Boolean(control.tripped); },
      poles: function (component, control) {
        return control.tripped ? [] : [['1', '2'], ['3', '4']];
      }
    },
    'rele-termico': {
      kind: 'protection',
      thermal: true,
      active: function (component, control) { return Boolean(control.tripped); },
      poles: function (component, control) {
        /* Al disparar abre los tres polos y también el contacto 95-96. */
        return control.tripped ? []
          : [['1', '2'], ['3', '4'], ['5', '6'], ['95', '96']];
      }
    },

    'pulsador-na': {
      kind: 'manual',
      active: function (component, control) { return Boolean(control.held); },
      poles: function (component, control) { return control.held ? [['13', '14']] : []; }
    },
    'pulsador-nc': {
      kind: 'manual',
      active: function (component, control) { return Boolean(control.held); },
      poles: function (component, control) { return control.held ? [] : [['21', '22']]; }
    },
    /* Un solo cabezal mueve dos contactos: cierra el NA y abre el NC. */
    'pulsador-doble': {
      kind: 'manual',
      active: function (component, control) { return Boolean(control.held); },
      poles: function (component, control) {
        return control.held ? [['13', '14']] : [['21', '22']];
      }
    },
    /* Interruptor manual: no vuelve solo. Empieza abierto. */
    'interruptor': {
      kind: 'manual',
      active: function (component, control) { return Boolean(control.closed); },
      poles: function (component, control) { return control.closed ? [['1', '2']] : []; }
    },
    /* La seta no vuelve sola: al accionarla queda enclavada y hay que
       rearmarla desde el panel o con el botón de rearme. */
    'seta-emergencia': {
      kind: 'manual',
      active: function (component, control) { return Boolean(control.latched); },
      poles: function (component, control) { return control.latched ? [] : [['21', '22']]; }
    },
    'selector-2p': {
      kind: 'manual',
      active: function (component, control) { return Number(control.position) === 1; },
      poles: function (component, control) {
        return Number(control.position) === 1 ? [['13', '14']] : [];
      }
    },
    /* Posición 1, 0 o 2. El estado es el número: el dibujo lo necesita. */
    'selector-3p': {
      kind: 'manual',
      active: function (component, control) { return Number(control.position) || 0; },
      poles: function (component, control) {
        const position = Number(control.position);
        return position === 1 ? [['13', '14']] : position === 2 ? [['23', '24']] : [];
      }
    },
    'final-carrera': {
      kind: 'manual',
      active: function (component, control) { return Boolean(control.actuated); },
      poles: function (component, control) {
        /* Reposo: NC cerrado. Accionado: NA cerrado y NC abierto. */
        return control.actuated ? [['13', '14']] : [['21', '22']];
      }
    },
    /* Sensores de proceso: NC cerrado en reposo y abierto al alcanzar la
       consigna. Se conmutan a mano desde el panel o el lienzo. */
    'termostato': {
      kind: 'manual',
      sensor: true,
      active: function (component, control) { return Boolean(control.actuated); },
      poles: function (component, control) { return control.actuated ? [] : [['21', '22']]; }
    },
    /* Termostato con contacto NA: al alcanzar la consigna cierra 13-14. */
    'termostato-na': {
      kind: 'manual',
      sensor: true,
      active: function (component, control) { return Boolean(control.actuated); },
      poles: function (component, control) { return control.actuated ? [['13', '14']] : []; }
    },
    'presostato-na': {
      kind: 'manual',
      sensor: true,
      active: function (component, control) { return Boolean(control.actuated); },
      poles: function (component, control) { return control.actuated ? [['13', '14']] : []; }
    },
    'flotador-na': {
      kind: 'manual',
      sensor: true,
      active: function (component, control) { return Boolean(control.actuated); },
      poles: function (component, control) { return control.actuated ? [['13', '14']] : []; }
    },
    'detector': {
      kind: 'manual',
      sensor: true,
      active: function (component, control) { return Boolean(control.actuated); },
      poles: function (component, control) { return control.actuated ? [['13', '14']] : []; }
    },
    'presostato': {
      kind: 'manual',
      sensor: true,
      active: function (component, control) { return Boolean(control.actuated); },
      poles: function (component, control) { return control.actuated ? [] : [['21', '22']]; }
    },
    'flotador': {
      kind: 'manual',
      sensor: true,
      active: function (component, control) { return Boolean(control.actuated); },
      poles: function (component, control) { return control.actuated ? [] : [['21', '22']]; }
    },

    'bobina-contactor': {
      kind: 'coil',
      load: ['A1', 'A2'],
      active: function (c, ctrl, env) { return Boolean(env.energized[c.id]); }
    },
    'temporizador': {
      kind: 'coil',
      timer: true,
      load: ['A1', 'A2'],
      active: function (c, ctrl, env) { return Boolean(env.energized[c.id]); }
    },

    'contacto-aux-na': {
      kind: 'contact',
      active: function (c, ctrl, env) { return env.coil(c); },
      poles: function (c, ctrl, active) { return active ? [['13', '14']] : []; }
    },
    'contacto-aux-nc': {
      kind: 'contact',
      active: function (c, ctrl, env) { return env.coil(c); },
      poles: function (c, ctrl, active) { return active ? [] : [['21', '22']]; }
    },
    /* Siguen el disparo de la protección con la que comparten dispositivo. */
    'contacto-termico-nc': {
      kind: 'contact',
      active: function (c, ctrl, env) { return env.trip(c); },
      poles: function (c, ctrl, active) { return active ? [] : [['95', '96']]; }
    },
    'contacto-termico-na': {
      kind: 'contact',
      active: function (c, ctrl, env) { return env.trip(c); },
      poles: function (c, ctrl, active) { return active ? [['97', '98']] : []; }
    },
    'contacto-conmutado': {
      kind: 'contact',
      active: function (c, ctrl, env) { return env.coil(c); },
      poles: function (c, ctrl, active) { return active ? [['11', '14']] : [['11', '12']]; }
    },
    'contacto-potencia-3p': {
      kind: 'contact',
      active: function (c, ctrl, env) { return env.coil(c); },
      poles: function (c, ctrl, active) {
        return active ? [['1', '2'], ['3', '4'], ['5', '6']] : [];
      }
    },
    'contacto-potencia-2p': {
      kind: 'contact',
      active: function (c, ctrl, env) { return env.coil(c); },
      poles: function (c, ctrl, active) {
        return active ? [['1', '2'], ['3', '4']] : [];
      }
    },
    /* Contactor inversor: al cerrar cruza sus dos polos centrales (3-6 y 5-4).
       El motor recibe L1, L3 y L2, así que gira al otro lado. */
    'contactor-inversor-3p': {
      kind: 'contact',
      active: function (c, ctrl, env) { return env.coil(c); },
      poles: function (c, ctrl, active) {
        return active ? [['1', '2'], ['3', '6'], ['5', '4']] : [];
      }
    },
    /* Seccionador manual: cerrado conduce los tres polos; abierto los deja
       sin continuidad. No tiene bobina ni disparo automático. */
    'seccionador-3p': {
      kind: 'manual',
      active: function (component, control) { return Boolean(control.closed); },
      poles: function (component, control) {
        return control.closed ? [['1', '2'], ['3', '4'], ['5', '6']] : [];
      }
    },

    /* Contactos temporizados: el reloj escribe timerDone en su control.
       Sin temporizador asociado se quedan en reposo. */
    'contacto-temp-na': {
      kind: 'contact',
      active: function (c, ctrl) { return Boolean(ctrl.timerDone); },
      poles: function (c, ctrl) { return ctrl.timerDone ? [['67', '68']] : []; }
    },
    'contacto-temp-nc': {
      kind: 'contact',
      active: function (c, ctrl) { return Boolean(ctrl.timerDone); },
      poles: function (c, ctrl) { return ctrl.timerDone ? [] : [['55', '56']]; }
    },

    'lampara': {
      kind: 'lamp',
      load: ['1', '2'],
      active: function (c, ctrl, env) { return Boolean(env.energized[c.id]); }
    },
    'zumbador': {
      kind: 'load',
      load: ['1', '2'],
      active: function (c, ctrl, env) { return Boolean(env.energized[c.id]); }
    },
    'resistencia': {
      kind: 'load',
      load: ['1', '2'],
      active: function (c, ctrl, env) { return Boolean(env.energized[c.id]); }
    },
    'electrovalvula': {
      kind: 'load',
      load: ['A1', 'A2'],
      active: function (c, ctrl, env) { return Boolean(env.energized[c.id]); }
    },
    'motor-1f': {
      kind: 'motor',
      load: ['U1', 'U2'],
      active: function (c, ctrl, env) { return Boolean(env.energized[c.id]); }
    },
    'motor-3f': {
      kind: 'motor3',
      terminals: ['U1', 'V1', 'W1'],
      active: function (c, ctrl, env) { return Boolean(env.energized[c.id]); }
    },
    /* Motor de seis bornes: los tres devanados quedan a la vista para cablear
       estrella o triángulo. La línea se comprueba en U1, V1 y W1. */
    'motor-3f-6b': {
      kind: 'motor3',
      line: ['U1', 'V1', 'W1'],
      windings: [['U1', 'U2'], ['V1', 'V2'], ['W1', 'W2']],
      active: function (c, ctrl, env) { return Boolean(env.energized[c.id]); }
    },

    /* Une su borne con el de los demás enlaces del mismo nombre (solver.js). */
    'enlace': { kind: 'joint', link: true },
    'borne': {
      kind: 'joint',
      poles: function () { return [['1', '2']]; }
    }
  };

  function get(type) {
    return MODELS[type] || null;
  }

  function kindOf(type) {
    const model = MODELS[type];
    return model ? model.kind : null;
  }

  /* Etiqueta de aparato: KM1, F2... Los contactos y la bobina que comparten
     etiqueta forman un mismo dispositivo. */
  function deviceOf(component) {
    const value = component && component.device;
    return value ? String(value).trim().toUpperCase() : '';
  }

  engine.devices = {
    /* Alta de modelos que viven en su propio archivo (autómata, neumática). */
    define: function (type, model) { MODELS[type] = model; },
    get: get,
    kindOf: kindOf,
    deviceOf: deviceOf,
    terminals: terminalsOf,
    isSource: function (type) { return kindOf(type) === 'source'; },
    isCoil: function (type) { return kindOf(type) === 'coil'; },
    isProtection: function (type) { return kindOf(type) === 'protection'; },
    /* Sensores: conmutan con un clic y se quedan así. */
    isSensor: function (type) { return Boolean(MODELS[type] && MODELS[type].sensor); },
    /* Aparatos que disparan por sobrecarga. */
    isThermal: function (type) { return Boolean(MODELS[type] && MODELS[type].thermal); },
    list: function () { return Object.keys(MODELS); }
  };
})(window);
