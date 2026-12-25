/* ==========================================================================
   MandoLab · cajetín del plano (fases 54 y 57–60)
   Bloque de la ficha del proyecto para corregir título, fecha, formato y
   tamaño de hoja del cajetín que viaja en meta.sheet, o para crearlo en un
   proyecto normal con la hoja estándar o la medida propia guardada. El
   modelo vive en editor-project.js y hojas.js (CADE.Sheets) y la
   normalización en js/io/project.js; aquí solo hay campos, botones, refresco
   y gestos.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const bus = utils.bus;

  let block = null;
  let createBox = null;
  let createBtn = null;
  let createSize = null;
  let sizeSelect = null;
  let swapBtn = null;
  let ownBox = null;
  let ownField = null;
  let ownName = null;
  let saveBtn = null;
  let removeBtn = null;
  let ownHint = null;
  let fields = [];
  let optionSignature = '';
  let ready = false;

  function byId(id) {
    return document.getElementById(id);
  }

  function toast(message, kind, duration) {
    if (CADE.Layout && typeof CADE.Layout.toast === 'function') {
      CADE.Layout.toast(message, kind || 'info', duration);
    }
  }

  function allSizes() {
    if (!CADE.Editor) return [];
    if (typeof CADE.Editor.allSheetSizes === 'function') return CADE.Editor.allSheetSizes();
    return typeof CADE.Editor.sheetSizes === 'function' ? CADE.Editor.sheetSizes() : [];
  }

  function sheetOf() {
    const project = CADE.Editor && typeof CADE.Editor.project === 'function'
      ? CADE.Editor.project()
      : null;
    return project && project.meta ? project.meta.sheet || null : null;
  }

  function addOption(parent, size) {
    const option = document.createElement('option');
    option.value = size.id;
    option.textContent = size.name + ' · ' + size.width + ' × ' + size.height;
    parent.appendChild(option);
    return option;
  }

  function hasOption(select, value) {
    return Array.prototype.some.call(select.options, function (option) {
      return option.value === value;
    });
  }

  /* Opciones de hoja (fases 58 y 59): las seis estándar y, si las hay, el
     grupo «Medidas propias». En el bloque de edición se añade «Otra medida»
     para las dimensiones que no coinciden con ninguna hoja conocida. */
  function fillSizes(select, includeCustom, keep) {
    if (!select || !CADE.Editor || typeof CADE.Editor.sheetSizes !== 'function') return;

    while (select.firstChild) select.removeChild(select.firstChild);
    CADE.Editor.sheetSizes().forEach(function (size) {
      addOption(select, size);
    });

    const own = typeof CADE.Editor.customSheetSizes === 'function'
      ? CADE.Editor.customSheetSizes()
      : [];
    if (own.length) {
      const group = document.createElement('optgroup');
      group.label = 'Medidas propias';
      own.forEach(function (size) {
        addOption(group, size);
      });
      select.appendChild(group);
    }

    if (includeCustom) {
      const other = document.createElement('option');
      other.value = 'custom';
      other.textContent = 'Otra medida';
      other.disabled = true;
      select.appendChild(other);
    }

    if (keep && hasOption(select, keep)) select.value = keep;
    else if (!includeCustom) select.value = 'a4-h';
  }

  /* Solo se reconstruyen los selectores cuando cambia la lista de hojas: así
     un refresco por edición no cierra la lista si el usuario la tiene abierta. */
  function syncOptions(force) {
    const signature = JSON.stringify(allSizes());
    if (!force && signature === optionSignature) return;
    optionSignature = signature;
    fillSizes(sizeSelect, true, sizeSelect ? sizeSelect.value : '');
    fillSizes(createSize, false, createSize ? createSize.value : 'a4-h');
  }

  /* `force` reescribe también el campo que tiene el foco: se usa tras un
     cambio propio para enseñar el valor ya normalizado. Los refrescos que
     llegan por el bus respetan lo que se está escribiendo. */
  function refresh(force) {
    if (!ready || !block) return;

    const sheet = sheetOf();
    syncOptions(false);
    if (createBox) createBox.hidden = Boolean(sheet);
    if (!sheet) {
      block.hidden = true;
      fields.forEach(function (input) {
        input.value = '';
      });
      if (sizeSelect) sizeSelect.value = 'custom';
      if (swapBtn) swapBtn.disabled = true;
      if (ownBox) ownBox.hidden = true;
      if (ownName) ownName.value = '';
      return;
    }

    block.hidden = false;
    if (sizeSelect && (force || sizeSelect !== document.activeElement)) {
      sizeSelect.value = CADE.Editor.sheetSizeId(sheet) || 'custom';
    }
    fields.forEach(function (input) {
      if (!force && input === document.activeElement) return;

      const key = input.dataset.sheet;
      const value = sheet[key];
      if (key === 'width' || key === 'height') {
        input.value = value ? String(value) : '';
      } else {
        input.value = typeof value === 'string' ? value : '';
      }
    });
    if (swapBtn) {
      const width = Number(sheet.width);
      const height = Number(sheet.height);
      swapBtn.disabled = !(width > 0 && height > 0) || width === height;
    }
    refreshOwn(sheet);
  }

  /* Medida propia (fase 59): con una hoja estándar no se enseña nada; con una
     medida sin guardar se ofrece nombrarla y guardarla; si ya está guardada,
     se ofrece quitarla del selector sin tocar la hoja del proyecto. */
  function refreshOwn(sheet) {
    if (!ownBox || !CADE.Editor || typeof CADE.Editor.sheetSizeId !== 'function') return;

    const width = Number(sheet.width);
    const height = Number(sheet.height);
    const valid = width > 0 && height > 0;
    const id = CADE.Editor.sheetSizeId(sheet);
    const standards = typeof CADE.Editor.sheetSizes === 'function' ? CADE.Editor.sheetSizes() : [];
    const customs = typeof CADE.Editor.customSheetSizes === 'function'
      ? CADE.Editor.customSheetSizes()
      : [];
    const isStandard = standards.some(function (item) { return item.id === id; });
    const saved = customs.find(function (item) { return item.id === id; }) || null;

    if (isStandard) {
      ownBox.hidden = true;
      return;
    }

    ownBox.hidden = false;
    if (saved) {
      if (ownField) ownField.hidden = true;
      if (ownName) ownName.value = '';
      if (saveBtn) saveBtn.hidden = true;
      if (removeBtn) {
        removeBtn.hidden = false;
        removeBtn.textContent = 'Quitar «' + saved.name + '»';
        removeBtn.title = 'Quita esta medida propia del selector; la hoja del proyecto no cambia';
      }
      if (ownHint) {
        ownHint.textContent = 'Medida guardada: se puede elegir en otros proyectos y viaja en el perfil de interfaz.';
      }
      return;
    }

    if (ownField) ownField.hidden = false;
    if (saveBtn) {
      saveBtn.hidden = false;
      saveBtn.disabled = !valid;
    }
    if (removeBtn) removeBtn.hidden = true;
    if (ownHint) {
      ownHint.textContent = valid
        ? 'Guarda estas medidas con un nombre para volver a elegirlas en cualquier proyecto; viajan en el perfil de interfaz.'
        : 'Escribe un ancho y un alto mayores que cero para guardar la medida.';
    }
  }

  function onChange(event) {
    const input = event.target.closest('[data-sheet]');
    if (!input || !CADE.Editor || typeof CADE.Editor.updateSheet !== 'function') return;

    const key = input.dataset.sheet;
    const patch = {};
    if (key === 'width' || key === 'height') {
      /* Un valor vacío o no numérico queda a 0; normalizeSheet decide si el
         cajetín conserva algún dato válido. */
      patch[key] = input.value === '' ? 0 : Number(input.value);
    } else {
      patch[key] = input.value;
    }

    CADE.Editor.updateSheet(patch);
    refresh(true);
  }

  /* Enter aplica el campo en el acto: al salir se dispara `change` y el
     refresco enseña el valor normalizado. En el nombre de la medida propia,
     Enter guarda la medida. */
  function onKeyDown(event) {
    if (event.key !== 'Enter') return;

    if (ownName && event.target === ownName) {
      event.preventDefault();
      onSaveOwn();
      return;
    }

    const input = event.target.closest('[data-sheet]');
    if (!input) return;

    event.preventDefault();
    input.blur();
  }

  /* Elegir una hoja estándar o una medida propia guardada cambia ancho y alto
     a la vez y se puede deshacer. */
  function onSizeChange() {
    if (!sizeSelect || !CADE.Editor || typeof CADE.Editor.updateSheet !== 'function') return;

    const id = sizeSelect.value;
    if (!id || id === 'custom') return;

    const sizes = allSizes();
    const size = sizes.find(function (item) { return item.id === id; });
    if (!size) return;

    CADE.Editor.updateSheet({ width: size.width, height: size.height });
    refresh(true);
  }

  /* Guardar la medida propia actual con su nombre (fase 59). Si las medidas
     coinciden con una hoja estándar o ya guardada, se avisa y se reutiliza. */
  function onSaveOwn() {
    const sheet = sheetOf();
    if (!sheet || !CADE.Editor || typeof CADE.Editor.saveSheetSize !== 'function') return;

    const width = Number(sheet.width);
    const height = Number(sheet.height);
    if (!(width > 0 && height > 0)) return;

    const name = ownName ? ownName.value : '';
    const saved = CADE.Editor.saveSheetSize(name, width, height);
    if (!saved) {
      toast('No se pudo guardar la medida: revisa el ancho y el alto', 'error', 3800);
      return;
    }

    const isStandard = typeof CADE.Editor.sheetSizes === 'function' &&
      CADE.Editor.sheetSizes().some(function (item) { return item.id === saved.id; });
    if (ownName) ownName.value = '';
    if (isStandard) {
      toast('«' + saved.name + '» ya es una hoja estándar con esas medidas', 'info', 3800);
    } else {
      toast('Medida «' + saved.name + '» guardada para reutilizarla', 'success', 3200);
    }
    syncOptions(true);
    refresh(true);
  }

  function onRemoveOwn() {
    const sheet = sheetOf();
    if (!sheet || !CADE.Editor || typeof CADE.Editor.removeSheetSize !== 'function') return;

    const id = CADE.Editor.sheetSizeId(sheet);
    const customs = typeof CADE.Editor.customSheetSizes === 'function'
      ? CADE.Editor.customSheetSizes()
      : [];
    const saved = customs.find(function (item) { return item.id === id; });
    if (!saved) return;
    if (!CADE.Editor.removeSheetSize(id)) return;

    toast('Medida «' + saved.name + '» quitada del selector', 'info', 3200);
    syncOptions(true);
    refresh(true);
  }

  /* Girar la hoja intercambia ancho y alto; sirve también para medidas propias. */
  function onSwap() {
    const sheet = sheetOf();
    if (!sheet || !CADE.Editor || typeof CADE.Editor.updateSheet !== 'function') return;

    const width = Number(sheet.width);
    const height = Number(sheet.height);
    if (!(width > 0 && height > 0) || width === height) return;

    CADE.Editor.updateSheet({ width: height, height: width });
    refresh(true);
  }

  /* Crear cajetín (fases 57, 58 y 59): el modelo pone el nombre, la fecha y
     la hoja elegida (estándar o medida propia guardada); el bloque se abre
     con el foco en el título. */
  function onCreate() {
    if (!CADE.Editor || typeof CADE.Editor.createSheet !== 'function') return;

    const preset = createSize && createSize.value ? createSize.value : 'a4-h';
    const sheet = CADE.Editor.createSheet(new Date(), preset);
    refresh(true);
    if (!sheet) return;

    if (fields.length) {
      fields[0].focus();
      if (typeof fields[0].select === 'function') fields[0].select();
    }
    const size = allSizes().find(function (item) {
      return item.id === CADE.Editor.sheetSizeId(sheet);
    });
    toast('Cajetín creado' + (size ? ' (' + size.name + ')' : '') +
      ' · edita el título o la fecha si lo necesitas', 'info');
  }

  function init() {
    if (ready) return;

    block = byId('sheet-block');
    if (!block) return;

    createBox = byId('sheet-create');
    createBtn = byId('sheet-create-btn');
    createSize = byId('sheet-create-size');
    sizeSelect = byId('sheet-size');
    swapBtn = byId('sheet-swap-btn');
    ownBox = byId('sheet-own');
    ownField = byId('sheet-own-field');
    ownName = byId('sheet-save-name');
    saveBtn = byId('sheet-save-btn');
    removeBtn = byId('sheet-remove-btn');
    ownHint = byId('sheet-own-hint');
    syncOptions(true);
    fields = Array.prototype.slice.call(block.querySelectorAll('[data-sheet]'));
    block.addEventListener('change', onChange);
    block.addEventListener('keydown', onKeyDown);
    if (sizeSelect) sizeSelect.addEventListener('change', onSizeChange);
    if (swapBtn) swapBtn.addEventListener('click', onSwap);
    if (saveBtn) saveBtn.addEventListener('click', onSaveOwn);
    if (removeBtn) removeBtn.addEventListener('click', onRemoveOwn);
    if (createBtn) createBtn.addEventListener('click', onCreate);
    bus.on('editor:change', function () {
      refresh(false);
    });
    /* Importar un perfil puede sustituir las medidas propias de hoja (fase 60). */
    bus.on('sheets:change', function () {
      refresh(false);
    });

    ready = true;
    refresh(true);
  }

  CADE.SheetUI = {
    init: init,
    refresh: refresh
  };
})(window);
