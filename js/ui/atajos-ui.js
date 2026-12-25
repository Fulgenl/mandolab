/* ==========================================================================
   MandoLab · editor de atajos (fase 22)
   Pinta la lista del diálogo de ayuda con las teclas actuales, recoge la
   combinación que pulsa el usuario y la guarda. El modelo está en atajos.js.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const Shortcuts = CADE.Shortcuts;
  const utils = CADE.util;

  let dialog = null;
  let listEl = null;
  let errorEl = null;
  let editing = null;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function toast(message, type, duration) {
    if (CADE.Layout && typeof CADE.Layout.toast === 'function') {
      CADE.Layout.toast(message, type, duration);
    }
  }

  /* Lista ------------------------------------------------------------------ */

  function keyMarkup(combo) {
    const parts = Shortcuts.partsOf(combo);
    const fragment = document.createDocumentFragment();

    parts.forEach(function (part, index) {
      if (index) fragment.appendChild(document.createTextNode('+'));
      fragment.appendChild(el('kbd', '', part));
    });

    return fragment;
  }

  function rowOf(item) {
    const row = el('div', 'shortcut-row');
    row.appendChild(el('dt', '', item.label));

    const cell = el('dd');
    const button = el('button', 'shortcut-key' + (item.isDefault ? '' : ' is-custom') +
      (editing === item.id ? ' is-capturing' : ''));
    button.type = 'button';
    button.dataset.shortcut = item.id;
    button.setAttribute('aria-label', 'Cambiar el atajo de ' + item.label);

    if (editing === item.id) {
      button.textContent = 'Pulsa las teclas…';
      button.title = 'Esc cancela el cambio';
    } else {
      button.appendChild(keyMarkup(item.combo));
      button.title = item.isDefault
        ? 'Pulsa para cambiar esta combinación'
        : 'Personalizado · pulsa para cambiar';
    }

    cell.appendChild(button);
    row.appendChild(cell);
    return row;
  }

  function render() {
    if (!listEl) return;

    listEl.textContent = '';
    let group = '';

    Shortcuts.list().forEach(function (item) {
      if (item.group !== group) {
        group = item.group;
        listEl.appendChild(el('h4', 'shortcut-group', group));
        const list = el('dl', 'shortcut-list');
        list.dataset.group = group;
        listEl.appendChild(list);
      }

      const list = listEl.lastElementChild;
      list.appendChild(rowOf(item));
    });
  }

  /* Captura ---------------------------------------------------------------- */

  function showError(message) {
    if (!errorEl) return;
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  function clearError() {
    if (!errorEl) return;
    errorEl.textContent = '';
    errorEl.hidden = true;
  }

  function focusRow(id) {
    const button = listEl && listEl.querySelector('[data-shortcut="' + id + '"]');
    if (button) button.focus();
  }

  function startCapture(id) {
    editing = editing === id ? null : id;
    clearError();

    if (!editing) {
      render();
      return;
    }

    render();
    focusRow(id);
  }

  function stopCapture() {
    if (!editing) return;
    const id = editing;
    editing = null;
    render();
    focusRow(id);
  }

  function onCapture(event) {
    if (!editing) return;

    /* Mientras se captura, ninguna tecla llega al editor ni al navegador. */
    event.preventDefault();
    event.stopPropagation();

    if (event.key === 'Escape') {
      clearError();
      stopCapture();
      return;
    }

    if (event.repeat) return;

    const combo = Shortcuts.comboFromEvent(event);
    if (!combo) return;

    const result = Shortcuts.set(editing, combo);
    if (!result.ok) {
      showError(result.message || 'Esa combinación no vale.');
      return;
    }

    const label = Shortcuts.labelOf(editing);
    clearError();
    stopCapture();
    toast(label + ' · ' + Shortcuts.displayOf(result.combo), 'success', 2600);
  }

  /* Restablecer ------------------------------------------------------------ */

  function doReset() {
    Shortcuts.reset();
    clearError();
    toast('Atajos restablecidos a los de siempre', 'success');
  }

  function askReset() {
    if (CADE.Archive && typeof CADE.Archive.confirm === 'function') {
      CADE.Archive.confirm('Restablecer atajos',
        'Se volverán a las teclas de siempre. El perfil que hayas exportado no cambia.',
        doReset);
      return;
    }
    doReset();
  }

  /* Arranque --------------------------------------------------------------- */

  function onClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;

    const button = target.closest('[data-shortcut]');
    if (button) startCapture(button.dataset.shortcut);
  }

  function init() {
    dialog = document.getElementById('dlg-shortcuts');
    if (!dialog) return;

    listEl = document.getElementById('shortcut-list');
    errorEl = document.getElementById('shortcut-error');

    if (listEl) listEl.addEventListener('click', onClick);

    const reset = document.getElementById('btn-shortcuts-reset');
    if (reset) reset.addEventListener('click', askReset);

    document.addEventListener('keydown', onCapture, true);

    dialog.addEventListener('toggle', function () {
      if (!dialog.open) {
        editing = null;
        clearError();
        render();
      }
    });

    utils.bus.on('shortcuts:change', render);
    render();
  }

  CADE.ShortcutsUI = {
    init: init,
    render: render,
    startCapture: startCapture
  };
})(window);
