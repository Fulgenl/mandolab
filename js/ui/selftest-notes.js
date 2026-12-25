/* MandoLab · comprobaciones de los rótulos y notas libres (fase 67) */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };

  function assert(condition, message) {
    if (!condition) throw new Error(message);
  }

  function sample(notes) {
    return {
      format: 'mandolab',
      version: 1,
      meta: { name: 'Notas de prueba' },
      components: [
        { id: 'c-1', type: 'lampara', x: 100, y: 100, rotation: 0, label: 'H1', props: {} }
      ],
      wires: [],
      notes: notes
    };
  }

  function checkFormat() {
    const io = CADE.io.project;
    const clean = io.normalize(sample([
      { id: 'n-1', x: 40, y: 300, text: 'Uno\r\nDos', kind: 'rotulo' },
      { id: 'n-1', x: 40, y: 400, text: 'Repetida', kind: 'raro' },
      { id: 'c-1', x: 40, y: 500, text: 'Con id de pieza' },
      { id: 'n-2', x: 0, y: 0, text: '   ' },
      { id: 'n-3', x: 0, y: 0, text: 7 },
      null,
      { id: 'n-4', x: 'mal', y: 60, text: 'x'.repeat(io.noteMax + 50) }
    ])).notes;

    assert(clean.length === 4, 'Las notas vacías o rotas no se descartan');
    assert(clean[0].text === 'Uno\nDos' && clean[0].kind === 'rotulo', 'La nota no conserva líneas y tamaño');
    assert(clean[1].kind === 'nota', 'Un tamaño desconocido debe quedar en nota');
    assert(clean[3].text.length === io.noteMax && clean[3].x === 0, 'El texto o la posición no se sanean');

    const ids = clean.map(function (note) { return note.id; }).concat('c-1');
    assert(new Set(ids).size === ids.length, 'Dos elementos comparten identificador');

    const old = sample();
    delete old.notes;
    assert(io.normalize(old).notes.length === 0, 'Un proyecto anterior debe abrirse sin notas');

    const back = io.parse(io.serialize(io.normalize(sample([
      { id: 'n-1', x: 40, y: 300, text: 'Ida y vuelta', kind: 'nota' }
    ]))));
    assert(back.notes.length === 1 && back.notes[0].text === 'Ida y vuelta', 'La nota no sobrevive al JSON');
  }

  function checkEditor() {
    const Editor = CADE.Editor;
    const find = Editor.findNote;
    const reasons = [];

    Editor.load(CADE.io.project.normalize(sample([])));
    const off = CADE.bus.on('editor:change', function (event) {
      reasons.push(event && event.reason);
    });

    try {
      /* Crear y escribir es un solo paso de historial. */
      const note = Editor.addNote(207, 293);
      assert(note.x === 200 && note.y === 300, 'La nota no cae en la rejilla');
      assert(Editor.selection().notes.length === 1, 'La nota nueva no queda seleccionada');
      Editor.updateNote(note.id, { text: 'Cu' });
      Editor.updateNote(note.id, { text: 'Cuadro' });
      Editor.undo();
      assert(!find(note.id), 'Un deshacer no retira la nota recién escrita');
      Editor.redo();
      assert(find(note.id) && find(note.id).text === 'Cuadro', 'Rehacer no devuelve la nota con su texto');

      Editor.applySelection([note.id]);
      Editor.nudge(20, 0);
      assert(find(note.id).x === 220, 'Las flechas no mueven la nota');
      const box = Editor.selectionBox();
      assert(box && box.x === 220 && box.width > 20, 'La nota no se puede encuadrar');

      Editor.copySelection();
      Editor.pasteClipboard();
      const copy = Editor.selection().notes[0];
      assert(Editor.project().notes.length === 2 && copy.id !== note.id && copy.text === 'Cuadro',
        'La copia de la nota no es independiente');
      Editor.deleteSelection();
      assert(Editor.project().notes.length === 1, 'La copia no se borra');
      /* Deshacer sí para el reloj, como siempre; lo demás no debe hacerlo. */
      assert(reasons.every(function (reason) { return ['note', 'nudge', 'history'].indexOf(reason) !== -1; }),
        'Un cambio de notas detendría la simulación: ' + reasons.join(', '));

      /* Una nota sin texto se retira al dejarla y no deja rastro. */
      const past = Editor.state.history.past.length;
      const blank = Editor.addNote(400, 400);
      Editor.applySelection([]);
      assert(!find(blank.id) && Editor.state.history.past.length === past,
        'La nota vacía deja restos en el esquema o en el historial');

      Editor.selectAll();
      assert(Editor.selection().ids.length === 2, 'Seleccionar todo no incluye la nota');
    } finally {
      off();
      Editor.reset();
    }
  }

  async function checkExport() {
    const exporter = CADE.io.exporter;
    const project = CADE.io.project.normalize(sample([
      { id: 'n-1', x: 600, y: 500, text: 'Línea <uno>\nLínea dos', kind: 'rotulo' }
    ]));
    const plain = exporter.build(CADE.io.project.normalize(sample([])), { frame: false });
    const built = exporter.build(project, { frame: false });

    assert(built.svg.indexOf('Línea &lt;uno&gt;') !== -1, 'El texto no sale o no se escapa en el SVG');
    assert((built.svg.match(/class="note-text/g) || []).length === 2, 'Cada línea debe ser un texto');
    assert(built.width > plain.width && built.height > plain.height, 'La nota queda fuera de la hoja');

    const blob = await exporter.pdf(built.svg, built.width, built.height, 1, 'Notas');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let raw = '';
    bytes.forEach(function (byte) { raw += String.fromCharCode(byte); });
    assert(raw.indexOf('nea dos') !== -1, 'El texto de la nota no se puede buscar en el PDF');
    assert(raw.indexOf('/XObject') === -1, 'El PDF con notas debe seguir siendo vectorial');
  }

  tests.checks.push({
    name: 'Rótulos y notas sobre el esquema',
    run: async function () {
      checkFormat();
      checkEditor();
      await checkExport();
      return 'se escriben, se mueven, se copian, se deshacen y salen en JSON, SVG y PDF';
    }
  });
})(window);
