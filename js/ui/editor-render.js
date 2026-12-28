/* ==========================================================================
   MandoLab · dibujo del editor
   Geometría y markup SVG de componentes, terminales y cables. No guarda
   estado: el editor decide qué se dibuja y aquí solo se construye el dibujo.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  function defOf(component) {
    return CADE.Symbols ? CADE.Symbols.get(component.type) : null;
  }

  /* Grados -> 0, 1, 2 o 3 cuartos de vuelta. */
  function stepOf(component) {
    const rotation = Number(component.rotation) || 0;
    return ((Math.round(rotation / 90) % 4) + 4) % 4;
  }

  /* Tamaño del rectángulo que ocupa el componente ya rotado. */
  function sizeOf(component) {
    const def = defOf(component);
    if (!def) return { w: 0, h: 0 };

    return stepOf(component) % 2 === 1
      ? { w: def.h, h: def.w }
      : { w: def.w, h: def.h };
  }

  function bounds(component) {
    const size = sizeOf(component);
    return {
      x: Number(component.x) || 0,
      y: Number(component.y) || 0,
      w: size.w,
      h: size.h
    };
  }

  /* La rotación gira sobre la esquina superior izquierda del símbolo y el
     grupo se desplaza para que el resultado vuelva al cuadrante positivo.
     Así los terminales siguen cayendo en múltiplos de 20. */
  function transform(component) {
    const def = defOf(component);
    if (!def) return '';

    const step = stepOf(component);
    const x = Number(component.x) || 0;
    const y = Number(component.y) || 0;

    if (step === 1) return 'translate(' + (x + def.h) + ' ' + y + ') rotate(90)';
    if (step === 2) return 'translate(' + (x + def.w) + ' ' + (y + def.h) + ') rotate(180)';
    if (step === 3) return 'translate(' + x + ' ' + (y + def.w) + ') rotate(270)';
    return 'translate(' + x + ' ' + y + ')';
  }

  function terminalPoint(component, terminalId) {
    const def = defOf(component);
    if (!def) return null;

    const terminal = def.terminals.find(function (item) {
      return item.id === terminalId;
    });
    if (!terminal) return null;

    const x = Number(component.x) || 0;
    const y = Number(component.y) || 0;

    switch (stepOf(component)) {
      case 1: return { x: x + (def.h - terminal.y), y: y + terminal.x };
      case 2: return { x: x + (def.w - terminal.x), y: y + (def.h - terminal.y) };
      case 3: return { x: x + terminal.y, y: y + (def.w - terminal.x) };
      default: return { x: x + terminal.x, y: y + terminal.y };
    }
  }

  function terminalPoints(component) {
    const def = defOf(component);
    if (!def) return [];

    return def.terminals.map(function (terminal) {
      const point = terminalPoint(component, terminal.id);
      return {
        component: component.id,
        terminal: terminal.id,
        x: point.x,
        y: point.y
      };
    });
  }

  function fmt(value) {
    return Math.round((Number(value) || 0) * 100) / 100;
  }

  function escapeHtml(value) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return map[char];
    });
  }

  /* El símbolo es un <svg> anidado con el tamaño de su viewBox. */
  function symbolSvg(component, active, detail) {
    const def = defOf(component);
    if (!def) return '';

    const markup = CADE.Symbols.render(component.type, {
      label: component.label,
      active: active || false,
      detail: detail
    });
    return markup.replace(
      '<svg ',
      '<svg x="0" y="0" width="' + def.w + '" height="' + def.h + '" '
    );
  }

  function tagMarkup(component, options) {
    /* La bobina dibuja su referencia dentro de la caja. */
    if (component.type === 'bobina-contactor') return '';

    let label = String(component.label || component.device || '');
    if (!label) return '';

    /* La fuente enseña su tensión de red junto a la referencia. */
    const values = CADE.engine && CADE.engine.values;
    if (values && typeof values.isSource === 'function' && values.isSource(component.type)) {
      label += ' · ' + Math.round(values.sourceVoltageOf(component)) + ' V';
    }

    /* El motor en marcha enseña hacia dónde gira, sin abrir el panel. */
    const direction = options && options.direction;
    if (direction === 1) label += ' · ↻';
    else if (direction === -1) label += ' · ↺';

    const box = bounds(component);
    return '<text class="component-tag" x="' + fmt(box.x + box.w / 2) +
      '" y="' + fmt(box.y + box.h + 16) + '">' + escapeHtml(label) + '</text>';
  }

  function componentMarkup(component, selected, options) {
    if (!defOf(component)) return '';

    const opts = options || {};
    const tag = tagMarkup(component, opts);
    const box = bounds(component);
    const pad = 6;
    const pending = opts.importPending || [];
    /* El área de agarre cubre el rectángulo entero (y la referencia de debajo):
       así se puede arrastrar la pieza sin acertar en un trazo de 1 px. */
    const hitHeight = box.h + pad * 2 + (tag ? 20 : 0);
    /* Los mandos se accionan con el reloj en marcha; la pista va en el
       tooltip para no tener que adivinarlo. */
    const manual = Boolean(CADE.engine && CADE.engine.devices &&
      CADE.engine.devices.kindOf(component.type) === 'manual');
    const item = manual && CADE.Catalog ? CADE.Catalog.find(component.type) : null;
    const title = manual
      ? component.label + ' · ' + (item ? item.name : component.type) +
        ' · con la simulación en marcha, un clic lo acciona'
      : (pending.length
          ? component.label + ' · al importar no se pudo casar ' +
            (pending.length === 1 ? 'el borne ' : 'los bornes ') + pending.join(', ') +
            '; conéctalos a mano'
          : '');

    return '<g class="component-node' + (selected ? ' is-selected' : '') +
      (opts.active ? ' is-active' : '') + (opts.live ? ' is-live' : '') +
      (opts.overlap ? ' is-overlap' : '') + (opts.peer ? ' is-device-peer' : '') +
      (manual ? ' is-mando' : '') +
      (pending.length ? ' is-import' : '') +
      '" data-id="' + escapeHtml(component.id) + '">' +
      '<rect class="component-hit" x="' + fmt(box.x - pad) + '" y="' + fmt(box.y - pad) +
        '" width="' + fmt(box.w + pad * 2) + '" height="' + fmt(hitHeight) + '" rx="6">' +
        (title ? '<title>' + escapeHtml(title) + '</title>' : '') +
      '</rect>' +
      (opts.peer
        ? '<rect class="device-peer-box" x="' + fmt(box.x) + '" y="' + fmt(box.y) +
            '" width="' + fmt(box.w) + '" height="' + fmt(box.h) + '" rx="4"/>'
        : '') +
      (opts.overlap
        ? '<rect class="overlap-box" x="' + fmt(box.x) + '" y="' + fmt(box.y) +
            '" width="' + fmt(box.w) + '" height="' + fmt(box.h) + '" rx="4"/>'
        : '') +
      (pending.length
        ? '<rect class="import-box" x="' + fmt(box.x) + '" y="' + fmt(box.y) +
            '" width="' + fmt(box.w) + '" height="' + fmt(box.h) + '" rx="4"/>'
        : '') +
      '<g class="component-shape" transform="' + transform(component) + '">' +
        symbolSvg(component, opts.active, opts.detail) +
      '</g>' + tag + (opts.xref || '') + '</g>';
  }

  function terminalsMarkup(component, pending, wiring) {
    if (!defOf(component)) return '';

    const list = pending || [];
    const origin = wiring && wiring.origin;
    const taken = (wiring && wiring.taken) || null;

    return terminalPoints(component).map(function (point) {
      const flagged = list.indexOf(point.terminal) !== -1;
      const key = point.component + ':' + point.terminal;
      const isOrigin = Boolean(origin && origin.component === point.component &&
        origin.terminal === point.terminal);
      const isTaken = Boolean(taken && taken.has(key));
      const state = !taken ? '' : isOrigin ? ' is-origin' : isTaken ? ' is-taken' : ' is-free';
      const note = flagged ? ' · sin casar al importar' : '';
      const guide = !taken ? '' : isOrigin ? ' · inicio del cable'
        : isTaken ? ' · ya tiene cable' : ' · libre';

      /* Con un cable en curso, los bornes libres se rodean de un anillo y los
         que ya tienen cable se atenúan. Se pueden seguir usando: el anillo
         guía, no bloquea. */
      const ring = state === ' is-free'
        ? '<circle class="terminal-ring" cx="' + fmt(point.x) + '" cy="' + fmt(point.y) +
          '" r="5.4"/>'
        : state === ' is-origin'
          ? '<circle class="terminal-ring is-origin" cx="' + fmt(point.x) + '" cy="' +
            fmt(point.y) + '" r="6"/>'
          : '';

      return ring +
        '<circle class="terminal-dot' + (flagged ? ' is-pending' : '') + state +
        '" cx="' + fmt(point.x) + '" cy="' + fmt(point.y) + '" r="2.4"/>' +
        '<circle class="terminal-hit" data-component="' + escapeHtml(point.component) +
        '" data-terminal="' + escapeHtml(point.terminal) + '" cx="' + fmt(point.x) +
        '" cy="' + fmt(point.y) + '" r="9"><title>' +
        escapeHtml(point.terminal + note + guide) + '</title></circle>';
    }).join('');
  }

  function pointsAttr(points) {
    return points.map(function (point) {
      return fmt(point.x) + ',' + fmt(point.y);
    }).join(' ');
  }

  /* Punto por defecto del número del cable (fase 46): el centro de su tramo
     más largo, apartado del trazo. La fase 47 elige entre varios puntos
     con CADE.WireLabels; aquí queda el de siempre como respaldo. */
  function wireLabelPoint(points) {
    if (!points || points.length < 2) return null;
    if (CADE.WireLabels) return CADE.WireLabels.defaultPoint(points);
    return null;
  }

  function wireNumberMarkup(points, number, spot) {
    if (number === null || number === undefined || number === '') return '';

    const at = spot || wireLabelPoint(points);
    if (!at) return '';

    const manual = Boolean(spot && spot.manual);

    return '<text class="wire-number' + (manual ? ' is-manual' : '') +
      '" x="' + fmt(at.x) + '" y="' + fmt(at.y) +
      '" text-anchor="' + at.anchor + '">' + escapeHtml(String(number)) + '</text>';
  }

  /* La lectura va en el centro del tramo más largo, al otro lado del número.
     `place` es el ajuste guardado en el cable: { dx, dy } y/o { hidden }. */
  function measureMarkup(points, text, place) {
    let best = 1;
    let length = -1;
    for (let i = 1; i < points.length; i += 1) {
      const size = Math.abs(points[i].x - points[i - 1].x) + Math.abs(points[i].y - points[i - 1].y);
      if (size > length) { length = size; best = i; }
    }
    const x = (points[best].x + points[best - 1].x) / 2;
    const y = (points[best].y + points[best - 1].y) / 2;
    const flat = points[best].y === points[best - 1].y;

    /* En los tramos verticales se escribe a lo largo, para no pisar al vecino. */
    let at = flat ? { x: x, y: y + 12 } : { x: x + 10, y: y };
    const moved = place && Number.isFinite(place.dx) && Number.isFinite(place.dy);
    if (moved) at = { x: at.x + place.dx, y: at.y + place.dy };
    const hidden = Boolean(place && place.hidden);

    return '<text class="wire-measure' + (moved ? ' is-manual' : '') + (hidden ? ' is-hidden' : '') +
      '" x="' + fmt(at.x) + '" y="' + fmt(at.y) +
      '" text-anchor="middle"' +
      (flat ? '' : ' transform="rotate(-90 ' + fmt(at.x) + ' ' + fmt(at.y) + ')"') + '>' +
      escapeHtml(text) + '</text>';
  }

  function wireMarkup(wire, selected, live, conductor, number, spot, measure) {
    const points = (wire.points || []).map(function (point) {
      return { x: point[0], y: point[1] };
    });

    if (points.length < 2) return '';

    const attr = pointsAttr(points);
    const first = points[0];
    const last = points[points.length - 1];
    const cond = conductor || '';
    const names = CADE.WireColors;
    const manual = Boolean(spot && spot.manual);
    const heading = number === null || number === undefined || number === ''
      ? ''
      : 'Cable ' + number + (manual ? ' · número movido a mano' : '');
    const conductorName = cond && names && names.label(cond) ? names.label(cond) : '';
    const reading = measure && CADE.Medidas ? CADE.Medidas.wireText(measure) : '';
    const titleText = [heading, conductorName, reading].filter(Boolean).join(' · ');
    const title = titleText ? '<title>' + escapeHtml(titleText) + '</title>' : '';

    /* Los puntos solo recorren los cables por los que de verdad pasa corriente,
       en su sentido; en modo electrones van y vienen con la fase que llevan. */
    const flow = measure && measure.direction
      ? '<polyline class="wire-flow' + (measure.direction < 0 ? ' is-reverse' : '') +
        '" style="--fase:' + fmt(((measure.angle % 360) + 360) % 360 / 360) +
        '" points="' + attr + '"/>'
      : '';

    return '<g class="wire-node' + (selected ? ' is-selected' : '') +
      (live ? ' is-live' : '') + (cond ? ' cond-' + cond : '') +
      '" data-id="' + escapeHtml(wire.id) + '">' +
      title +
      '<polyline class="wire-hit" points="' + attr + '"/>' +
      '<polyline class="wire" points="' + attr + '"/>' +
      flow +
      (cond === 'pe' ? '<polyline class="wire-pe-dash" points="' + attr + '"/>' : '') +
      '<circle class="wire-junction" cx="' + fmt(first.x) + '" cy="' + fmt(first.y) + '" r="2.6"/>' +
      '<circle class="wire-junction" cx="' + fmt(last.x) + '" cy="' + fmt(last.y) + '" r="2.6"/>' +
      wireNumberMarkup(points, number, spot) +
      (measure && measure.current ? measureMarkup(points, reading, wire.measure) : '') +
      '</g>';
  }

  function previewMarkup(points) {
    if (!points || points.length < 2) return '';

    const last = points[points.length - 1];
    return '<polyline class="wire-preview" points="' + pointsAttr(points) + '"/>' +
      '<circle class="wire-preview-end" cx="' + fmt(last.x) + '" cy="' + fmt(last.y) + '" r="4"/>';
  }

  function selectionMarkup(component) {
    const box = bounds(component);
    return '<rect class="selection-box" x="' + fmt(box.x - 6) + '" y="' + fmt(box.y - 6) +
      '" width="' + fmt(box.w + 12) + '" height="' + fmt(box.h + 12) +
      '" rx="6" vector-effect="non-scaling-stroke"/>';
  }

  function marqueeMarkup(rect) {
    if (!rect) return '';
    return '<rect class="marquee" x="' + fmt(rect.x) + '" y="' + fmt(rect.y) +
      '" width="' + fmt(rect.w) + '" height="' + fmt(rect.h) +
      '" vector-effect="non-scaling-stroke"/>';
  }

  /* Guías de alineación mientras se arrastra una pieza: una línea vertical
     por cada altura de terminal compartida y una horizontal por cada eje. */
  function guidesMarkup(guides) {
    return (guides || []).map(function (guide) {
      if (guide.x !== undefined) {
        return '<line class="align-guide" x1="' + fmt(guide.x) + '" y1="' + fmt(guide.y1) +
          '" x2="' + fmt(guide.x) + '" y2="' + fmt(guide.y2) + '"/>';
      }
      return '<line class="align-guide" x1="' + fmt(guide.x1) + '" y1="' + fmt(guide.y) +
        '" x2="' + fmt(guide.x2) + '" y2="' + fmt(guide.y) + '"/>';
    }).join('');
  }

  function ghostMarkup(type, x, y) {
    if (!CADE.Symbols || !CADE.Symbols.has(type)) return '';

    const def = CADE.Symbols.get(type);
    return '<g class="symbol-ghost" transform="translate(' + fmt(x) + ' ' + fmt(y) + ')">' +
      symbolSvg({ type: type, x: 0, y: 0, rotation: 0, label: '' }) +
      '</g>';
  }

  CADE.EditorRender = {
    grid: 20,
    bounds: bounds,
    sizeOf: sizeOf,
    transform: transform,
    terminalPoint: terminalPoint,
    terminalPoints: terminalPoints,
    componentMarkup: componentMarkup,
    terminalsMarkup: terminalsMarkup,
    wireMarkup: wireMarkup,
    wireLabelPoint: wireLabelPoint,
    wireNumberMarkup: wireNumberMarkup,
    previewMarkup: previewMarkup,
    selectionMarkup: selectionMarkup,
    marqueeMarkup: marqueeMarkup,
    guidesMarkup: guidesMarkup,
    ghostMarkup: ghostMarkup,
  };
})(window);
