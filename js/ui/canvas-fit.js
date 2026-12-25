/* ==========================================================================
   MandoLab · cuentas del encuadre
   Geometría pura: qué vista encaja una caja del mundo en un área. Sin DOM.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const clamp = CADE.util.clamp;
  const MIN_ZOOM = 0.25;
  const MAX_ZOOM = 4;

  /* Acepta { x, y, width, height } y también el atajo { x, y, w, h }.
     Devuelve una caja limpia o null si algún número no sirve. */
  function normalizeBox(box) {
    if (!box || typeof box !== 'object') return null;

    const x = Number(box.x);
    const y = Number(box.y);
    const width = box.width != null ? Number(box.width) : Number(box.w);
    const height = box.height != null ? Number(box.height) : Number(box.h);

    if (![x, y, width, height].every(Number.isFinite)) return null;
    if (width < 0 || height < 0) return null;

    return { x: x, y: y, width: width, height: height };
  }

  /* Vista que encaja la caja en el área con un margen. Si la caja es un
     punto o una línea sin una de las dos medidas, la que falta no limita el
     zoom; si no hay ninguna medida, se conserva el zoom recibido. */
  function viewForBox(box, width, height, options) {
    const clean = normalizeBox(box);
    if (!clean || !Number.isFinite(width) || !Number.isFinite(height) ||
        width <= 0 || height <= 0) {
      return null;
    }

    const opts = options || {};
    const padding = Number.isFinite(Number(opts.padding)) && Number(opts.padding) >= 0
      ? Number(opts.padding)
      : 64;
    const requestedMax = Number(opts.maxZoom);
    const maxZoom = clamp(
      Number.isFinite(requestedMax) && requestedMax > 0 ? requestedMax : 2,
      MIN_ZOOM,
      MAX_ZOOM
    );
    const usableWidth = Math.max(1, width - padding * 2);
    const usableHeight = Math.max(1, height - padding * 2);
    const fitsWidth = clean.width > 0 ? usableWidth / clean.width : Infinity;
    const fitsHeight = clean.height > 0 ? usableHeight / clean.height : Infinity;
    const fit = Math.min(fitsWidth, fitsHeight);
    const current = Number(opts.zoom);
    const zoom = Number.isFinite(fit)
      ? clamp(fit, MIN_ZOOM, maxZoom)
      : clamp(Number.isFinite(current) ? current : 1, MIN_ZOOM, MAX_ZOOM);

    return {
      x: (width - clean.width * zoom) / 2 - clean.x * zoom,
      y: (height - clean.height * zoom) / 2 - clean.y * zoom,
      zoom: zoom
    };
  }

  function unionBox(a, b) {
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    const right = Math.max(a.x + a.width, b.x + b.width);
    const bottom = Math.max(a.y + a.height, b.y + b.height);
    return { x: x, y: y, width: right - x, height: bottom - y };
  }

  CADE.CanvasFit = {
    MIN_ZOOM: MIN_ZOOM,
    MAX_ZOOM: MAX_ZOOM,
    viewForBox: viewForBox,
    unionBox: unionBox
  };
})(window);
