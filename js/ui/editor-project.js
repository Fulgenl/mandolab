/* ==========================================================================
   MandoLab · proyecto del editor (fase 8, dividido en la fase 66)
   Estado en memoria, acciones sobre la selección, apertura y cierre de
   proyectos y deshacer/rehacer por instantáneas. El modelo (piezas, valores,
   obstáculos y cables) vive en editor-model.js, copiar y pegar en
   editor-clipboard.js, el cajetín en editor-sheet.js, el dibujo en
   editor-view.js y los gestos en editor.js; todos comparten CADE.Editor.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const Render = CADE.EditorRender;
  const Editor = CADE.Editor = CADE.Editor || {};

  const GRID = 20;
  const MAX_HISTORY = 60;
  /* Los cambios seguidos sobre lo mismo (flechas, un campo que se retoca)
     comparten una sola instantánea: deshacer no va letra a letra. */
  const COALESCE_MS = 900;

  /* Las hojas estándar y las medidas propias guardadas viven en hojas.js
     (CADE.Sheets, fase 59); aquí solo se exponen en el editor. */

  const state = {
    project: emptyProject(),
    selection: [],
    placing: null,
    wiring: null,
    drag: null,
    marquee: null,
    ghost: null,
    drop: null,
    guides: [],
    sim: null,
    simSignature: { components: '', wires: '' },
    history: { past: [], future: [] }
  };

  let lastPush = { key: '', time: 0 };

  function emptyProject() {
    const now = new Date().toISOString();
    return {
      format: 'mandolab',
      version: 1,
      meta: { name: 'Sin título', created: now, modified: now },
      view: { x: 80, y: 80, zoom: 1 },
      components: [],
      wires: [],
      notes: []
    };
  }

  /* Acciones --------------------------------------------------------------- */
  function deviceKey(value) {
    return String(value || '').trim().toUpperCase();
  }

  function updateComponent(id, patch) {
    const component = Editor.findComponent(id);
    if (!component || !patch) return;

    const keys = Object.keys(patch);
    if (!keys.length) return;

    const oldLabel = component.label;
    Editor.pushHistory('edit:' + id + ':' + keys.slice().sort().join(','));

    keys.forEach(function (key) {
      if (key === 'props') {
        component.props = Object.assign({}, component.props || {}, patch.props || {});
      } else if (key === 'x' || key === 'y') {
        component[key] = Render.snap(patch[key]);
      } else if (key === 'rotation') {
        component.rotation = (Number(patch[key]) % 360 + 360) % 360;
      } else {
        component[key] = String(patch[key]);
      }
    });

    /* Renombrar una bobina o un temporizador arrastra a sus contactos. */
    if ('label' in patch) {
      const oldDevice = deviceKey(oldLabel);
      const newLabel = component.label;

      if (Editor.isCoil(component.type)) {
        component.device = newLabel;
        Editor.whole().components.forEach(function (item) {
          if (item !== component && deviceKey(item.device) === oldDevice) {
            item.device = newLabel;
          }
        });
      } else if (deviceKey(component.device) === oldDevice) {
        component.device = newLabel;
      }

      /* Los dos contactos de un pulsador importado comparten cabezal: el
         renombrado tiene que alcanzar a los dos o se separarían. */
      if (component.props && deviceKey(component.props.head) === oldDevice) {
        Editor.whole().components.forEach(function (item) {
          if (item.props && deviceKey(item.props.head) === oldDevice) {
            item.props.head = newLabel;
          }
        });
      }
    }

    Editor.render();
    Editor.emitSelection();
    Editor.emitChange('edit');
    Editor.emitStatus();
  }

  function rotateSelection() {
    const components = Editor.selectedComponents();
    if (!components.length) return;

    Editor.pushHistory();
    components.forEach(function (component) {
      component.rotation = (Number(component.rotation) + 90) % 360;
    });

    Editor.render();
    Editor.emitSelection();
    Editor.emitChange('rotate');
    Editor.emitStatus();
  }

  function deleteSelection() {
    const componentIds = Editor.selectedComponents().map(function (component) {
      return component.id;
    });
    const wireIds = Editor.selectedWires().map(function (wire) {
      return wire.id;
    });

    const noteIds = Editor.selectedNotes().map(function (note) {
      return note.id;
    });
    const electric = componentIds.length > 0 || wireIds.length > 0;

    if (!electric && !noteIds.length) return;

    Editor.pushHistory();

    state.project.notes = state.project.notes.filter(function (note) {
      return noteIds.indexOf(note.id) === -1;
    });

    state.project.components = state.project.components.filter(function (component) {
      return componentIds.indexOf(component.id) === -1;
    });

    state.project.wires = state.project.wires.filter(function (wire) {
      if (wireIds.indexOf(wire.id) !== -1) return false;
      if (wire.from && componentIds.indexOf(wire.from.component) !== -1) return false;
      if (wire.to && componentIds.indexOf(wire.to.component) !== -1) return false;
      return true;
    });

    state.selection = [];
    Editor.render();
    Editor.emitSelection();
    /* Borrar solo notas no cambia el circuito: la simulación sigue. */
    Editor.emitChange(electric ? 'delete' : 'note');
    Editor.emitStatus();
  }

  function nudge(dx, dy) {
    const items = Editor.movableSelection();
    if (!items.length) return;

    Editor.pushHistory('nudge:' + items.map(function (item) {
      return item.id;
    }).join(','));

    items.forEach(function (item) {
      item.x = Render.snap(item.x + dx);
      item.y = Render.snap(item.y + dy);
    });

    Editor.render();
    Editor.emitSelection();
    Editor.emitChange('nudge');
  }

  /* Proyecto --------------------------------------------------------------- */
  /* Reemplaza el proyecto entero (abrir o empezar de cero). Se vacía el
     historial a propósito: deshacer no debe devolver un esquema anterior. */
  function loadProject(project, reason) {
    if (!project || !Array.isArray(project.components) || !Array.isArray(project.wires)) {
      throw new Error('El proyecto no tiene componentes ni cables válidos.');
    }

    if (CADE.Simulation && typeof CADE.Simulation.stop === 'function') {
      CADE.Simulation.stop();
    }

    state.project = project;
    if (!Array.isArray(project.notes)) project.notes = [];
    state.selection = [];
    state.placing = null;
    state.wiring = null;
    state.drag = null;
    state.marquee = null;
    state.ghost = null;
    state.drop = null;
    state.guides = [];
    state.sim = null;
    state.simSignature = { components: '', wires: '' };
    state.history.past = [];
    state.history.future = [];
    lastPush = { key: '', time: 0 };

    if (CADE.Canvas && typeof CADE.Canvas.setView === 'function') {
      CADE.Canvas.setView(project.view);
    }

    Editor.render();
    syncHistoryButtons();
    Editor.emitSelection();
    Editor.emitMode();
    Editor.emitChange(reason || 'load');
    Editor.emitStatus();
  }

  function resetProject() {
    loadProject(emptyProject(), 'new');
  }

  function renameProject(name) {
    const clean = String(name == null ? '' : name).trim().slice(0, 60);
    if (!clean) return;
    state.project.meta.name = clean;
    /* El título del cajetín acompaña al nombre nuevo si ya existía uno
       (fase 54); un proyecto sin cajetín no gana ninguno. */
    if (state.project.meta.sheet && state.project.meta.sheet.title !== clean) {
      state.project.meta.sheet.title = clean;
    }
    Editor.emitChange('meta');
  }

  /* Número del cable (fase 48): lo devuelve a la colocación automática.
     Si estaba puesto a mano, el cambio se puede deshacer. */
  function resetWireLabel(id) {
    const wire = Editor.findWire(id);
    if (!wire || !wire.label) return false;

    Editor.pushHistory();
    delete wire.label;
    Editor.render();
    Editor.emitChange('label');
    Editor.emitStatus();
    return true;
  }

  /* Lectura de medidas de un cable: el doble clic la oculta o la vuelve a
     mostrar. El arrastre guarda su desplazamiento (editor-pointer.js). */
  function toggleWireMeasure(id) {
    const wire = Editor.findWire(id);
    if (!wire) return null;

    Editor.pushHistory('measure:' + id);
    const next = Object.assign({}, wire.measure || {});
    if (next.hidden) delete next.hidden;
    else next.hidden = true;
    if (next.hidden || next.dx !== undefined) wire.measure = next;
    else delete wire.measure;
    Editor.render();
    Editor.emitChange('measure');
    Editor.emitStatus();
    return Boolean(next.hidden);
  }

  /* Devuelve a la vista todas las lecturas ocultas. */
  function clearHiddenMeasures() {
    const wires = Editor.whole().wires.filter(function (wire) {
      return wire.measure && wire.measure.hidden;
    });
    if (!wires.length) return 0;

    Editor.pushHistory('measure:show');
    wires.forEach(function (wire) {
      const next = Object.assign({}, wire.measure);
      delete next.hidden;
      if (next.dx !== undefined) wire.measure = next;
      else delete wire.measure;
    });
    Editor.render();
    Editor.emitChange('measure');
    Editor.emitStatus();
    return wires.length;
  }

  /* Historial -------------------------------------------------------------- */
  /* Instantánea del proyecto antes de cada cambio. `key` agrupa los cambios
     seguidos sobre lo mismo dentro de COALESCE_MS. */
  function pushHistory(key) {
    const now = Date.now();
    const clean = key || '';

    if (clean && clean === lastPush.key && now - lastPush.time < COALESCE_MS) {
      lastPush.time = now;
      return;
    }

    state.history.past.push(JSON.stringify(state.project));
    if (state.history.past.length > MAX_HISTORY) state.history.past.shift();
    state.history.future = [];
    lastPush = { key: clean, time: now };
    syncHistoryButtons();
  }

  function restore(json) {
    const page = CADE.Pages.current(state.project);

    try {
      state.project = JSON.parse(json);
    } catch (error) {
      return;
    }

    state.placing = null;
    state.wiring = null;
    state.marquee = null;
    state.drag = null;
    state.ghost = null;
    state.drop = null;
    state.guides = [];
    state.selection = state.selection.filter(function (id) {
      return Boolean(Editor.findMovable(id) || Editor.findWire(id));
    });

    /* Deshacer puede llevar a otra página: se recupera también su vista. */
    if (CADE.Pages.current(state.project) !== page && CADE.Canvas) {
      CADE.Canvas.setView(state.project.view);
    }

    lastPush = { key: '', time: 0 };
    Editor.syncModeClass();
    Editor.render();
    Editor.emitMode();
    Editor.emitSelection();
    Editor.emitChange('history');
    Editor.emitStatus();
    syncHistoryButtons();
  }

  function undo() {
    if (!state.history.past.length) return;
    state.history.future.push(JSON.stringify(state.project));
    restore(state.history.past.pop());
  }

  function redo() {
    if (!state.history.future.length) return;
    state.history.past.push(JSON.stringify(state.project));
    restore(state.history.future.pop());
  }

  function syncHistoryButtons() {
    const canUndo = state.history.past.length > 0;
    const canRedo = state.history.future.length > 0;

    utils.qsa('[data-action="undo"]').forEach(function (button) {
      button.disabled = !canUndo;
    });
    utils.qsa('[data-action="redo"]').forEach(function (button) {
      button.disabled = !canRedo;
    });
  }

  /* API compartida --------------------------------------------------------- */
  Editor.grid = GRID;
  Editor.state = state;

  Editor.updateComponent = updateComponent;
  Editor.rotateSelection = rotateSelection;
  Editor.deleteSelection = deleteSelection;
  Editor.nudge = nudge;

  Editor.load = loadProject;
  Editor.reset = resetProject;
  Editor.rename = renameProject;
  Editor.resetWireLabel = resetWireLabel;
  Editor.toggleWireMeasure = toggleWireMeasure;
  Editor.clearHiddenMeasures = clearHiddenMeasures;

  Editor.pushHistory = pushHistory;
  Editor.undo = undo;
  Editor.redo = redo;
  Editor.syncHistoryButtons = syncHistoryButtons;

  Editor.project = function () { return state.project; };
  /* Todas las páginas juntas: para el motor, la lista y la revisión. */
  Editor.whole = function () { return CADE.Pages.whole(state.project); };
  Editor.selection = function () {
    return {
      ids: state.selection.slice(),
      components: Editor.selectedComponents(),
      wires: Editor.selectedWires(),
      notes: Editor.selectedNotes()
    };
  };
})(window);
