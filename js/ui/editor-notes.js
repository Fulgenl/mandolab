/* ==========================================================================
   MandoLab · notas del editor (fase 67)
   Rótulos y notas libres: crear, escribir, mover y retirar. Viven en
   `project.notes` como { id, x, y, text, kind } y no tienen electricidad:
   ninguno de sus cambios detiene la simulación (motivo 'note').
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const Render = CADE.EditorRender;
  const Editor = CADE.Editor = CADE.Editor || {};
  const state = Editor.state;

  /* Nota recién creada: mientras se escribe por primera vez no apunta más
     historial, así un solo deshacer la retira entera. */
  let fresh = null;

  function notes() {
    if (!Array.isArray(state.project.notes)) state.project.notes = [];
    return state.project.notes;
  }

  function lastSnapshot() {
    const past = state.history.past;
    return past[past.length - 1];
  }

  function isFresh(id) {
    return Boolean(fresh && fresh.id === id && fresh.snapshot === lastSnapshot());
  }

  function findNote(id) {
    return notes().find(function (note) { return note.id === id; }) || null;
  }

  function selectedNotes() {
    return notes().filter(function (note) {
      return state.selection.indexOf(note.id) !== -1;
    });
  }

  /* Lo que se arrastra y se mueve con las flechas: piezas y notas. */
  function movableSelection() {
    return Editor.selectedComponents().concat(selectedNotes());
  }

  function findMovable(id) {
    return Editor.findComponent(id) || findNote(id);
  }

  /* Crear ------------------------------------------------------------------ */
  function addNote(x, y, options) {
    const opts = options || {};
    const limit = CADE.io.project.noteMax;

    Editor.pushHistory();

    const note = {
      id: utils.uid('n'),
      x: Render.snap(x),
      y: Render.snap(y),
      text: String(opts.text || '').slice(0, limit),
      kind: opts.kind === 'rotulo' ? 'rotulo' : 'nota'
    };

    notes().push(note);
    fresh = { id: note.id, snapshot: lastSnapshot() };
    Editor.applySelection([note.id]);
    Editor.emitChange('note');
    return note;
  }

  /* Botón de la barra y tecla N: nace en el centro de lo que se ve. */
  function newNote() {
    const svg = document.getElementById('lienzo');
    if (!svg) return null;

    const rect = svg.getBoundingClientRect();
    const center = CADE.Canvas.screenToWorld(
      rect.left + rect.width / 2, rect.top + rect.height / 2
    );
    const point = { x: Render.snap(center.x - 60), y: Render.snap(center.y - 20) };

    /* Varias notas seguidas no se amontonan en el mismo punto. */
    while (notes().some(function (note) { return note.x === point.x && note.y === point.y; })) {
      point.x += 20;
      point.y += 20;
    }

    return createAt(point);
  }

  function createAt(point) {
    Editor.cancel();
    if (CADE.Layout && CADE.Layout.dismissWelcome) CADE.Layout.dismissWelcome();

    const note = addNote(point.x, point.y);
    editNote(note.id);
    return note;
  }

  /* Abre el texto de la nota sobre el propio lienzo. */
  function editNote(id) {
    if (!findNote(id)) return false;
    if (state.selection.length !== 1 || state.selection[0] !== id) Editor.selectOnly(id);
    return Boolean(CADE.NoteInline && CADE.NoteInline.open(id));
  }

  /* Cambiar ---------------------------------------------------------------- */
  function cleanPatch(note, patch) {
    const clean = {};

    if ('text' in patch) clean.text = String(patch.text).slice(0, CADE.io.project.noteMax);
    if ('kind' in patch) clean.kind = patch.kind === 'rotulo' ? 'rotulo' : 'nota';
    ['x', 'y'].forEach(function (axis) {
      if (axis in patch && Number.isFinite(Number(patch[axis]))) {
        clean[axis] = Render.snap(patch[axis]);
      }
    });

    Object.keys(clean).forEach(function (key) {
      if (clean[key] === note[key]) delete clean[key];
    });
    return clean;
  }

  function updateNote(id, patch) {
    const note = findNote(id);
    if (!note || !patch) return false;

    const clean = cleanPatch(note, patch);
    const keys = Object.keys(clean);
    if (!keys.length) return false;

    if (!(isFresh(id) && 'text' in clean)) {
      Editor.pushHistory('note:' + id + ':' + keys.sort().join(','));
    }

    Object.assign(note, clean);
    Editor.render();
    Editor.emitChange('note');
    Editor.emitStatus();
    return true;
  }

  /* Una nota sin texto no se ve: al dejar de estar seleccionada se retira. Si
     nunca llegó a escribirse, tampoco deja un paso vacío en el historial. */
  function pruneBlank() {
    const before = notes();
    const kept = before.filter(function (note) {
      return !Render.noteIsBlank(note) || state.selection.indexOf(note.id) !== -1;
    });
    if (kept.length === before.length) return;

    before.forEach(function (note) {
      if (kept.indexOf(note) === -1 && isFresh(note.id)) {
        state.history.past.pop();
        fresh = null;
      }
    });

    state.project.notes = kept;
    Editor.render();
    Editor.emitChange('note');
  }

  utils.bus.on('editor:selection', pruneBlank);

  /* API compartida --------------------------------------------------------- */
  Editor.findNote = findNote;
  Editor.selectedNotes = selectedNotes;
  Editor.movableSelection = movableSelection;
  Editor.findMovable = findMovable;
  Editor.addNote = addNote;
  Editor.newNote = newNote;
  Editor.createNoteAt = createAt;
  Editor.editNote = editNote;
  Editor.updateNote = updateNote;
})(window);
