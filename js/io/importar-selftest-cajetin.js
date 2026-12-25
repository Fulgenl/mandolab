/* ==========================================================================
   MandoLab · pruebas del cajetín importado
   Título, fecha y hoja del .cad: lectura, edición, marco y exportación.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const assert = CADE.Import.testKit.assert;
  const record = CADE.Import.testKit.record;

  /* 17. El cajetín que va tras $$$ en el .cad: el título se usa como nombre
     del proyecto (salvo que se pase uno a mano), y la fecha y el tamaño de
     hoja se enseñan en el informe. Sin cajetín se sigue usando el archivo. */
  function checkTitleBlock() {
    const tail = '$$$*1*1*1*2*6*0*1*0*0*297*210&&&*           *           *' +
      '15-mar.-2026**1         **1         *Cuadro de prueba      *0*1*0*$$$&&&';
    const text = 'CADe_SIMU' +
      record(1, 3003, 'G1', ['L', 'N'], 40, 40, [5, 6]) +
      record(2, 9008, 'H1', ['1', '2'], 40, 120, [5, 6]) +
      tail;

    const sheet = CADE.CadParse.parseSheet(text);
    assert(sheet && sheet.title === 'Cuadro de prueba', 'El título del cajetín no se leyó');
    assert(sheet.date === '15-mar.-2026', 'La fecha del cajetín no se leyó: ' + sheet.date);
    assert(sheet.width === 297 && sheet.height === 210, 'La hoja del cajetín no se leyó');

    const result = CADE.Import.analyze(text, { fileName: 'fichero_raro.cad' });
    assert(result.project.meta.name === 'Cuadro de prueba',
      'El título del cajetín debe nombrar el proyecto y es ' + result.project.meta.name);
    assert(result.report.sheet && result.report.sheet.title === 'Cuadro de prueba',
      'El informe debe llevar el cajetín');
    assert(result.report.notes.some(function (note) {
      return note.indexOf('Cajetín del original') !== -1 &&
        note.indexOf('Cuadro de prueba') !== -1 &&
        note.indexOf('297 × 210') !== -1;
    }), 'La nota debe contar el cajetín');

    const named = CADE.Cad.analyze(text, { name: 'Nombre a mano' });
    assert(named.project.meta.name === 'Nombre a mano',
      'Un nombre explícito manda sobre el cajetín');

    const plain = CADE.Import.analyze('CADe_SIMU' +
      record(1, 3003, 'G1', ['L', 'N'], 40, 40, [5, 6]) + '$$$',
      { fileName: 'mi_esquema.cad' });
    assert(plain.project.meta.name === 'mi esquema',
      'Sin cajetín se usa el nombre del archivo');
    assert(plain.report.sheet === null, 'Sin cajetín no debe inventarse hoja');
    assert(CADE.CadParse.parseSheet('CADe_SIMU' + record(1, 3003, 'G1', [], 0, 0, [])) === null,
      'Un archivo sin $$$ no tiene cajetín');

    return 'título, fecha y hoja 297 × 210 leídos; el nombre a mano manda';
  }

  /* 18. El cajetín original (fase 53) viaja en meta.sheet: se conserva al
     normalizar, guardar y abrir, y la exportación usa su fecha y su tamaño
     de hoja. Un cajetín con datos inválidos no se inventa. */
  function checkSheetExport() {
    const tail = '$$$*1*1*1*2*6*0*1*0*0*297*210&&&*           *           *' +
      '15-mar.-2026**1         **1         *Cuadro de prueba      *0*1*0*$$$&&&';
    const text = 'CADe_SIMU' +
      record(1, 3003, 'G1', ['L', 'N'], 40, 40, [5, 6]) +
      record(2, 9008, 'H1', ['1', '2'], 40, 120, [5, 6]) +
      tail;

    const result = CADE.Import.analyze(text, { fileName: 'fichero_raro.cad' });
    const meta = result.project.meta;
    assert(meta.sheet && meta.sheet.title === 'Cuadro de prueba' &&
      meta.sheet.date === '15-mar.-2026' && meta.sheet.width === 297 &&
      meta.sheet.height === 210, 'El proyecto importado debe guardar el cajetín en meta.sheet');

    const normalized = CADE.io.project.normalize(result.project);
    assert(normalized.meta.sheet && normalized.meta.sheet.date === '15-mar.-2026' &&
      normalized.meta.sheet.width === 297 && normalized.meta.sheet.height === 210,
      'Guardar y abrir debe conservar el cajetín');
    const roundTrip = CADE.io.project.parse(CADE.io.project.serialize(normalized));
    assert(roundTrip.meta.sheet && roundTrip.meta.sheet.title === 'Cuadro de prueba',
      'La ida y vuelta del JSON debe conservar el cajetín');

    const built = CADE.io.exporter.build(normalized, { frame: true });
    assert(built.svg.indexOf('15-mar.-2026') !== -1,
      'El cajetín exportado debe llevar la fecha original');
    assert(built.svg.indexOf('297 × 210') !== -1 && built.svg.indexOf('>Hoja<') !== -1,
      'El cajetín exportado debe llevar el tamaño de hoja original');
    assert(built.svg.indexOf('Cuadro de prueba') !== -1,
      'El cajetín exportado debe llevar el nombre del proyecto');

    const plain = CADE.io.project.normalize({
      format: 'mandolab', version: 1, meta: { name: 'Normal' }, components: [], wires: []
    });
    const plainSvg = CADE.io.exporter.build(plain, { frame: true }).svg;
    assert(plainSvg.indexOf('>Esquema<') !== -1 && plainSvg.indexOf('>MandoLab<') !== -1,
      'Un proyecto normal sigue enseñando Esquema · MandoLab');
    assert(plainSvg.indexOf(' × ') === -1, 'Un proyecto normal no debe inventar tamaño de hoja');

    const invalid = CADE.io.project.normalize({
      format: 'mandolab', version: 1,
      meta: { name: 'Raro', sheet: { title: 7, date: '   ', width: -3, height: 'x' } },
      components: [], wires: []
    });
    assert(!invalid.meta.sheet, 'Un cajetín sin datos válidos no debe guardarse');

    const onlyDate = CADE.io.project.normalize({
      format: 'mandolab', version: 1,
      meta: { name: 'Solo fecha', sheet: { date: ' 01-ene.-2026 ', width: 0, height: 0 } },
      components: [], wires: []
    });
    assert(onlyDate.meta.sheet && onlyDate.meta.sheet.date === '01-ene.-2026' &&
      onlyDate.meta.sheet.width === 0, 'Un cajetín parcial debe conservar lo válido y nada inventado');

    return 'meta.sheet viaja en JSON y la exportación usa fecha y hoja originales';
  }

  /* 19. El cajetín se corrige desde la aplicación (fase 54): la ficha del
     proyecto edita título, fecha y tamaño de hoja con la misma normalización
     que al guardar; los cambios viajan al JSON y a la exportación y se
     deshacen. Vaciar los cuatro campos retira el cajetín sin inventar nada. */
  function checkSheetEdit() {
    const base = CADE.io.project.normalize({
      format: 'mandolab',
      version: 1,
      meta: {
        name: 'Cuadro antiguo',
        sheet: {
          title: 'Cuadro antiguo',
          date: '07-oct.-202',
          width: 279,
          height: 210
        }
      },
      components: [],
      wires: []
    });

    CADE.Editor.load(base);
    const changed = CADE.Editor.updateSheet({
      title: 'Cuadro corregido',
      date: '18-dic.-2026',
      width: 420,
      height: 297
    });
    assert(changed && changed.title === 'Cuadro corregido' &&
      changed.date === '18-dic.-2026' && changed.width === 420 &&
      changed.height === 297, 'updateSheet debe normalizar el cajetín corregido');

    const edited = CADE.Editor.project();
    assert(edited.meta.sheet.date === '18-dic.-2026',
      'El proyecto debe guardar la fecha corregida');

    const saved = CADE.io.project.parse(CADE.io.project.serialize(edited));
    assert(saved.meta.sheet && saved.meta.sheet.title === 'Cuadro corregido' &&
      saved.meta.sheet.width === 420 && saved.meta.sheet.height === 297,
      'La corrección debe sobrevivir a guardar y abrir');

    const svg = CADE.io.exporter.build(saved, { frame: true }).svg;
    assert(svg.indexOf('Cuadro corregido') !== -1 &&
      svg.indexOf('18-dic.-2026') !== -1 && svg.indexOf('420 × 297') !== -1 &&
      svg.indexOf('>Hoja<') !== -1, 'La exportación debe usar el cajetín corregido');
    assert(svg.indexOf('07-oct.-202') === -1 && svg.indexOf('279 × 210') === -1,
      'La exportación no debe conservar los datos antiguos');

    /* Un valor no numérico o negativo queda a 0, no como basura en el JSON. */
    const zeroed = CADE.Editor.updateSheet({ width: 'x', height: -5 });
    assert(zeroed && zeroed.width === 0 && zeroed.height === 0,
      'Un tamaño inválido debe quedar a 0');
    assert(CADE.Editor.project().meta.sheet.date === '18-dic.-2026',
      'Un campo inválido no debe borrar el resto del cajetín');

    /* Renombrar el proyecto actualiza el título del cajetín. */
    CADE.Editor.rename('Otro nombre');
    assert(CADE.Editor.project().meta.name === 'Otro nombre' &&
      CADE.Editor.project().meta.sheet.title === 'Otro nombre',
      'Renombrar el proyecto debe actualizar el título del cajetín');

    /* Deshacer recupera el cajetín anterior paso a paso. */
    CADE.Editor.undo();
    assert(CADE.Editor.project().meta.sheet.width === 420 &&
      CADE.Editor.project().meta.sheet.height === 297,
      'Deshacer debe recuperar el tamaño corregido');
    CADE.Editor.undo();
    assert(CADE.Editor.project().meta.sheet.date === '07-oct.-202' &&
      CADE.Editor.project().meta.sheet.width === 279,
      'Deshacer dos veces debe devolver el cajetín original');

    /* Un título editado a mano manda en la exportación. */
    CADE.Editor.updateSheet({ title: 'Solo cajetín' });
    const custom = CADE.io.exporter.build(CADE.Editor.project(), { frame: true }).svg;
    assert(custom.indexOf('Solo cajetín') !== -1,
      'El título propio del cajetín debe mandar en el marco exportado');

    /* Vaciar los cuatro campos retira el cajetín y la exportación vuelve a
       Esquema · MandoLab sin inventar tamaño ni fecha. */
    const gone = CADE.Editor.updateSheet({ title: '', date: '', width: 0, height: 0 });
    assert(gone === null && !CADE.Editor.project().meta.sheet,
      'Un cajetín vacío debe desaparecer del proyecto');
    const plainSvg = CADE.io.exporter.build(
      CADE.io.project.normalize(CADE.Editor.project()), { frame: true }
    ).svg;
    assert(plainSvg.indexOf('>Esquema<') !== -1 &&
      plainSvg.indexOf('>MandoLab<') !== -1 && plainSvg.indexOf(' × ') === -1,
      'Sin cajetín la exportación vuelve a Esquema · MandoLab');

    /* Un proyecto normal no gana cajetín al renombrar. */
    CADE.Editor.load(CADE.io.project.normalize({
      format: 'mandolab', version: 1, meta: { name: 'Normal' }, components: [], wires: []
    }));
    CADE.Editor.rename('Normal dos');
    assert(!CADE.Editor.project().meta.sheet,
      'Sin cajetín no debe aparecer uno al renombrar');

    CADE.Editor.reset();
    return 'cajetín editable, guardado, exportado y deshacible';
  }

  /* 20. La hoja original manda en el marco (fase 55): cuando meta.sheet trae
     ancho y alto, el marco con cajetín adopta su proporción y, con ella, la
     orientación A4 del PDF; sin cajetín, con dimensiones incompletas o con
     una proporción absurda, el marco sigue la forma del dibujo. */
  function checkSheetFrame() {
    const wide = CADE.io.project.normalize({
      format: 'mandolab',
      version: 1,
      meta: {
        name: 'Hoja vertical',
        sheet: { title: 'Hoja vertical', date: '01-ene.-2026', width: 210, height: 297 }
      },
      components: [
        { id: 'g', type: 'fuente-1f', x: 80, y: 120, label: 'G1' },
        { id: 'h', type: 'lampara', x: 560, y: 120, label: 'H1' }
      ],
      wires: []
    });
    const built = CADE.io.exporter.build(wide, { frame: true });
    const ratio = built.width / built.height;
    assert(built.height > built.width,
      'Un dibujo ancho con hoja vertical debe dar un marco vertical');
    assert(Math.abs(ratio - 210 / 297) < 0.08,
      'El marco debe respetar la proporción de la hoja original: ' + ratio);
    const sheet = CADE.io.pdfSvg.page(built.svg);
    assert(sheet.width === 595.28 && sheet.height === 841.89,
      'El PDF vectorial debe salir en A4 vertical si la hoja original es vertical');

    /* El mismo dibujo sin cajetín mantiene la hoja A4 horizontal. */
    const plain = CADE.io.project.normalize({
      format: 'mandolab',
      version: 1,
      meta: { name: 'Sin cajetín' },
      components: wide.components,
      wires: []
    });
    const plainBuilt = CADE.io.exporter.build(plain, { frame: true });
    assert(plainBuilt.width > plainBuilt.height,
      'Sin cajetín el marco debe seguir la forma ancha del dibujo');
    const plainSheet = CADE.io.pdfSvg.page(plainBuilt.svg);
    assert(plainSheet.width === 841.89 && plainSheet.height === 595.28,
      'Sin cajetín el PDF sigue saliendo en A4 horizontal');

    /* Un dibujo alto con hoja apaisada da marco y PDF horizontales. */
    const tall = CADE.io.project.normalize({
      format: 'mandolab',
      version: 1,
      meta: { name: 'Hoja apaisada', sheet: { width: 297, height: 210 } },
      components: [
        { id: 'g', type: 'fuente-1f', x: 120, y: 80, label: 'G1' },
        { id: 'h', type: 'lampara', x: 120, y: 640, label: 'H1' }
      ],
      wires: []
    });
    const tallBuilt = CADE.io.exporter.build(tall, { frame: true });
    assert(tallBuilt.width > tallBuilt.height,
      'Un dibujo alto con hoja apaisada debe dar un marco horizontal');
    assert(Math.abs(tallBuilt.width / tallBuilt.height - 297 / 210) < 0.08,
      'El marco horizontal debe respetar la proporción 297 × 210');
    const tallSheet = CADE.io.pdfSvg.page(tallBuilt.svg);
    assert(tallSheet.width === 841.89 && tallSheet.height === 595.28,
      'El PDF vectorial debe salir en A4 horizontal si la hoja es apaisada');

    /* Una proporción absurda o incompleta no deforma el marco. */
    const absurd = CADE.io.project.normalize({
      format: 'mandolab',
      version: 1,
      meta: { name: 'Rara', sheet: { width: 100000, height: 1 } },
      components: wide.components,
      wires: []
    });
    const absurdBuilt = CADE.io.exporter.build(absurd, { frame: true });
    assert(absurdBuilt.width === plainBuilt.width && absurdBuilt.height === plainBuilt.height,
      'Una proporción fuera de rango debe dejar el marco como sin cajetín');
    assert(absurdBuilt.width < 4000, 'El marco no debe crecer con una hoja absurda');

    const partial = CADE.io.project.normalize({
      format: 'mandolab',
      version: 1,
      meta: { name: 'Solo ancho', sheet: { width: 279, height: 0 } },
      components: wide.components,
      wires: []
    });
    const partialBuilt = CADE.io.exporter.build(partial, { frame: true });
    assert(partialBuilt.width === plainBuilt.width && partialBuilt.height === plainBuilt.height,
      'Una hoja sin alto no debe imponer proporción');

    /* Sin marco, la hoja no cambia el tamaño del dibujo. */
    const noFrameSheet = CADE.io.exporter.build(wide, { frame: false });
    const noFramePlain = CADE.io.exporter.build(plain, { frame: false });
    assert(noFrameSheet.width === noFramePlain.width &&
      noFrameSheet.height === noFramePlain.height,
      'Sin marco, la hoja original no debe alterar el tamaño del dibujo');

    return 'la hoja original fija la proporción del marco y la orientación A4 del PDF';
  }

  CADE.Import.tests = CADE.Import.tests.concat([
    { name: 'El cajetín del .cad da nombre, fecha y hoja', run: checkTitleBlock },
    { name: 'El cajetín original viaja a la exportación', run: checkSheetExport },
    { name: 'El cajetín se corrige desde la aplicación', run: checkSheetEdit },
    { name: 'La hoja original manda en el marco', run: checkSheetFrame }
  ]);
})(window);
