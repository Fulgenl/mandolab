/* ==========================================================================
   MandoLab · motor · lenguaje del autómata
   Traduce el programa escrito (una asignación por línea) a una lista de
   escalones. El orden es el del texto, como en un autómata real.

     Q1 = (I1 OR Q1) AND NOT I2      salida, marca M1…M16
     SET M1 = I3 · RESET M1 = I4     memoria con enclavamiento
     T1 = TON(I1, 3s)                también TOF y TP; ms, s o min
     C1 = CTU(I1, I2, 5)             cuenta, puesta a cero y consigna

   También valen + * / y las palabras O, Y, NO. Lo que sigue a // no cuenta.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine = CADE.engine || {};

  const RANGE = { I: 6, Q: 4, M: 16, T: 8, C: 8 };
  const LIMITS = { chars: 4000, lines: 80, timeMs: 3600000, count: 9999 };
  const WORDS = {
    OR: 'or', O: 'or', '+': 'or', '|': 'or',
    AND: 'and', Y: 'and', '*': 'and', '&': 'and', '·': 'and',
    NOT: 'not', NO: 'not', '/': 'not', '!': 'not'
  };
  const UNIT = { MS: 1, S: 1000, MIN: 60000 };

  function fail(text) { throw new Error(text); }

  function tokenize(line) {
    const found = line.toUpperCase().match(/\d+(?:[.,]\d+)?\s*(?:MS|MIN|S)\b|[A-ZÁÉÍÓÚÑ]+\d*|\d+|[^\s]/g);
    return (found || []).map(function (text) { return text.replace(/\s+/g, ''); });
  }

  function isAddress(token) {
    const match = /^([IQMTC])(\d{1,2})$/.exec(token || '');
    return Boolean(match) && Number(match[2]) >= 1 && Number(match[2]) <= RANGE[match[1]];
  }

  function reader(tokens) {
    let at = 0;
    return {
      peek: function () { return tokens[at]; },
      next: function () { at += 1; return tokens[at - 1]; },
      expect: function (token) {
        if (tokens[at] !== token) fail('Falta «' + token + '».');
        at += 1;
      },
      end: function () {
        if (at < tokens.length) fail('Sobra «' + tokens[at] + '».');
      }
    };
  }

  function chain(op, read, word) {
    return function parse(input) {
      const items = [read(input)];
      while (WORDS[input.peek()] === word) {
        input.next();
        items.push(read(input));
      }
      return items.length === 1 ? items[0] : { op: op, items: items };
    };
  }

  function factor(input) {
    const token = input.next();
    if (token === undefined) fail('La línea está incompleta.');
    if (WORDS[token] === 'not') return { op: 'not', item: factor(input) };
    if (token === '(') {
      const inner = expression(input);
      input.expect(')');
      return inner;
    }
    if (token === '0' || token === '1') return { op: 'bit', value: token === '1' };
    if (isAddress(token)) return { op: 'var', name: token };
    return fail('No entiendo «' + token + '».');
  }

  const expression = chain('or', chain('and', factor, 'and'), 'or');

  function timeOf(token) {
    const match = /^(\d+(?:[.,]\d+)?)(MS|MIN|S)?$/.exec(token || '');
    const ms = match ? Number(match[1].replace(',', '.')) * UNIT[match[2] || 'S'] : 0;
    if (!(ms > 0) || ms > LIMITS.timeMs) fail('Tiempo no válido.');
    return Math.round(ms);
  }

  function timer(target, input) {
    const kind = input.next();
    if (['TON', 'TOF', 'TP'].indexOf(kind) === -1) fail('Un temporizador usa TON, TOF o TP.');
    input.expect('(');
    const expr = expression(input);
    input.expect(',');
    const preset = timeOf(input.next());
    input.expect(')');
    return { kind: kind, target: target, expr: expr, preset: preset };
  }

  function counter(target, input) {
    if (input.next() !== 'CTU') fail('Un contador usa CTU.');
    input.expect('(');
    const expr = expression(input);
    input.expect(',');
    const zero = expression(input);
    input.expect(',');
    const preset = Number(input.next());
    if (!(preset >= 1) || preset > LIMITS.count) fail('Consigna del contador no válida.');
    input.expect(')');
    return { kind: 'CTU', target: target, expr: expr, zero: zero, preset: preset };
  }

  function parseLine(line) {
    const input = reader(tokenize(line));
    let kind = 'COIL';
    if (['SET', 'RESET'].indexOf(input.peek()) >= 0) kind = input.next();
    const target = input.next();
    if (!isAddress(target)) fail('«' + (target || '') + '» no es una dirección.');
    if (target[0] === 'I') fail('Una entrada no se puede escribir.');
    input.expect('=');

    const family = target[0];
    if (kind !== 'COIL' && family !== 'Q' && family !== 'M') fail('SET y RESET solo valen para Q y M.');
    let rung = null;
    if (family === 'T') rung = timer(target, input);
    else if (family === 'C') rung = counter(target, input);
    else rung = { kind: kind, target: target, expr: expression(input) };
    input.end();
    return rung;
  }

  function parse(text) {
    const out = { rungs: [], errors: [] };
    const seen = {};
    String(text || '').slice(0, LIMITS.chars).split(/\r?\n/).slice(0, LIMITS.lines)
      .forEach(function (raw, index) {
        const line = raw.split('//')[0].trim();
        if (!line) return;
        try {
          const rung = parseLine(line);
          rung.line = index + 1;
          /* Dos asignaciones a la misma salida: solo valdría la última. */
          if (rung.kind !== 'SET' && rung.kind !== 'RESET') {
            if (seen[rung.target]) fail('«' + rung.target + '» ya se asigna en otra línea.');
            seen[rung.target] = true;
          }
          out.rungs.push(rung);
        } catch (error) {
          out.errors.push({ line: index + 1, text: error.message });
        }
      });
    return out;
  }

  /* El programa no cambia en cada ciclo: se guarda ya traducido. */
  const cache = new Map();

  function compile(text) {
    const key = String(text || '');
    if (!cache.has(key)) {
      if (cache.size > 40) cache.clear();
      cache.set(key, parse(key));
    }
    return cache.get(key);
  }

  engine.plcLang = { RANGE: RANGE, LIMITS: LIMITS, parse: parse, compile: compile };
})(window);
