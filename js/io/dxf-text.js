/* ==========================================================================
   MandoLab · textos de un DXF (fase 68)
   Lee TEXT y MTEXT: junta los trozos del código 3, quita las marcas de formato
   y deja el texto que se ve en el plano, con su altura y su punto de anclaje.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  function values(entity, code) {
    return entity.data.filter(function (pair) { return pair.code === code; })
      .map(function (pair) { return pair.value; });
  }

  function numberOf(entity, code) {
    const parsed = Number(values(entity, code)[0]);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  /* Símbolos especiales de los dos formatos: grados, más-menos, diámetro y
     caracteres escritos por su número. */
  function symbols(text) {
    return text
      .replace(/\\U\+([0-9a-f]{4})/gi, function (all, hex) {
        return String.fromCharCode(parseInt(hex, 16));
      })
      .replace(/%%d/gi, '°').replace(/%%p/gi, '±').replace(/%%c/gi, 'Ø')
      .replace(/%%[uok]/gi, '')
      .replace(/%%(\d{3})/g, function (all, code) { return String.fromCharCode(Number(code)); })
      .replace(/%%%/g, '%');
  }

  /* Marcas de MTEXT: \P es un salto, \f…; una fuente, \S1/2; una fracción y
     las llaves solo agrupan. La barra escapada se aparta para no confundirla. */
  function plain(text) {
    return text
      .replace(/\\\\/g, '\u0001').replace(/\\\{/g, '\u0002').replace(/\\\}/g, '\u0003')
      .replace(/\\P/g, '\n').replace(/\\~/g, ' ')
      .replace(/\\S([^;]*);/g, function (all, body) { return body.replace(/[#^]/g, '/'); })
      .replace(/\\[ACFHQTWfp][^;\\{}]*;/g, '')
      .replace(/\\[LlOoKk]/g, '')
      .replace(/[{}]/g, '')
      .replace(/\u0001/g, '\\').replace(/\u0002/g, '{').replace(/\u0003/g, '}');
  }

  function tidy(text) {
    return text.split('\n').map(function (line) {
      return line.replace(/\s+/g, ' ').trim();
    }).join('\n').trim();
  }

  /* `h` y `v` dicen qué punto del texto está en x/y: 0 izquierda o arriba,
     0,5 centro y 1 derecha o abajo. */
  function read(entity) {
    const multi = entity.type === 'MTEXT';
    const raw = multi ? values(entity, '3').concat(values(entity, '1')).join('')
      : (values(entity, '1')[0] || '');
    const item = {
      body: tidy(symbols(multi ? plain(raw) : raw)),
      x: numberOf(entity, '10'),
      y: numberOf(entity, '20'),
      height: numberOf(entity, '40'),
      h: 0,
      v: 1
    };

    if (multi) {
      const cell = Math.min(9, Math.max(1, numberOf(entity, '71') || 1)) - 1;
      item.h = (cell % 3) / 2;
      item.v = Math.floor(cell / 3) / 2;
      return item;
    }

    /* Un TEXT centrado o a la derecha se ancla en su segundo punto. */
    const across = numberOf(entity, '72');
    const up = numberOf(entity, '73');
    if ((across || up) && values(entity, '11').length) {
      item.x = numberOf(entity, '11');
      item.y = numberOf(entity, '21');
      item.h = across === 2 ? 1 : (across === 1 || across === 4 ? 0.5 : 0);
      item.v = up === 3 ? 0 : (up === 2 || across === 4 ? 0.5 : 1);
    }
    return item;
  }

  CADE.DxfText = { read: read };
})(window);
