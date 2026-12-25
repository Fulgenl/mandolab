/* ==========================================================================
   MandoLab · búsqueda y familias de la galería de ejemplos (fase 62)
   Añade a CADE.Examples las familias del catálogo y el filtro por consulta y
   familia, sin acentos ni mayúsculas. No toca el DOM ni la lista original.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  if (!CADE.Examples) return;

  /* Sin acentos ni mayúsculas: «proteccion» encuentra «Protección» y «motor»
     encuentra «Motor». */
  function fold(text) {
    return String(text == null ? '' : text)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function tokensOf(query) {
    return fold(query).split(/\s+/).filter(Boolean);
  }

  /* Familias en el orden en que aparecen en el catálogo. */
  function families(entries) {
    const source = Array.isArray(entries) ? entries : CADE.Examples.list();
    const seen = new Set();
    const result = [];

    source.forEach(function (entry) {
      if (!entry || !entry.family || seen.has(entry.family)) return;
      seen.add(entry.family);
      result.push(entry.family);
    });

    return result;
  }

  /* Devuelve solo los ejemplos que cumplen la familia elegida y contienen
     todas las palabras de la consulta en su nombre, familia o explicación. */
  function filterExamples(entries, query, family) {
    const tokens = tokensOf(query);
    const wanted = fold(family).trim();

    return (entries || []).filter(function (entry) {
      if (!entry) return false;
      if (wanted && fold(entry.family) !== wanted) return false;
      if (!tokens.length) return true;

      const haystack = fold([entry.name, entry.family, entry.text].join(' '));
      return tokens.every(function (token) {
        return haystack.indexOf(token) !== -1;
      });
    });
  }

  CADE.Examples.families = families;
  CADE.Examples.filter = filterExamples;
})(window);
