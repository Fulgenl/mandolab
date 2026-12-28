/* ==========================================================================
   MandoLab · vista del editor (fase 8)
   Dibujo del proyecto sobre el lienzo, resaltado de la simulación, capa de
   selección y terminales, y avisos al resto de la interfaz por el bus.
   El estado está en editor-project.js y los gestos en editor.js.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const Render = CADE.EditorRender;
  const Editor = CADE.Editor = CADE.Editor || {};

  const PHASES = (CADE.engine && CADE.engine.PHASES) || 7;

  let svg = null;
  let wiresLayer = null;
  let componentsLayer = null;
  let overlayLayer = null;
  let notesLayer = null;
  let frame = 0;

  function setLayers(found) {
    svg = found.svg;
    wiresLayer = found.wires;
    componentsLayer = found.components;
    overlayLayer = found.overlay;
    notesLayer = found.notes || null;
  }

  /* Dibujo ----------------------------------------------------------------- */
  function render() {
    /* Sin las capas (por ejemplo, en tests.html) se resuelve igual: el modelo
       y el historial no dependen del DOM. */
    if (!wiresLayer || !componentsLayer || !overlayLayer) return;

    Editor.syncWires();

    const refs = crossRefs();
    drawWires(refs);
    drawComponents(refs);

    /* Las notas van debajo del dibujo: no tapan cables ni roban clics. */
    if (notesLayer) {
      CADE.Layers.update(notesLayer, state().project.notes.map(function (note) {
        return { id: note.id, html: Render.noteMarkup(note, Editor.isSelected(note.id)) };
      }));
    }

    CADE.Layers.update(overlayLayer, overlayItems());
  }

  /* Cada capa se compara con lo ya dibujado y solo se tocan los elementos
     distintos (fase 69): mover una pieza no rehace el esquema entero. */
  function drawWires(refs) {
    const project = state().project;
    const labels = wireLabelSpots(project, refs);
    const first = CADE.Pages.wireOffset(project) + 1;

    const measures = measuresNow();

    CADE.Layers.update(wiresLayer, project.wires.map(function (wire, index) {
      return {
        id: wire.id,
        html: Render.wireMarkup(wire, Editor.isSelected(wire.id), isWireLive(wire),
          conductorOf(wire), index + first, labels[index], measures[wire.id])
      };
    }));
  }

  /* Tensión, intensidad y sentido de cada cable mientras se simula. */
  function measuresNow() {
    const snapshot = state().sim;
    if (!snapshot || !CADE.engine.medidas) return {};
    return CADE.engine.medidas.of(Editor.whole(), snapshot).wires;
  }

  function drawComponents(refs) {
    /* Los solapes se recalculan en cada dibujo: mover una pieza los crea o los
       deshace, así que no hay estado que mantener aparte. */
    const overlapping = Editor.overlapIds();
    const peers = peerIds();

    CADE.Layers.update(componentsLayer, state().project.components.map(function (component) {
      return {
        id: component.id,
        html: Render.componentMarkup(
          component,
          Editor.isSelected(component.id),
          componentOptions(component, overlapping, peers, refs)
        )
      };
    }));
  }

  function crossRefs() {
    return CADE.CrossRefs.enabled() ? CADE.CrossRefs.layout(state().project) : {};
  }

  function state() {
    return Editor.state;
  }

  /* Simulación: el estado del motor se refleja en clases y en el dibujo.
     Los contactos se redibujan porque su trazo cambia al cerrarse. */
  /* Hermanas del mismo dispositivo que la única pieza seleccionada. Con
     varias piezas seleccionadas no hay resaltado: ya se ven seleccionadas. */
  function peerIds() {
    const selected = Editor.selectedComponents();
    if (selected.length !== 1 || typeof Editor.deviceIds !== 'function') return [];

    const ids = Editor.deviceIds(selected[0]);
    if (ids.length < 2) return [];
    return ids.filter(function (id) { return id !== selected[0].id; });
  }

  function componentOptions(component, overlapping, peers, refs) {
    const snapshot = state().sim;

    return {
      active: (snapshot && snapshot.active && snapshot.active[component.id]) || false,
      live: Boolean(snapshot && snapshot.energized && snapshot.energized[component.id]),
      /* Vástago de un cilindro o luces de un autómata. */
      detail: (snapshot && snapshot.detail && snapshot.detail[component.id]) || null,
      direction: snapshot && snapshot.direction
        ? (snapshot.direction[component.id] || 0)
        : 0,
      overlap: Boolean(overlapping && overlapping.indexOf(component.id) !== -1),
      peer: Boolean(peers && peers.indexOf(component.id) !== -1),
      importPending: Editor.importPending(component),
      xref: refs[component.id]
        ? CADE.CrossRefs.markup(refs[component.id], { interactive: true })
        : ''
    };
  }

  function isWireLive(wire) {
    const snapshot = state().sim;
    if (!snapshot || typeof snapshot.maskOf !== 'function') return false;

    const reference = wire.from || wire.to;
    if (!reference) return false;

    const mask = snapshot.maskOf(reference.component, reference.terminal) || 0;
    return Boolean(mask & PHASES);
  }

  function conductorOf(wire) {
    return CADE.WireColors ? CADE.WireColors.of(wire, state().sim) : '';
  }

  /* Números de los cables (fases 46 y 47): se colocan lejos de las piezas,
     de otros cables y entre sí; se recalculan en cada dibujo. */
  function wireLabelSpots(project, refs) {
    if (!CADE.WireLabels) return [];

    const obstacles = project.components.map(function (component) {
      const box = Render.bounds(component);
      return { x: box.x, y: box.y, w: box.w, h: box.h + 18 };
    }).concat((project.notes || []).map(Render.noteBox),
      Object.keys(refs).map(function (id) { return refs[id].box; }));

    return CADE.WireLabels.place(project.wires, obstacles, CADE.Pages.wireOffset(project));
  }

  function simulationSignature() {
    const snapshot = state().sim;
    if (!snapshot) return { components: '', wires: '' };

    let components = '';
    let wires = '';

    state().project.components.forEach(function (component) {
      components += Number((snapshot.active && snapshot.active[component.id]) || 0);
      components += snapshot.energized && snapshot.energized[component.id] ? '1' : '0';
      /* El sentido de giro también se dibuja en la referencia del motor. */
      const heading = snapshot.direction ? snapshot.direction[component.id] || 0 : 0;
      components += heading === 1 ? 'f' : heading === -1 ? 'r' : '-';
      if (snapshot.detail && snapshot.detail[component.id]) {
        components += JSON.stringify(snapshot.detail[component.id]);
      }
    });

    const measures = measuresNow();
    state().project.wires.forEach(function (wire) {
      const measure = measures[wire.id];
      wires += isWireLive(wire) ? '1' : '0';
      wires += conductorOf(wire).charAt(0);
      wires += measure ? CADE.Medidas.wireText(measure) + measure.direction +
        Math.round(measure.angle) + ';' : '-';
    });

    return { components: components, wires: wires };
  }

  function applySimulation(snapshot) {
    const current = state();
    current.sim = snapshot || null;

    if (!wiresLayer || !componentsLayer) return;

    const next = simulationSignature();
    const componentsChanged = next.components !== current.simSignature.components;
    const wiresChanged = next.wires !== current.simSignature.wires;

    if (!componentsChanged && !wiresChanged) return;

    current.simSignature.components = next.components;
    current.simSignature.wires = next.wires;

    /* Un contacto que se cierra cambia su trazo y el potencial de los cables:
       cuando cambia el estado de las piezas se repintan también los cables. */
    const refs = crossRefs();
    if (componentsChanged) drawComponents(refs);
    drawWires(refs);
  }

  function clearSimulation() {
    const current = state();
    current.sim = null;
    current.simSignature.components = '';
    current.simSignature.wires = '';
    render();
  }

  /* Capa superior: marcos de selección, bornes de cada pieza y gestos. */
  function overlayItems() {
    const guide = wiringGuide();
    const frames = Editor.selectedComponents().map(Render.selectionMarkup).join('');
    const items = state().project.components.map(function (component) {
      return {
        id: component.id,
        html: '<g>' +
          Render.terminalsMarkup(component, Editor.importPending(component), guide) + '</g>'
      };
    });
    const gestures = gestureMarkup();

    return [{ id: ':marcos', html: frames && '<g>' + frames + '</g>' }]
      .concat(items, [{ id: ':gestos', html: gestures && '<g>' + gestures + '</g>' }]);
  }

  function gestureMarkup() {
    const current = state();
    let html = '';

    if (current.wiring) html += Render.previewMarkup(previewPoints());

    if (current.guides && current.guides.length) {
      html += Render.guidesMarkup(current.guides);
    }

    if (current.marquee) html += Render.marqueeMarkup(marqueeRect());

    if (current.placing && current.ghost) {
      const def = CADE.Symbols.get(current.placing);
      html += Render.ghostMarkup(
        current.placing,
        Render.snap(current.ghost.x - def.w / 2),
        Render.snap(current.ghost.y - def.h / 2)
      );
    }

    /* Arrastrar desde la paleta (fase 35): el fantasma sigue al cursor con
       el mismo trazo que la colocación por clics. */
    if (current.drop && current.drop.type) {
      const dropDef = CADE.Symbols.get(current.drop.type);
      if (dropDef) {
        html += Render.ghostMarkup(
          current.drop.type,
          Render.snap(current.drop.x - dropDef.w / 2),
          Render.snap(current.drop.y - dropDef.h / 2)
        );
      }
    }

    return html;
  }

  function scheduleRender() {
    if (frame) return;
    frame = global.requestAnimationFrame(function () {
      frame = 0;
      render();
    });
  }

  /* Guía del cableado: mientras hay un cable en curso, el lienzo distingue
     los bornes libres (anillo) de los que ya tienen cable (atenuados) y marca
     el borne de origen. Sin cable en curso no se resalta nada. */
  function wiringGuide() {
    const wiring = state().wiring;
    if (!wiring) return null;
    return { origin: wiring.from, taken: Editor.wiredTerminals() };
  }

  function previewPoints() {
    const wiring = state().wiring;
    if (!wiring) return [];
    const final = Editor.wiringPreview();
    if (final) return final;

    const points = wiring.points;
    const last = points[points.length - 1];
    const cursor = wiring.cursor || last;
    const own = [wiring.from && wiring.from.component];
    const obstacles = Editor.obstacleRects(own).concat(Editor.ownRects(own));
    return points.concat(Render.route(last, cursor, obstacles));
  }

  /* Rectángulo de la marquesina en coordenadas del mundo. */
  function marqueeRect() {
    const marquee = state().marquee;
    if (!marquee) return null;

    const start = marquee.start;
    const current = marquee.current;
    return {
      x: Math.min(start.x, current.x),
      y: Math.min(start.y, current.y),
      w: Math.abs(current.x - start.x),
      h: Math.abs(current.y - start.y)
    };
  }

  /* Selección, avisos y estado ---------------------------------------------
     Viven en editor-status.js: applySelection, emitSelection, emitStatus, etc.
     Aquí se queda el dibujo, la simulación y la geometría de la marquesina. */

  /* API compartida --------------------------------------------------------- */
  Editor.setLayers = setLayers;

  Editor.render = render;
  Editor.scheduleRender = scheduleRender;
  Editor.applySimulation = applySimulation;
  Editor.clearSimulation = clearSimulation;
  Editor.marqueeRect = marqueeRect;
})(window);
