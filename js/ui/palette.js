/* ==========================================================================
   MandoLab · paleta de componentes
   Renderiza el catálogo por categorías, filtra por texto y avisa del estado
   de cada función. La colocación real llegará en la fase 4.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;

  let listEl = null;
  let searchEl = null;
  let emptyEl = null;
  let countEl = null;
  let footEl = null;
  let ready = false;

  const collapsed = new Set();

  function init() {
    if (ready) return;

    listEl = document.getElementById('palette-list');
    searchEl = document.getElementById('comp-search');
    countEl = document.getElementById('palette-count');
    footEl = document.getElementById('palette-foot-text');

    if (!listEl || !searchEl) return;
    if (!CADE.Catalog) throw new Error('Falta el catálogo de componentes.');

    render();
    applyFilter();

    searchEl.addEventListener('input', applyFilter);
    searchEl.addEventListener('keydown', onSearchKeyDown);
    listEl.addEventListener('click', onClick);

    utils.bus.on('editor:mode', syncMode);

    ready = true;
  }

  function render() {
    const html = CADE.Catalog.categories.map(function (category) {
      const items = category.items.map(function (item) {
        return itemHtml(item, category.id);
      }).join('');

      return (
        '<section class="cat" data-cat="' + utils.escapeHtml(category.id) + '">' +
          '<button class="cat-head" type="button" aria-expanded="true">' +
            '<svg class="icon chevron" aria-hidden="true"><use href="#i-chevron"></use></svg>' +
            '<span class="cat-name">' + utils.escapeHtml(category.name) + '</span>' +
            '<span class="cat-count">' + category.items.length + '</span>' +
          '</button>' +
          '<div class="cat-items">' + items + '</div>' +
        '</section>'
      );
    }).join('');

    listEl.innerHTML = html + '<p class="mini-empty" id="palette-empty" hidden></p>';
    emptyEl = document.getElementById('palette-empty');
  }

  function itemHtml(item, categoryId) {
    const title = item.name +
      ' · haz clic y luego en el lienzo, o arrástralo hasta su sitio';
    const symbol = CADE.Symbols ? CADE.Symbols.render(item.type, { className: 'sym--thumb' }) : '';

    return (
      '<button class="comp-item" type="button" draggable="true"' +
        ' data-type="' + utils.escapeHtml(item.type) + '"' +
        ' data-name="' + utils.escapeHtml(item.name) + '"' +
        ' data-keywords="' + utils.escapeHtml(item.keywords || '') + '"' +
        ' title="' + utils.escapeHtml(title) + '">' +
        '<span class="comp-sym" data-cat="' + utils.escapeHtml(categoryId) + '" aria-hidden="true">' +
          symbol +
        '</span>' +
        '<span class="comp-text">' +
          '<span class="comp-name">' + utils.escapeHtml(item.name) + '</span>' +
          '<span class="comp-hint">' + utils.escapeHtml(item.hint) + '</span>' +
        '</span>' +
        '<svg class="icon comp-add" aria-hidden="true"><use href="#i-plus"></use></svg>' +
      '</button>'
    );
  }

  function onClick(event) {
    const head = event.target.closest('.cat-head');
    if (head) {
      toggleCategory(head.closest('.cat'), head);
      return;
    }

    const item = event.target.closest('.comp-item');
    if (!item) return;

    if (CADE.Editor) CADE.Editor.arm(item.dataset.type);
  }

  function syncMode(mode) {
    if (!listEl) return;
    const active = mode && mode.type ? mode.type : '';

    utils.qsa('.comp-item', listEl).forEach(function (item) {
      item.classList.toggle('is-armed', item.dataset.type === active);
    });
  }

  function toggleCategory(section, head) {
    if (!section) return;

    const id = section.dataset.cat;
    const isClosed = section.classList.toggle('is-closed');
    head.setAttribute('aria-expanded', String(!isClosed));

    if (isClosed) collapsed.add(id);
    else collapsed.delete(id);
  }

  function applyFilter() {
    const query = utils.normalize(searchEl.value.trim());
    let visibleTotal = 0;

    utils.qsa('.cat', listEl).forEach(function (section) {
      const id = section.dataset.cat;
      let visibleInCategory = 0;

      utils.qsa('.comp-item', section).forEach(function (item) {
        const haystack = utils.normalize(
          item.dataset.name + ' ' + item.dataset.keywords + ' ' + item.dataset.type
        );
        const matches = !query || haystack.indexOf(query) !== -1;
        item.hidden = !matches;
        if (matches) visibleInCategory += 1;
      });

      section.hidden = visibleInCategory === 0;
      visibleTotal += visibleInCategory;

      const head = section.querySelector('.cat-head');
      if (!head) return;

      if (query) {
        section.classList.remove('is-closed');
        head.setAttribute('aria-expanded', 'true');
      } else {
        const isClosed = collapsed.has(id);
        section.classList.toggle('is-closed', isClosed);
        head.setAttribute('aria-expanded', String(!isClosed));
      }
    });

    if (emptyEl) {
      emptyEl.hidden = visibleTotal !== 0;
      emptyEl.textContent = 'No hay componentes que coincidan con «' + searchEl.value.trim() + '».';
    }

    if (countEl) {
      countEl.textContent = String(query ? visibleTotal : CADE.Catalog.count());
    }

    if (footEl) {
      if (query) {
        footEl.textContent = visibleTotal + (visibleTotal === 1 ? ' resultado' : ' resultados');
      } else {
        footEl.textContent = CADE.Catalog.count() + ' componentes · símbolos SVG';
      }
    }
  }

  function onSearchKeyDown(event) {
    if (event.key !== 'Escape') return;

    event.stopPropagation();
    if (searchEl.value) {
      searchEl.value = '';
      applyFilter();
    } else {
      searchEl.blur();
    }
  }

  function focusSearch() {
    if (!searchEl) return;
    searchEl.focus();
    searchEl.select();
  }

  CADE.Palette = {
    init: init,
    focusSearch: focusSearch
  };
})(window);
