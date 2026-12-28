/* ==========================================================================
   MandoLab · diálogo «Programa del autómata»
   Texto a la izquierda, contactos a la derecha. El programa se guarda en la
   pieza al salir del texto o al cerrar, y se puede deshacer.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const esc = CADE.util.escapeHtml;
  let dialog = null;
  let current = null;
  let shown = '';

  function byId(id) { return document.getElementById(id); }

  function piece() { return current ? CADE.Editor.findComponent(current) : null; }

  /* Valores del último ciclo, solo con la simulación empezada. */
  function bitsOf(id) {
    const info = CADE.Simulation.state();
    const control = info.started && info.sim && info.sim.controls && info.sim.controls[id];
    return control && control.plc && control.plc.run ? control.plc.bits : null;
  }

  function errorList(errors) {
    return errors.map(function (error) {
      return '<li><b>Línea ' + error.line + '</b> <span>' + esc(error.text) + '</span></li>';
    }).join('');
  }

  function render() {
    if (!dialog || !dialog.open || !current) return;
    const program = CADE.engine.plcLang.compile(byId('plc-text').value);
    const html = program.rungs.length
      ? CADE.Ladder.svg(program.rungs, bitsOf(current))
      : '<p class="card-hint">Escribe una línea para ver su dibujo.</p>';
    const errors = errorList(program.errors);
    if (html + errors === shown) return;
    shown = html + errors;
    byId('plc-ladder').innerHTML = html;
    byId('plc-errors').innerHTML = errors;
    byId('plc-errors').hidden = !errors;
  }

  function save() {
    const component = piece();
    const text = CADE.ProjectExtra.text('program', byId('plc-text').value);
    if (!component || CADE.engine.plc.programOf(component) === text) return;
    CADE.Editor.updateComponent(component.id, { props: { program: text } });
  }

  function open(id) {
    current = id;
    const component = piece();
    if (!component || !dialog) return;
    shown = '';
    byId('plc-name').textContent = component.label;
    byId('plc-text').value = CADE.engine.plc.programOf(component);
    CADE.Archive.openDialog('dlg-plc');
    render();
  }

  function onClick(event) {
    const button = event.target.closest('[data-plc]');
    if (button) open(button.dataset.plc);
    const example = event.target.closest('[data-plc-example]');
    if (!example || !dialog.contains(example)) return;
    const text = byId('plc-text');
    text.value = (text.value.replace(/\s+$/, '') + '\n' + example.dataset.plcExample).replace(/^\n/, '');
    save();
    render();
  }

  function init() {
    dialog = byId('dlg-plc');
    if (!dialog) return;
    document.addEventListener('click', onClick);
    byId('plc-text').addEventListener('input', render);
    byId('plc-text').addEventListener('change', save);
    dialog.addEventListener('close', function () { save(); current = null; });
  }

  CADE.PlcUI = { open: open, render: render, bitsOf: bitsOf };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
