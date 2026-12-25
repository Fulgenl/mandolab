/* ==========================================================================
   MandoLab · piezas del mismo dispositivo (fase 64)
   Agrupa las piezas que pertenecen al mismo aparato para resaltar a sus
   hermanas en el lienzo y poder seleccionarlas de una vez. No toca el
   proyecto ni el historial: la selección no forma parte de las instantáneas.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const Editor = CADE.Editor = CADE.Editor || {};

  /* Clave de agrupación. Manda el cabezal compartido de un pulsador importado
     (props.head); si no lo hay, se usa la referencia del dispositivo, sin
     distinguir mayúsculas ni espacios sobrantes. Una pieza sin ninguno de los
     dos no tiene hermanas: nunca se agrupan todas las piezas «sueltas». */
  function keyOf(component) {
    if (!component) return '';
    const head = component.props && component.props.head;
    const raw = head ? head : component.device;
    return String(raw == null ? '' : raw).trim().toUpperCase();
  }

  function deviceKeyOf(component) {
    return keyOf(component);
  }

  /* Piezas del mismo dispositivo, en el orden del proyecto. */
  function devicePeers(component) {
    const key = keyOf(component);
    if (!key) return [];

    const list = Editor.state && Editor.state.project
      ? Editor.state.project.components
      : [];

    return list.filter(function (item) {
      return keyOf(item) === key;
    });
  }

  function deviceIds(component) {
    return devicePeers(component).map(function (item) {
      return item.id;
    });
  }

  /* Selecciona todas las piezas del dispositivo de la pieza dada. Devuelve
     cuántas quedaron seleccionadas o false si no hay grupo que seleccionar.
     No apunta historial ni emite editor:change: no es un cambio del esquema. */
  function selectDevice(componentOrId) {
    const component = typeof componentOrId === 'string'
      ? Editor.findComponent(componentOrId)
      : componentOrId;
    if (!component) return false;

    const ids = deviceIds(component);
    if (ids.length < 2) return false;

    Editor.applySelection(ids);
    return ids.length;
  }

  Editor.deviceKeyOf = deviceKeyOf;
  Editor.devicePeers = devicePeers;
  Editor.deviceIds = deviceIds;
  Editor.selectDevice = selectDevice;
})(window);
