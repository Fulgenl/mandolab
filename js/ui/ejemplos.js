/* ==========================================================================
   MandoLab · esquemas de ejemplo (fases 20, 31 y 62)
   Pinta la galería del diálogo, la busca y la filtra por familia, y carga la
   copia elegida en el editor. Los circuitos viven en js/examples/circuits.js
   y circuits-mas.js; aquí solo hay interfaz.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  let ready = false;
  let entries = [];
  let cards = new Map();
  let query = '';
  let family = '';
  let built = false;

  function byId(id) {
    return document.getElementById(id);
  }

  function toast(message, kind, duration) {
    if (CADE.Layout) CADE.Layout.toast(message, kind || 'info', duration);
  }

  /* Tarjeta de un ejemplo. Todo el texto va con textContent: los datos son
     nuestros, pero no hay motivo para inyectar HTML. */
  function card(example) {
    const article = document.createElement('article');
    article.className = 'example-card';
    article.dataset.family = example.family;

    const head = document.createElement('header');
    head.className = 'example-card-head';

    const title = document.createElement('h3');
    title.className = 'example-name';
    title.textContent = example.name;

    const badge = document.createElement('span');
    badge.className = 'mini-badge';
    badge.textContent = example.family;

    head.appendChild(title);
    head.appendChild(badge);

    const text = document.createElement('p');
    text.className = 'example-text';
    text.textContent = example.text;

    const meta = document.createElement('p');
    meta.className = 'example-meta';
    meta.textContent = example.components + ' componentes · ' + example.wires + ' cables';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn--sm btn--primary';
    button.dataset.example = example.id;
    button.textContent = 'Abrir ejemplo';

    article.appendChild(head);
    article.appendChild(text);
    article.appendChild(meta);
    article.appendChild(button);

    return article;
  }

  /* Estado vacío con su botón para quitar los filtros. */
  function emptyState() {
    const box = document.createElement('div');
    box.className = 'examples-empty';
    box.id = 'examples-empty';
    box.hidden = true;

    const text = document.createElement('p');
    text.className = 'examples-empty-text';
    text.textContent = 'Ningún ejemplo coincide con los filtros.';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn--ghost btn--sm';
    button.dataset.examples = 'clear';
    button.textContent = 'Quitar filtros';

    box.appendChild(text);
    box.appendChild(button);
    return box;
  }

  /* Chips de familia: «Todos» y una por familia del catálogo, en su orden. */
  function buildChips() {
    const box = byId('examples-filters');
    if (!box || !CADE.Examples) return;

    box.textContent = '';

    [''].concat(CADE.Examples.families(entries)).forEach(function (name) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'example-chip';
      chip.dataset.family = name;
      chip.textContent = name || 'Todos';
      chip.setAttribute('aria-pressed', 'false');
      box.appendChild(chip);
    });
  }

  /* Construye las tarjetas una sola vez; después solo se ocultan o se ven.
     Así el filtro no reconstruye los diez proyectos en cada tecla. */
  function prepare() {
    if (built || !CADE.Examples) return;

    const container = byId('examples-list');
    if (!container) return;

    entries = CADE.Examples.list();

    entries.forEach(function (example) {
      const node = card(example);
      cards.set(example.id, node);
      container.appendChild(node);
    });

    container.appendChild(emptyState());
    buildChips();
    built = true;
  }

  function syncInput() {
    const input = byId('examples-search');
    if (input && input.value !== query) input.value = query;
  }

  function applyFilters() {
    if (!built) return;

    const visible = CADE.Examples.filter(entries, query, family);
    const shown = new Set(visible.map(function (example) { return example.id; }));

    cards.forEach(function (node, id) {
      node.hidden = !shown.has(id);
    });

    const chips = document.querySelectorAll('#examples-filters .example-chip');
    Array.prototype.forEach.call(chips, function (chip) {
      const pressed = (chip.dataset.family || '') === family;
      chip.setAttribute('aria-pressed', pressed ? 'true' : 'false');
      chip.classList.toggle('is-active', pressed);
    });

    const summary = byId('examples-summary');
    if (summary) {
      const total = entries.length;
      const parts = [
        visible.length === total
          ? total + (total === 1 ? ' ejemplo' : ' ejemplos')
          : visible.length + ' de ' + total + ' ejemplos'
      ];
      if (family) parts.push('«' + family + '»');
      if (query.trim()) parts.push('«' + query.trim() + '»');
      summary.textContent = parts.join(' · ');
    }

    const empty = byId('examples-empty');
    if (empty) empty.hidden = visible.length > 0;

    const clear = byId('examples-search-clear');
    if (clear) clear.hidden = !query.trim();
  }

  function applyQuery(value, focus) {
    query = String(value == null ? '' : value);
    syncInput();
    applyFilters();
    if (focus) {
      const input = byId('examples-search');
      if (input) input.focus();
    }
  }

  function setFamily(name) {
    family = String(name == null ? '' : name);
    applyFilters();
  }

  /* Vuelve a enseñar el catálogo entero. */
  function clearFilters(focus) {
    query = '';
    family = '';
    syncInput();
    applyFilters();
    if (focus) {
      const input = byId('examples-search');
      if (input) input.focus();
    }
  }

  function hasFilters() {
    return Boolean(query.trim() || family);
  }

  function closeDialog() {
    const dialog = byId('dlg-examples');
    if (!dialog) return;

    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  /* Carga la copia. Si había cambios sin guardar, se pide confirmación con el
     diálogo de siempre antes de descartarlos. */
  function load(id) {
    const example = CADE.Examples && CADE.Examples.find(id);
    if (!example) return;

    function apply() {
      CADE.io.loadExample(example.project);
      closeDialog();
      if (CADE.Layout && CADE.Layout.dismissWelcome) CADE.Layout.dismissWelcome();
      if (CADE.Canvas && CADE.Canvas.fit) CADE.Canvas.fit();
      toast('Ejemplo cargado: ' + example.name + '. Pulsa F5 para probarlo.', 'success', 5200);
    }

    if (CADE.io.state().dirty && CADE.Archive && CADE.Archive.confirm) {
      CADE.Archive.confirm(
        'Cargar un ejemplo',
        'Se descartarán los cambios sin guardar de este esquema. ¿Continuar?',
        apply
      );
      return;
    }

    apply();
  }

  function onClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;

    const chip = target.closest('#examples-filters [data-family]');
    if (chip) {
      event.preventDefault();
      setFamily(chip.dataset.family || '');
      return;
    }

    const action = target.closest('[data-examples]');
    if (action) {
      event.preventDefault();
      if (action.dataset.examples === 'clear') clearFilters(true);
      return;
    }

    const button = target.closest('[data-example]');
    if (!button) return;

    event.preventDefault();
    load(button.dataset.example);
  }

  function open() {
    prepare();
    applyFilters();
    if (CADE.Layout) CADE.Layout.openDialog('dlg-examples');
  }

  function init() {
    if (ready) return;

    prepare();
    applyFilters();

    const dialog = byId('dlg-examples');
    const input = byId('examples-search');
    const clear = byId('examples-search-clear');

    if (input) {
      input.addEventListener('input', function () {
        applyQuery(input.value);
      });
    }

    if (clear) {
      clear.addEventListener('click', function () {
        applyQuery('', true);
      });
    }

    if (dialog) {
      /* Esc limpia los filtros antes de cerrar, como en la lista de piezas.
         Se intercepta el teclado antes de que el navegador pida cerrar el
         diálogo: tras un primer cierre cancelado, Chrome puede cerrarlo en
         el siguiente Escape aunque se cancele `cancel`. */
      dialog.addEventListener('keydown', function (event) {
        if (event.key !== 'Escape' || !hasFilters()) return;
        event.preventDefault();
        event.stopPropagation();
        clearFilters(true);
      }, true);

      /* Respaldo por si el cierre llega sin teclado (gesto del sistema). */
      dialog.addEventListener('cancel', function (event) {
        if (!hasFilters()) return;
        event.preventDefault();
        clearFilters(true);
      });

      /* Cada apertura enseña el catálogo entero, venga de donde venga el
         clic (la barra abre el diálogo sin pasar por ExamplesUI.open). */
      dialog.addEventListener('toggle', function () {
        if (!dialog.open) return;
        prepare();
        clearFilters(false);
      });
    }

    document.addEventListener('click', onClick);
    ready = true;
  }

  CADE.ExamplesUI = {
    init: init,
    open: open,
    load: load,
    filter: applyFilters
  };
})(window);
