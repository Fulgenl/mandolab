/* MandoLab · comprobaciones de los idiomas */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };

  function same(value, expected) {
    if (value !== expected) throw new Error('«' + value + '» en vez de «' + expected + '»');
  }

  tests.checks.push(
    {
      name: 'Idiomas: todos tienen los mismos textos y huecos',
      run: function () {
        const i18n = CADE.I18n;
        const size = i18n.size('en');
        if (size < 800) throw new Error('faltan textos: ' + size);
        ['fr', 'de', 'it', 'pt', 'ru'].forEach(function (code) { same(i18n.size(code), size); });
      }
    },
    {
      name: 'Idiomas: textos fijos, con huecos y decimales',
      run: function () {
        const i18n = CADE.I18n;
        i18n.add('prueba', { 'Cerrar': 'Close', 'Abierto: {}': 'Opened: {}' });
        same(i18n.translate('  Cerrar ', 'prueba'), '  Close ');
        same(i18n.translate('Abierto: motor.cade', 'prueba'), 'Opened: motor.cade');
        same(i18n.translate('Cerrar · KM1', 'prueba'), 'Close · KM1');
        same(i18n.translate('231 V · 1,06 A', 'en'), '231 V · 1.06 A');
        same(i18n.translate('Cerrar', 'es'), 'Cerrar');
      }
    },
    {
      name: 'Idiomas: el PDF escribe el ruso con su propia letra',
      run: function () {
        const font = CADE.io.pdfFont;
        if (!font.needed('Лист') || font.needed('Página ñ')) throw new Error('elige mal la letra');
        const bytes = CADE.io.pdf.buildDocument([{ width: 100, height: 100,
          content: 'BT\n/F3 9 Tf\n' + font.encode('Лист', false) + ' Tj\nET\n' }], 'x');
        const text = String.fromCharCode.apply(null, bytes.subarray(bytes.length - 4000));
        if (text.indexOf('/F3 ') < 0) throw new Error('falta la letra en la hoja');
      }
    }
  );
})(window);
