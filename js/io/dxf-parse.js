/* ==========================================================================
   MandoLab · lectura de pares y entidades de un DXF ASCII (fases 27, 42 y 49)
   Un DXF es una lista de pares «código / valor». Aquí se pasan a una lista de
   tokens, se separan las entidades de la sección ENTITIES y se recogen como
   piezas, cables y textos para que el lector del proyecto (`dxf.js`) se ocupe
   solo de interpretarlos. Desde la fase 42 también se leen los vértices de una
   polilínea con su comba (código 42) y se convierten los arcos en puntos
   intermedios. La fase 49 añade la conversión de las entidades ARC y CIRCLE
   sueltas.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  /* Pares código/valor. Se corta con un error claro si el archivo no sigue el
     formato, porque sin esa base nada de lo que venga después es fiable. */
  function pairs(text) {
    const lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
    const list = [];

    for (let index = 0; index + 1 < lines.length; index += 2) {
      const code = lines[index].trim();
      if (!/^\d+$/.test(code)) {
        /* Algunos DXF traen líneas vacías al final; se corta sin romper. */
        if (!code) continue;
        throw new Error('El DXF no tiene el formato de pares código/valor.');
      }
      list.push({ code: code, value: lines[index + 1] });
    }

    return list;
  }

  /* Entidades de ENTITIES, con sus pares de datos ya agrupados. */
  function readEntities(tokens) {
    const entities = [];
    let inside = false;
    let index = 0;

    while (index < tokens.length) {
      const token = tokens[index];

      if (token.code === '0') {
        const value = token.value.trim();

        if (value === 'SECTION') {
          const name = tokens[index + 1];
          inside = Boolean(name && name.value.trim() === 'ENTITIES');
          index += 2;
          continue;
        }

        if (value === 'ENDSEC') {
          inside = false;
          index += 1;
          continue;
        }

        if (inside) {
          const type = value;
          const data = [];
          index += 1;
          while (index < tokens.length && tokens[index].code !== '0') {
            data.push(tokens[index]);
            index += 1;
          }
          entities.push({ type: type, data: data });
          continue;
        }
      }

      index += 1;
    }

    return entities;
  }

  function value(entity, code) {
    const found = entity.data.find(function (pair) { return pair.code === code; });
    return found ? found.value : '';
  }

  function number(entity, code, fallback) {
    const parsed = Number(value(entity, code));
    return Number.isFinite(parsed) ? parsed : (fallback || 0);
  }

  /* Vértices de una LWPOLYLINE con su comba. Los pares 10/20 y el 42 van
     intercalados, así que no vale leer todos los 10 y después todos los 20:
     cada 42 pertenece al vértice que tiene delante. */
  function vertices(entity) {
    const list = [];

    (entity.data || []).forEach(function (pair) {
      if (pair.code === '10') {
        list.push({ x: Number(pair.value), y: 0, bulge: 0 });
        return;
      }

      const current = list[list.length - 1];
      if (!current) return;

      if (pair.code === '20') current.y = Number(pair.value);
      if (pair.code === '42') {
        const bulge = Number(pair.value);
        current.bulge = Number.isFinite(bulge) ? bulge : 0;
      }
    });

    return list.filter(function (item) {
      return Number.isFinite(item.x) && Number.isFinite(item.y);
    });
  }

  /* Un tramo de la polilínea: recto o el arco que describe su comba. La comba
     es la tangente de un cuarto del ángulo incluido y crece en sentido
     antihorario, así que el centro queda a la izquierda de la cuerda. Se parte
     en tramos de 20° como mucho para que la curva se note. */
  function arcInto(out, from, to, bulge) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const chord = Math.hypot(dx, dy);
    const sweep = 4 * Math.atan(bulge || 0);

    if (!chord || Math.abs(sweep) < 1e-6) {
      out.push([to.x, to.y]);
      return 0;
    }

    const offset = (chord / 2) * (1 - bulge * bulge) / (2 * bulge);
    const cx = (from.x + to.x) / 2 + (-dy / chord) * offset;
    const cy = (from.y + to.y) / 2 + (dx / chord) * offset;
    const radius = Math.hypot(from.x - cx, from.y - cy);
    const start = Math.atan2(from.y - cy, from.x - cx);
    const steps = Math.max(2, Math.ceil(Math.abs(sweep) / (Math.PI / 9)));

    for (let step = 1; step < steps; step += 1) {
      const angle = start + (sweep * step) / steps;
      out.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
    }

    out.push([to.x, to.y]);
    return 1;
  }

  /* Puntos de la polilínea con sus arcos ya resueltos. La marca «cerrada»
     repite el primer punto solo si hay más de dos vértices, como antes.
     Devuelve también cuántos tramos eran arco, para contarlo en el informe. */
  function expand(list, closed) {
    const source = list || [];
    const points = [];
    let arcs = 0;

    if (!source.length) return { points: points, arcs: arcs };

    points.push([source[0].x, source[0].y]);

    const wrap = Boolean(closed) && source.length > 2;
    const total = wrap ? source.length : source.length - 1;

    for (let index = 0; index < total; index += 1) {
      const from = source[index];
      const to = source[(index + 1) % source.length];
      arcs += arcInto(points, from, to, from.bulge);
    }

    return { points: points, arcs: arcs };
  }

  function numeric(entity, code, fallback) {
    const parsed = Number(value(entity, code));
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  /* Puntos de un ARC o un CIRCLE suelto (fase 49). El centro está en 10/20,
     el radio en 40 y los ángulos de un ARC en 50 (inicio) y 51 (fin), en
     grados y creciendo en sentido antihorario con la Y hacia arriba, como en
     el plano. Se parte en tramos de 20° como mucho; un círculo da la vuelta
     entera y repite el primer punto para que el cable quede cerrado. */
  function curveOf(entity, full) {
    const cx = numeric(entity, '10', 0);
    const cy = numeric(entity, '20', 0);
    const radius = numeric(entity, '40', 0);
    const points = [];
    if (!(radius > 0)) return points;

    const start = full ? 0 : numeric(entity, '50', 0);
    const end = full ? 360 : numeric(entity, '51', 0);
    let sweep = end - start;
    if (Math.abs(sweep) < 1e-9) sweep = 360;
    while (sweep < 0) sweep += 360;
    if (sweep > 360) sweep = (sweep % 360) || 360;

    const steps = Math.max(2, Math.ceil(sweep / 20));
    const begin = (start * Math.PI) / 180;
    const total = (sweep * Math.PI) / 180;

    for (let step = 0; step <= steps; step += 1) {
      const angle = begin + (total * step) / steps;
      points.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
    }

    /* El círculo cierra exactamente en su primer punto: así el cable queda
       cerrado aunque el coseno de 360° no dé un uno exacto. */
    if (full && points.length > 1) points[points.length - 1] = [points[0][0], points[0][1]];

    return points;
  }

  function cleanLabel(text) {
    return String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 24);
  }

  /* Recoge las entidades de ENTITIES: INSERT con sus ATTRIB, LINE y
     polilíneas como cables (con sus arcos ya resueltos), ARC y CIRCLE sueltos
     como curvas aproximadas por puntos y TEXT/MTEXT como referencias o notas.
     Devuelve también cuántos tramos de polilínea eran arco (`arcs`) y cuántas
     entidades ARC o CIRCLE se convirtieron (`curves`), para el informe. */
  function collect(entities) {
    const inserts = [];
    const wires = [];
    const texts = [];
    let lastInsert = null;
    let classic = null;
    let arcs = 0;
    let curves = 0;

    /* Polilínea clásica: POLYLINE, varios VERTEX y SEQEND. Algunos programas
       la usan en lugar de LWPOLYLINE; antes se descartaba sin avisar. Cada
       VERTEX puede traer su comba (código 42) para el tramo que empieza en él. */
    function flushClassic() {
      if (!classic) return;
      const built = expand(classic.vertices, classic.closed);
      arcs += built.arcs;
      if (built.points.length > 1) wires.push(built.points);
      classic = null;
    }

    entities.forEach(function (entity) {
      if (entity.type === 'POLYLINE') {
        flushClassic();
        classic = {
          vertices: [],
          closed: (number(entity, '70') & 1) === 1
        };
        lastInsert = null;
        return;
      }

      if (entity.type === 'VERTEX') {
        if (classic) {
          classic.vertices.push({
            x: number(entity, '10'),
            y: number(entity, '20'),
            bulge: number(entity, '42')
          });
        }
        return;
      }

      if (entity.type === 'SEQEND') {
        flushClassic();
        lastInsert = null;
        return;
      }

      /* Cualquier otra entidad cierra una polilínea a la que le falte SEQEND. */
      flushClassic();

      if (entity.type === 'INSERT') {
        const insert = {
          block: value(entity, '2'),
          x: number(entity, '10'),
          y: number(entity, '20'),
          rotation: number(entity, '50'),
          attribs: []
        };
        inserts.push(insert);
        lastInsert = insert;
        return;
      }

      if (entity.type === 'ATTRIB') {
        if (lastInsert) {
          lastInsert.attribs.push({ tag: value(entity, '2'), text: value(entity, '1') });
        }
        return;
      }

      if (entity.type === 'TEXT' || entity.type === 'MTEXT') {
        texts.push(CADE.DxfText.read(entity));
        lastInsert = null;
        return;
      }

      if (entity.type === 'LINE') {
        wires.push([[number(entity, '10'), number(entity, '20')],
          [number(entity, '11'), number(entity, '21')]]);
        lastInsert = null;
        return;
      }

      if (entity.type === 'LWPOLYLINE') {
        const built = expand(vertices(entity), (number(entity, '70') & 1) === 1);
        arcs += built.arcs;
        if (built.points.length > 1) wires.push(built.points);
        lastInsert = null;
        return;
      }

      /* ARC y CIRCLE sueltos (fase 49): se aproximan por puntos como los
         arcos de las polilíneas. Un CIRCLE da la vuelta entera y queda cerrado. */
      if (entity.type === 'ARC' || entity.type === 'CIRCLE') {
        const points = curveOf(entity, entity.type === 'CIRCLE');
        if (points.length > 1) {
          wires.push(points);
          curves += 1;
        }
        lastInsert = null;
        return;
      }

      lastInsert = null;
    });

    flushClassic();

    return { inserts: inserts, wires: wires, texts: texts, arcs: arcs, curves: curves };
  }

  CADE.DxfParse = {
    pairs: pairs,
    readEntities: readEntities,
    value: value,
    number: number,
    vertices: vertices,
    expand: expand,
    curveOf: curveOf,
    cleanLabel: cleanLabel,
    collect: collect,
    /* El nombre del bloque se interpreta en dxf-blocks.js (fase 68). */
    blockType: function (name) { return CADE.DxfBlocks.blockType(name); }
  };
})(window);
