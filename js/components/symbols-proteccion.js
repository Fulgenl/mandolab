/* ==========================================================================
   MandoLab · símbolos de alimentación y protección
   Fuentes, fusibles, magnetotérmicos, diferenciales y relé térmico.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const l = CADE.Symbols.draw.l;
  const box = CADE.Symbols.draw.box;
  const circ = CADE.Symbols.draw.circ;
  const ellipse = CADE.Symbols.draw.ellipse;
  const dot = CADE.Symbols.draw.dot;
  const txt = CADE.Symbols.draw.txt;
  const define = CADE.Symbols.draw.define;

  /* Alimentación ---------------------------------------------------------- */
  function rails(labels, spacing, offset) {
    const top = offset === undefined ? 20 : offset;
    return labels.map(function (label, index) {
      const y = top + index * spacing;
      return circ(14, y, 2.6, 'sym-source') + l(14, y, 80, y) + txt(28, y - 7, label, 'sym-tag');
    }).join('');
  }

  define({
    type: 'fuente-1f',
    w: 80, h: 140,
    states: false,
    terminals: [
      { id: 'L', x: 80, y: 40, label: 'L' },
      { id: 'N', x: 80, y: 80, label: 'N' },
      { id: 'PE', x: 80, y: 120, label: 'PE' }
    ],
    /* Los bornes están a 40, 80 y 120: las guías se dibujan a esa altura
       para que el cable nazca justo en el extremo de su línea. */
    body: function () { return rails(['L', 'N', 'PE'], 40, 40); }
  });

  define({
    type: 'fuente-3f',
    w: 80, h: 200,
    states: false,
    terminals: [
      { id: 'L1', x: 80, y: 20, label: 'L1' },
      { id: 'L2', x: 80, y: 60, label: 'L2' },
      { id: 'L3', x: 80, y: 100, label: 'L3' },
      { id: 'N', x: 80, y: 140, label: 'N' },
      { id: 'PE', x: 80, y: 180, label: 'PE' }
    ],
    body: function () { return rails(['L1', 'L2', 'L3', 'N', 'PE'], 40); }
  });

  /* Protección ------------------------------------------------------------ */
  define({
    type: 'fusible',
    w: 40, h: 80,
    states: true,
    label: 'F',
    terminals: [
      { id: '1', x: 20, y: 0, label: '1' },
      { id: '2', x: 20, y: 80, label: '2' }
    ],
    body: function (o) {
      const element = o.active ? l(20, 28, 20, 36) + l(20, 44, 20, 52) : l(20, 28, 20, 52);
      return l(20, 0, 20, 22) + box(10, 22, 20, 36, 0) + element + l(20, 58, 20, 80);
    }
  });

  define({
    type: 'fusible-3p',
    w: 80, h: 80,
    states: true,
    label: 'F',
    terminals: [
      { id: '1', x: 20, y: 0, label: '1' }, { id: '2', x: 20, y: 80, label: '2' },
      { id: '3', x: 40, y: 0, label: '3' }, { id: '4', x: 40, y: 80, label: '4' },
      { id: '5', x: 60, y: 0, label: '5' }, { id: '6', x: 60, y: 80, label: '6' }
    ],
    body: function (o) {
      return [20, 40, 60].map(function (cx) {
        const element = o.active
          ? l(cx, 28, cx, 36) + l(cx, 44, cx, 52)
          : l(cx, 28, cx, 52);
        return l(cx, 0, cx, 22) + box(cx - 5, 22, 10, 36, 0) + element +
          l(cx, 58, cx, 80);
      }).join('');
    }
  });

  define({
    type: 'magnetotermico',
    w: 80, h: 100,
    states: true,
    label: 'Q',
    terminals: [
      { id: '1', x: 20, y: 0, label: '1' }, { id: '2', x: 20, y: 100, label: '2' },
      { id: '3', x: 40, y: 0, label: '3' }, { id: '4', x: 40, y: 100, label: '4' },
      { id: '5', x: 60, y: 0, label: '5' }, { id: '6', x: 60, y: 100, label: '6' }
    ],
    body: function (o) {
      const poles = [20, 40, 60].map(function (cx) {
        const blade = o.active
          ? l(cx, 22, cx + 10, 36)
          : l(cx, 22, cx, 36);
        return l(cx, 0, cx, 22) + dot(cx, 22) + blade + l(cx, 36, cx, 52) +
          box(cx - 5, 52, 10, 16, 0) + l(cx - 3, 64, cx + 3, 56) + l(cx, 68, cx, 100);
      }).join('');
      return poles + l(20, 44, 60, 44, 'sym-dash');
    }
  });

  define({
    type: 'magnetotermico-1p',
    w: 40, h: 100,
    states: true,
    label: 'Q',
    terminals: [
      { id: '1', x: 20, y: 0, label: '1' }, { id: '2', x: 20, y: 100, label: '2' }
    ],
    body: function (o) {
      const blade = o.active ? l(20, 22, 30, 36) : l(20, 22, 20, 36);
      return l(20, 0, 20, 22) + dot(20, 22) + blade + l(20, 36, 20, 52) +
        box(15, 52, 10, 16, 0) + l(17, 64, 23, 56) + l(20, 68, 20, 100);
    }
  });

  /* Guardamotor: contactos, disparo térmico (escalón) y magnético (punta). */
  define({
    type: 'guardamotor',
    w: 80, h: 120,
    states: true,
    label: 'Q',
    terminals: [
      { id: '1', x: 20, y: 0, label: '1' }, { id: '2', x: 20, y: 120, label: '2' },
      { id: '3', x: 40, y: 0, label: '3' }, { id: '4', x: 40, y: 120, label: '4' },
      { id: '5', x: 60, y: 0, label: '5' }, { id: '6', x: 60, y: 120, label: '6' }
    ],
    body: function (o) {
      const poles = [20, 40, 60].map(function (cx) {
        const blade = o.active ? l(cx, 22, cx + 10, 36) : l(cx, 22, cx, 36);
        return l(cx, 0, cx, 22) + dot(cx, 22) + blade + l(cx, 36, cx, 52) +
          box(cx - 6, 52, 12, 16, 0) + l(cx, 52, cx, 56) + l(cx, 56, cx + 3, 56) +
          l(cx + 3, 56, cx + 3, 64) + l(cx + 3, 64, cx, 64) + l(cx, 64, cx, 68) +
          box(cx - 6, 68, 12, 14, 0) + l(cx - 3, 71, cx + 3, 75) + l(cx + 3, 75, cx - 3, 79) +
          l(cx, 82, cx, 120);
      }).join('');
      return poles + l(20, 44, 60, 44, 'sym-dash');
    }
  });

  define({
    type: 'magnetotermico-2p',
    w: 60, h: 100,
    states: true,
    label: 'Q',
    terminals: [
      { id: '1', x: 20, y: 0, label: '1' }, { id: '2', x: 20, y: 100, label: '2' },
      { id: '3', x: 40, y: 0, label: '3' }, { id: '4', x: 40, y: 100, label: '4' }
    ],
    body: function (o) {
      const poles = [20, 40].map(function (cx) {
        const blade = o.active
          ? l(cx, 22, cx + 10, 36)
          : l(cx, 22, cx, 36);
        return l(cx, 0, cx, 22) + dot(cx, 22) + blade + l(cx, 36, cx, 52) +
          box(cx - 5, 52, 10, 16, 0) + l(cx - 3, 64, cx + 3, 56) + l(cx, 68, cx, 100);
      }).join('');
      return poles + l(20, 44, 40, 44, 'sym-dash');
    }
  });

  define({
    type: 'magnetotermico-4p',
    w: 100, h: 100,
    states: true,
    label: 'Q',
    terminals: [
      { id: '1', x: 20, y: 0, label: '1' }, { id: '2', x: 20, y: 100, label: '2' },
      { id: '3', x: 40, y: 0, label: '3' }, { id: '4', x: 40, y: 100, label: '4' },
      { id: '5', x: 60, y: 0, label: '5' }, { id: '6', x: 60, y: 100, label: '6' },
      { id: '7', x: 80, y: 0, label: '7' }, { id: '8', x: 80, y: 100, label: '8' }
    ],
    body: function (o) {
      const poles = [20, 40, 60, 80].map(function (cx) {
        const blade = o.active ? l(cx, 22, cx + 10, 36) : l(cx, 22, cx, 36);
        return l(cx, 0, cx, 22) + dot(cx, 22) + blade + l(cx, 36, cx, 52) +
          box(cx - 5, 52, 10, 16, 0) + l(cx - 3, 64, cx + 3, 56) + l(cx, 68, cx, 100);
      }).join('');
      return poles + l(20, 44, 80, 44, 'sym-dash');
    }
  });

  define({
    type: 'diferencial',
    w: 120, h: 120,
    states: true,
    label: 'QD',
    terminals: [
      { id: '1', x: 20, y: 0, label: '1' }, { id: '2', x: 20, y: 120, label: '2' },
      { id: '3', x: 40, y: 0, label: '3' }, { id: '4', x: 40, y: 120, label: '4' },
      { id: '5', x: 60, y: 0, label: '5' }, { id: '6', x: 60, y: 120, label: '6' },
      { id: '7', x: 80, y: 0, label: '7' }, { id: '8', x: 80, y: 120, label: '8' }
    ],
    body: function (o) {
      const poles = [20, 40, 60, 80].map(function (cx) {
        const blade = o.active
          ? l(cx, 22, cx + 9, 38)
          : l(cx, 22, cx, 38);
        return l(cx, 0, cx, 22) + dot(cx, 22) + blade + l(cx, 38, cx, 120);
      }).join('');
      const test = box(96, 48, 14, 14, 3) + txt(103, 58, 'T', 'sym-micro');
      return ellipse(50, 56, 42, 32, 'sym-dash') + poles + test + l(20, 30, 80, 30, 'sym-dash');
    }
  });

  define({
    type: 'diferencial-2p',
    w: 80, h: 120,
    states: true,
    label: 'QD',
    terminals: [
      { id: '1', x: 20, y: 0, label: '1' }, { id: '2', x: 20, y: 120, label: '2' },
      { id: '3', x: 40, y: 0, label: '3' }, { id: '4', x: 40, y: 120, label: '4' }
    ],
    body: function (o) {
      const poles = [20, 40].map(function (cx) {
        const blade = o.active
          ? l(cx, 22, cx + 9, 38)
          : l(cx, 22, cx, 38);
        return l(cx, 0, cx, 22) + dot(cx, 22) + blade + l(cx, 38, cx, 120);
      }).join('');
      const test = box(58, 48, 14, 14, 3) + txt(65, 58, 'T', 'sym-micro');
      return ellipse(30, 56, 26, 32, 'sym-dash') + poles + test + l(20, 30, 40, 30, 'sym-dash');
    }
  });

  define({
    type: 'rele-termico',
    w: 120, h: 120,
    states: true,
    label: 'F2',
    terminals: [
      { id: '1', x: 20, y: 0, label: '1' }, { id: '2', x: 20, y: 120, label: '2' },
      { id: '3', x: 40, y: 0, label: '3' }, { id: '4', x: 40, y: 120, label: '4' },
      { id: '5', x: 60, y: 0, label: '5' }, { id: '6', x: 60, y: 120, label: '6' },
      { id: '95', x: 100, y: 0, label: '95' }, { id: '96', x: 100, y: 120, label: '96' }
    ],
    body: function (o) {
      const poles = [20, 40, 60].map(function (cx) {
        return l(cx, 0, cx, 18) + box(cx - 6, 18, 12, 28, 0) +
          l(cx - 3, 42, cx + 3, 22) + l(cx, 46, cx, 120);
      }).join('');
      const blade = o.active ? l(100, 44, 110, 56) : l(100, 44, 100, 64);
      const aux = l(100, 0, 100, 44) + l(93, 44, 107, 44) + blade + l(100, 64, 100, 120);
      return poles + l(20, 58, 60, 58, 'sym-dash') + aux;
    }
  });
})(window);
