/* ==========================================================================
   MandoLab · números de los cables (fases 47 y 48)
   Decide dónde se escribe el número de cada cable sin depender del DOM.
   Prueba posiciones alrededor de sus tramos (primero el centro del más
   largo, por el lado de siempre) y se queda con la primera que no pisa
   piezas, otros cables ni otros números. Si el cable trae un desplazamiento
   manual (`label`), manda ese punto y su caja estorba a los demás. Si todo
   choca, usa la de siempre para que el cable nunca se quede sin número.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  const CHAR_W = 6.2;                       // ancho aproximado de un dígito a 10 px
  const LINE_H = 10;                        // alto de la línea del número
  const PAD = 1;                            // aire alrededor de la caja
  const FRACTIONS = [0.5, 0.35, 0.65];      // centro y tercios del tramo

  function flat(points) {
    return (points || []).map(function (point) {
      return Array.isArray(point)
        ? { x: point[0], y: point[1] }
        : { x: point.x, y: point.y };
    });
  }

  /* Caja que ocupa el texto con su línea base y su anclaje. */
  function boxOf(x, y, anchor, width) {
    const left = anchor === 'end' ? x - width : anchor === 'middle' ? x - width / 2 : x;
    return { x: left, y: y - 8, w: width, h: LINE_H };
  }

  function padded(rect) {
    return { x: rect.x - PAD, y: rect.y - PAD, w: rect.w + PAD * 2, h: rect.h + PAD * 2 };
  }

  function intersects(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  /* Tramos del cable de más largo a más corto: el orden es la preferencia. */
  function segmentsOf(points, wireIndex) {
    const list = [];

    for (let index = 0; index + 1 < points.length; index += 1) {
      const a = points[index];
      const b = points[index + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.abs(dx) + Math.abs(dy);
      if (length < 1) continue;

      list.push({
        a: a, b: b, dx: dx, dy: dy, length: length,
        horizontal: Math.abs(dx) >= Math.abs(dy),
        wire: wireIndex, segment: index
      });
    }

    return list.sort(function (one, two) { return two.length - one.length; });
  }

  /* Punto del lado preferido (encima si es horizontal, a la derecha si es
     vertical) o del otro lado cuando `alternate` es verdadero. */
  function sideSpot(segment, t, alternate) {
    const px = segment.a.x + segment.dx * t;
    const py = segment.a.y + segment.dy * t;

    if (segment.horizontal) {
      return alternate
        ? { x: px, y: py + 12, anchor: 'middle' }
        : { x: px, y: py - 6, anchor: 'middle' };
    }

    return alternate
      ? { x: px - 8, y: py + 3, anchor: 'end' }
      : { x: px + 8, y: py + 3, anchor: 'start' };
  }

  function candidatesFor(points, text, wireIndex) {
    const list = [];
    const flatPoints = flat(points);
    const width = Math.max(1, String(text).length) * CHAR_W;
    const segments = segmentsOf(flatPoints, wireIndex);

    segments.forEach(function (segment) {
      [false, true].forEach(function (alternate) {
        FRACTIONS.forEach(function (t) {
          const spot = sideSpot(segment, t, alternate);
          const box = boxOf(spot.x, spot.y, spot.anchor, width);

          list.push({
            x: spot.x, y: spot.y, anchor: spot.anchor,
            wire: wireIndex, segment: segment.segment,
            rect: padded(box), box: box
          });
        });
      });
    });

    return list;
  }

  function defaultPoint(points) {
    const segments = segmentsOf(flat(points), 0);
    if (!segments.length) return null;

    const spot = sideSpot(segments[0], FRACTIONS[0], false);
    return { x: spot.x, y: spot.y, anchor: spot.anchor };
  }

  /* Rectángulos de todos los tramos: el número no debe montarse encima de
     ningún conductor, ni del suyo propio ni de los demás. */
  function segmentRects(wires) {
    const rects = [];

    (wires || []).forEach(function (wire, wireIndex) {
      const points = flat(wire.points);

      for (let index = 0; index + 1 < points.length; index += 1) {
        const a = points[index];
        const b = points[index + 1];

        rects.push({
          wire: wireIndex, segment: index,
          rect: {
            x: Math.min(a.x, b.x) - 3, y: Math.min(a.y, b.y) - 3,
            w: Math.abs(b.x - a.x) + 6, h: Math.abs(b.y - a.y) + 6
          }
        });
      }
    });

    return rects;
  }

  /* Reparte rectángulos en celdas de 200 px: cada número solo se compara con
     los tramos que tiene cerca. */
  const CELL = 200;

  function eachCell(rect, visit) {
    for (let cx = Math.floor(rect.x / CELL); cx <= Math.floor((rect.x + rect.w) / CELL); cx += 1) {
      for (let cy = Math.floor(rect.y / CELL); cy <= Math.floor((rect.y + rect.h) / CELL); cy += 1) {
        visit(cx + ',' + cy);
      }
    }
  }

  function bucket() {
    const cells = new Map();
    return {
      add: function (rect, owner) {
        eachCell(rect, function (key) {
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push({ rect: rect, owner: owner });
        });
      },
      hits: function (rect, skip) {
        let found = false;
        eachCell(rect, function (key) {
          if (found) return;
          found = (cells.get(key) || []).some(function (item) {
            return !(skip && skip(item.owner)) && intersects(rect, item.rect);
          });
        });
        return found;
      }
    };
  }

  /* Desplazamiento manual del número (fase 48): `{ dx, dy }` relativos al
     punto por defecto del cable. Devuelve null si no es válido. */
  function manualOffset(label) {
    if (!label || typeof label !== 'object' || Array.isArray(label)) return null;
    const dx = label.dx === null || label.dx === undefined || label.dx === '' ? NaN : Number(label.dx);
    const dy = label.dy === null || label.dy === undefined || label.dy === '' ? NaN : Number(label.dy);
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
    return { dx: dx, dy: dy };
  }

  function manualSpot(points, label) {
    const offset = manualOffset(label);
    if (!offset) return null;

    const base = defaultPoint(points);
    if (!base) return null;

    return {
      x: base.x + offset.dx,
      y: base.y + offset.dy,
      anchor: base.anchor
    };
  }

  /* Coloca el número de cada cable. `obstacles` son rectángulos que no se
     deben pisar (las piezas). Si el cable trae `label` manual, manda ese
     punto y su caja se convierte en obstáculo para los automáticos.
     Devuelve un punto por cable, o null. */
  function place(wires, obstacles, offset) {
    const first = (offset || 0) + 1;
    const list = wires || [];
    const fixed = bucket();
    const segments = bucket();
    const placed = bucket();
    (obstacles || []).forEach(function (rect) { fixed.add(rect); });
    segmentRects(list).forEach(function (item) { segments.add(item.rect, item); });

    const spots = list.map(function (wire, wireIndex) {
      const points = flat(wire.points);
      if (points.length < 2) return null;

      const manual = manualSpot(points, wire.label);
      if (!manual) return null;

      const width = Math.max(1, String(wireIndex + first).length) * CHAR_W;
      const box = boxOf(manual.x, manual.y, manual.anchor, width);
      fixed.add(padded(box));
      placed.add(box);

      return { x: manual.x, y: manual.y, anchor: manual.anchor, rect: box, manual: true };
    });

    list.forEach(function (wire, wireIndex) {
      if (spots[wireIndex]) return;

      const points = flat(wire.points);
      if (points.length < 2) return;

      const candidates = candidatesFor(points, String(wireIndex + first), wireIndex);
      if (!candidates.length) return;

      function clean(candidate) {
        return !fixed.hits(candidate.rect) &&
          !segments.hits(candidate.rect, function (item) {
            return item.wire === wireIndex && item.segment === candidate.segment;
          }) &&
          !placed.hits(candidate.rect);
      }

      const chosen = candidates.find(clean) || candidates[0];
      placed.add(chosen.rect);
      spots[wireIndex] = { x: chosen.x, y: chosen.y, anchor: chosen.anchor, rect: chosen.box };
    });

    return spots;
  }

  CADE.WireLabels = {
    place: place,
    candidates: candidatesFor,
    defaultPoint: defaultPoint,
    manualOffset: manualOffset,
    manualSpot: manualSpot,
    boxOf: boxOf,
    intersects: intersects
  };
})(window);
