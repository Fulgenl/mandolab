/* ==========================================================================
   MandoLab · lector de DXF ASCII (fases 23, 27, 28, 30, 42, 44 y 49)
   Un DXF no sabe de electricidad: solo tiene líneas, polilíneas, arcos, círculos
   y bloques con atributos. Aquí se leen los INSERT como piezas (según el nombre
   del bloque), los cables y las curvas como conductores y los ATTRIB como
   referencia. Los cables se enganchan al terminal más cercano cuando lo hay; el
   resto queda libre. Desde la fase 27 se respeta el giro de 90° que trae el
   INSERT, desde la 28 los cables se enganchan antes de separar las piezas que
   se pisan, desde la 30 los tramos que comparten un extremo se unen en un solo
   cable, desde la 42 la comba de cada vértice se convierte en puntos que siguen
   el arco, desde la 44 una T trae su borne de unión y desde la 49 las entidades
   ARC y CIRCLE sueltas se convierten en cables curvos.
   Solo se admite DXF ASCII: el binario no se puede leer sin librerías.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  const MAX_ENTITIES = 6000;

  function parse() {
    return CADE.DxfParse;
  }

  function blockType(name) {
    return parse().blockType(name);
  }

  const REF_TAGS = ['REF', 'REFERENCIA', 'TAG', 'NAME', 'NOMBRE', 'DESIGNACION', 'ID'];

  /* El giro del INSERT (código 50) viene en grados y en sentido antihorario,
     con la Y hacia arriba. Nuestro lienzo tiene la Y hacia abajo y las piezas
     giran en sentido horario, así que 90° de CAD son 270° de MandoLab. */
  function quarterTurn(degrees) {
    const raw = Number(degrees) || 0;
    const normalized = ((raw % 360) + 360) % 360;
    const snapped = (Math.round(normalized / 90) * 90) % 360;
    const gap = Math.abs(normalized - snapped);

    return {
      rotation: (360 - snapped) % 360,
      rounded: Math.min(gap, 360 - gap) > 0.5
    };
  }

  function cleanLabel(text) {
    return parse().cleanLabel(text);
  }

  function referenceOf(insert) {
    for (let index = 0; index < REF_TAGS.length; index += 1) {
      const found = insert.attribs.find(function (attrib) {
        return String(attrib.tag || '').toUpperCase() === REF_TAGS[index];
      });
      if (found && cleanLabel(found.text)) return cleanLabel(found.text);
    }

    const first = insert.attribs.find(function (attrib) { return cleanLabel(attrib.text); });
    return first ? cleanLabel(first.text) : '';
  }

  /* Transformación -------------------------------------------------------- */

  function transform(geometry) {
    const xs = [];
    const ys = [];

    geometry.inserts.forEach(function (insert) { xs.push(insert.x); ys.push(insert.y); });
    geometry.texts.forEach(function (text) { xs.push(text.x); ys.push(text.y); });
    geometry.wires.forEach(function (line) {
      line.forEach(function (point) { xs.push(point[0]); ys.push(point[1]); });
    });

    if (!xs.length) throw new Error('El DXF no tiene dibujo que importar.');

    const minX = Math.min.apply(null, xs);
    const maxX = Math.max.apply(null, xs);
    const minY = Math.min.apply(null, ys);
    const maxY = Math.max.apply(null, ys);
    const width = Math.max(maxX - minX, 1);
    const height = Math.max(maxY - minY, 1);
    const scale = Math.max(0.15, Math.min(5, Math.min(1000 / width, 700 / height)));

    return {
      scale: scale,
      x: function (value) { return 100 + (value - minX) * scale; },
      y: function (value) { return 100 + (maxY - value) * scale; }
    };
  }

  function snap(value) {
    return Math.round((Number(value) || 0) / 20) * 20;
  }

  /* Una referencia inventada nunca repite una del plano: dos piezas con el
     mismo nombre se comportarían como un solo aparato. */
  function autoLabel(prefix, counters) {
    const used = counters.used;
    do {
      counters[prefix] = (counters[prefix] || 0) + 1;
    } while (used.has(prefix + counters[prefix]));
    return prefix + counters[prefix];
  }

  /* Un texto corto y de una o dos palabras puede ser una referencia; una frase
     es un comentario del plano y se queda como nota. */
  function looksLikeReference(body) {
    return body.length > 0 && body.length <= 12 && !/\n|\s\S+\s/.test(body);
  }

  function labelFor(insert, geometry, transform, counters, prefix) {
    const own = referenceOf(insert);
    if (own) return own;

    /* Sin ATTRIB, un TEXTO pegado al bloque suele ser su referencia. */
    let nearest = null;
    let distance = 60 / Math.max(transform.scale, 0.01);

    geometry.texts.forEach(function (text) {
      if (text.used || !looksLikeReference(text.body)) return;
      const gap = Math.hypot(text.x - insert.x, text.y - insert.y);
      if (gap < distance) {
        distance = gap;
        nearest = text;
      }
    });

    if (!nearest) return autoLabel(prefix, counters);
    nearest.used = true;
    return cleanLabel(nearest.body);
  }

  /* Proyecto -------------------------------------------------------------- */

  function analyze(text, options) {
    const opts = options || {};
    const entities = parse().readEntities(parse().pairs(text));

    if (!entities.length) throw new Error('El DXF no tiene entidades en ENTITIES.');
    if (entities.length > MAX_ENTITIES) {
      throw new Error('El DXF tiene demasiadas entidades (' + entities.length + ').');
    }

    const geometry = parse().collect(entities);
    if (!geometry.inserts.length && !geometry.wires.length) {
      throw new Error('El DXF no tiene bloques ni cables que importar.');
    }

    const frame = transform(geometry);
    const counters = { used: new Set() };
    geometry.inserts.forEach(function (insert) { counters.used.add(referenceOf(insert)); });
    geometry.texts.forEach(function (item) {
      if (looksLikeReference(item.body)) counters.used.add(cleanLabel(item.body));
    });
    const components = [];
    const omittedIndex = new Map();
    const omitted = [];
    const symbols = CADE.Symbols;
    let turned = 0;
    let rounded = 0;

    geometry.inserts.forEach(function (insert) {
      const type = blockType(insert.block);
      if (!type || !symbols) {
        let entry = omittedIndex.get(insert.block);
        if (!entry) {
          entry = { name: insert.block || '(sin nombre)', count: 0 };
          omittedIndex.set(insert.block, entry);
          omitted.push(entry);
        }
        entry.count += 1;
        return;
      }

      const def = symbols.get(type);
      const prefix = type.indexOf('fuente') === 0 ? 'G'
        : String((def && def.label) || 'X').replace(/\d+$/, '') || 'X';
      const label = labelFor(insert, geometry, frame, counters, prefix);

      /* El giro cambia el ancho y el alto de la caja: los polos de una pieza
         girada ocupan lo que antes era su altura. */
      const turn = quarterTurn(insert.rotation);
      if (turn.rotation) turned += 1;
      if (turn.rounded) rounded += 1;

      const sideways = turn.rotation === 90 || turn.rotation === 270;
      const width = def ? (sideways ? def.h : def.w) : 40;
      const height = def ? (sideways ? def.w : def.h) : 40;

      components.push({
        id: 'c-imp-' + (components.length + 1),
        type: type,
        x: Math.max(20, snap(frame.x(insert.x) - width / 2)),
        y: Math.max(20, snap(frame.y(insert.y) - height / 2)),
        rotation: turn.rotation,
        label: label,
        device: label,
        props: CADE.CadMap ? CADE.CadMap.propsFor(type) : {}
      });
    });

    if (!components.length) {
      throw new Error('El DXF no tiene bloques que se puedan traducir a piezas.');
    }

    /* Una T dibujada así (un tramo que muere en mitad de otro) no comparte
       extremo con él. El borne de unión se coloca antes de enganchar los
       cables, para que sus tres ramas acaben en su borne 1. */
    const junctions = CADE.DxfWires.junctions(geometry.wires, components, frame);
    const fixed = new Set(CADE.DxfJunctions.attach(components, junctions, function () {
      return autoLabel('X', counters);
    }));

    /* Los bornes se buscan ANTES de separar. Una pieza que se mueve para no
       pisar a otra dejaba su cable a la altura antigua, y ese extremo acababa
       enganchado al borne de la vecina o suelto. */
    const before = new Map();
    components.forEach(function (component) {
      before.set(component.id, { x: component.x, y: component.y });
    });

    const built = CADE.DxfWires.bind(geometry.wires, components, frame);
    const wires = built.wires;
    let bound = built.bound;

    /* El borne de unión se queda donde estaba el cruce: si la separación lo
       moviera, los tres cables colgarían de otro sitio y el dibujo perdería
       la T. */
    if (CADE.CadLayout) {
      CADE.CadLayout.separate(components.filter(function (component) {
        return !fixed.has(component.id);
      }));
    }
    const followed = CADE.DxfWires.follow(wires, components, before);

    /* Los textos que no son la referencia de una pieza quedan como notas. */
    const labels = CADE.ImportNotes.build(geometry.texts.filter(function (item) {
      return !item.used;
    }).map(function (item) {
      return Object.assign({}, item, {
        x: frame.x(item.x), y: frame.y(item.y), size: item.height * frame.scale
      });
    }), components, before, wires);

    const notes = [];
    if (labels.length) {
      notes.push('Se importaron ' + labels.length + ' texto(s) del plano como notas: se pueden ' +
        'mover, corregir o borrar y no afectan a la simulación.');
    }
    notes.push('El DXF no guarda qué borne toca cada cable: los extremos se enganchan ' +
      'al terminal más cercano (hasta 26 px). Revisa las conexiones antes de simular.');
    notes.push('Solo se lee DXF ASCII. Los bloques dinámicos, las capas y los colores ' +
      'no se interpretan; el nombre del bloque decide el tipo de pieza.');
    notes.push('El texto del ATTRIB o del TEXTO más cercano se usa como referencia. ' +
      'Las masas y los valores de placa no vienen en el archivo.');

    if (geometry.arcs) {
      notes.push('Se convirtieron ' + geometry.arcs + ' arco(s) de las polilíneas en puntos ' +
        'intermedios para que el cable siga la curva.');
    }

    if (geometry.curves) {
      notes.push('Se convirtieron ' + geometry.curves + ' entidad(es) ARC o CIRCLE en puntos ' +
        'intermedios para que el cable siga la curva.');
    }

    if (turned) {
      notes.push('Se respetó el giro de ' + turned + ' bloque(s) en pasos de 90°.' +
        (rounded ? ' ' + rounded + ' traían un ángulo intermedio y se redondearon al cuarto ' +
          'de vuelta más cercano.' : ''));
    }

    if (followed) {
      notes.push('Se rehizo el trazo de ' + followed + ' cable(s) para que siguieran a su ' +
        'pieza al separar las que se pisaban.');
    }

    if (junctions.length) {
      notes.push('Se añadieron ' + junctions.length + ' borne(s) de unión donde un tramo ' +
        'terminaba en mitad de otro: las tres ramas de cada T quedan conectadas en su borne 1.');
    }

    const project = {
      format: 'mandolab',
      version: 1,
      meta: {
        name: opts.name || 'Esquema DXF',
        created: new Date().toISOString(),
        modified: new Date().toISOString()
      },
      view: { x: 80, y: 80, zoom: 1 },
      components: components,
      wires: wires,
      notes: labels
    };

    return {
      project: project,
      report: {
        format: 'DXF',
        components: components.length,
        wires: wires.length,
        bound: bound,
        free: wires.length * 2 - bound,
        texts: labels.length,
        arcs: geometry.arcs,
        curves: geometry.curves,
        junctions: junctions.length,
        omitted: omitted,
        notes: notes
      }
    };
  }

  CADE.Dxf = {
    analyze: analyze,
    blockType: blockType
  };
})(window);
