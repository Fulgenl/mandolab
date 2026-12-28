/* ==========================================================================
   MandoLab · exportación (fase 7, PDF y color en la fase 12, dibujo vectorial
   en la 40, la hoja original manda en el marco en la 55)
   Convierte el proyecto en un SVG autónomo (sin CSS externo), en color o en
   tinta, y, a partir de él, en PNG o PDF. El marco y el cajetín son opcionales
   y solo existen al exportar. El PDF no rasteriza: el SVG se traduce a trazos
   y texto real con `CADE.io.pdfSvg`.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const io = CADE.io = CADE.io || {};

  /* Marco, cajetín y ayudas: export-frame.js. */
  const frame = io.exportFrame;
  const esc = frame.esc;
  const fmt = frame.fmt;
  const snapDown = frame.snapDown;
  const snapUp = frame.snapUp;
  const dateLabel = frame.dateLabel;
  const originalSheet = frame.originalSheet;
  const frameBox = frame.frameBox;
  const frameArea = frame.frameArea;
  const zoneMarkup = frame.zoneMarkup;
  const frameMarkup = frame.frameMarkup;
  const MIN_W = frame.MIN_W;
  const MIN_H = frame.MIN_H;

  const INK = '#1f2d34';
  const INK_SOFT = '#43565e';
  const WIRE = '#33474f';
  /* Traduce el contenido de los <text> que genera el programa. */
  function translated(markup) {
    if (!CADE.I18n) return markup;
    return markup.replace(/>([^<>]+)</g, function (whole, text) {
      return '>' + CADE.I18n.translate(text) + '<';
    });
  }

  const PAPER = '#ffffff';
  /* Colores normalizados de conductor y estados activos, con los mismos
     valores que los tokens de css/estilo.css. */
  const CONDUCTOR = {
    l1: '#a2582a',
    l2: '#3c4a50',
    l3: '#7b8b91',
    n: '#2f6bbd',
    pe: '#2f8f4e',
    aire: '#1583a8',
    mixed: '#d4483b'
  };
  const PE_DASH = '#e2b93b';
  const HOT = '#d4483b';
  const LIT = '#e8a01f';

  const FONT = "Helvetica Neue, Helvetica, Arial, sans-serif";

  /* Copia de los trazos de css/simbolos.css con colores fijos de impresión. */
  const STYLE = [
    '.sym{overflow:visible}',
    '.sym-line,.sym-box,.sym-circle,.sym-ellipse{fill:none;stroke:' + INK +
      ';stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
    '.sym-box{stroke-width:1.8}',
    '.sym-ellipse{stroke-width:1.3}',
    '.sym-dash{stroke-dasharray:4 3;stroke-width:1.4}',
    '.sym-dot{fill:' + INK + ';stroke:none}',
    '.sym-source{fill:' + PAPER + ';stroke:' + INK + ';stroke-width:2}',
    '.sym-lamp{fill:none}',
    '.sym-text{fill:' + INK + ';font-family:' + FONT +
      ';font-size:9px;font-weight:600;text-anchor:middle}',
    '.sym-device{font-size:13px;font-weight:700}',
    '.sym-motor{font-size:15px;font-weight:700}',
    '.sym-motor-small{font-size:9.5px;font-weight:600}',
    '.sym-micro{font-size:8px;font-weight:700}',
    '.sym-tag{fill:' + INK_SOFT + ';font-size:8.5px;font-weight:600;text-anchor:start}',
    '.sym-power .sym-line{stroke-width:2.6}',
    '.sym-term{fill:#00afaa;stroke:' + PAPER + ';stroke-width:1.4}',
    '.sym-term-label{fill:#008b87;font-size:8.5px;font-weight:700}',
    '.tag{fill:' + INK_SOFT + ';font-family:' + FONT +
      ';font-size:11px;font-weight:600;text-anchor:middle}',
    '.wire{fill:none;stroke:' + WIRE + ';stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round}',
    '.junction{fill:' + WIRE + '}',
    '.wire-number{fill:' + INK_SOFT + ';font-family:' + FONT +
      ';font-size:10px;font-weight:700;paint-order:stroke;stroke:' + PAPER +
      ';stroke-width:3.5;stroke-linejoin:round}',
    '.xref{fill:' + INK_SOFT + ';font-family:' + FONT + ';font-size:10px;font-weight:400}',
    '.zone{fill:' + INK_SOFT + ';font-family:' + FONT +
      ';font-size:9px;font-weight:700;text-anchor:middle}',
    '.note-text{fill:' + INK + ';font-family:' + FONT + ';font-size:13px}',
    '.note-text--rotulo{font-size:20px;font-weight:700}',
    '.wire.cond-l1{stroke:' + CONDUCTOR.l1 + '}',
    '.wire.cond-l2{stroke:' + CONDUCTOR.l2 + '}',
    '.wire.cond-l3{stroke:' + CONDUCTOR.l3 + '}',
    '.wire.cond-n{stroke:' + CONDUCTOR.n + '}',
    '.wire.cond-pe{stroke:' + CONDUCTOR.pe + '}',
    '.wire.cond-aire{stroke:' + CONDUCTOR.aire + '}',
    '.wire.cond-mixed{stroke:' + CONDUCTOR.mixed + ';stroke-width:3}',
    '.junction.cond-l1{fill:' + CONDUCTOR.l1 + '}',
    '.junction.cond-l2{fill:' + CONDUCTOR.l2 + '}',
    '.junction.cond-l3{fill:' + CONDUCTOR.l3 + '}',
    '.junction.cond-n{fill:' + CONDUCTOR.n + '}',
    '.junction.cond-pe{fill:' + CONDUCTOR.pe + '}',
    '.junction.cond-aire{fill:' + CONDUCTOR.aire + '}',
    '.junction.cond-mixed{fill:' + CONDUCTOR.mixed + '}',
    '.wire-pe-dash{fill:none;stroke:' + PE_DASH + ';stroke-width:1.2;stroke-dasharray:4 3}',
    '.tag--active{fill:' + HOT + '}',
    '.is-active .sym-line,.is-active .sym-box,.is-active .sym-circle,.is-active .sym-ellipse{stroke:' + HOT + '}',
    '.is-active .sym-text{fill:' + HOT + '}',
    '.sym-led{fill:none;stroke:' + INK + ';stroke-width:1.1}',
    '.sym-led.is-on{fill:#16794f;stroke:#16794f}',
    '.sym-piston{fill:' + INK + '}',
    '.is-lit .sym-line,.is-lit .sym-circle{stroke:' + LIT + '}',
    '.is-lit .sym-lamp{fill:' + LIT + '}',
    '.frame{fill:none;stroke:' + INK + ';stroke-width:1.6}',
    '.frame-soft{fill:none;stroke:' + INK + ';stroke-width:0.9}',
    '.tb-label{fill:' + INK_SOFT + ';font-family:' + FONT +
      ';font-size:8px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase}',
    '.tb-value{fill:' + INK + ';font-family:' + FONT + ';font-size:11px;font-weight:600}',
    '.tb-name{fill:' + INK + ';font-family:' + FONT + ';font-size:13px;font-weight:700}'
  ].join('');

  /* Notas con texto (fase 67): una vacía no se exporta ni ocupa sitio. */
  function writtenNotes(project) {
    return (project.notes || []).filter(function (note) {
      return !CADE.EditorRender.noteIsBlank(note);
    });
  }

  /* Caja del contenido: componentes, referencias, cables y notas. `extra`
     añade los rectángulos de las referencias cruzadas. */
  function contentBox(project, extra) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    (project.components || []).forEach(function (component) {
      if (!CADE.Symbols.has(component.type)) return;
      const box = CADE.EditorRender.bounds(component);
      minX = Math.min(minX, box.x);
      minY = Math.min(minY, box.y);
      maxX = Math.max(maxX, box.x + box.w);
      maxY = Math.max(maxY, box.y + box.h + 18);
    });

    (project.wires || []).forEach(function (wire) {
      (wire.points || []).forEach(function (point) {
        minX = Math.min(minX, point[0]);
        minY = Math.min(minY, point[1]);
        maxX = Math.max(maxX, point[0]);
        maxY = Math.max(maxY, point[1]);
      });
    });

    writtenNotes(project).map(CADE.EditorRender.noteBox).concat(extra || []).forEach(function (box) {
      minX = Math.min(minX, box.x);
      minY = Math.min(minY, box.y);
      maxX = Math.max(maxX, box.x + box.w);
      maxY = Math.max(maxY, box.y + box.h);
    });

    if (!Number.isFinite(minX)) {
      return { x: 0, y: 0, w: MIN_W, h: MIN_H };
    }

    return {
      x: snapDown(minX - 40),
      y: snapDown(minY - 40),
      w: Math.max(200, snapUp(maxX + 40) - snapDown(minX - 40)),
      h: Math.max(160, snapUp(maxY + 40) - snapDown(minY - 40))
    };
  }

  function componentMarkup(component, options) {
    const opts = options || {};
    const def = CADE.Symbols.get(component.type);
    if (!def) return '';

    const active = opts.active || false;
    const symbol = CADE.Symbols.render(component.type, {
      label: component.label,
      active: active
    }).replace('<svg ', '<svg width="' + def.w + '" height="' + def.h + '" ');

    const box = CADE.EditorRender.bounds(component);
    const tag = component.type === 'bobina-contactor' ? '' :
      (component.label
        ? '<text class="tag' + (active ? ' tag--active' : '') + '" x="' +
          fmt(box.x + box.w / 2) + '" y="' + fmt(box.y + box.h + 14) + '">' +
          esc(component.label) + '</text>'
        : '');

    return '<g transform="' + CADE.EditorRender.transform(component) + '">' + symbol + '</g>' + tag;
  }

  function wireMarkup(wire, options) {
    const opts = options || {};
    const points = (wire.points || []).map(function (point) {
      return fmt(point[0]) + ',' + fmt(point[1]);
    });

    if (points.length < 2) return '';

    const first = wire.points[0];
    const last = wire.points[wire.points.length - 1];
    const conductor = opts.conductor || '';
    const wireClass = 'wire' + (conductor ? ' cond-' + conductor : '');
    const junctionClass = 'junction' + (conductor ? ' cond-' + conductor : '');
    const guide = conductor === 'pe'
      ? '<polyline class="wire-pe-dash" points="' + points.join(' ') + '"/>'
      : '';

    /* El número del cable, el mismo de la lista y del PDF (fase 46). */
    const flat = wire.points.map(function (point) {
      return { x: point[0], y: point[1] };
    });
    const spot = opts.number
      ? (opts.spot || CADE.EditorRender.wireLabelPoint(flat))
      : null;
    const number = spot
      ? '<text class="wire-number" x="' + fmt(spot.x) + '" y="' + fmt(spot.y) +
        '" text-anchor="' + spot.anchor + '">' + esc(opts.number) + '</text>'
      : '';

    return '<polyline class="' + wireClass + '" points="' + points.join(' ') + '"/>' +
      guide +
      '<circle class="' + junctionClass + '" cx="' + fmt(first[0]) + '" cy="' +
        fmt(first[1]) + '" r="2.6"/>' +
      '<circle class="' + junctionClass + '" cx="' + fmt(last[0]) + '" cy="' +
        fmt(last[1]) + '" r="2.6"/>' +
      number;
  }

  /* SVG completo. `frame` añade marco y cajetín; sin él queda solo el dibujo.
     `color` usa los colores de conductor y los estados activos de `snapshot`. */
  function build(project, options) {
    const opts = options || {};
    const framed = opts.frame !== false;
    const color = opts.color !== false;
    const snapshot = color ? opts.snapshot : null;
    const refs = CADE.CrossRefs && (opts.refs !== undefined ? opts.refs : CADE.CrossRefs.enabled())
      ? CADE.CrossRefs.layout(project, framed)
      : {};
    const refBoxes = Object.keys(refs).map(function (id) { return refs[id].box; });
    const content = contentBox(project, refBoxes);

    let box = content;

    if (framed) {
      /* El marco reserva una franja a la derecha y abajo del tamaño del
         cajetín: así el bloque de rótulo nunca tapa componentes ni cables.
         Si el marco mínimo deja holgura, el dibujo se centra en el área útil;
         con cajetín, la hoja original decide la proporción (fase 55). */
      const sheet = originalSheet(project);
      box = frameBox(content, sheet && sheet.ratio);
    }

    /* Las zonas solo sirven si se ven: van con el marco y si hay referencias. */
    const zones = framed && refBoxes.length ? CADE.CrossRefs.zones(frameArea(box)) : null;

    const name = (project.meta && project.meta.name) || 'Sin título';
    const numbers = opts.numbers !== undefined
      ? Boolean(opts.numbers)
      : (!CADE.Settings || typeof CADE.Settings.wireNumbers !== 'function' ||
          CADE.Settings.wireNumbers());
    const spots = numbers && CADE.WireLabels ? CADE.WireLabels.place(
      project.wires || [],
      (project.components || []).map(function (component) {
        const box = CADE.EditorRender.bounds(component);
        return { x: box.x, y: box.y, w: box.w, h: box.h + 18 };
      }).concat(writtenNotes(project).map(CADE.EditorRender.noteBox), refBoxes),
      CADE.Pages.wireOffset(project)
    ) : [];
    const first = CADE.Pages.wireOffset(project) + 1;
    const notes = writtenNotes(project).map(CADE.EditorRender.noteTextMarkup).join('');
    const body = notes + (project.wires || []).map(function (wire, index) {
      const conductor = color && CADE.WireColors
        ? CADE.WireColors.of(wire, snapshot)
        : '';
      return wireMarkup(wire, {
        conductor: conductor,
        number: numbers ? index + first : null,
        spot: numbers ? spots[index] : null
      });
    }).join('') +
      (project.components || []).map(function (component) {
        const active = (color && snapshot && snapshot.active &&
        snapshot.active[component.id]) || false;
        return componentMarkup(component, { active: active }) + (refs[component.id]
          ? translated(CADE.CrossRefs.markup(refs[component.id], { zoneOf: zones && zones.of }))
          : '');
      }).join('');

    const svg = '<?xml version="1.0" encoding="UTF-8"?>' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + box.w + '" height="' + box.h +
      '" viewBox="' + [box.x, box.y, box.w, box.h].join(' ') + '">' +
      '<title>' + esc(name) + ' · MandoLab</title>' +
      '<style>' + STYLE + '</style>' +
      '<rect x="' + box.x + '" y="' + box.y + '" width="' + box.w + '" height="' + box.h +
        '" fill="' + PAPER + '"/>' +
      body +
      (framed ? frameMarkup(box, project) : '') +
      (zones ? zoneMarkup(frameArea(box), zones) : '') +
      '</svg>';

    return { svg: svg, width: box.w, height: box.h };
  }

  io.exporter = {
    build: build,
    contentBox: contentBox,
    dateLabel: dateLabel
  };
})(window);
