/* ==========================================================================
   MandoLab · exportaciones a archivo (fase 69)
   SVG, PNG, PDF y CSV: compone el contenido, abre el diálogo y escribe. Usa el
   mismo cerrojo que guardar (`io._once`), definido en index.js.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const io = CADE.io;
  const format = io.project;
  const files = io.files;
  const exporter = io.exporter;
  const once = io._once;

  function project() {
    return CADE.Editor.project();
  }

  /* Instantánea para colorear la exportación: la simulación en marcha o una
     resolución estática del circuito. Nunca toca el estado de la interfaz. */
  function exportSnapshot(current) {
    if (CADE.Simulation && typeof CADE.Simulation.state === 'function') {
      const live = CADE.Simulation.state();
      if (live && live.sim && live.sim.snapshot) return live.sim.snapshot;
    }

    if (CADE.engine && typeof CADE.engine.create === 'function') {
      try {
        return CADE.engine.create(CADE.Pages.whole(current)).snapshot();
      } catch (error) {
        return null;
      }
    }

    return null;
  }

  function exportOptions(options) {
    const opts = Object.assign({ color: true }, options || {});
    if (opts.color) opts.snapshot = opts.snapshot || exportSnapshot(project());
    return opts;
  }

  /* SVG y PNG llevan solo la página que se ve; el nombre dice cuál es. */
  function pageFile(extension) {
    const current = project();
    const suffix = CADE.Pages.count(current) > 1 ? ' pagina ' + (CADE.Pages.current(current) + 1) : '';
    return format.fileName(current.meta.name + suffix, extension);
  }

  /* Exportar ---------------------------------------------------------------- */

  function exportSvg(options) {
    return once(async function () {
      const built = exporter.build(project(), exportOptions(options));
      const name = pageFile('.svg');

      const session = await files.beginSave(name, 'svg');
      if (session.cancelled) return { cancelled: true, name: name };

      const blob = new Blob([built.svg], { type: 'image/svg+xml;charset=utf-8' });
      return files.writeSave(session, blob);
    });
  }

  function exportPng(options) {
    return once(async function () {
      const opts = exportOptions(options);
      const built = exporter.build(project(), opts);
      const name = pageFile('.png');

      /* El diálogo se abre antes de dibujar el PNG: así el navegador aún
         reconoce el clic del usuario cuando llega la petición del archivo. */
      const session = await files.beginSave(name, 'png');
      if (session.cancelled) return { cancelled: true, name: name };

      const blob = await exporter.png(built.svg, built.width, built.height, opts.scale);
      return files.writeSave(session, blob);
    });
  }

  function exportPdf(options) {
    return once(async function () {
      const opts = exportOptions(options);
      const current = project();
      /* Una hoja por página, en orden; la primera también sirve de respaldo. */
      const sheets = [];
      for (let index = 0; index < CADE.Pages.count(current); index += 1) {
        sheets.push(exporter.build(CADE.Pages.at(current, index), opts));
      }
      const built = sheets[0];
      const name = format.fileName(current.meta.name, '.pdf');

      /* Igual que el PNG: primero el diálogo del sistema, luego el dibujo. */
      const session = await files.beginSave(name, 'pdf');
      if (session.cancelled) return { cancelled: true, name: name };

      const title = current.meta.name || format.defaultName;
      let textPages = sheets.slice(1).map(function (sheet) { return io.pdfSvg.page(sheet.svg); });

      /* Hoja extra (fase 39): el inventario como texto buscable. */
      if (opts.listing !== false && io.pdfLista) {
        textPages = textPages.concat(io.pdfLista.pages(current) || []);
      }

      const blob = await exporter.pdf(
        built.svg, built.width, built.height, opts.scale, title, textPages
      );
      return files.writeSave(session, blob);
    });
  }

  /* Lista de piezas (fase 21). El texto ya viene compuesto por la interfaz:
     aquí solo se elige el archivo y se escribe, con el mismo respaldo. */
  function exportCsv(text) {
    return once(async function () {
      const name = format.fileName(project().meta.name + ' lista', '.csv');
      const session = await files.beginSave(name, 'csv');
      if (session.cancelled) return { cancelled: true, name: name };

      /* BOM inicial: Excel en español abre los acentos sin preguntar. */
      const blob = new Blob(['\ufeff' + String(text || '')], {
        type: 'text/csv;charset=utf-8'
      });
      return files.writeSave(session, blob);
    });
  }

  io.exportSvg = exportSvg;
  io.exportPng = exportPng;
  io.exportPdf = exportPdf;
  io.exportCsv = exportCsv;
})(window);
