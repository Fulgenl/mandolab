/* ==========================================================================
   MandoLab · páginas en el editor (fase 71)
   Pestañas bajo el lienzo: cambiar, añadir, renombrar (doble clic o F2) y
   quitar páginas. Cambiar de página no es un cambio del esquema: no se
   deshace ni detiene la simulación.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const Pages = CADE.Pages;
  const Editor = CADE.Editor;
  const state = Editor.state;
  let bar = null;
  let renaming = -1;

  function saveView() {
    if (!CADE.Canvas || !bar) return;
    const view = CADE.Canvas.getView();
    state.project.view = { x: view.x, y: view.y, zoom: view.zoom };
  }

  function showView() {
    if (CADE.Canvas && bar) CADE.Canvas.setView(state.project.view);
  }

  /* Suelta lo que estuviera a medias: un cable no puede cambiar de página. */
  function settle() {
    if (Editor.cancel) Editor.cancel();
    Editor.applySelection([]);
  }

  function shown() {
    state.simSignature = { components: '', wires: '' };
    showView();
    Editor.render();
    Editor.emitSelection();
    Editor.emitStatus();
    refresh();
    utils.bus.emit('page:change', { page: Pages.current(state.project) });
  }

  function goPage(index) {
    if (index === Pages.current(state.project)) return false;
    if (index < 0 || index >= Pages.count(state.project)) return false;
    settle();
    saveView();
    Pages.activate(state.project, index);
    shown();
    return true;
  }

  function addPage() {
    if (Pages.count(state.project) >= Pages.max) {
      CADE.UI.toast('Un proyecto admite ' + Pages.max + ' páginas como máximo.', 'warning');
      return false;
    }
    settle();
    saveView();
    Editor.pushHistory();
    Pages.activate(state.project, Pages.add(state.project, utils.uid('p')));
    shown();
    Editor.emitChange('page');
    return true;
  }

  function removePage() {
    if (Pages.count(state.project) < 2) return false;
    settle();
    const name = Pages.nameOf(state.project, Pages.current(state.project));
    const electric = state.project.components.length > 0;
    Editor.pushHistory();
    Pages.removeCurrent(state.project);
    shown();
    Editor.emitChange(electric ? 'delete' : 'page');
    if (CADE.UI && CADE.UI.toast) {
      CADE.UI.toast('«' + name + '» eliminada. Ctrl+Z la recupera.', 'info', 5000);
    }
    return true;
  }

  function renamePage(index, name) {
    const clean = String(name == null ? '' : name).trim();
    if (!clean || clean === Pages.nameOf(state.project, index)) return false;
    Editor.pushHistory();
    if (!Pages.rename(state.project, index, clean)) return false;
    Editor.emitChange('page');
    return true;
  }

  /* Lleva a la página donde está un elemento, si no es la que se ve. */
  function showPageOf(id) {
    const index = Pages.pageOf(state.project, id);
    if (index < 0) return false;
    goPage(index);
    return true;
  }

  /* Pestañas ---------------------------------------------------------------- */
  function button(className, text, label) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = className;
    node.textContent = text;
    if (label) {
      node.title = label;
      node.setAttribute('aria-label', label);
    }
    return node;
  }

  function nameField(index) {
    const field = document.createElement('input');
    let done = false;
    field.className = 'page-name';
    field.maxLength = 40;
    field.value = Pages.nameOf(state.project, index);
    field.setAttribute('aria-label', 'Nombre de la página');

    function finish(keep) {
      if (done) return;
      done = true;
      renaming = -1;
      if (keep) renamePage(index, field.value);
      refresh();
    }

    field.addEventListener('blur', function () { finish(true); });
    field.addEventListener('keydown', function (event) {
      event.stopPropagation();
      if (event.key === 'Enter') finish(true);
      if (event.key === 'Escape') finish(false);
    });
    return field;
  }

  function tabNode(index, active) {
    if (index === renaming) return nameField(index);
    const tab = button('page-tab', Pages.nameOf(state.project, index));
    tab.dataset.page = index;
    tab.title = 'Doble clic para cambiar el nombre';
    if (active) tab.setAttribute('aria-current', 'page');
    return tab;
  }

  function toolNode(text, label, act) {
    const node = button('page-tool', text, label);
    node.dataset.pageAct = act;
    return node;
  }

  function refresh() {
    if (!bar) return;
    const total = Pages.count(state.project);
    const nodes = [];

    if (total > 1) {
      for (let index = 0; index < total; index += 1) {
        nodes.push(tabNode(index, index === Pages.current(state.project)));
      }
      nodes.push(toolNode('×', 'Quitar esta página', 'remove'));
    }
    nodes.push(toolNode(total > 1 ? '+' : '+ Página', 'Añadir una página', 'add'));
    bar.replaceChildren.apply(bar, nodes);

    const field = bar.querySelector('.page-name');
    const current = bar.querySelector('[aria-current]');
    if (field) {
      field.focus();
      field.select();
    } else if (current) {
      current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  function startRename(tab) {
    if (!tab) return;
    renaming = Number(tab.dataset.page);
    refresh();
  }

  function init() {
    bar = document.getElementById('pages');
    if (!bar) return;

    /* La pestaña que ya se ve no se redibuja: el doble clic necesita que el
       botón siga siendo el mismo entre los dos clics. */
    bar.addEventListener('click', function (event) {
      const tab = event.target.closest('[data-page]');
      const act = event.target.closest('[data-page-act]');
      if (tab) goPage(Number(tab.dataset.page));
      else if (act) (act.dataset.pageAct === 'add' ? addPage : removePage)();
    });
    bar.addEventListener('dblclick', function (event) {
      startRename(event.target.closest('[data-page]') || bar.querySelector('[aria-current]:hover'));
    });
    bar.addEventListener('keydown', function (event) {
      if (event.key === 'F2') startRename(event.target.closest('[data-page]'));
    });
    utils.bus.on('editor:change', function (detail) {
      const reasons = ['load', 'new', 'history', 'page', 'delete'];
      if (reasons.indexOf(detail && detail.reason) !== -1) refresh();
    });
    refresh();
  }

  Editor.goPage = goPage;
  Editor.addPage = addPage;
  Editor.removePage = removePage;
  Editor.renamePage = renamePage;
  Editor.showPageOf = showPageOf;
  CADE.PagesUI = { init: init, refresh: refresh };
})(window);
