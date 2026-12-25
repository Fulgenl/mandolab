/* ==========================================================================
   MandoLab · lector de esquemas de CADe SIMU (fases 23 a 32)
   El .cad es texto: una cabecera CADe_SIMU y una lista de registros con la
   forma *id*clase#etiquetas#*numeros#. Cada aparato guarda su posición y sus
   bornes; los cables son segmentos y los puntos de unión, marcas. Aquí se lee
   todo eso, se agrupa por red y se arma un proyecto normal de MandoLab: las
   piezas se recolocan en la rejilla y los cables se reconstruyen entre bornes,
   no se copia la geometría.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  const MAX_COMPONENTS = 400;
  const CONTACTS = [
    'contacto-aux-na', 'contacto-aux-nc', 'contacto-potencia-2p',
    'contacto-potencia-3p', 'contactor-inversor-3p', 'contacto-temp-na',
    'contacto-temp-nc', 'contacto-termico-na', 'contacto-termico-nc'
  ];

  function map() { return CADE.CadMap; }

  /* Lectura de registros y redes: cade-parse.js. */
  function parse() { return CADE.CadParse; }
  function parseRecords(text) { return parse().parseRecords(text); }
  function buildNetwork(wires, junctions) { return parse().buildNetwork(wires, junctions); }

  function autoLabel(prefix, counters) {
    counters[prefix] = (counters[prefix] || 0) + 1;
    return prefix + counters[prefix];
  }

  /* Proyecto -------------------------------------------------------------- */

  function analyze(text, options) {
    const opts = options || {};
    const table = map();
    const records = parseRecords(text);
    const sheet = parse().parseSheet ? parse().parseSheet(text) : null;

    const wires = records.filter(function (record) { return table.isWire(record.klass); });
    const junctions = records.filter(function (record) { return table.isJunction(record.klass); });
    const raw = records.filter(function (record) {
      return !table.isWire(record.klass) && !table.isJunction(record.klass);
    });
    const devices = raw.filter(function (record) {
      return !(table.isTap && table.isTap(record.klass));
    });

    const network = buildNetwork(wires, junctions);
    const counters = {};
    const symbols = [];
    const aliases = [];
    const omitted = [];
    const omittedIndex = new Map();
    const annotations = [];
    const texts = [];
    const annotationIndex = new Map();
    let unmatched = 0; let tapSources = 0; let thermalContacts = 0;

    /* Apunta una clase ignorada en la lista que toque: piezas sin equivalencia
       o elementos de la hoja que no son aparatos. */
    function tally(list, index, record, klass) {
      let entry = index.get(klass);
      if (!entry) {
        entry = { klass: klass, name: table.name(klass), count: 0, labels: [] };
        index.set(klass, entry);
        list.push(entry);
      }
      entry.count += 1;
      const label = table.cleanLabel(record.labels[0]);
      if (entry.labels.length < 4 && label && !/^0+$/.test(label)) entry.labels.push(label);
    }

    /* El térmico de CADe dibuja los polos (6007) y su contacto NC 95-96
       (8017) como dos piezas. MandoLab ya lleva el 95-96 dentro del relé, así
       que el contacto suelto se funde con él en vez de quedar inservible. */
    const thermals = new Set();
    devices.forEach(function (record) {
      if (record.klass === 6007) thermals.add(table.cleanLabel(record.labels[0]).toUpperCase());
    });

    devices.forEach(function (record) {
      /* Un rótulo suelto (20000) entra como nota. «XXX» es el texto que trae
         CADe por defecto: nadie lo ha escrito, así que se ignora. */
      if (record.klass === 20000) {
        const body = String(record.labels[0] || '').replace(/\s+/g, ' ').trim();
        if (body && !/^x+$/i.test(body)) {
          texts.push({ body: body, record: record });
          return;
        }
      }

      if (table.isSheet && table.isSheet(record.klass)) {
        tally(annotations, annotationIndex, record, record.klass);
        return;
      }

      const info = table.info(record.klass);

      if (!info) {
        tally(omitted, omittedIndex, record, record.klass);
        return;
      }

      const label = table.cleanLabel(record.labels[0]);

      if (record.klass === 8017 && thermals.has(label.toUpperCase())) {
        aliases.push({ record: record, ref: label });
        return;
      }

      /* El 97-98 del térmico va aparte: en MandoLab el relé solo lleva dentro
         el 95-96. */
      if (record.klass === 8016) thermalContacts += 1;

      symbols.push({ record: record, info: info });
    });

    /* CADe dibuja un pulsador con dos contactos (NA y NC) como dos piezas con
       la misma referencia. Físicamente es un solo cabezal: al pulsar una, la
       otra también cambia. Se marcan con la misma «cabeza» para que el motor
       las accione juntas, sin cambiar el dibujo del original. */
    const buttonPairs = new Map();
    const buttonKinds = new Map();
    symbols.forEach(function (item) {
      if (item.record.klass !== 8000 && item.record.klass !== 8001) return;
      const ref = table.cleanLabel(item.record.labels[0]);
      if (!ref) return;
      if (!buttonPairs.has(ref)) buttonPairs.set(ref, {});
      buttonPairs.get(ref)[item.record.klass] = item;

      if (!buttonKinds.has(ref)) buttonKinds.set(ref, new Set());
      buttonKinds.get(ref).add(item.record.klass);
    });

    let pairedButtons = 0;
    buttonPairs.forEach(function (pair) {
      if (!pair[8000] || !pair[8001]) return;
      pair[8000].head = table.cleanLabel(pair[8000].record.labels[0]);
      pair[8001].head = table.cleanLabel(pair[8001].record.labels[0]);
      pairedButtons += 1;
    });

    /* Las tomas de línea (L/N/PE de CADe) alimentan el mando. Se agrupan por
       referencia y se convierten en una fuente monofásica: sin ellas las
       bobinas importadas quedarían sin tensión. */
    const tapGroups = new Map();
    raw.forEach(function (record) {
      if (!table.isTap || !table.isTap(record.klass)) return;
      const ref = table.cleanLabel(record.labels[0]) || 'X';
      if (!tapGroups.has(ref)) tapGroups.set(ref, { ref: ref, nets: {}, records: {} });
      const group = tapGroups.get(ref);
      const kind = table.tapKind(record.klass);
      group.records[kind] = record;
      group.nets[kind] = network.netAt(record.nums[8], record.nums[9]);
    });

    tapGroups.forEach(function (group) {
      if (!group.nets.L && !group.nets.N) return;
      const anchor = group.records.L || group.records.N || group.records.PE;
      symbols.push({
        record: anchor,
        info: { type: 'fuente-1f', prefix: 'G', pins: [['L', 'L'], ['N', 'N']] },
        tap: group
      });
      tapSources += 1;
    });

    if (symbols.length > MAX_COMPONENTS) {
      throw new Error('El esquema tiene demasiadas piezas (' + symbols.length + ').');
    }
    CADE.CadLayout.place(symbols, texts);

    /* Las referencias de las tomas coinciden con la fuente principal («X»).
       Se numeran para que dos piezas distintas no compartan nombre. */
    const usedLabels = new Set();
    symbols.forEach(function (item) {
      if (item.tap) return;
      const label = table.cleanLabel(item.record.labels[0]);
      if (label) usedLabels.add(label);
    });

    const components = symbols.map(function (item, index) {
      const info = item.info;
      const original = table.cleanLabel(item.record.labels[0]);
      let label = original;

      if (item.tap && label && usedLabels.has(label)) {
        let suffix = 2;
        while (usedLabels.has(label + suffix)) suffix += 1;
        label = label + suffix;
      }
      if (label) usedLabels.add(label);
      /* Una referencia inventada nunca repite una del plano. */
      while (!label || (!original && usedLabels.has(label))) {
        label = autoLabel(info.prefix, counters);
      }
      usedLabels.add(label);

      /* Un contacto sin referencia propia no debe inventarse un dispositivo:
         se le asignará el contactor más cercano unas líneas más abajo. */
      const isContact = CONTACTS.indexOf(info.type) !== -1;
      const device = isContact && !original ? null : label;
      const props = table.propsFor(info.type);

      /* Los dos contactos de un mismo pulsador se accionan juntos. */
      if (item.head) props.head = item.head;

      return {
        id: 'c-imp-' + (index + 1),
        type: info.type,
        x: item.x,
        y: item.y,
        rotation: 0,
        label: label,
        device: device,
        props: props
      };
    });

    /* Posiciones antes de compactar: la cercanía del dibujo original decide a
       qué bobina pertenece un contacto, no el hueco que dejemos después. */
    const origins = new Map();
    components.forEach(function (component) {
      origins.set(component.id, { x: component.x, y: component.y });
    });

    CADE.CadLayout.separate(components);

    CADE.CadNets.inheritDevices(components, origins, CONTACTS);
    const nets = CADE.CadNets.assign(symbols, components, aliases, network, table);
    const members = nets.members;
    const sources = nets.sources;
    unmatched = nets.unmatched;

    /* Una pieza sola en una red que muere sobre otro cable se queda suelta. */
    const undotted = [];
    CADE.CadGaps.withoutDot(wires, network).forEach(function (net) {
      const list = members.get(net) || [];
      if (list.length !== 1) return;
      const owner = components.find(function (item) { return item.id === list[0].component; });
      undotted.push(owner.label + ' · ' + list[0].terminal);
    });

    /* El aviso viaja con la pieza para que el lienzo y el inspector señalen
       el borne pendiente sin guardar nada aparte del proyecto. */
    const issues = CADE.CadReport.collect(components, nets.pending);

    const built = CADE.CadLayout.buildWires(components, members);
    const conflicting = [];
    sources.forEach(function (phases, net) {
      if (phases.size > 1) conflicting.push(net);
    });

    const labels = CADE.ImportNotes.build(texts, components, origins, built.wires);

    const notes = CADE.CadReport.notes({
      texts: labels.length,
      unmatched: unmatched,
      aliases: aliases,
      thermalContacts: thermalContacts,
      gaps: CADE.CadGaps.shortOf(nets.loose, wires),
      undotted: undotted,
      shifted: nets.shifted,
      tapSources: tapSources,
      pairedButtons: pairedButtons,
      buttonKinds: buttonKinds,
      conflicting: conflicting,
      annotations: annotations,
      sheet: sheet
    });

    /* El nombre sale, por este orden, del que se pidió, del título del cajetín
       del plano o del nombre del archivo. */
    const fromFile = opts.fileName && CADE.Import && CADE.Import.baseName
      ? CADE.Import.baseName(opts.fileName)
      : 'Esquema importado';
    const name = opts.name || (sheet && sheet.title) || fromFile;

    const project = {
      format: 'mandolab',
      version: 1,
      meta: {
        name: name,
        created: new Date().toISOString(),
        modified: new Date().toISOString()
      },
      view: { x: 80, y: 80, zoom: 1 },
      components: components,
      wires: built.wires,
      notes: labels
    };

    /* El cajetín original (fase 53) viaja con el proyecto: la exportación
       recupera su fecha y su tamaño de hoja sin depender del informe. */
    if (sheet) {
      project.meta.sheet = {
        title: sheet.title,
        date: sheet.date,
        width: sheet.width,
        height: sheet.height
      };
    }

    return {
      project: project,
      report: {
        format: 'CADe SIMU',
        components: components.length,
        wires: built.wires.length,
        nets: members.size,
        texts: labels.length,
        omitted: omitted,
        annotations: annotations,
        sheet: sheet,
        issues: issues,
        unmatched: unmatched,
        skippedWires: Math.max(0, wires.length - built.used),
        notes: notes
      }
    };
  }

  CADE.Cad = { analyze: analyze, parseRecords: parseRecords };
})(window);

