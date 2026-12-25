/* ==========================================================================
   MandoLab · importar esquemas de otros programas (fase 23)
   Reconoce el formato por el contenido, decodifica sin dar por hecho UTF-8 y
   llama al lector que toque. No toca el DOM: la interfaz está en
   js/ui/importar.js y las pruebas en js/io/importar-selftest.js.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  const ACCEPT = '.json,.cad,.dxf,application/json,text/plain';
  const FORMATS = ['json', 'cad', 'dxf'];

  /* Los .cad de CADe SIMU son ISO-8859-1. Se intenta UTF-8 primero (con
     fatal) y, si falla, se lee byte a byte: los acentos no se rompen. */
  function decode(buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);

    if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      return new TextDecoder('utf-8').decode(bytes.subarray(3));
    }

    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (error) {
      /* Windows-1252 es ISO-8859-1 más el euro, las comillas y los guiones. */
      return new TextDecoder('windows-1252').decode(bytes);
    }
  }

  function detect(text) {
    const clean = String(text == null ? '' : text).replace(/^\s+/, '');

    if (clean.charAt(0) === '{') return 'json';
    if (clean.indexOf('CADe_SIMU') !== -1 || /\*\d+\*\d+#/.test(clean.slice(0, 400))) return 'cad';
    /* Muchos DXF empiezan con comentarios (código 999) antes de la sección. */
    if (/(^|[\r\n])[ \t]*0[ \t]*\r?[\r\n][ \t]*SECTION/.test(clean.slice(0, 8000))) return 'dxf';
    return '';
  }

  function baseName(name) {
    return String(name == null ? '' : name)
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60) || 'Esquema importado';
  }

  /* Devuelve { project, report } o lanza un error con el motivo. */
  function analyze(text, options) {
    const opts = options || {};
    const format = opts.format || detect(text);

    if (format === 'json') {
      const project = CADE.io.project.parse(text);
      const listed = JSON.parse(text).components;
      const lost = (Array.isArray(listed) ? listed.length : 0) - project.components.length;
      return {
        project: project,
        report: {
          format: 'MandoLab',
          components: project.components.length,
          wires: project.wires.length,
          omitted: [],
          lost: lost,
          notes: ['Proyecto de MandoLab abierto tal cual.']
        }
      };
    }

    if (format === 'cad') {
      if (!CADE.Cad) throw new Error('El lector de CADe SIMU no está disponible.');
      return CADE.Cad.analyze(text, { name: opts.name || '', fileName: opts.fileName || '' });
    }

    if (format === 'dxf') {
      if (!CADE.Dxf) throw new Error('El lector de DXF no está disponible.');
      return CADE.Dxf.analyze(text, { name: opts.name || baseName(opts.fileName) });
    }

    if (String(text).indexOf('AutoCAD Binary DXF') === 0) {
      throw new Error('Es un DXF binario: vuelve a guardarlo como DXF ASCII para importarlo.');
    }
    throw new Error('El archivo no es un proyecto de MandoLab, un .cad de CADe SIMU ' +
      'ni un DXF ASCII.');
  }

  /* Lectura de un File del selector. Devuelve una promesa con el análisis. */
  function fromFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file) {
        reject(new Error('No se ha elegido ningún archivo.'));
        return;
      }

      const finish = function (buffer) {
        try {
          const text = decode(buffer);
          resolve(analyze(text, { fileName: file.name }));
        } catch (error) {
          reject(error);
        }
      };

      if (typeof file.arrayBuffer === 'function') {
        file.arrayBuffer().then(finish, function () {
          reject(new Error('No se pudo leer el archivo.'));
        });
        return;
      }

      const reader = new FileReader();
      reader.onload = function () { finish(reader.result); };
      reader.onerror = function () { reject(new Error('No se pudo leer el archivo.')); };
      reader.readAsArrayBuffer(file);
    });
  }

  CADE.Import = {
    accept: ACCEPT,
    formats: FORMATS,
    decode: decode,
    detect: detect,
    baseName: baseName,
    analyze: analyze,
    fromFile: fromFile
  };
})(window);
