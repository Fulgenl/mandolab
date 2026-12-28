/* ==========================================================================
   MandoLab · revisión del esquema (fase 69)
   Busca descuidos antes de simular: bornes sueltos, bobinas sin contactos,
   contactos sin bobina, referencias repetidas y cortocircuitos en reposo.
   Solo lee el proyecto; no bloquea nada. El panel está en revision-panel.js.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  function kindOf(type) {
    return CADE.engine.devices.kindOf(type);
  }

  function deviceOf(component) {
    return CADE.engine.devices.deviceOf(component);
  }

  function nameOf(component) {
    const item = CADE.Catalog.find(component.type);
    return (component.label ? component.label + ' · ' : '') + (item ? item.name : component.type);
  }

  /* Bornes que forman un mismo polo: 1-2, 13-14, 95-96… Los de una carga (A1-A2,
     U1-V1-W1) hacen falta todos, así que van en un solo grupo. */
  function polesOf(component) {
    const terminals = CADE.engine.devices.terminals(component.type);
    if (terminals.some(function (id) { return !/^\d+$/.test(id); }) || isLoad(component.type)) {
      return [terminals];
    }

    const poles = Object.create(null);
    terminals.forEach(function (id) {
      const key = Math.ceil(Number(id) / 2);
      (poles[key] = poles[key] || []).push(id);
    });
    return Object.keys(poles).map(function (key) { return poles[key]; });
  }

  function isLoad(type) {
    return ['coil', 'lamp', 'load', 'motor', 'motor3'].indexOf(kindOf(type)) !== -1;
  }

  /* Un polo entero sin usar es normal; uno a medias, no. */
  function looseTerminals(component, wired) {
    const kind = kindOf(component.type);
    const all = CADE.engine.devices.terminals(component.type);
    const free = all.filter(function (id) { return !wired.has(component.id + ':' + id); });

    if (free.length === all.length) return { alone: true, free: free };
    if (CADE.ReviewExtra.isExtra(component.type)) {
      return { alone: false, free: CADE.ReviewExtra.missing(component, free) };
    }
    if (kind === 'source' || kind === 'joint') return { alone: false, free: [] };
    /* Un conmutado puede usar solo una de sus dos salidas. */
    if (component.type === 'contacto-conmutado') {
      return { alone: false, free: free.indexOf('11') !== -1 ? ['11'] : free.length === 2 ? free : [] };
    }

    return {
      alone: false,
      free: polesOf(component).reduce(function (list, pole) {
        const open = pole.filter(function (id) { return free.indexOf(id) !== -1; });
        return open.length && open.length < pole.length ? list.concat(open) : list;
      }, [])
    };
  }

  function checkWiring(project, add) {
    const wired = CADE.Editor.wiredTerminals(project);

    project.components.forEach(function (component) {
      const result = looseTerminals(component, wired);
      if (result.alone) {
        add('aviso', 'Pieza sin cablear', nameOf(component), component.id);
      } else if (result.free.length) {
        add('aviso', result.free.length === 1 ? 'Borne sin cable' : 'Bornes sin cable',
          nameOf(component) + ' · ' + result.free.join(', '), component.id);
      }
    });

    project.wires.forEach(function (wire, index) {
      if (wire.from && wire.to) return;
      add('aviso', 'Cable con un extremo suelto', 'Cable ' + (index + 1), wire.id);
    });
  }

  function checkDevices(project, add) {
    const refs = CADE.CrossRefs.index(project);
    const driven = new Set();
    Object.keys(refs).forEach(function (id) {
      refs[id].forEach(function (contact) { driven.add(contact.id); });
    });

    project.components.forEach(function (component) {
      const kind = kindOf(component.type);

      if (kind === 'coil' && !refs[component.id]) {
        add('aviso', component.type === 'temporizador'
          ? 'Temporizador sin contactos' : 'Bobina sin contactos',
        nameOf(component) + ' no mueve nada', component.id);
      }

      if (component.type === 'enlace' && !refs[component.id]) {
        add('aviso', 'Enlace sin pareja', 'No hay otro enlace que se llame ' + component.label, component.id);
      }

      if (kind === 'contact' && !driven.has(component.id)) {
        const timed = component.type.indexOf('contacto-temp-') === 0;
        const trip = component.type.indexOf('contacto-termico') === 0;
        const owner = timed ? 'temporizador' : trip ? 'protección' : 'bobina';
        const device = deviceOf(component);
        add('fallo', 'Contacto sin ' + owner,
          nameOf(component) + (device ? ' · no hay ' + owner + ' ' + device
            : ' · no tiene dispositivo'), component.id);
      }
    });
  }

  /* Dos aparatos distintos con el mismo nombre. Los contactos lo comparten a
     propósito, igual que un pulsador dibujado en dos piezas. */
  function checkNames(project, add) {
    const seen = Object.create(null);

    project.components.forEach(function (component) {
      if (kindOf(component.type) === 'contact' || component.type === 'enlace') return;
      const key = String(component.label || '').trim().toUpperCase();
      if (!key) return;
      (seen[key] = seen[key] || []).push(component);
    });

    Object.keys(seen).forEach(function (key) {
      const list = seen[key];
      const heads = new Set(list.map(function (component) {
        return (component.props && component.props.head) || component.id;
      }));
      if (heads.size < 2) return;

      const coils = list.filter(function (component) { return kindOf(component.type) === 'coil'; });
      add(coils.length > 1 ? 'fallo' : 'aviso', 'Referencia repetida',
        list.length + ' piezas se llaman ' + list[0].label, list[1].id);
    });
  }

  function checkPower(project, add) {
    if (CADE.ReviewExtra.onlyAir(project)) return;
    const hasSource = project.components.some(function (component) {
      return kindOf(component.type) === 'source';
    });
    if (!hasSource) {
      add('fallo', 'Sin alimentación', 'No hay ninguna fuente en el esquema', null);
      return;
    }

    const seen = [];
    CADE.engine.create(project).snapshot().faults.forEach(function (fault) {
      const text = CADE.Simulation.faultText(fault);
      if (!text || seen.indexOf(text) !== -1) return;
      seen.push(text);
      add('fallo', text, 'Aparece en reposo, sin accionar nada', null);
    });
  }

  /* Lista de { level: 'fallo' | 'aviso', title, detail, id }, fallos delante. */
  function check(source) {
    const project = CADE.Pages.whole(source);
    const issues = [];
    if (!project.components.length) return issues;

    function add(level, title, detail, id) {
      issues.push({ level: level, title: title, detail: detail, id: id });
    }

    checkPower(project, add);
    checkDevices(project, add);
    checkNames(project, add);
    CADE.ReviewExtra.check(project, add, nameOf);
    checkWiring(project, add);

    return issues.filter(function (item) { return item.level === 'fallo'; })
      .concat(issues.filter(function (item) { return item.level === 'aviso'; }));
  }

  function plural(count, one, many) {
    return count + ' ' + (count === 1 ? one : many);
  }

  function summary(issues) {
    const fails = issues.filter(function (item) { return item.level === 'fallo'; }).length;
    const notes = issues.length - fails;
    return [
      fails ? plural(fails, 'fallo', 'fallos') : '',
      notes ? plural(notes, 'aviso', 'avisos') : ''
    ].filter(Boolean).join(' y ');
  }

  CADE.Review = { check: check, summary: summary };
})(window);
