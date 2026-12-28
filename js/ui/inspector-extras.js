/* ==========================================================================
   MandoLab · inspector · cables, autómata y neumática
   Fichas de las piezas y datos que no son de mando ni de potencia. Las llama
   inspector-cards.js y devuelven HTML ya escapado.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const esc = CADE.util.escapeHtml;

  function hint(text) { return '<p class="card-hint">' + text + '</p>'; }

  function field(name, input) {
    return '<label class="field"><span>' + name + '</span>' + input + '</label>';
  }

  function numberInput(attr, value, min, max, step) {
    return '<input type="number" min="' + min + '" max="' + max + '" step="' + step + '" ' + attr +
      ' value="' + (value ? esc(String(value)) : '') + '">';
  }

  /* Icc en el origen: sin ella el cortocircuito solo cuenta los cables. */
  function sourceFields(component) {
    const icc = Number(component.props && component.props.icc) || 0;
    return field('Icc en el origen (kA)', numberInput('data-prop="icc"', icc, 0, 200, 0.5)) +
      hint('Corriente de cortocircuito que da la red en este punto. Déjala vacía si no la conoces.');
  }

  function plcFields(component) {
    const program = CADE.engine.plcLang.compile(CADE.engine.plc.programOf(component));
    return '<div class="selection-actions">' +
        '<button class="btn btn--sm btn--primary" type="button" data-plc="' + esc(component.id) +
        '">Programar</button></div>' +
      '<dl class="kv"><div><dt>Líneas de programa</dt><dd>' + program.rungs.length + '</dd></div>' +
      (program.errors.length ? '<div><dt>Con errores</dt><dd>' + program.errors.length + '</dd></div>' : '') +
      '</dl>' +
      hint('Aliméntalo entre L y N. Una entrada está a 1 con fase; las salidas son contactos de relé que ' +
        'unen C con Q1 a Q4.');
  }

  function textProp(name, prop, value) {
    return field(name, '<input type="text" maxlength="24" data-prop="' + prop + '" value="' +
      esc(String(value || '')) + '">');
  }

  function cylinderFields(component) {
    const props = component.props || {};
    const stroke = (Number(props.stroke) || CADE.engine.air.STROKE.base) / 1000;
    return field('Tiempo de carrera (s)', numberInput('data-prop="stroke"', stroke, 0.1, 60, 0.1)) +
      '<div class="field-row">' +
        textProp('Final dentro', 'sensorIn', props.sensorIn) +
        textProp('Final fuera', 'sensorOut', props.sensorOut) +
      '</div>' +
      hint('Escribe el nombre de los finales de carrera que pisa el vástago al recogerse y al salir.');
  }

  const AIR_HINTS = {
    'compresor': 'Da presión a todos los tubos que salen de él.',
    'unidad-aire': 'Filtra y regula. En la simulación solo deja pasar el aire.',
    'valvula-32-pulsador': 'Mientras la pulsas une 1 con 2; al soltarla, 2 escapa por 3.',
    'valvula-52-palanca': 'En reposo une 1 con 2; accionada, 1 con 4. Se queda como la dejes.',
    'valvula-32-electro': 'La mueve la electroválvula que tenga su mismo nombre en «Dispositivo».',
    'valvula-52-electro': 'La mueve la electroválvula que tenga su mismo nombre en «Dispositivo».'
  };

  function propsFor(component) {
    const type = component.type;
    const props = component.props || {};
    if (type === 'automata') return plcFields(component);
    if (!CADE.engine.air.isAir(type)) return '';
    if (type.indexOf('cilindro') === 0) return cylinderFields(component);
    if (type === 'regulador-caudal') {
      return field('Apertura (%)', numberInput('data-prop="open"', Number(props.open) || 50, 1, 100, 5)) +
        hint('Frena el aire de 1 a 2 y lo deja libre de 2 a 1.');
    }
    if (type === 'valvula-52-biestable') {
      return textProp('Bobina de vuelta', 'coil12', props.coil12) +
        hint('La electroválvula con su mismo nombre en «Dispositivo» la acciona y esta otra la devuelve.');
    }
    return hint(AIR_HINTS[type] || '');
  }

  /* --- Cable ---------------------------------------------------------------- */

  function sectionOptions(section) {
    const list = CADE.engine.cables.SECTIONS.slice();
    if (section && list.indexOf(section) === -1) list.push(section);
    list.sort(function (a, b) { return a - b; });
    return '<option value="">—</option>' + list.map(function (value) {
      return '<option value="' + value + '"' + (value === section ? ' selected' : '') + '>' +
        String(value).replace('.', ',') + '</option>';
    }).join('');
  }

  function cableInputs(cable) {
    const data = cable || {};
    return '<div class="field-row">' +
        field('Longitud (m)', numberInput('data-cable="length"', data.length, 0.1, 5000, 1)) +
        field('Sección (mm²)', '<select data-cable="section">' + sectionOptions(data.section) + '</select>') +
      '</div>' +
      field('Material', '<select data-cable="material">' +
        '<option value="cu">Cobre</option>' +
        '<option value="al"' + (data.material === 'al' ? ' selected' : '') + '>Aluminio</option></select>');
  }

  function row(name, value) {
    return '<div><dt>' + name + '</dt><dd>' + value + '</dd></div>';
  }

  function wireFields(wire) {
    const project = CADE.Editor.whole();
    if (CADE.engine.air.isTube(project, wire)) return hint('Es un tubo de aire: no lleva sección.');

    const number = CADE.Medidas.number;
    const data = CADE.engine.cables.dataOf(wire);
    const result = data && CADE.CablesUI.result().wires[wire.id];
    return cableInputs(wire.cable) + (data
      ? '<dl class="kv">' + row('Resistencia', number(CADE.engine.cables.ohmsOf(data)) + ' Ω') +
        (result && result.current > 1e-6
          ? row('Intensidad', number(result.current) + ' A') + row('Caída', number(result.drop) + ' V')
          : '') + '</dl>'
      : hint('Sin longitud y sección cuenta como un cable ideal, sin caída de tensión.'));
  }

  CADE.InspectorExtras = {
    propsFor: propsFor,
    sourceFields: sourceFields,
    wireFields: wireFields,
    cableInputs: cableInputs
  };
})(window);
