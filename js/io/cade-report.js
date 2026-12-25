/* ==========================================================================
   MandoLab · informe de una importación de CADe SIMU (fase 33)
   Compone los avisos que se enseñan después de leer el .cad: qué no se pudo
   casar, qué se ha fundido con otra pieza y qué se ha convertido. Es texto,
   sin DOM, para que el lector y las pruebas lo compartan.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  function doubledButtons(buttonKinds, pairedButtons) {
    let doubles = 0;
    buttonKinds.forEach(function (kinds) { if (kinds.size > 1) doubles += 1; });
    return Math.max(0, doubles - pairedButtons);
  }

  /* `data` reúne los recuentos que ha sacado el lector del .cad. */
  function notes(data) {
    const list = [];
    list.push('Las piezas se recolocan en la rejilla de MandoLab y los cables se reconstruyen ' +
      'entre bornes: el dibujo no queda idéntico al original.');
    list.push('El .cad no guarda tensión, potencia ni cos φ; las cargas usan los valores de ' +
      'placa por defecto y se pueden editar en el inspector.');

    if (data.unmatched) {
      list.push(data.unmatched + ' borne(s) no se pudieron casar con un cable. ' +
        'Suelen ser aparatos girados o símbolos que MandoLab no dibuja igual; las piezas ' +
        'afectadas quedan marcadas en el lienzo para revisarlas.');
    }
    if (data.gaps && data.gaps.length) {
      list.push('En el propio plano quedan a un paso de rejilla sin tocarse: ' + data.gaps.join('; ') +
        '. CADe tampoco los une; si es un descuido, cabléalos a mano.');
    }
    if (data.undotted && data.undotted.length) {
      list.push('En el plano, estos bornes cuelgan de un cable que acaba sobre otro sin punto de ' +
        'unión: ' + data.undotted.join('; ') + '. CADe no los une; si es un descuido, cabléalos a mano.');
    }
    if (data.shifted && data.shifted.length) {
      list.push('En el plano, ' + data.shifted.join('; ') + ' está corrido un paso respecto a sus ' +
        'cables. Se ha unido igualmente a ellos: compruébalo.');
    }
    if (data.aliases && data.aliases.length) {
      list.push('El contacto NC 95-96 que CADe dibuja aparte se ha fundido con su relé ' +
        'térmico: en MandoLab esos bornes van dentro del propio relé.');
    }
    if (data.thermalContacts) {
      list.push('Contactos 97-98 de los térmicos: ' + data.thermalContacts + '. Son NA y siguen ' +
        'a su relé: cierran cuando el térmico dispara.');
    }
    if (data.tapSources) {
      list.push('Las tomas de línea de CADe (L/N/PE) se han convertido en ' + data.tapSources +
        ' fuente(s) de una fase para dar tensión al circuito de mando.');
    }
    if (data.pairedButtons) {
      list.push(data.pairedButtons + ' pulsador(es) con contacto NA y NC comparten cabezal: ' +
        'al accionar uno se accionan sus dos contactos, como en el original.');
    }

    const doubles = doubledButtons(data.buttonKinds || new Map(), data.pairedButtons || 0);
    if (doubles) {
      list.push('Hay ' + doubles + ' referencia(s) de pulsador repetida(s) que no forman ' +
        'pareja NA + NC: revisa si son el mismo mando dibujado dos veces.');
    }
    if (data.conflicting && data.conflicting.length) {
      list.push('Hay ' + data.conflicting.length + ' red(es) con dos fases distintas: ' +
        'revisa posibles cortocircuitos en el esquema de origen.');
    }
    if (data.sheet) {
      const sheet = data.sheet;
      const parts = [];
      if (sheet.title) parts.push('«' + sheet.title + '»');
      if (sheet.date) parts.push('fecha ' + sheet.date);
      if (sheet.width && sheet.height) parts.push('hoja de ' + sheet.width + ' × ' + sheet.height);
      if (parts.length) list.push('Cajetín del original: ' + parts.join(' · ') + '.');
    }
    if (data.texts) {
      list.push('Se importaron ' + data.texts + ' texto(s) del plano como notas: se pueden ' +
        'mover, corregir o borrar y no afectan a la simulación.');
    }
    if (data.annotations && data.annotations.length) {
      const total = data.annotations.reduce(function (sum, entry) { return sum + entry.count; }, 0);
      list.push('Se han ignorado ' + total + ' elemento(s) de la hoja que no son aparatos ' +
        'eléctricos (trazos, textos o marcas): no se convierten en piezas.');
    }

    return list;
  }

  /* Deja en cada pieza la lista de bornes pendientes y devuelve el resumen que
     enseña el informe. El aviso viaja con la pieza, así que el lienzo y el
     inspector lo leen del proyecto sin guardar nada aparte. */
  function collect(components, pending) {
    const byId = new Map();
    components.forEach(function (component) { byId.set(component.id, component); });

    const issues = [];
    pending.forEach(function (terminals, id) {
      const component = byId.get(id);
      if (!component) return;
      component.props.importUnmatched = terminals.slice();
      issues.push({
        id: component.id,
        label: component.label,
        type: component.type,
        terminals: terminals.slice()
      });
    });

    return issues;
  }

  CADE.CadReport = { notes: notes, collect: collect };
})(window);
