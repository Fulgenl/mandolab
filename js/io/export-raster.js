/* ==========================================================================
   MandoLab · exportación rasterizada (fase 66)
   PNG y PDF a partir del SVG autónomo que arma export.js. El navegador
   dibuja el SVG en un canvas; el PDF intenta primero la hoja vectorial
   (`CADE.io.pdfSvg`) y, si falta o falla, cae al rasterizado.
   Se separó de export.js para no pasar de ~400 líneas; completa la misma
   API `CADE.io.exporter`, así que se carga justo después.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const io = CADE.io = CADE.io || {};

  const PAPER = '#ffffff';
  const MAX_PIXELS = 6000;

  /* Rasterizado: el navegador dibuja el SVG en un canvas. Devuelve el canvas
     para que PNG y PDF compartan el mismo dibujo. */
  function rasterize(svgText, width, height, scale) {
    return new Promise(function (resolve, reject) {
      const factor = Math.max(1, Math.min(3, Number(scale) || 2));
      const limit = Math.min(factor, MAX_PIXELS / Math.max(width, height));
      const ratio = Math.max(1, limit);
      const url = global.URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }));
      const image = new global.Image();

      function fail(message) {
        global.URL.revokeObjectURL(url);
        reject(new Error(message));
      }

      image.onload = function () {
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);

        const context = canvas.getContext('2d');
        if (!context) {
          fail('El navegador no puede dibujar la imagen.');
          return;
        }

        context.fillStyle = PAPER;
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);

        global.URL.revokeObjectURL(url);
        resolve(canvas);
      };

      image.onerror = function () {
        fail('No se pudo preparar la imagen.');
      };

      image.src = url;
    });
  }

  function png(svgText, width, height, scale) {
    return rasterize(svgText, width, height, scale).then(function (canvas) {
      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (blob) {
          if (!blob) {
            reject(new Error('El navegador no ha generado el PNG.'));
            return;
          }

          resolve(blob);
        }, 'image/png');
      });
    });
  }

  /* PDF: una hoja vectorial con el dibujo y, si se pide, la hoja de la lista.
     Si el conversor vectorial faltara o fallara, se cae al rasterizado. */
  function pdf(svgText, width, height, scale, title, pages) {
    const extra = pages || [];

    if (io.pdfSvg && io.pdf && typeof io.pdf.fromPages === 'function') {
      try {
        return Promise.resolve(io.pdf.fromPages([io.pdfSvg.page(svgText)].concat(extra), title));
      } catch (error) {
        /* Respaldo: el navegador dibuja el SVG en un canvas. */
      }
    }

    return rasterize(svgText, width, height, scale).then(function (canvas) {
      if (!io.pdf || typeof io.pdf.fromCanvas !== 'function') {
        throw new Error('Falta el módulo de PDF.');
      }

      return io.pdf.fromCanvas(canvas, title, { pages: extra });
    });
  }

  io.exporter = io.exporter || {};
  io.exporter.png = png;
  io.exporter.pdf = pdf;
})(window);
