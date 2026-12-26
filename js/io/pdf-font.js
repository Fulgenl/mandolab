/* MandoLab · letra incrustada del PDF para lo que Helvetica no sabe escribir.
   Solo se usa (y solo se incluye en el archivo) cuando un texto tiene cirílico. */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const io = CADE.io = CADE.io || {};
  const fonts = CADE.PdfFontData || {};
  const NAMES = { regular: 'F3', bold: 'F4' };

  function needed(value) {
    return !!fonts.regular && /[\u0400-\u04ff]/.test(String(value == null ? '' : value));
  }

  function glyph(ch, data) {
    return data.glyphs[ch.codePointAt(0)] || data.glyphs[63];
  }

  function face(bold) { return bold ? fonts.bold : fonts.regular; }

  function hex4(value) { return ('000' + value.toString(16)).slice(-4).toUpperCase(); }

  /* Cadena del PDF con los números de cada dibujo de letra. */
  function encode(value, bold) {
    const data = face(bold);
    let out = '';
    for (const ch of String(value)) out += hex4(glyph(ch, data)[0]);
    return '<' + out + '>';
  }

  function width(value, size, bold) {
    const data = face(bold);
    let total = 0;
    for (const ch of String(value)) total += glyph(ch, data)[1];
    return (total / 1000) * (Number(size) || 10);
  }

  /* Tabla para que el texto se pueda buscar y copiar. */
  function toUnicode(data) {
    const rows = Object.keys(data.glyphs).map(function (code) {
      return '<' + hex4(data.glyphs[code][0]) + '> <' + hex4(Number(code)) + '>';
    });
    const blocks = [];
    for (let i = 0; i < rows.length; i += 100) {
      const block = rows.slice(i, i + 100);
      blocks.push(block.length + ' beginbfchar\n' + block.join('\n') + '\nendbfchar');
    }
    return '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n' +
      '/CMapName /MandoLab def\n/CMapType 2 def\n' +
      '1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n' + blocks.join('\n') +
      '\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend';
  }

  function stream(extra, text) {
    return '<< /Length ' + text.length + extra + ' >>\nstream\n' + text + '\nendstream';
  }

  /* Añade los objetos de una letra con `add` y devuelve su referencia. */
  function embed(add, bold) {
    const data = face(bold);
    const binary = global.atob(data.data);
    const file = add(stream(' /Length1 ' + binary.length, binary));
    const widths = Object.keys(data.glyphs).map(function (code) {
      return data.glyphs[code][0] + ' [' + data.glyphs[code][1] + ']';
    });
    const descriptor = add('<< /Type /FontDescriptor /FontName /' + data.name +
      ' /Flags 32 /FontBBox [' + data.bbox.join(' ') + '] /ItalicAngle 0 /Ascent ' +
      data.ascent + ' /Descent ' + data.descent + ' /CapHeight ' + data.capHeight +
      ' /StemV ' + data.stemV + ' /FontFile2 ' + file + ' 0 R >>');
    const child = add('<< /Type /Font /Subtype /CIDFontType2 /BaseFont /' + data.name +
      ' /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >>' +
      ' /FontDescriptor ' + descriptor + ' 0 R /CIDToGIDMap /Identity /W [' +
      widths.join(' ') + '] >>');
    const map = add(stream('', toUnicode(data)));
    return add('<< /Type /Font /Subtype /Type0 /BaseFont /' + data.name +
      ' /Encoding /Identity-H /DescendantFonts [' + child + ' 0 R] /ToUnicode ' +
      map + ' 0 R >>');
  }

  io.pdfFont = { needed: needed, encode: encode, width: width, embed: embed, names: NAMES };
})(window);
