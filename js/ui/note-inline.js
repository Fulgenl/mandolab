/* ==========================================================================
   MandoLab · escribir notas sobre el lienzo (fase 69)
   Un <textarea> colocado justo encima de la nota, con su misma letra y al zoom
   de la vista. Se aplica al escribir y se cierra con Esc o al pulsar fuera.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const Editor = CADE.Editor;
  const Render = CADE.EditorRender;
  const bus = CADE.util.bus;
  const PAD = 6;

  let field = null;
  let editing = null;

  function place() {
    const note = editing && Editor.findNote(editing);
    if (!note) {
      close();
      return;
    }

    const view = CADE.Canvas.getView();
    const box = Render.noteBox(note);
    const style = Render.noteStyle(note);
    /* Sitio de sobra a la derecha para la letra que está por llegar. */
    const width = Math.max(130, box.w + style.size * 2);
    const px = function (value) { return value * view.zoom + 'px'; };

    Object.assign(field.style, {
      left: view.x + note.x * view.zoom + 'px',
      top: view.y + note.y * view.zoom + 'px',
      width: px(width),
      height: px(field.value.split('\n').length * style.line + PAD * 2),
      padding: px(PAD),
      fontSize: px(style.size),
      lineHeight: px(style.line),
      fontWeight: style.bold ? '700' : '400'
    });
  }

  function open(id) {
    const note = Editor.findNote(id);
    if (!field || !note) return false;

    editing = id;
    field.value = note.text;
    field.hidden = false;
    place();
    field.focus({ preventScroll: true });
    field.select();
    return true;
  }

  function close() {
    if (!editing) return;
    editing = null;
    field.hidden = true;
    if (document.activeElement === field) field.blur();
  }

  function onKeyDown(event) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    close();
  }

  function init() {
    const area = document.getElementById('canvas-area');
    if (!area || field) return;

    field = document.createElement('textarea');
    field.className = 'note-inline';
    field.dataset.note = 'inline';
    field.maxLength = CADE.io.project.noteMax;
    field.spellcheck = false;
    field.placeholder = 'Escribe la nota';
    field.setAttribute('aria-label', 'Texto de la nota');
    field.hidden = true;
    area.append(field);

    field.addEventListener('input', function () {
      if (!editing) return;
      Editor.updateNote(editing, { text: field.value });
      place();
    });
    field.addEventListener('blur', close);
    field.addEventListener('keydown', onKeyDown);
    /* Seleccionar texto con el ratón no debe mover la vista. */
    field.addEventListener('pointerdown', function (event) { event.stopPropagation(); });

    bus.on('view:change', function () { if (editing) place(); });
    bus.on('editor:selection', function () {
      if (editing && Editor.state.selection.indexOf(editing) === -1) close();
    });
  }

  CADE.NoteInline = { init: init, open: open, close: close, editing: function () { return editing; } };
})(window);
