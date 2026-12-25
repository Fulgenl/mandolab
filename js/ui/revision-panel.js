/* ==========================================================================
   MandoLab · diálogo «Revisar el esquema» (fase 69)
   Pinta la lista de CADE.Review y lleva a cada pieza. Al ejecutar un esquema
   recién cambiado avisa si hay fallos, sin impedir la simulación.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  let dialog = null;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function row(issue) {
    const item = el('li');
    const body = el(issue.id ? 'button' : 'div', 'review-item is-' + issue.level);

    if (issue.id) {
      body.type = 'button';
      body.dataset.goto = issue.id;
      body.title = 'Verlo en el lienzo';
    }

    body.append(
      el('span', 'review-level', issue.level === 'fallo' ? 'Fallo' : 'Aviso'),
      el('span', 'review-title', issue.title),
      el('span', 'review-detail', issue.detail)
    );
    item.append(body);
    return item;
  }

  function render() {
    const project = CADE.Editor.project();
    const issues = CADE.Review.check(project);
    const list = document.getElementById('review-list');
    const text = document.getElementById('review-summary');

    list.replaceChildren.apply(list, issues.map(row));
    list.hidden = !issues.length;
    text.textContent = !CADE.Editor.whole().components.length
      ? 'El esquema está vacío: coloca alguna pieza y vuelve a revisarlo.'
      : issues.length
        ? CADE.Review.summary(issues) + '. Pulsa una línea para ver la pieza en el lienzo.'
        : 'Todo en orden: no se ha encontrado nada que revisar.';
  }

  function open() {
    render();
    CADE.Archive.openDialog('dlg-review');
  }

  function warn() {
    const fails = CADE.Review.check(CADE.Editor.project()).filter(function (item) {
      return item.level === 'fallo';
    });
    if (!fails.length) return;

    CADE.UI.toast(fails[0].title + ' (' + fails[0].detail + ')' +
      (fails.length > 1 ? ' y ' + (fails.length - 1) + ' más' : '') +
      '. Míralo en «Revisar el esquema».', 'warning', 7000);
  }

  function init() {
    dialog = document.getElementById('dlg-review');
    if (!dialog) return;

    document.addEventListener('click', function (event) {
      if (event.target.closest('[data-action="review"]')) open();
    });

    dialog.addEventListener('click', function (event) {
      const target = event.target.closest('[data-goto]');
      if (!target) return;
      dialog.close();
      CADE.Editor.goTo(target.dataset.goto);
    });

    utils.bus.on('simulation:start', warn);
  }

  CADE.ReviewUI = { init: init, open: open };
})(window);
