/* ==========================================================================
   MandoLab · entrada del editor (fase 8, dividida en la fase 66)
   Colocación desde la paleta y cableado por terminales. El proyecto está en
   editor-project.js, el dibujo en editor-view.js, el puntero y el arrastre en
   editor-pointer.js y el teclado en editor-keys.js; todos forman CADE.Editor.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const Render = CADE.EditorRender;
  const Editor = CADE.Editor = CADE.Editor || {};
  const state = Editor.state;

  /* Distancia a la que el imán pega una pieza o un codo a la altura de otro
     terminal. La rejilla es de 20 px, así que un paso es justo lo que hace
     falta para que el cable salga recto en vez de con un codo de más. */
  const MAGNET = 20;

  let area = null;
  let svg = null;
  let ready = false;

  /* Arranque --------------------------------------------------------------- */
  function init() {
    if (ready) return;

    area = document.getElementById('canvas-area');
    svg = document.getElementById('lienzo');

    const wiresLayer = document.getElementById('layer-wires');
    const componentsLayer = document.getElementById('layer-components');
    const overlayLayer = document.getElementById('layer-overlay');

    if (!area || !svg || !wiresLayer || !componentsLayer || !overlayLayer) {
      throw new Error('No se encontraron las capas del editor.');
    }

    Editor.setLayers({
      svg: svg,
      wires: wiresLayer,
      components: componentsLayer,
      overlay: overlayLayer,
      notes: document.getElementById('layer-notes')
    });

    if (Editor._core) {
      Editor._core.area = area;
      Editor._core.svg = svg;
    }

    const handlers = Editor._handlers || {};

    svg.addEventListener('pointerdown', handlers.pointerDown);
    svg.addEventListener('pointermove', handlers.pointerMove);
    global.addEventListener('pointerup', handlers.pointerUp);
    svg.addEventListener('dblclick', handlers.doubleClick);
    svg.addEventListener('contextmenu', handlers.contextMenu);
    document.addEventListener('keydown', handlers.keyDown);
    global.addEventListener('blur', cancelTransient);

    ready = true;
    Editor.render();
    Editor.emitSelection();
    Editor.emitChange('init');
    Editor.emitStatus();
    Editor.syncHistoryButtons();
  }

  /* Colocación ------------------------------------------------------------- */
  function arm(type) {
    if (!CADE.Symbols.has(type)) return;

    if (state.placing === type) {
      cancelTransient();
      return;
    }

    state.placing = type;
    state.wiring = null;
    state.ghost = null;
    Editor.syncModeClass();
    Editor.emitMode();
    Editor.emitStatus();

    /* La guía de inicio tapa el centro del lienzo: al armar algo, se retira
       para que el siguiente clic coloque de verdad. */
    if (CADE.Layout && CADE.Layout.dismissWelcome) CADE.Layout.dismissWelcome();
  }

  function placeAt(point) {
    if (!state.placing) return;

    const def = CADE.Symbols.get(state.placing);
    const type = state.placing;

    Editor.pushHistory();
    const component = Editor.addComponent(
      type,
      point.x - def.w / 2,
      point.y - def.h / 2
    );

    state.placing = null;
    state.ghost = null;
    Editor.syncModeClass();
    Editor.applySelection([component.id]);
    Editor.emitMode();
    Editor.emitChange('place');

    if (CADE.Layout && CADE.Layout.dismissWelcome) CADE.Layout.dismissWelcome();
  }

  /* Cableado --------------------------------------------------------------- */
  function startWiring(componentId, terminalId) {
    const component = Editor.findComponent(componentId);
    if (!component) return;

    const point = Render.terminalPoint(component, terminalId);
    if (!point) return;

    state.placing = null;
    state.wiring = {
      from: { component: componentId, terminal: terminalId },
      points: [point],
      cursor: point
    };

    Editor.syncModeClass();
    Editor.emitMode();
    Editor.emitStatus();
    Editor.scheduleRender();
  }

  function addWaypoint(world) {
    const points = state.wiring.points;
    const last = points[points.length - 1];
    const target = Render.snapPoint(world);

    /* Imán de alineación: si el clic cae a un paso de la altura o de la
       vertical del último punto, se pega a ella y el tramo sale recto. */
    if (Math.abs(target.x - last.x) <= MAGNET) target.x = last.x;
    if (Math.abs(target.y - last.y) <= MAGNET) target.y = last.y;

    const corner = Render.elbow(last, target);

    if (corner.x === last.x && corner.y === last.y) return;

    points.push(corner);
    state.wiring.cursor = target;
    Editor.scheduleRender();
  }

  /* Ruta del cable en curso hasta su destino. Las piezas que se indican
     son las que une: puede tocar sus bornes, pero no atravesarlas. */
  function cablePath(end, skip) {
    /* Copia de los puntos: la vista previa también pasa por aquí. */
    const points = state.wiring.points.map(function (point) {
      return { x: point.x, y: point.y };
    });
    const last = points[points.length - 1];

    /* Si el último codo está a un paso de la altura del terminal de destino,
       se pega: así el tramo final sale recto y no en escalera. */
    if (points.length > 1) {
      if (Math.abs(last.x - end.x) <= MAGNET) last.x = end.x;
      else if (Math.abs(last.y - end.y) <= MAGNET) last.y = end.y;
    }

    const obstacles = Editor.obstacleRects(skip)
      .concat(Editor.ownRects(skip), Editor.wireRects ? Editor.wireRects(null) : []);

    return Render.orthogonalize(points.concat(Render.route(last, end, obstacles)));
  }

  /* Con el cursor sobre un borne, la vista previa es el cable que quedará. */
  function wiringPreview() {
    const wiring = state.wiring;
    const target = wiring.target;
    if (!target || sameReference(target, wiring.from)) return null;

    /* Sobre un cable: la unión en T que se haría al pulsar. */
    if (target.wire) {
      const info = Editor.junctionPlan(target.wire, wiring.cursor);
      return info ? cablePath(info.point, [wiring.from.component]) : null;
    }

    const component = Editor.findComponent(target.component);
    const end = component ? Render.terminalPoint(component, target.terminal) : null;
    return end ? cablePath(end, [wiring.from.component, target.component]) : null;
  }

  function commitWire(target, path) {
    const from = state.wiring.from;
    const wire = {
      id: utils.uid('w'),
      points: path.map(function (point) { return [point.x, point.y]; }),
      from: { component: from.component, terminal: from.terminal },
      to: { component: target.component, terminal: target.terminal }
    };

    state.project.wires.push(wire);
    state.wiring = null;
    Editor.syncModeClass();
    Editor.applySelection([wire.id]);
    Editor.emitMode();
    Editor.emitChange('wire');
  }

  function finishWiring(componentId, terminalId) {
    const from = state.wiring.from;
    if (from.component === componentId && from.terminal === terminalId) {
      cancelTransient();
      return;
    }

    const component = Editor.findComponent(componentId);
    const end = component ? Render.terminalPoint(component, terminalId) : null;
    if (!end) {
      cancelTransient();
      return;
    }

    const target = { component: componentId, terminal: terminalId };
    const duplicate = state.project.wires.some(function (wire) {
      return (sameReference(wire.from, from) && sameReference(wire.to, target)) ||
        (sameReference(wire.from, target) && sameReference(wire.to, from));
    });

    if (duplicate) {
      toast('Esos dos terminales ya están unidos por un cable.', 'info');
      cancelTransient();
      return;
    }

    const path = cablePath(end, [from.component, componentId]);

    /* Bornes en el mismo punto: el cable mide cero, pero los une. */
    if (path.length === 1) path.push(path[0]);

    Editor.pushHistory();
    commitWire(target, path);
  }

  /* Un clic en mitad de un cable existente: se coloca un borne de unión, el
     cable se parte en dos y el que está en curso termina en el borne 1. */
  function finishOnWire(wireId, world) {
    if (typeof Editor.junctionPlan !== 'function') return false;

    const info = Editor.junctionPlan(wireId, world);
    if (!info) return false;

    const path = cablePath(info.point, [state.wiring.from.component]);
    if (path.length < 2) return false;

    Editor.pushHistory();
    const junction = Editor.junctionApply(info);
    if (!junction) return false;

    commitWire({ component: junction.id, terminal: '1' }, path);
    toast('Unión en T · «' + junction.label + '» deja las tres ramas conectadas', 'success', 2800);
    return true;
  }

  function sameReference(a, b) {
    return Boolean(a && b && a.component === b.component && a.terminal === b.terminal);
  }

  function cancelTransient() {
    /* Si se cancela a mitad de arrastrar un número, vuelve a donde estaba. */
    const drag = state.drag;
    if (drag && drag.kind === 'label' && drag.moved) {
      const wire = Editor.findWire(drag.wireId);
      if (wire) {
        if (drag.origin) wire.label = { dx: drag.origin.dx, dy: drag.origin.dy };
        else delete wire.label;
      }
    }

    const hadMode = Boolean(state.placing || state.wiring || state.marquee ||
      (drag && drag.kind === 'label'));
    state.placing = null;
    state.wiring = null;
    state.marquee = null;
    state.drag = null;
    state.ghost = null;
    state.guides = [];
    Editor.syncModeClass();
    Editor.emitMode();

    if (hadMode) {
      Editor.render();
      Editor.emitStatus();
    }
  }

  function toast(message, type, duration) {
    if (CADE.UI && CADE.UI.toast) CADE.UI.toast(message, type, duration);
  }

  /* Puente interno para editor-pointer.js y editor-keys.js ------------------ */
  Editor._core = {
    state: state,
    svg: null,
    area: null,
    MAGNET: MAGNET,
    placeAt: placeAt,
    finishWiring: finishWiring,
    finishOnWire: finishOnWire,
    addWaypoint: addWaypoint,
    startWiring: startWiring,
    cancelTransient: cancelTransient
  };
  Editor._handlers = Editor._handlers || {};

  /* API pública ------------------------------------------------------------ */
  Editor.init = init;
  Editor.arm = arm;
  Editor.cancel = cancelTransient;
  Editor.wiringPreview = wiringPreview;
})(window);
