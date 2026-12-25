/* ==========================================================================
   MandoLab · uniones en T de un DXF (fase 44)
   Un plano puede dibujar un cable como un tramo largo con otro que muere en
   su mitad, o como varias LINE que se encuentran en un mismo punto. El
   modelo de cable tiene solo dos extremos, así que aquí se parte el tramo
   largo por el punto de unión: las tres ramas acaban en el mismo sitio y un
   borne de unión las conecta.
   Un cruce en aspa (dos cables que se cortan por la mitad) no se toca: en un
   plano los cruces no conectan, solo los extremos y las uniones.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  const STEP = 20;   /* los puntos del cable ya vienen a la rejilla */

  /* Los cuatro sentidos en los que puede salir el cuerpo del borne desde su
     borne 1, que se queda en el punto de unión: derecha, abajo, izquierda y
     arriba, según el cuarto de vuelta del símbolo. */
  const FREE = [
    { dir: 'R', rotation: 0, dx: 0, dy: -20 },
    { dir: 'D', rotation: 90, dx: -20, dy: 0 },
    { dir: 'L', rotation: 180, dx: -40, dy: -20 },
    { dir: 'U', rotation: 270, dx: -20, dy: -40 }
  ];

  function tag(point) {
    return point[0] + ',' + point[1];
  }

  /* Puntos de la rejilla que caen dentro de un tramo horizontal o vertical,
     sin contar sus extremos. Un tramo en diagonal (un arco aproximado) no se
     parte: la unión se adivina solo sobre los tramos rectos. */
  function innerPoints(a, b) {
    const points = [];

    if (a[1] === b[1]) {
      for (let x = Math.min(a[0], b[0]) + STEP; x < Math.max(a[0], b[0]); x += STEP) {
        points.push([x, a[1]]);
      }
    } else if (a[0] === b[0]) {
      for (let y = Math.min(a[1], b[1]) + STEP; y < Math.max(a[1], b[1]); y += STEP) {
        points.push([a[0], y]);
      }
    }

    return points;
  }

  /* Parte un cable por los puntos marcados y devuelve los trozos. */
  function cut(path, cuts) {
    const parts = [];
    let current = [path[0]];
    let index = 0;

    for (let segment = 0; segment < path.length - 1; segment += 1) {
      while (index < cuts.length && cuts[index].segment === segment) {
        current.push(cuts[index].point);
        parts.push(current);
        current = [cuts[index].point];
        index += 1;
      }
      current.push(path[segment + 1]);
    }

    parts.push(current);

    return parts.filter(function (part) { return part.length > 1; });
  }

  /* Parte el tramo largo por cada extremo de otro cable que muera en su
     mitad. Los extremos que ya coinciden los unió el encadenado. */
  function split(paths) {
    const ends = new Set();

    paths.forEach(function (path) {
      if (path.length < 2) return;
      ends.add(tag(path[0]));
      ends.add(tag(path[path.length - 1]));
    });

    const out = [];

    paths.forEach(function (path) {
      const cuts = [];

      for (let segment = 0; segment < path.length - 1; segment += 1) {
        innerPoints(path[segment], path[segment + 1]).forEach(function (point) {
          if (ends.has(tag(point))) cuts.push({ point: point, segment: segment });
        });
      }

      if (!cuts.length) out.push(path);
      else out.push.apply(out, cut(path, cuts));
    });

    return out;
  }

  /* Hacia dónde sale cada rama que acaba en el punto. */
  function aim(arms, from, to) {
    if (to[0] > from[0]) arms.add('R');
    if (to[0] < from[0]) arms.add('L');
    if (to[1] > from[1]) arms.add('D');
    if (to[1] < from[1]) arms.add('U');
  }

  function armsAt(paths, point) {
    const arms = new Set();
    const key = tag(point);

    paths.forEach(function (path) {
      if (path.length < 2) return;
      const last = path.length - 1;
      if (tag(path[0]) === key) aim(arms, path[0], path[1]);
      if (tag(path[last]) === key) aim(arms, path[last], path[last - 1]);
    });

    return arms;
  }

  function nearTerminal(terminals, point, reach) {
    return (terminals || []).some(function (terminal) {
      return Math.hypot(terminal.x - point[0], terminal.y - point[1]) <= reach;
    });
  }

  /* Puntos donde acaban tres o más ramas y no hay ya un borne de una pieza
     (si lo hay, los cables se enganchan a él y la unión ya existe).
     Devuelve el sitio del borne de unión: su borne 1 en el punto y el cuerpo
     hacia donde no llega ninguna rama, para no tapar el dibujo. */
  function points(paths, terminals, reach) {
    const counts = new Map();

    paths.forEach(function (path) {
      if (path.length < 2) return;
      [path[0], path[path.length - 1]].forEach(function (point) {
        const key = tag(point);
        counts.set(key, (counts.get(key) || 0) + 1);
      });
    });

    const out = [];

    counts.forEach(function (count, key) {
      if (count < 3) return;

      const point = key.split(',').map(Number);
      if (nearTerminal(terminals, point, reach)) return;

      const arms = armsAt(paths, point);
      const free = FREE.find(function (slot) { return !arms.has(slot.dir); }) || FREE[0];

      out.push({
        x: point[0] + free.dx,
        y: point[1] + free.dy,
        rotation: free.rotation
      });
    });

    return out;
  }

  /* Coloca un borne de unión en cada punto y devuelve sus identificadores.
     La referencia la pone quien llama para compartir el contador de las
     demás piezas del esquema. */
  function attach(components, spots, nextLabel) {
    return spots.map(function (spot) {
      const label = nextLabel();
      const id = 'c-imp-' + (components.length + 1);

      components.push({
        id: id,
        type: 'borne',
        x: spot.x,
        y: spot.y,
        rotation: spot.rotation,
        label: label,
        device: label,
        props: {}
      });

      return id;
    });
  }

  CADE.DxfJunctions = {
    split: split,
    points: points,
    attach: attach
  };
})(window);
