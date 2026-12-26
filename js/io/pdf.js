/* ==========================================================================
   MandoLab · exportación a PDF (fase 12, varias hojas en la 39)
   Compone el documento: la hoja del dibujo (vectorial desde la fase 40) y,
   detrás, las hojas de la lista como texto seleccionable. PDF mínimo sin
   librerías: texto con Helvetica y codificación WinAnsi y, si hiciera falta,
   una imagen comprimida sin pérdida (FlateDecode) o en JPEG. No depende del
   DOM salvo el canvas del respaldo rasterizado.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const io = CADE.io = CADE.io || {};

  const A4 = { w: 595.28, h: 841.89 };
  const MARGIN = 28;
  const MAX_SIDE = 4000;
  const JPEG_QUALITY = 0.95;

  function ascii(text) {
    const out = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i) & 0xff;
    return out;
  }

  /* Cadena PDF en UTF-16BE con marca de orden: acepta acentos y emoji. */
  function textHex(value) {
    const text = String(value == null ? '' : value);
    let hex = 'FEFF';
    for (let i = 0; i < text.length; i += 1) {
      hex += text.charCodeAt(i).toString(16).padStart(4, '0');
    }
    return '<' + hex.toUpperCase() + '>';
  }

  function stamp(date) {
    const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
    function pad(value) { return String(value).padStart(2, '0'); }
    return 'D:' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) +
      pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
  }

  function num(value) {
    return String(Math.round((Number(value) || 0) * 100) / 100);
  }

  /* Deflate con la envoltura zlib que espera /FlateDecode. */
  async function deflate(bytes) {
    const stream = new Blob([bytes]).stream()
      .pipeThrough(new global.CompressionStream('deflate'));
    return new Uint8Array(await new global.Response(stream).arrayBuffer());
  }

  function jpegBlob(canvas) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (!blob) {
          reject(new Error('El navegador no ha generado la imagen del PDF.'));
          return;
        }
        resolve(blob);
      }, 'image/jpeg', JPEG_QUALITY);
    });
  }

  /* Reduce el canvas si supera el límite de píxeles por lado. */
  function limitedCanvas(canvas) {
    const side = Math.max(canvas.width, canvas.height);
    if (side <= MAX_SIDE) return canvas;

    const ratio = MAX_SIDE / side;
    const copy = document.createElement('canvas');
    copy.width = Math.max(1, Math.round(canvas.width * ratio));
    copy.height = Math.max(1, Math.round(canvas.height * ratio));

    const context = copy.getContext('2d');
    if (!context) return canvas;

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, copy.width, copy.height);
    context.drawImage(canvas, 0, 0, copy.width, copy.height);
    return copy;
  }

  /* Convierte RGBA en RGB opaco: el fondo ya es blanco. */
  function rgbBytes(canvas) {
    const width = canvas.width;
    const height = canvas.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Sin contexto 2D para el PDF.');

    const data = context.getImageData(0, 0, width, height).data;
    const rgb = new Uint8Array(width * height * 3);

    for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
      rgb[j] = data[i];
      rgb[j + 1] = data[i + 1];
      rgb[j + 2] = data[i + 2];
    }

    return rgb;
  }

  async function imageData(canvas) {
    try {
      if (global.CompressionStream) {
        const packed = await deflate(rgbBytes(canvas));
        return { filter: 'FlateDecode', bytes: packed };
      }
    } catch (error) {
      /* Si el canvas no se puede leer o falta el compresor, se usa JPEG. */
    }

    const blob = await jpegBlob(canvas);
    return {
      filter: 'DCTDecode',
      bytes: new Uint8Array(await blob.arrayBuffer())
    };
  }

  /* Hoja A4 horizontal o vertical según la forma del dibujo. */
  function pageSize(width, height) {
    return width >= height ? { w: A4.h, h: A4.w } : { w: A4.w, h: A4.h };
  }

  /* Dibujo centrado en la hoja, como en la fase 12. */
  function imageContent(width, height, pageW, pageH) {
    const fit = Math.min(
      (pageW - MARGIN * 2) / width,
      (pageH - MARGIN * 2) / height
    );
    const drawW = width * fit;
    const drawH = height * fit;
    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;

    return 'q\n' + num(drawW) + ' 0 0 ' + num(drawH) + ' ' +
      num(x) + ' ' + num(y) + ' cm\n/Im0 Do\nQ\n';
  }

  /* PDF mínimo con las hojas pedidas. Cada hoja lleva una imagen o un flujo
     de texto: { width, height, image } o { width, height, content }. */
  function buildDocument(pages, title) {
    const bodies = [];
    const pageRefs = [];

    function add(parts) {
      bodies.push(Array.isArray(parts) ? parts : [parts]);
      return bodies.length;
    }

    /* 1 catálogo, 2 árbol de páginas, 3 y 4 las dos Helvetica. */
    add('<< /Type /Catalog /Pages 2 0 R >>');
    add(null);
    const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica ' +
      '/Encoding /WinAnsiEncoding >>');
    const fontBold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold ' +
      '/Encoding /WinAnsiEncoding >>');

    /* La letra con cirílico solo entra en el archivo si alguna hoja la pide. */
    let extraFonts = '';
    [false, true].forEach(function (bold) {
      const name = bold ? 'F4' : 'F3';
      const used = pages.some(function (page) {
        return String(page.content || '').indexOf('/' + name + ' ') >= 0;
      });
      if (used) extraFonts += ' /' + name + ' ' + io.pdfFont.embed(add, bold) + ' 0 R';
    });

    pages.forEach(function (page) {
      const image = page.image || null;
      const box = image
        ? pageSize(page.width, page.height)
        : { w: page.width, h: page.height };
      const contentText = image
        ? imageContent(page.width, page.height, box.w, box.h)
        : String(page.content || '');

      let resources = '<< /Font << /F1 ' + font + ' 0 R /F2 ' + fontBold + ' 0 R' + extraFonts + ' >> >>';

      if (image) {
        const imageRef = add([
          '<< /Type /XObject /Subtype /Image /Width ' + page.width +
          ' /Height ' + page.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8' +
          ' /Filter /' + image.filter + ' /Length ' + image.bytes.length + ' >>\nstream\n',
          image.bytes,
          '\nendstream'
        ]);
        resources = '<< /XObject << /Im0 ' + imageRef + ' 0 R >> >>';
      }

      const contentBytes = ascii(contentText);
      const contentRef = add([
        '<< /Length ' + contentBytes.length + ' >>\nstream\n',
        contentBytes,
        '\nendstream'
      ]);

      pageRefs.push(add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
        num(box.w) + ' ' + num(box.h) + '] /Resources ' + resources +
        ' /Contents ' + contentRef + ' 0 R >>'));
    });

    bodies[1] = ['<< /Type /Pages /Kids [' + pageRefs.map(function (ref) {
      return ref + ' 0 R';
    }).join(' ') + '] /Count ' + pageRefs.length + ' >>'];

    add('<< /Title ' + textHex(title) + ' /Creator (MandoLab) /Producer (MandoLab) ' +
      '/CreationDate (' + stamp(new Date()) + ') >>');

    const infoRef = bodies.length;
    const chunks = [];
    const offsets = [];
    let position = 0;

    function put(data) {
      const bytes = typeof data === 'string' ? ascii(data) : data;
      chunks.push(bytes);
      position += bytes.length;
    }

    put('%PDF-1.4\n');
    put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    bodies.forEach(function (parts, index) {
      const number = index + 1;
      offsets[number] = position;
      put(number + ' 0 obj\n');
      parts.forEach(function (part) { put(part); });
      put('\nendobj\n');
    });

    const xref = position;
    put('xref\n0 ' + (bodies.length + 1) + '\n0000000000 65535 f \n');

    for (let number = 1; number <= bodies.length; number += 1) {
      put(String(offsets[number]).padStart(10, '0') + ' 00000 n \n');
    }

    put('trailer\n<< /Size ' + (bodies.length + 1) + ' /Root 1 0 R /Info ' + infoRef +
      ' 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');

    const total = chunks.reduce(function (sum, chunk) { return sum + chunk.length; }, 0);
    const out = new Uint8Array(total);
    let cursor = 0;

    chunks.forEach(function (chunk) {
      out.set(chunk, cursor);
      cursor += chunk.length;
    });

    return out;
  }

  /* Compatibilidad: una sola hoja con el dibujo. */
  function build(image, width, height, title) {
    return buildDocument([{ width: width, height: height, image: image }], title);
  }

  async function fromCanvas(canvas, title, options) {
    const source = limitedCanvas(canvas);
    const image = await imageData(source);
    const pages = [{ width: source.width, height: source.height, image: image }];
    const extra = (options && options.pages) || [];

    extra.forEach(function (page) {
      pages.push({ width: page.width, height: page.height, content: page.content });
    });

    return fromPages(pages, title);
  }

  /* Hojas ya compuestas: la del dibujo vectorial y las de la lista. */
  function fromPages(pages, title) {
    return new Blob([buildDocument(pages || [], title)], { type: 'application/pdf' });
  }

  io.pdf = {
    fromCanvas: fromCanvas,
    fromPages: fromPages,
    build: build,
    buildDocument: buildDocument,
    pageSize: pageSize
  };
})(window);
