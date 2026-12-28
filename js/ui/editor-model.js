/* ==========================================================================
   MandoLab · modelo del proyecto del editor (fase 66)
   Piezas, referencias automáticas, valores de placa, solapes, bornes
   pendientes, cableado guiado, obstáculos y sincronización de cables.
   Se separó de editor-project.js para no pasar de ~400 líneas; comparte el
   mismo objeto CADE.Editor y su estado (Editor.state).
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const Render = CADE.EditorRender;
  const Editor = CADE.Editor = CADE.Editor || {};
  const state = Editor.state;

  const CONTACTS = [
    'contacto-aux-na',
    'contacto-aux-nc',
    'contacto-conmutado',
    'contacto-termico-na',
    'contacto-termico-nc',
    'contacto-potencia-2p',
    'contacto-potencia-3p',
    'contactor-inversor-3p',
    'contacto-temp-na',
    'contacto-temp-nc'
  ];
  const SOLENOIDS = ['valvula-32-electro', 'valvula-52-electro', 'valvula-52-biestable'];
  const TIMED_CONTACTS = ['contacto-temp-na', 'contacto-temp-nc'];
  const COILS = ['bobina-contactor', 'temporizador'];
  const DEFAULT_LABELS = { 'fuente-1f': 'G', 'fuente-3f': 'G' };

  /* Modelo ----------------------------------------------------------------- */
  function findComponent(id) {
    return state.project.components.find(function (component) {
      return component.id === id;
    }) || null;
  }

  function findWire(id) {
    return state.project.wires.find(function (wire) {
      return wire.id === id;
    }) || null;
  }

  function selectedComponents() {
    return state.selection.map(findComponent).filter(Boolean);
  }

  function selectedWires() {
    return state.selection.map(findWire).filter(Boolean);
  }

  function isSelected(id) {
    return state.selection.indexOf(id) !== -1;
  }

  function typeName(type) {
    const item = CADE.Catalog && CADE.Catalog.find(type);
    return item ? item.name : type;
  }

  function defaultLabel(type) {
    const def = CADE.Symbols.get(type);
    const base = DEFAULT_LABELS[type] || (def && def.label) || 'X';
    const prefix = String(base).replace(/\d+$/, '') || 'X';
    const all = Editor.whole().components;
    let next = 0;

    /* Un enlace nuevo toma el nombre del que sigue sin pareja. */
    if (type === 'enlace') {
      const links = all.filter(function (item) { return item.type === type; });
      const single = links.find(function (item) {
        return links.filter(function (other) { return other.label === item.label; }).length === 1;
      });
      if (single) return single.label;
    }

    all.forEach(function (component) {
      const label = String(component.label || '');
      if (label.indexOf(prefix) !== 0) return;

      const number = Number(label.slice(prefix.length));
      if (Number.isFinite(number) && number > next) next = number;
    });

    return prefix + (next + 1);
  }

  function defaultDevice(type, label) {
    if (SOLENOIDS.indexOf(type) !== -1) return coilNames()[0] || 'YV1';
    if (CONTACTS.indexOf(type) === -1) return label;

    /* Los temporizados buscan un temporizador; los de disparo, un térmico o
       un guardamotor; el resto, un contactor. */
    const wanted = TIMED_CONTACTS.indexOf(type) !== -1 ? ['temporizador']
      : type.indexOf('contacto-termico') === 0 ? ['rele-termico', 'guardamotor'] : COILS;
    let found = '';

    Editor.whole().components.forEach(function (component) {
      if (wanted.indexOf(component.type) !== -1) found = component.label;
    });

    return found;
  }

  /* Electroválvulas del mando eléctrico: mueven a las válvulas de aire que
     llevan su nombre. */
  function coilNames() {
    return Editor.whole().components.filter(function (component) {
      return component.type === 'electrovalvula';
    }).map(function (component) { return component.device || component.label; });
  }

  /* Valores de partida de las propiedades editables. Las cargas reciben su
     tensión y potencia de placa desde el módulo de valores del motor. */
  function defaultProps(type) {
    const values = CADE.engine && CADE.engine.values;

    /* La alimentación guarda su tensión de red; las cargas, sus valores de
       placa. Son cosas distintas: la fuente no impone su tensión a la carga. */
    if (values && typeof values.isSource === 'function' && values.isSource(type)) {
      return values.sourceDefaults(type);
    }

    const base = values ? values.defaults(type) : {};

    if (type === 'temporizador') {
      return Object.assign(base, { mode: 'conexion', preset: 3000 });
    }
    if (type === 'rele-termico' || type === 'guardamotor') return { preset: 5000 };
    if (type === 'automata') return { program: CADE.engine.plc.DEFAULT_PROGRAM };
    if (type === 'regulador-caudal') return { open: 50 };
    if (type === 'valvula-52-biestable') return { coil12: coilNames()[1] || 'YV2' };
    if (type.indexOf('cilindro') === 0) return { stroke: CADE.engine.air.STROKE.base };
    return base;
  }

  function addComponent(type, x, y) {
    const label = defaultLabel(type);
    const component = {
      id: utils.uid('c'),
      type: type,
      x: Render.snap(x),
      y: Render.snap(y),
      rotation: 0,
      label: label,
      device: defaultDevice(type, label),
      props: defaultProps(type)
    };

    state.project.components.push(component);
    return component;
  }

  function referencePoint(reference) {
    if (!reference) return null;
    const component = findComponent(reference.component);
    if (!component) return null;
    return Render.terminalPoint(component, reference.terminal);
  }

  /* Dos rectángulos se pisan cuando la intersección tiene área. Tocar el borde
     no cuenta: dos símbolos pegados a la misma guía siguen siendo legibles. */
  function overlapArea(a, b) {
    const width = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const height = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return width > 0 && height > 0;
  }

  /* Identificadores de las piezas que tapan a otra. Se avisa porque una pieza
     encima esconde cables, terminales y referencias: el esquema miente. */
  function overlapIds() {
    const boxes = state.project.components.map(function (component) {
      const box = Render.bounds(component);
      return { id: component.id, box: box };
    });
    const marked = [];

    for (let index = 0; index < boxes.length; index += 1) {
      for (let next = index + 1; next < boxes.length; next += 1) {
        if (!overlapArea(boxes[index].box, boxes[next].box)) continue;
        if (marked.indexOf(boxes[index].id) === -1) marked.push(boxes[index].id);
        if (marked.indexOf(boxes[next].id) === -1) marked.push(boxes[next].id);
      }
    }

    return marked;
  }

  /* Bornes que la importación no pudo casar y que aún siguen sin cable. En
     cuanto un cable toca el borne, el aviso desaparece solo. */
  function importPending(component, project) {
    const list = component && component.props && component.props.importUnmatched;
    if (!list || !list.length) return [];

    const source = project || state.project;
    const used = new Set();
    (source.wires || []).forEach(function (wire) {
      [wire.from, wire.to].forEach(function (end) {
        if (end && end.component === component.id) used.add(end.terminal);
      });
    });

    return list.filter(function (terminal) { return !used.has(terminal); });
  }

  function importPendingIds() {
    return state.project.components.filter(function (component) {
      return importPending(component).length > 0;
    }).map(function (component) { return component.id; });
  }

  /* Bornes que ya tienen al menos un cable. Se usan como «componente:borne»
     para guiar el cableado: los libres se destacan y los ocupados se atenúan. */
  function wiredTerminals(project) {
    const source = project || state.project;
    const used = new Set();
    (source.wires || []).forEach(function (wire) {
      [wire.from, wire.to].forEach(function (end) {
        if (end && end.component && end.terminal) {
          used.add(end.component + ':' + end.terminal);
        }
      });
    });
    return used;
  }

  /* Imán de terminales: al arrastrar una sola pieza, si uno de sus bornes cae
     a un paso de la altura de otro borne, se desplaza la pieza para que
     coincidan. Devuelve el ajuste y las guías que se dibujan. */
  function magnetOffset(component, x, y) {
    const MAGNET = 20;
    const clone = Object.assign({}, component, { x: x, y: y });
    const moving = Render.terminalPoints(clone);
    const others = [];

    state.project.components.forEach(function (item) {
      if (item.id === component.id) return;
      Render.terminalPoints(item).forEach(function (point) {
        others.push(point);
      });
    });

    let bestX = null;
    let bestY = null;

    moving.forEach(function (point) {
      others.forEach(function (other) {
        const dx = other.x - point.x;
        if (Math.abs(dx) <= MAGNET && (!bestX || Math.abs(dx) < Math.abs(bestX.delta))) {
          bestX = {
            delta: dx,
            x: other.x,
            y1: Math.min(point.y, other.y),
            y2: Math.max(point.y, other.y)
          };
        }

        const dy = other.y - point.y;
        if (Math.abs(dy) <= MAGNET && (!bestY || Math.abs(dy) < Math.abs(bestY.delta))) {
          bestY = {
            delta: dy,
            y: other.y,
            x1: Math.min(point.x, other.x),
            x2: Math.max(point.x, other.x)
          };
        }
      });
    });

    return {
      dx: bestX ? bestX.delta : 0,
      dy: bestY ? bestY.delta : 0,
      guides: [
        bestX ? { x: bestX.x, y1: bestX.y1 - 24, y2: bestX.y2 + 24 } : null,
        bestY ? { y: bestY.y, x1: bestY.x1 - 24, x2: bestY.x2 + 24 } : null
      ].filter(Boolean)
    };
  }

  /* API compartida --------------------------------------------------------- */
  Editor.isCoil = function (type) {
    return COILS.indexOf(type) !== -1;
  };
  Editor.magnetOffset = magnetOffset;
  Editor.findComponent = findComponent;
  Editor.findWire = findWire;
  Editor.selectedComponents = selectedComponents;
  Editor.selectedWires = selectedWires;
  Editor.isSelected = isSelected;
  Editor.typeName = typeName;
  Editor.addComponent = addComponent;
  Editor.referencePoint = referencePoint;
  Editor.overlapIds = overlapIds;
  Editor.importPending = importPending;
  Editor.importPendingIds = importPendingIds;
  Editor.wiredTerminals = wiredTerminals;
})(window);
