/* ==========================================================================
   MandoLab · lista de piezas y cables: panel (fase 21)
   Pinta el inventario en el diálogo, lleva la vista a la pieza elegida y
   copia o descarga la lista. El modelo está en listado.js.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const list = CADE.PartsList = CADE.PartsList || {};

  let dialog = null;
  let summaryEl = null;
  let componentsEl = null;
  let wiresEl = null;
  let searchEl = null;
  let searchClear = null;
  let query = '';
  let sort = { components: { key: null, direction: null }, wires: { key: null, direction: null } };
  let ready = false;

  /* Dibujo ----------------------------------------------------------------- */

  function resetSort() {
    sort = {
      components: { key: null, direction: null },
      wires: { key: null, direction: null }
    };
  }

  function emptyText(text) {
    const node = document.createElement('p');
    node.className = 'parts-empty';
    node.textContent = text;
    return node;
  }

  function render(project) {
    if (!summaryEl || !componentsEl || !wiresEl) return;

    const data = list.inventory(project);
    const active = query.trim();
    const filtered = active ? list.filter(data, active) : data;
    const view = list.order(filtered, sort);
    const shown = view.shown || filtered.shown || {
      components: data.summary.components,
      wires: data.wires.length
    };

    /* Con una búsqueda en marcha el resumen dice cuánto se ve de cuánto hay. */
    if (active) {
      summaryEl.textContent = shown.components + ' de ' + data.summary.components +
        ' piezas · ' + shown.wires + ' de ' + data.summary.wires +
        ' cables · «' + active + '»';
    } else {
      summaryEl.textContent = list.summary(project);
    }

    componentsEl.textContent = '';
    componentsEl.appendChild(view.groups.length
      ? CADE.PartsTables.components(view, sort)
      : emptyText(active
        ? 'Ninguna pieza coincide con «' + active + '».'
        : 'Aún no hay piezas en el esquema.'));

    wiresEl.textContent = '';
    wiresEl.appendChild(view.wires.length
      ? CADE.PartsTables.wires(view, sort)
      : emptyText(active
        ? 'Ningún cable coincide con «' + active + '».'
        : 'Aún no hay cables en el esquema.'));

    if (searchClear) searchClear.hidden = !active;
  }

  /* La consulta vive mientras el diálogo está abierto: repintar por un cambio
     del esquema no borra lo que el usuario está escribiendo. */
  function applyQuery(value, focus) {
    query = String(value == null ? '' : value);
    if (searchEl && searchEl.value !== query) searchEl.value = query;
    render();
    if (focus && searchEl) searchEl.focus();
  }

  /* Acciones --------------------------------------------------------------- */

  function toast(message, type, duration) {
    if (CADE.Layout && typeof CADE.Layout.toast === 'function') {
      CADE.Layout.toast(message, type, duration);
    }
  }

  function close() {
    if (dialog && dialog.open) dialog.close();
  }

  /* Lleva la vista a la pieza y la deja seleccionada. El zoom no cambia: la
     pieza queda centrada con el encuadre que ya tenía el usuario. */
  function locate(id) {
    if (!CADE.Editor || typeof CADE.Editor.findComponent !== 'function') return false;

    CADE.Editor.showPageOf(id);
    const component = CADE.Editor.findComponent(id);
    if (!component) return false;

    const box = (CADE.EditorRender && CADE.EditorRender.bounds)
      ? CADE.EditorRender.bounds(component)
      : null;

    if (typeof CADE.Editor.applySelection === 'function') {
      CADE.Editor.applySelection([id]);
    }

    if (box && CADE.Canvas && typeof CADE.Canvas.centerOn === 'function') {
      CADE.Canvas.centerOn(box.x + box.w / 2, box.y + box.h / 2);
    }

    close();
    toast((component.label || 'Pieza') + ' seleccionado en el lienzo', 'success', 2400);
    return true;
  }

  /* Lleva la vista a un cable y lo deja seleccionado (fase 56). Centra el
     punto medio de su recorrido sin cambiar el zoom; el inspector enseña su
     ficha y la barra de estado ofrece borrarlo. */
  function locateWire(id) {
    if (!CADE.Editor || typeof CADE.Editor.findWire !== 'function') return false;

    CADE.Editor.showPageOf(id);
    const wire = CADE.Editor.findWire(id);
    if (!wire) return false;

    const center = list.wireCenter(wire);
    const project = typeof CADE.Editor.project === 'function' ? CADE.Editor.project() : null;
    const index = project && Array.isArray(project.wires)
      ? project.wires.findIndex(function (item) { return item.id === id; })
      : -1;

    if (typeof CADE.Editor.applySelection === 'function') {
      CADE.Editor.applySelection([id]);
    }

    if (center && CADE.Canvas && typeof CADE.Canvas.centerOn === 'function') {
      CADE.Canvas.centerOn(center.x, center.y);
    }

    close();
    toast((index >= 0 ? 'Cable ' + (index + 1 + CADE.Pages.wireOffset(project)) : 'Cable') + ' seleccionado en el lienzo',
      'success', 2400);
    return true;
  }

  function copyFallback(text) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    area.style.top = '0';
    document.body.appendChild(area);
    area.select();

    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (error) {
      copied = false;
    }

    area.remove();
    return copied;
  }

  async function copyList() {
    const text = list.text();
    let copied = false;

    try {
      if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch (error) {
      copied = false;
    }

    if (!copied) copied = copyFallback(text);

    if (copied) {
      toast('Lista de piezas copiada al portapapeles', 'success');
    } else {
      toast('El navegador no dejó copiar la lista', 'error');
    }
  }

  async function downloadCsv() {
    if (!CADE.io || typeof CADE.io.exportCsv !== 'function') return;

    let result;

    try {
      result = await CADE.io.exportCsv(list.csv());
    } catch (error) {
      toast('No se pudo guardar la lista: ' + error.message, 'error');
      return;
    }

    if (!result || result.cancelled) return;

    if (result.error) {
      const motive = (CADE.io.files && CADE.io.files.errorLabel)
        ? CADE.io.files.errorLabel(result.error)
        : 'error';
      toast('No se pudo escribir la lista (' + motive + '). Copia descargada: ' +
        result.name, 'error', 10000);
      return;
    }

    const message = result.method === 'picker'
      ? 'Lista guardada: ' + result.name
      : 'Lista descargada en la carpeta de descargas: ' + result.name;

    toast(message, 'success');
  }

  /* Arranque --------------------------------------------------------------- */

  function cycleSort(table, key) {
    const current = sort[table] || { key: null, direction: null };

    if (current.key !== key) {
      sort[table] = { key: key, direction: 'asc' };
    } else if (current.direction === 'asc') {
      sort[table] = { key: key, direction: 'desc' };
    } else {
      /* Tercera pulsación: vuelve al orden natural de la lista. */
      sort[table] = { key: null, direction: null };
    }

    render();
  }

  function onDialogClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;

    const sortButton = target.closest('[data-sort-key]');
    if (sortButton) {
      cycleSort(sortButton.dataset.sortTable, sortButton.dataset.sortKey);
      return;
    }

    const action = target.closest('[data-parts]');
    if (action) {
      if (action.dataset.parts === 'copy') copyList();
      else if (action.dataset.parts === 'csv') downloadCsv();
      return;
    }

    const wireRef = target.closest('[data-locate-wire]');
    if (wireRef) {
      locateWire(wireRef.dataset.locateWire);
      return;
    }

    const reference = target.closest('[data-locate]');
    if (reference) locate(reference.dataset.locate);
  }

  function init() {
    if (ready) return;

    dialog = document.getElementById('dlg-parts');
    if (!dialog) return;

    summaryEl = document.getElementById('parts-summary');
    componentsEl = document.getElementById('parts-components');
    wiresEl = document.getElementById('parts-wires');
    searchEl = document.getElementById('parts-search');
    searchClear = document.getElementById('parts-search-clear');

    if (searchEl) {
      searchEl.addEventListener('input', function () {
        applyQuery(searchEl.value);
      });
    }

    if (searchClear) {
      searchClear.addEventListener('click', function () {
        applyQuery('', true);
      });
    }

    /* Esc borra la búsqueda antes de cerrar el diálogo: es el gesto que se
       espera al escribir en un campo dentro de una ventana. */
    dialog.addEventListener('cancel', function (event) {
      if (!query.trim()) return;
      event.preventDefault();
      applyQuery('', true);
    });

    dialog.addEventListener('toggle', function () {
      if (!dialog.open) return;
      /* Cada vez que se abre, el inventario se enseña entero y sin orden. */
      resetSort();
      applyQuery('', false);
    });

    dialog.addEventListener('click', onDialogClick);

    if (CADE.util && CADE.util.bus) {
      CADE.util.bus.on('editor:change', function () {
        if (dialog.open) render();
      });
    }

    ready = true;
  }

  list.init = init;
  list.locate = locate;
  list.locateWire = locateWire;
})(window);
