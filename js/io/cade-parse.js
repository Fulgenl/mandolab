/* ==========================================================================
   MandoLab · registros y redes de un esquema de CADe SIMU (fases 23 a 32)
   El .cad es texto: una cabecera CADe_SIMU y una lista de registros con la
   forma *id*clase#etiquetas#*numeros#. Aquí se trocea el archivo y se unen
   los extremos de los cables y los puntos de unión para saber qué bornes
   comparten red. El armado del proyecto vive en cade.js.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  function round(value) {
    return Math.round(Number(value) * 10) / 10;
  }

  function key(x, y) {
    return round(x) + ',' + round(y);
  }

  /* Registros ------------------------------------------------------------- */

  function parseRecords(text) {
    const source = String(text == null ? '' : text);
    const end = source.indexOf('$$$');
    const body = end === -1 ? source : source.slice(0, end);

    if (body.indexOf('CADe_SIMU') === -1 && !/\*\d+\*\d+#/.test(body)) {
      throw new Error('El archivo no parece un esquema de CADe SIMU.');
    }

    const records = [];
    const re = /\*(\d+)\*(\d+)#/g;
    let match;

    while ((match = re.exec(body))) {
      const start = re.lastIndex;
      const star = body.indexOf('*', start);
      if (star === -1) break;

      const labels = body.slice(start, star).split('#').slice(0, 10);
      let index = star + 1;
      const nums = [];

      for (let count = 0; count < 23; count += 1) {
        let cursor = index;
        while (cursor < body.length && body[cursor] !== '*' && body[cursor] !== '#') cursor += 1;
        nums.push(Number(body.slice(index, cursor)));
        index = cursor + 1;
        if (body[cursor] === '#') break;
      }

      records.push({
        id: Number(match[1]),
        klass: Number(match[2]),
        labels: labels,
        nums: nums
      });

      re.lastIndex = index;
    }

    if (!records.length) throw new Error('El archivo de CADe SIMU no tiene piezas legibles.');
    return records;
  }

  /* Cajetín --------------------------------------------------------------- */

  /* Tras los registros, después del primer $$$, el .cad guarda el cajetín del
     plano: unos números de configuración, el ancho y el alto de la hoja antes
     de &&& y después campos de texto con la fecha y el título. El formato no
     está documentado: se leen solo el título, la fecha y la hoja, y si algo no
     encaja se devuelve null para seguir usando el nombre del archivo. */
  function parseSheet(text) {
    const source = String(text == null ? '' : text);
    const start = source.indexOf('$$$');
    if (start === -1) return null;

    let tail = source.slice(start + 3);
    const end = tail.indexOf('$$$');
    if (end !== -1) tail = tail.slice(0, end);

    const parts = tail.split('*');
    const mark = parts.findIndex(function (part) { return part.indexOf('&&&') !== -1; });
    if (mark === -1) return null;

    const head = parts.slice(0, mark + 1).map(function (part) {
      return part.replace(/&&&/g, '').trim();
    });
    const body = parts.slice(mark + 1).map(function (part) {
      return part.replace(/&&&/g, '').replace(/\s+/g, ' ').trim();
    });

    /* Los dos últimos números son el ancho y el alto. Si valen 0, el plano no
       tiene hoja definida: no se toman otros en su lugar. */
    const size = head.slice(-2).map(Number);
    const valid = size.length === 2 && size.every(function (value) { return value > 0; });
    const width = valid ? size[0] : 0;
    const height = valid ? size[1] : 0;

    const datePattern = /^\d{1,2}-[a-z]{3}\.?(?:-\d{0,4})?$/i;
    let date = '';
    let title = '';

    body.forEach(function (value) {
      if (!value) return;
      if (!date && datePattern.test(value)) {
        date = value;
        return;
      }
      if (!title && /\p{L}/u.test(value) && value.length >= 2) title = value;
    });

    if (!title && !date && !width && !height) return null;
    return {
      title: title.replace(/\.cad$/i, '').slice(0, 80),
      date: date.slice(0, 40),
      width: width,
      height: height
    };
  }

  /* Conexiones ------------------------------------------------------------ */

  function onSegment(x, y, wire) {
    const x1 = wire.nums[8];
    const y1 = wire.nums[9];
    const x2 = wire.nums[10];
    const y2 = wire.nums[11];
    const cross = (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1);
    if (cross !== 0) return false;
    return x >= Math.min(x1, x2) && x <= Math.max(x1, x2) &&
      y >= Math.min(y1, y2) && y <= Math.max(y1, y2);
  }

  /* Union-find sobre los puntos de los cables y las uniones. Además del grupo
     geométrico se guarda el número de red que el propio archivo asigna a cada
     cable, porque es más fiable cuando una pieza viene girada. */
  function buildNetwork(wires, junctions) {
    const parent = new Map();

    function find(node) {
      if (!parent.has(node)) parent.set(node, node);
      let root = node;
      while (parent.get(root) !== root) root = parent.get(root);
      while (parent.get(node) !== root) {
        const next = parent.get(node);
        parent.set(node, root);
        node = next;
      }
      return root;
    }

    function union(a, b) {
      const rootA = find(a);
      const rootB = find(b);
      if (rootA !== rootB) parent.set(rootA, rootB);
    }

    wires.forEach(function (wire) {
      union(key(wire.nums[8], wire.nums[9]), key(wire.nums[10], wire.nums[11]));
    });

    junctions.forEach(function (junction) {
      const x = junction.nums[8];
      const y = junction.nums[9];
      wires.forEach(function (wire) {
        if (onSegment(x, y, wire)) union(key(x, y), key(wire.nums[8], wire.nums[9]));
      });
    });

    const pointNet = new Map();
    const rootNet = new Map();
    const netNumbers = new Set();
    const wireById = new Map();

    wires.forEach(function (wire) {
      const net = Number(wire.nums[21]) || 0;
      if (!net) return;
      [key(wire.nums[8], wire.nums[9]), key(wire.nums[10], wire.nums[11])]
        .forEach(function (point) { pointNet.set(point, net); });
      const root = find(key(wire.nums[8], wire.nums[9]));
      if (!rootNet.has(root)) rootNet.set(root, net);
      else if (rootNet.get(root) !== net) rootNet.set(root, -1);
    });

    wires.forEach(function (wire) {
      wireById.set(wire.id, wire);
      const net = Number(wire.nums[21]) || 0;
      if (net) netNumbers.add(net);
    });

    junctions.forEach(function (junction) {
      const net = Number(junction.nums[21]) || 0;
      if (net) {
        pointNet.set(key(junction.nums[8], junction.nums[9]), net);
        netNumbers.add(net);
      }
    });

    /* Algunos símbolos de CADe (las lámparas, por ejemplo) guardan en sus dos
       primeros bornes el id del cable que los toca, no el número de red. Si el
       número no es una red conocida pero sí un cable, se toma la red de ese
       cable; si no, se mantiene el número tal cual, como antes. */
    function resolveNet(value) {
      const number = Number(value) || 0;
      if (!number) return null;
      if (netNumbers.has(number)) return 'n' + number;
      const wire = wireById.get(number);
      if (wire) {
        const net = Number(wire.nums[21]) || 0;
        if (net) return 'n' + net;
        return 'g' + find(key(wire.nums[8], wire.nums[9]));
      }
      return 'n' + number;
    }

    function netAt(x, y) {
      const point = key(x, y);
      if (pointNet.has(point)) return 'n' + pointNet.get(point);
      if (parent.has(point)) return 'g' + find(point);

      for (let index = 0; index < wires.length; index += 1) {
        const wire = wires[index];
        if (!onSegment(x, y, wire)) continue;
        const net = Number(wire.nums[21]) || 0;
        if (net) return 'n' + net;
        return 'g' + find(key(wire.nums[8], wire.nums[9]));
      }

      return null;
    }

    return { find: find, netAt: netAt, resolveNet: resolveNet, rootNet: rootNet };
  }

  CADE.CadParse = {
    parseRecords: parseRecords,
    parseSheet: parseSheet,
    buildNetwork: buildNetwork
  };
})(window);
