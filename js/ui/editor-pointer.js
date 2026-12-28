/* ==========================================================================
   MandoLab · puntero del editor (fase 66)
   Clic, arrastre de piezas y del número de un cable, marquesina y menú
   contextual. Comparte CADE.Editor y el estado con editor.js.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const Editor = CADE.Editor = CADE.Editor || {};
  const core = Editor._core;
  const state = core.state;
  const Render = CADE.EditorRender;
  const handlers = Editor._handlers = Editor._handlers || {};

  function toast(message, type, duration) {
    if (CADE.UI && CADE.UI.toast) CADE.UI.toast(message, type, duration);
  }

  /* Puntero ---------------------------------------------------------------- */
  function worldPoint(event) {
    return CADE.Canvas.screenToWorld(event.clientX, event.clientY);
  }

  function panActive() {
    return core.area.classList.contains('is-panning') ||
      core.area.classList.contains('is-pan-ready');
  }

  function onPointerDown(event) {
    if (event.button !== 0 || panActive()) return;

    const terminal = event.target.closest('.terminal-hit');

    if (state.placing) {
      core.placeAt(worldPoint(event));
      return;
    }

    if (state.wiring) {
      if (terminal) {
        core.finishWiring(terminal.dataset.component, terminal.dataset.terminal);
        return;
      }

      /* Un clic sobre otro cable prepara la unión en T; si no cae en uno, el
         clic es un codo más del cable en curso. */
      const joined = event.target.closest('.wire-node');
      if (joined && core.finishOnWire(joined.dataset.id, worldPoint(event))) return;

      core.addWaypoint(worldPoint(event));
      return;
    }

    /* Una referencia cruzada lleva a su contacto, también simulando. */
    const reference = event.target.closest('[data-xref]');
    if (reference) {
      event.preventDefault();
      Editor.goTo(reference.dataset.xref);
      return;
    }

    /* Con la simulación en marcha, pulsar un mando lo acciona. */
    if (CADE.Simulation && CADE.Simulation.handlePointer(event)) return;

    if (terminal) {
      event.preventDefault();
      core.startWiring(terminal.dataset.component, terminal.dataset.terminal);
      return;
    }

    /* Piezas y notas (fase 67) se seleccionan y se arrastran igual. */
    const itemNode = event.target.closest('.component-node, .note-node');
    if (itemNode) {
      onItemDown(itemNode.dataset.id, event);
      return;
    }

    /* El número del cable se agarra para moverlo a mano (fase 48). */
    const numberNode = event.target.closest('.wire-number');
    if (numberNode) {
      const owner = numberNode.closest('.wire-node');
      if (owner && onLabelDown(owner.dataset.id, event)) return;
    }

    /* La lectura de medidas también se agarra: se separa para que no se pise. */
    const readingNode = event.target.closest('.wire-measure');
    if (readingNode) {
      const owner = readingNode.closest('.wire-node');
      if (owner && onMeasureDown(owner.dataset.id, event)) return;
    }

    const wireNode = event.target.closest('.wire-node');
    if (wireNode) {
      if (event.shiftKey) Editor.toggleSelection(wireNode.dataset.id);
      else if (!Editor.isSelected(wireNode.dataset.id)) Editor.selectOnly(wireNode.dataset.id);
      return;
    }

    startMarquee(event);
  }

  function onItemDown(id, event) {
    /* Si se estaba escribiendo una nota, el teclado vuelve al lienzo. */
    const writing = document.activeElement;
    if (writing && writing.dataset && writing.dataset.note) writing.blur();

    if (event.shiftKey) {
      Editor.toggleSelection(id);
      return;
    }

    if (!Editor.isSelected(id)) Editor.selectOnly(id);

    const items = Editor.movableSelection();
    if (!items.length) return;

    event.preventDefault();
    state.drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startWorld: worldPoint(event),
      kind: Editor.selectedComponents().length ? 'items' : 'note',
      origins: items.map(function (item) {
        return { id: item.id, x: item.x, y: item.y };
      }),
      moved: false
    };

    try {
      core.svg.setPointerCapture(event.pointerId);
    } catch (error) {
      // La captura es opcional: el puntero se suelta al salir del lienzo.
    }
  }

  /* Arrastre del número de un cable: se guarda un desplazamiento respecto al
     punto automático, con imán de 10 px. El primer movimiento abre una sola
     instantánea de historial. */
  function snapLabel(value) {
    return Math.round(value / 10) * 10;
  }

  function onLabelDown(wireId, event) {
    const wire = Editor.findWire(wireId);
    if (!wire) return false;

    if (!Editor.isSelected(wireId)) Editor.selectOnly(wireId);

    const offset = CADE.WireLabels && CADE.WireLabels.manualOffset
      ? CADE.WireLabels.manualOffset(wire.label)
      : null;

    /* No se llama a preventDefault aquí: el doble clic sobre el número debe
       seguir llegando como dblclick para devolverlo a su sitio. */
    state.drag = {
      kind: 'label',
      pointerId: event.pointerId,
      wireId: wireId,
      startX: event.clientX,
      startY: event.clientY,
      startWorld: worldPoint(event),
      origin: offset ? { dx: offset.dx, dy: offset.dy } : null,
      baseDx: offset ? offset.dx : 0,
      baseDy: offset ? offset.dy : 0,
      moved: false
    };

    /* La captura se pide al empezar a mover, no al pulsar: si se captura en
       el pointerdown, el doble clic acaba en el SVG y no en el número. */
    return true;
  }

  function moveLabelDrag(event) {
    const screenX = event.clientX - state.drag.startX;
    const screenY = event.clientY - state.drag.startY;

    if (!state.drag.moved && Math.abs(screenX) < 3 && Math.abs(screenY) < 3) return;

    const wire = Editor.findWire(state.drag.wireId);
    if (!wire) return;

    event.preventDefault();

    if (!state.drag.moved) {
      state.drag.moved = true;
      Editor.pushHistory();

      try {
        core.svg.setPointerCapture(state.drag.pointerId);
      } catch (error) {
        // La captura es opcional, como en el arrastre de piezas.
      }
    }

    const point = worldPoint(event);
    const dx = snapLabel(state.drag.baseDx + point.x - state.drag.startWorld.x);
    const dy = snapLabel(state.drag.baseDy + point.y - state.drag.startWorld.y);

    if (dx === 0 && dy === 0) delete wire.label;
    else wire.label = { dx: dx, dy: dy };

    Editor.scheduleRender();
  }

  /* Arrastre de la lectura de medidas: mismo imán de 10 px que el número,
     pero guarda su desplazamiento en `wire.measure` sin tocar `wire.label`. */
  function onMeasureDown(wireId, event) {
    const wire = Editor.findWire(wireId);
    if (!wire) return false;

    if (!Editor.isSelected(wireId)) Editor.selectOnly(wireId);

    const place = wire.measure && Number.isFinite(wire.measure.dx) && Number.isFinite(wire.measure.dy)
      ? wire.measure : null;

    /* Sin preventDefault: el doble clic debe llegar como tal para ocultarla. */
    state.drag = {
      kind: 'measure',
      pointerId: event.pointerId,
      wireId: wireId,
      startX: event.clientX,
      startY: event.clientY,
      startWorld: worldPoint(event),
      baseDx: place ? place.dx : 0,
      baseDy: place ? place.dy : 0,
      moved: false
    };
    return true;
  }

  function moveMeasureDrag(event) {
    const screenX = event.clientX - state.drag.startX;
    const screenY = event.clientY - state.drag.startY;

    if (!state.drag.moved && Math.abs(screenX) < 3 && Math.abs(screenY) < 3) return;

    const wire = Editor.findWire(state.drag.wireId);
    if (!wire) return;

    event.preventDefault();

    if (!state.drag.moved) {
      state.drag.moved = true;
      Editor.pushHistory();

      try {
        core.svg.setPointerCapture(state.drag.pointerId);
      } catch (error) {
        // La captura es opcional, como en el arrastre de piezas.
      }
    }

    const point = worldPoint(event);
    const dx = snapLabel(state.drag.baseDx + point.x - state.drag.startWorld.x);
    const dy = snapLabel(state.drag.baseDy + point.y - state.drag.startWorld.y);
    const next = Object.assign({}, wire.measure || {});

    if (dx === 0 && dy === 0) { delete next.dx; delete next.dy; }
    else { next.dx = dx; next.dy = dy; }
    if (next.hidden || next.dx !== undefined) wire.measure = next;
    else delete wire.measure;

    Editor.scheduleRender();
  }

  /* Doble clic (fase 67): en una nota lleva a su texto y en una zona vacía
     crea otra. La captura del puntero cambia el destino del evento, así que se
     mira qué hay de verdad bajo el cursor. */
  function onNoteDoubleClick(event) {
    if (state.placing || state.wiring || panActive()) return;

    const under = document.elementFromPoint(event.clientX, event.clientY);
    if (!under || !core.svg.contains(under)) return;

    const node = under.closest('.note-node');
    if (node) {
      event.preventDefault();
      Editor.editNote(node.dataset.id);
    } else if (under === core.svg) {
      event.preventDefault();
      Editor.createNoteAt(worldPoint(event));
    }
  }

  function onDoubleClick(event) {
    const readingNode = event.target.closest('.wire-measure');
    if (readingNode) {
      const owner = readingNode.closest('.wire-node');
      if (owner) {
        event.preventDefault();
        const hidden = Editor.toggleWireMeasure(owner.dataset.id);
        if (hidden !== null) {
          toast(hidden ? 'Lectura oculta: recupérala con «Mostrar las lecturas ocultas».'
            : 'Lectura visible otra vez.', 'success', 2400);
        }
        return;
      }
    }

    const numberNode = event.target.closest('.wire-number');
    if (!numberNode) {
      onNoteDoubleClick(event);
      return;
    }

    const owner = numberNode.closest('.wire-node');
    if (!owner) return;

    event.preventDefault();
    if (Editor.resetWireLabel(owner.dataset.id)) {
      toast('Número del cable devuelto a su sitio automático', 'success', 2200);
    }
  }

  function onPointerMove(event) {
    if (state.drag && event.pointerId === state.drag.pointerId) {
      moveDrag(event);
      return;
    }

    if (state.wiring) {
      const over = event.target.closest ? event.target.closest('.terminal-hit') : null;
      const cable = !over && event.target.closest ? event.target.closest('.wire-node') : null;
      state.wiring.cursor = worldPoint(event);
      state.wiring.target = over
        ? { component: over.dataset.component, terminal: over.dataset.terminal }
        : (cable ? { wire: cable.dataset.id } : null);
      Editor.scheduleRender();
      return;
    }

    if (state.marquee && event.pointerId === state.marquee.pointerId) {
      state.marquee.current = worldPoint(event);
      Editor.scheduleRender();
      return;
    }

    if (state.placing) {
      state.ghost = worldPoint(event);
      Editor.scheduleRender();
    }
  }

  function moveDrag(event) {
    if (state.drag.kind === 'label') {
      moveLabelDrag(event);
      return;
    }

    if (state.drag.kind === 'measure') {
      moveMeasureDrag(event);
      return;
    }

    const screenX = event.clientX - state.drag.startX;
    const screenY = event.clientY - state.drag.startY;

    if (!state.drag.moved && Math.abs(screenX) < 3 && Math.abs(screenY) < 3) return;

    if (!state.drag.moved) {
      state.drag.moved = true;
      Editor.pushHistory();
    }

    const point = worldPoint(event);
    const dx = point.x - state.drag.startWorld.x;
    const dy = point.y - state.drag.startWorld.y;
    const next = state.drag.origins.map(function (origin) {
      return {
        id: origin.id,
        x: Render.snap(origin.x + dx),
        y: Render.snap(origin.y + dy)
      };
    });

    let guides = [];

    if (next.length === 1) {
      const component = Editor.findComponent(next[0].id);
      if (component) {
        const magnet = Editor.magnetOffset(component, next[0].x, next[0].y);
        next[0].x += magnet.dx;
        next[0].y += magnet.dy;
        guides = magnet.guides;
      }
    }

    state.guides = guides;

    next.forEach(function (item) {
      const target = Editor.findMovable(item.id);
      if (!target) return;
      target.x = item.x;
      target.y = item.y;
    });

    Editor.scheduleRender();
  }

  function onPointerUp(event) {
    if (state.drag && event.pointerId === state.drag.pointerId) {
      const moved = state.drag.moved;
      const kind = state.drag.kind;
      state.drag = null;
      state.guides = [];

      try {
        core.svg.releasePointerCapture(event.pointerId);
      } catch (error) {
        // La captura ya pudo haberse liberado.
      }

      /* Mover no cambia la electricidad: ningún motivo detiene la simulación. */
      if (moved) {
        Editor.render();
        Editor.emitChange(kind === 'items' ? 'move' : kind);
        Editor.emitStatus();
      }
      return;
    }

    if (state.marquee && event.pointerId === state.marquee.pointerId) {
      finishMarquee();
    }
  }

  function onContextMenu(event) {
    event.preventDefault();
    if (state.wiring || state.placing) core.cancelTransient();
  }

  /* Marquesina ------------------------------------------------------------- */
  function startMarquee(event) {
    if (!event.shiftKey) {
      state.selection = [];
      Editor.emitSelection();
      Editor.emitStatus();
    }

    const point = worldPoint(event);
    state.marquee = {
      pointerId: event.pointerId,
      start: point,
      current: point,
      base: state.selection.slice(),
      additive: event.shiftKey
    };

    try {
      core.svg.setPointerCapture(event.pointerId);
    } catch (error) {
      // Igual que en el arrastre: no es imprescindible.
    }

    Editor.scheduleRender();
  }

  function finishMarquee() {
    const rect = Editor.marqueeRect();
    const marquee = state.marquee;
    state.marquee = null;

    if (!rect || (rect.w < 4 && rect.h < 4)) {
      Editor.applySelection([]);
      return;
    }

    const hits = state.project.components.filter(function (component) {
      return Render.rectsIntersect(Render.bounds(component), rect);
    }).map(function (component) {
      return component.id;
    }).concat(state.project.notes.filter(function (note) {
      return Render.rectsIntersect(Render.noteBox(note), rect);
    }).map(function (note) {
      return note.id;
    }));

    Editor.applySelection(marquee.additive ? marquee.base.concat(hits) : hits);
  }

  handlers.pointerDown = onPointerDown;
  handlers.pointerMove = onPointerMove;
  handlers.pointerUp = onPointerUp;
  handlers.doubleClick = onDoubleClick;
  handlers.contextMenu = onContextMenu;
})(window);
