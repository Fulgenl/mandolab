/* ==========================================================================
   MandoLab · ficha «Nota» del inspector (fase 67)
   Markup y eventos del texto, el tamaño y la posición de una nota. Completa
   `CADE.InspectorCards`; inspector.js decide cuándo toca enseñarla.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const esc = CADE.util.escapeHtml;

  function noteCard(note) {
    const title = note.kind === 'rotulo';

    /* El salto tras <textarea> lo descarta el navegador: protege una primera
       línea vacía escrita a propósito. */
    return '<h3 class="card-title">Nota</h3>' +
      '<label class="field">' +
        '<span>Texto</span>' +
        '<textarea data-note="text" data-id="' + esc(note.id) + '" rows="4" maxlength="' +
          CADE.io.project.noteMax + '" placeholder="Escribe la nota" ' +
          'aria-label="Texto de la nota">\n' + esc(note.text) + '</textarea>' +
      '</label>' +
      '<label class="field">' +
        '<span>Tamaño</span>' +
        '<select data-note="kind" aria-label="Tamaño de la nota">' +
          '<option value="nota"' + (title ? '' : ' selected') + '>Nota</option>' +
          '<option value="rotulo"' + (title ? ' selected' : '') + '>Rótulo grande</option>' +
        '</select>' +
      '</label>' +
      '<div class="field-row">' +
        '<label class="field"><span>X</span>' +
          '<input type="number" step="20" data-note="x" value="' + esc(note.x) +
          '" aria-label="Posición X"></label>' +
        '<label class="field"><span>Y</span>' +
          '<input type="number" step="20" data-note="y" value="' + esc(note.y) +
          '" aria-label="Posición Y"></label>' +
      '</div>' +
      '<div class="selection-actions">' +
        '<button class="btn btn--sm" type="button" data-act="frame" title="Centra la vista y ajusta el zoom a esta nota">Encuadrar en la vista</button>' +
        '<button class="btn btn--sm btn--danger" type="button" data-act="delete">Eliminar</button>' +
      '</div>' +
      '<p class="card-hint">Sale también en SVG, PNG y PDF. Una nota sin texto se retira sola.</p>';
  }

  /* Mientras se escribe, la ficha no se reconstruye: se perdería el cursor.
     Devuelve true si el campo de esa nota tiene el foco. */
  function isWriting(note) {
    const field = document.activeElement;
    if (!field || !field.dataset || field.dataset.note !== 'text') return false;
    if (field.dataset.id !== note.id) return false;
    if (field.value !== note.text) field.value = note.text;
    return true;
  }

  function currentNote() {
    const selection = CADE.Editor.selection();
    return selection.ids.length === 1 && selection.notes.length === 1 ? selection.notes[0] : null;
  }

  /* El texto se aplica al escribir; el resto, al confirmar el campo. */
  function onNoteInput(event) {
    if (event.target.dataset.note !== 'text') return;
    CADE.Editor.updateNote(event.target.dataset.id, { text: event.target.value });
  }

  function onNoteChange(event) {
    const field = event.target.dataset.note;
    const note = currentNote();
    if (!field || field === 'text' || !note) return;

    const value = event.target.value;
    const patch = {};
    if (field === 'kind' || value.trim() !== '') patch[field] = value;
    if (!CADE.Editor.updateNote(note.id, patch)) CADE.Inspector.refresh();
  }

  Object.assign(CADE.InspectorCards, {
    noteCard: noteCard,
    noteIsWriting: isWriting,
    onNoteInput: onNoteInput,
    onNoteChange: onNoteChange
  });
})(window);
