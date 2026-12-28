/* ==========================================================================
   MandoLab · panel de simulación · autómata, neumática y cables
   Grupos que solo salen cuando el esquema lleva esas piezas. sim-panel.js pone
   el hueco (#sim-extras) y llama a sync en cada paso.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const esc = CADE.util.escapeHtml;
  let cablesAt = 0;
  let cablesHtml = '';

  function title(text) { return '<p class="sim-group-title">' + text + '</p>'; }

  function bar(name, mode, share, value) {
    return '<div class="sim-timer"><span class="sim-timer-name">' + esc(name) +
      (mode ? '<span class="sim-timer-mode">' + mode + '</span>' : '') + '</span>' +
      '<span class="sim-timer-bar"><i style="width:' + Math.round(share * 100) + '%"></i></span>' +
      '<span class="sim-timer-value">' + value + '</span></div>';
  }

  function seconds(ms) { return (ms / 1000).toFixed(1).replace('.', ',') + ' s'; }

  function plcRows(component, control) {
    const plc = (control && control.plc) || { bits: {}, timers: {}, counters: {} };
    const bits = plc.bits || {};
    const chip = function (name) {
      return '<span class="plc-bit' + (bits[name] ? ' is-on' : '') + '">' + name + '</span>';
    };
    const rungs = CADE.engine.plcLang.compile(CADE.engine.plc.programOf(component)).rungs;
    const marks = rungs.map(function (rung) { return rung.target; }).filter(function (name, i, all) {
      return name[0] === 'M' && all.indexOf(name) === i;
    });
    const timers = Object.keys(plc.timers || {}).map(function (name) {
      const timer = plc.timers[name];
      return bar(name, '', timer.preset ? Math.min(1, timer.elapsed / timer.preset) : 0,
        seconds(timer.elapsed) + ' / ' + seconds(timer.preset || 0));
    });
    const counters = Object.keys(plc.counters || {}).map(function (name) {
      const counter = plc.counters[name];
      return bar(name, '', counter.preset ? Math.min(1, counter.value / counter.preset) : 0,
        counter.value + ' / ' + counter.preset);
    });
    return '<div class="plc-row"><button class="sim-btn" type="button" data-plc="' + esc(component.id) + '">' +
      esc(component.label) + ' · programa</button>' +
      '<div class="plc-bits" translate="no">' + CADE.engine.plc.INPUTS.map(chip).join('') + '</div>' +
      '<div class="plc-bits" translate="no">' + CADE.engine.plc.OUTPUTS.concat(marks).map(chip).join('') + '</div></div>' +
      timers.concat(counters).join('');
  }

  function plcGroup(project, controls) {
    const list = project.components.filter(function (item) { return item.type === CADE.engine.plc.TYPE; });
    if (!list.length) return '';
    return title('Autómata') + '<div class="sim-timers">' +
      list.map(function (item) { return plcRows(item, controls[item.id]); }).join('') + '</div>';
  }

  function airGroup(project, snapshot) {
    const cylinders = project.components.filter(function (item) { return item.type.indexOf('cilindro') === 0; });
    const leak = Boolean(snapshot && snapshot.air && snapshot.air.leak);
    if (!cylinders.length && !leak) return '';
    const detail = (snapshot && snapshot.detail) || {};
    return title('Neumática') + '<div class="sim-timers">' + cylinders.map(function (item) {
      const pos = (detail[item.id] && detail[item.id].pos) || 0;
      const mode = pos <= 0 ? 'dentro' : pos >= 1 ? 'fuera' : 'a medio recorrido';
      return bar(item.label, mode, pos, Math.round(pos * 100) + ' %');
    }).join('') + '</div>' +
      (leak ? '<p class="card-hint air-leak">Se escapa aire: hay una boca con presión sin tapar.</p>' : '');
  }

  function worst(data) {
    return Object.keys(data.loads).reduce(function (top, id) {
      return !top || data.loads[id].percent > top.percent ? Object.assign({ id: id }, data.loads[id]) : top;
    }, null);
  }

  /* El cálculo de cables es el más pesado: como mucho cuatro veces por segundo. */
  function cableGroup(project) {
    if (!project.wires.some(CADE.engine.cables.dataOf)) return '';
    const now = Date.now();
    if (now - cablesAt < 250) return cablesHtml;
    cablesAt = now;
    const top = worst(CADE.CablesUI.result());
    const piece = top && project.components.find(function (item) { return item.id === top.id; });
    cablesHtml = title('Cables') + (piece
      ? '<div class="sim-load' + (top.over ? ' is-over' : ' is-on') + '"><span class="sim-load-name">' +
        esc(piece.label) + '<span class="sim-load-kind">Mayor caída de tensión</span></span>' +
        '<span class="sim-load-value">' + CADE.Medidas.number(top.drop) + ' V · ' +
        top.percent.toFixed(1).replace('.', ',') + ' %</span></div>' : '') +
      '<div class="sim-buttons"><button class="sim-btn" type="button" data-action="cables">Cálculo de cables</button></div>';
    return cablesHtml;
  }

  function sync(info) {
    const box = document.getElementById('sim-extras');
    if (box) {
      const project = CADE.Editor.whole();
      const html = plcGroup(project, (info && info.controls) || {}) +
        airGroup(project, info && info.snapshot) + cableGroup(project);
      if (box.dataset.html !== html) {
        box.dataset.html = html;
        box.innerHTML = html;
      }
    }
    if (CADE.PlcUI) CADE.PlcUI.render();
    if (CADE.CablesUI) CADE.CablesUI.render();
  }

  CADE.SimExtras = { sync: sync, worst: worst, reset: function () { cablesAt = 0; } };
})(window);
