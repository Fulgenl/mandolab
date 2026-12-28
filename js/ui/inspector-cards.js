/* ==========================================================================
   MandoLab · fichas del inspector (fase 66)
   Markup de las fichas «Componente», «Cable» y «Selección»: campos de placa,
   propiedades por tipo, aviso de importación y herramientas de alineación.
   inspector.js decide qué ficha toca y conecta los eventos.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const esc = utils.escapeHtml;

  const DEVICE_TYPES = [
    'bobina-contactor',
    'temporizador',
    'contacto-aux-na',
    'contacto-aux-nc',
    'contacto-conmutado',
    'contacto-termico-na',
    'contacto-termico-nc',
    'contacto-potencia-2p',
    'contacto-potencia-3p',
    'contactor-inversor-3p',
    'contacto-temp-na',
    'contacto-temp-nc'
  ];

  function secondsOf(value, fallback) {
    const ms = Number(value);
    const safe = ms > 0 ? ms : fallback;
    return Math.round((safe / 1000) * 10) / 10;
  }

  function decimal(value, digits) {
    return Number(value).toFixed(digits).replace('.', ',');
  }

  /* Campos de placa de las cargas y bobinas. La intensidad que se muestra es
     la nominal, calculada con la tensión y la potencia escritas; el motor no
     mide la tensión real del circuito. */
  function ratingFields(component) {
    const values = CADE.engine && CADE.engine.values;
    if (!values || !values.isRated(component.type)) return '';

    const rating = values.ratingOf(component);
    const motor = component.type.indexOf('motor') === 0;
    const coil = CADE.engine.devices.kindOf(component.type) === 'coil';

    return '<label class="field"><span>Tensión (V)</span>' +
        '<input type="number" min="12" max="690" step="10" data-prop="voltage" value="' +
        decimal(rating.voltage, 0) +
        '" aria-label="Tensión nominal en voltios">' +
      '</label>' +
      '<label class="field"><span>Potencia (' + (coil ? 'VA' : 'W') + ')</span>' +
        '<input type="number" min="0.1" max="100000" step="0.1" data-prop="power" value="' +
        decimal(rating.power, rating.power < 10 ? 1 : 0) +
        '" aria-label="Potencia nominal en vatios">' +
      '</label>' +
      (motor
        ? '<div class="field-row">' +
            '<label class="field"><span>cos φ</span>' +
              '<input type="number" min="0.3" max="1" step="0.05" data-prop="cosphi" value="' +
              decimal(rating.cosphi, 2) +
              '" aria-label="Factor de potencia">' +
            '</label>' +
            '<label class="field"><span>Rendimiento</span>' +
              '<input type="number" min="0.3" max="1" step="0.05" data-prop="efficiency" value="' +
              decimal(rating.efficiency, 2) +
              '" aria-label="Rendimiento del motor">' +
            '</label>' +
          '</div>'
        : '') +
      '<p class="card-hint">A ' + decimal(rating.voltage, 0) + ' V consume ' +
        decimal(rating.current, 2) + ' A nominales.</p>';
  }

  /* Propiedades propias de cada tipo. Los tiempos se editan en segundos y se
     guardan en milisegundos, que es lo que entiende el motor. */
  function propsCard(component) {
    const props = component.props || {};
    const extra = CADE.InspectorExtras.propsFor(component);
    if (extra) return extra;

    if (component.type === 'fuente-1f' || component.type === 'fuente-3f') {
      const values = CADE.engine && CADE.engine.values;
      const voltage = values && values.sourceVoltageOf
        ? values.sourceVoltageOf(component)
        : 230;

      return '<label class="field"><span>Tensión de red (V)</span>' +
          '<input type="number" min="12" max="690" step="10" data-prop="voltage" value="' +
          decimal(voltage, 0) +
          '" aria-label="Tensión nominal de la alimentación en voltios">' +
        '</label>' +
        '<p class="card-hint">Tensión nominal de la alimentación. Cada carga conserva su ' +
        'tensión de placa.</p>' + CADE.InspectorExtras.sourceFields(component);
    }

    if (component.type === 'temporizador') {
      const mode = props.mode === 'desconexion' ? 'desconexion' : 'conexion';

      return '<label class="field"><span>Modo</span>' +
          '<select data-prop="mode" aria-label="Modo del temporizador">' +
            '<option value="conexion"' + (mode === 'conexion' ? ' selected' : '') +
              '>A la conexión</option>' +
            '<option value="desconexion"' + (mode === 'desconexion' ? ' selected' : '') +
              '>A la desconexión</option>' +
          '</select>' +
        '</label>' +
        '<label class="field"><span>Retardo (s)</span>' +
          '<input type="number" min="0.1" max="600" step="0.5" data-prop="preset" value="' +
          secondsOf(props.preset, 3000) +
          '" aria-label="Retardo del temporizador en segundos">' +
        '</label>' +
      '<p class="card-hint">Los contactos temporizados de este dispositivo usan este tiempo.</p>' +
      ratingFields(component);
    }

    if (CADE.engine.devices.isThermal(component.type)) {
      return '<label class="field"><span>Disparo por sobrecarga (s)</span>' +
        '<input type="number" min="0.1" max="600" step="0.5" data-prop="preset" value="' +
        secondsOf(props.preset, 5000) +
        '" aria-label="Tiempo de disparo por sobrecarga en segundos">' +
        '</label>' +
        '<p class="card-hint">La sobrecarga se inyecta desde el panel de simulación.</p>';
    }

    if (component.type === 'contacto-temp-na' || component.type === 'contacto-temp-nc') {
      const timers = CADE.Editor.whole().components.filter(function (item) {
        return item.type === 'temporizador';
      }).map(function (item) { return item.label; });

      return '<p class="card-hint">' +
        (component.device
          ? 'Se temporiza con «' + esc(component.device) + '».'
          : (timers.length
              ? 'Elige un temporizador: ' + esc(timers.join(', ')) + '.'
              : 'Coloca un temporizador y escribe su referencia en «Dispositivo».')) +
        '</p>';
    }

    if (component.type === 'seccionador-3p') {
      return '<p class="card-hint">Empieza abierto. Ciérralo desde el panel de simulación ' +
        'o pulsándolo en el lienzo.</p>';
    }

    if (component.type === 'interruptor') {
      return '<p class="card-hint">Empieza abierto. Se conmuta desde el panel o pulsándolo ' +
        'en el lienzo y se queda en la posición elegida.</p>';
    }

    if (component.type === 'pulsador-doble') {
      return '<p class="card-hint">Un solo cabezal: al pulsarlo cierra 13-14 y abre 21-22. ' +
        'Al soltarlo vuelve al reposo.</p>';
    }

    /* Pulsador importado de CADe dibujado como NA y NC: los dos contactos son
       el mismo cabezal y el motor los acciona a la vez. */
    if ((component.type === 'pulsador-na' || component.type === 'pulsador-nc') &&
        component.props && component.props.head) {
      return '<p class="card-hint">Comparte cabezal con «' +
        esc(component.props.head) + '»: al accionar uno se accionan sus dos contactos, como ' +
        'en el esquema original.</p>';
    }

    if (component.type === 'seta-emergencia') {
      return '<p class="card-hint">Al accionarla queda enclavada. Reármala desde el panel ' +
        'de simulación.</p>';
    }

    if (component.type === 'selector-3p') {
      return '<p class="card-hint">En 1 cierra 13-14, en 2 cierra 23-24 y en 0 no cierra nada. ' +
        'Cada clic pasa a la posición siguiente: 1, 0, 2, 0.</p>';
    }

    if (component.type.indexOf('contacto-termico') === 0) {
      return '<p class="card-hint">Sigue el disparo de su relé térmico, su guardamotor u otra ' +
        'protección: escribe su referencia en «Dispositivo».</p>';
    }

    if (CADE.engine.devices.isSensor(component.type)) {
      const type = component.type;
      const cause = type === 'detector' ? 'hay una pieza delante'
        : 'se alcanza ' + (type.indexOf('termostato') === 0 ? 'la temperatura'
          : (type.indexOf('presostato') === 0 ? 'la presión' : 'el nivel'));
      const closes = type === 'detector' || /-na$/.test(type);
      return '<p class="card-hint">Contacto ' + (closes ? 'NA: cierra' : 'NC: abre') + ' cuando ' + cause +
        '. Se simula desde el panel o pulsándolo en el lienzo.</p>';
    }

    if (component.type === 'contactor-inversor-3p') {
      return '<p class="card-hint">Al cerrar cruza sus dos polos centrales: el motor recibe ' +
        'dos fases cambiadas y gira al otro lado. Comparte dispositivo con su bobina, como ' +
        'el contacto de potencia.</p>';
    }

    if (component.type === 'motor-3f-6b') {
      return ratingFields(component) +
        '<p class="card-hint">Los seis bornes permiten cablear estrella o triángulo. ' +
        'El panel de simulación indica la conexión que detecta y el sentido de giro.</p>';
    }

    return ratingFields(component);
  }

  /* Aviso de la importación: los bornes que no se pudieron casar. Desaparece
     cuando el usuario los cablea, porque `importPending` mira los cables. */
  function importHint(component) {
    const pending = CADE.Editor && typeof CADE.Editor.importPending === 'function'
      ? CADE.Editor.importPending(component)
      : [];
    if (!pending.length) return '';

    return '<p class="card-hint is-warn">Al importar no se pudo casar ' +
      (pending.length === 1 ? 'el borne ' : 'los bornes ') + esc(pending.join(', ')) +
      ' con un cable. ' + (pending.length === 1 ? 'Conéctalo' : 'Conéctalos') +
      ' a mano o revisa el esquema de origen.</p>';
  }

  function componentCard(component) {
    const item = CADE.Catalog && CADE.Catalog.find(component.type);
    const name = item ? item.name : component.type;
    const showDevice = DEVICE_TYPES.indexOf(component.type) !== -1;
    const peers = CADE.Editor.devicePeers ? CADE.Editor.devicePeers(component) : [];
    const siblings = peers.length;
    const deviceName = (component.props && component.props.head) || component.device || '';

    return '<h3 class="card-title">Componente</h3>' +
      '<div class="selection-head">' +
        '<span class="selection-kind">' + esc(name) + '</span>' +
        '<span class="mini-badge">' + Math.round(Number(component.rotation) || 0) + '°</span>' +
      '</div>' +
      '<label class="field">' +
        '<span>Referencia</span>' +
        '<input type="text" data-field="label" value="' + esc(component.label || '') +
        '" autocomplete="off" spellcheck="false" aria-label="Referencia del componente">' +
      '</label>' +
      (showDevice
        ? '<label class="field">' +
            '<span>Dispositivo</span>' +
            '<input type="text" data-field="device" value="' + esc(component.device || '') +
            '" placeholder="KM1" autocomplete="off" spellcheck="false" aria-label="Dispositivo asociado">' +
          '</label>'
        : '') +
      propsCard(component) +
      importHint(component) +
      '<div class="field-row">' +
        '<label class="field"><span>X</span>' +
          '<input type="number" step="20" data-field="x" value="' + esc(component.x) +
          '" aria-label="Posición X"></label>' +
        '<label class="field"><span>Y</span>' +
          '<input type="number" step="20" data-field="y" value="' + esc(component.y) +
          '" aria-label="Posición Y"></label>' +
      '</div>' +
      '<div class="selection-actions">' +
        '<button class="btn btn--sm" type="button" data-act="frame" title="Centra la vista y ajusta el zoom a esta pieza">Encuadrar en la vista</button>' +
        '<button class="btn btn--sm" type="button" data-act="rotate">Rotar 90°</button>' +
        '<button class="btn btn--sm btn--danger" type="button" data-act="delete">Eliminar</button>' +
      '</div>' +
      (siblings > 1
        ? '<div class="selection-actions selection-actions--device">' +
            '<button class="btn btn--sm" type="button" data-act="select-device">' +
              'Seleccionar las ' + siblings + ' piezas del dispositivo</button>' +
          '</div>' +
          '<p class="card-hint">Las ' + siblings + ' piezas de «' + esc(deviceName) +
            '» se rodean en el lienzo mientras esta está seleccionada; el botón las selecciona todas.</p>'
        : (showDevice
            ? '<p class="card-hint">La referencia une bobinas y contactos del mismo aparato.</p>'
            : ''));
  }

  function wireCard(wire) {
    const manual = Boolean(wire.label);

    return '<h3 class="card-title">Cable</h3>' +
      '<div class="selection-head">' +
        '<span class="selection-kind">Conexión ortogonal</span>' +
        '<span class="mini-badge">' + (wire.points ? wire.points.length - 1 : 0) + ' tramos</span>' +
      '</div>' +
      '<dl class="kv">' +
        '<div><dt>Desde</dt><dd>' + esc(referenceName(wire.from)) + '</dd></div>' +
        '<div><dt>Hasta</dt><dd>' + esc(referenceName(wire.to)) + '</dd></div>' +
        '<div><dt>En el dibujo</dt><dd>' + Math.round(wireLength(wire)) + ' px</dd></div>' +
      '</dl>' +
      CADE.InspectorExtras.wireFields(wire) +
      '<p class="card-hint">' + (manual
        ? 'El número está movido a mano. Arrástralo en el lienzo o devuélvelo a su sitio.'
        : 'Arrastra el número del cable en el lienzo para moverlo; doble clic sobre él lo ' +
          'devuelve a su sitio.') + '</p>' +
      '<div class="selection-actions">' +
        '<button class="btn btn--sm" type="button" data-act="frame" title="Centra la vista y ajusta el zoom a este cable">Encuadrar en la vista</button>' +
        (manual
          ? '<button class="btn btn--sm" type="button" data-act="reset-label">' +
            'Devolver el número</button>'
          : '') +
        '<button class="btn btn--sm btn--danger" type="button" data-act="delete">Eliminar cable</button>' +
      '</div>';
  }

  /* Herramientas de alineación y reparto de la selección múltiple (fase 63).
     Solo se ofrecen cuando hay piezas suficientes: dos para alinear y tres
     para repartir con huecos iguales. */
  function alignTools(components) {
    if (components.length < 2) return '';

    const edges = [
      ['left', 'Izquierda', 'Alinear a la izquierda'],
      ['hcenter', 'Centro', 'Alinear por el centro horizontal'],
      ['right', 'Derecha', 'Alinear a la derecha'],
      ['top', 'Arriba', 'Alinear arriba'],
      ['vcenter', 'Medio', 'Alinear por el centro vertical'],
      ['bottom', 'Abajo', 'Alinear abajo']
    ];

    return '<div class="selection-tools">' +
      '<p class="selection-tool-title">Alinear</p>' +
      '<div class="align-grid">' +
        edges.map(function (edge) {
          return '<button class="btn btn--sm" type="button" data-act="align" data-edge="' +
            edge[0] + '" aria-label="' + edge[2] + '" title="' + edge[2] + '">' + edge[1] + '</button>';
        }).join('') +
      '</div>' +
      (components.length >= 3
        ? '<p class="selection-tool-title">Distribuir</p>' +
          '<div class="align-grid align-grid--two">' +
            '<button class="btn btn--sm" type="button" data-act="distribute" ' +
              'data-axis="horizontal" aria-label="Repartir con huecos iguales en horizontal" ' +
              'title="Repartir con huecos iguales en horizontal">' +
              'Horizontal</button>' +
            '<button class="btn btn--sm" type="button" data-act="distribute" ' +
              'data-axis="vertical" aria-label="Repartir con huecos iguales en vertical" ' +
              'title="Repartir con huecos iguales en vertical">' +
              'Vertical</button>' +
          '</div>'
        : '') +
      '<p class="card-hint">Se alinean a la rejilla de 20 px y se pueden deshacer.</p>' +
    '</div>';
  }

  function multiCard(components, wires, notes) {
    const extra = notes ? notes.length : 0;
    const total = components.length + wires.length + extra;
    const detail = components.length + (components.length === 1 ? ' componente' : ' componentes') +
      ' · ' + wires.length + (wires.length === 1 ? ' cable' : ' cables') +
      (extra ? ' · ' + extra + (extra === 1 ? ' nota' : ' notas') : '');

    return '<h3 class="card-title">Selección</h3>' +
      '<p class="selection-lead">' + total + ' elementos</p>' +
      '<p class="card-hint">' + detail + '</p>' +
      alignTools(components) +
      '<div class="selection-actions">' +
        '<button class="btn btn--sm" type="button" data-act="frame" title="Centra la vista y ajusta el zoom a lo seleccionado">Encuadrar en la vista</button>' +
        (components.length
          ? '<button class="btn btn--sm" type="button" data-act="rotate">Rotar 90°</button>'
          : '') +
        '<button class="btn btn--sm btn--danger" type="button" data-act="delete">Eliminar</button>' +
      '</div>';
  }

  function referenceName(reference) {
    if (!reference) return 'Libre';
    const component = CADE.Editor.project().components.find(function (item) {
      return item.id === reference.component;
    });
    const label = component ? component.label : '?';
    return label + ' · ' + reference.terminal;
  }

  function wireLength(wire) {
    let total = 0;
    const points = wire.points || [];

    for (let index = 1; index < points.length; index += 1) {
      total += Math.abs(points[index][0] - points[index - 1][0]);
      total += Math.abs(points[index][1] - points[index - 1][1]);
    }

    return total;
  }

  CADE.InspectorCards = {
    componentCard: componentCard,
    wireCard: wireCard,
    multiCard: multiCard
  };
})(window);
