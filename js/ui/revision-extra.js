/* ==========================================================================
   MandoLab · revisión · autómata, neumática y cables
   Comprobaciones que añade revision.js a las de siempre.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const COILED = ['valvula-32-electro', 'valvula-52-electro', 'valvula-52-biestable'];

  function upper(value) { return String(value || '').trim().toUpperCase(); }

  function isExtra(type) {
    return type === CADE.engine.plc.TYPE || CADE.engine.air.isAir(type);
  }

  /* Las entradas y salidas sin usar de un autómata son normales, y los escapes
     de una válvula van siempre al aire. */
  function missing(component, free) {
    const without = function (id) { return free.indexOf(id) !== -1; };
    if (component.type === CADE.engine.plc.TYPE) {
      const used = CADE.engine.plc.OUTPUTS.some(function (id) { return !without(id); });
      return ['L', 'N'].concat(used ? ['C'] : []).filter(without);
    }
    if (component.type.indexOf('cilindro') === 0) return free;
    return component.type === 'compresor' ? [] : ['1'].filter(without);
  }

  function checkPrograms(project, add, nameOf) {
    project.components.forEach(function (component) {
      if (component.type !== CADE.engine.plc.TYPE) return;
      CADE.engine.plcLang.compile(CADE.engine.plc.programOf(component)).errors.forEach(function (error) {
        add('fallo', 'Error en el programa', component.label + ' · Línea ' + error.line + ' · ' + error.text, component.id);
      });
    });
  }

  function checkValves(project, add, nameOf) {
    const coils = project.components.filter(function (item) { return item.type === 'electrovalvula'; })
      .map(function (item) { return upper(CADE.engine.devices.deviceOf(item)); });
    project.components.forEach(function (component) {
      if (COILED.indexOf(component.type) === -1) return;
      const names = [component.device];
      if (component.type === 'valvula-52-biestable') names.push(component.props && component.props.coil12);
      if (names.every(function (name) { return coils.indexOf(upper(name)) !== -1; })) return;
      add('fallo', 'Válvula sin bobina', nameOf(component) +
        ' · ninguna electroválvula lleva su nombre', component.id);
    });
  }

  function checkTubes(project, add) {
    const kind = function (end) {
      const component = end && project.components.find(function (item) { return item.id === end.component; });
      return component ? CADE.engine.air.isAir(component.type) : null;
    };
    project.wires.forEach(function (wire, index) {
      const a = kind(wire.from);
      const b = kind(wire.to);
      if (a === null || b === null || a === b) return;
      add('fallo', 'Cable unido a un tubo', 'Cable ' + (index + 1) + ' · une un borne eléctrico con una boca de aire', wire.id);
    });
  }

  function checkState(project, add) {
    const snapshot = CADE.engine.create(project).snapshot();
    if (snapshot.air && snapshot.air.leak) {
      add('aviso', 'Se escapa aire', 'Hay una boca con presión sin tapar', null);
    }
  }

  function onlyAir(project) {
    return project.components.every(function (item) { return CADE.engine.air.isAir(item.type); });
  }

  function check(project, add, nameOf) {
    checkPrograms(project, add, nameOf);
    checkValves(project, add, nameOf);
    checkTubes(project, add);
    checkState(project, add);
    const air = project.components.filter(function (item) { return CADE.engine.air.isAir(item.type); });
    if (air.length && !air.some(function (item) { return item.type === 'compresor'; })) {
      add('fallo', 'Sin fuente de aire', 'Falta un compresor que dé presión', null);
    }
  }

  CADE.ReviewExtra = { isExtra: isExtra, missing: missing, onlyAir: onlyAir, check: check };
})(window);
