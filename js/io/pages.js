/* ==========================================================================
   MandoLab · páginas del proyecto (fase 71)
   Un proyecto puede tener varias páginas (potencia, mando…). La activa está
   siempre en components, wires y notes, como en un proyecto de una sola; las
   demás esperan en `pages` y el hueco de la activa solo guarda su nombre. Sin
   DOM. El motor, la lista y la revisión usan `whole`, que las junta todas.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  const MAX = 50;
  const CONTENT = ['components', 'wires', 'notes'];

  function count(project) {
    return project && project.pages ? project.pages.length : 1;
  }

  function current(project) {
    return project && project.pages ? project.page || 0 : 0;
  }

  /* Contenido de una página, esté activa o no. */
  function content(project, index) {
    return index === current(project) ? project : project.pages[index];
  }

  function nameOf(project, index) {
    const page = project.pages && project.pages[index];
    return (page && page.name) || 'Página ' + (index + 1);
  }

  function gather(project, key) {
    let list = [];
    for (let index = 0; index < count(project); index += 1) {
      list = list.concat(content(project, index)[key] || []);
    }
    return list;
  }

  /* Todas las páginas como un solo esquema. Con una sola es el propio proyecto. */
  function whole(project) {
    if (count(project) < 2) return project;
    const all = {
      format: project.format, version: project.version, meta: project.meta, view: project.view
    };
    CONTENT.forEach(function (key) { all[key] = gather(project, key); });
    return all;
  }

  function pick(source) {
    return {
      view: source.view,
      components: source.components || [],
      wires: source.wires || [],
      notes: source.notes || []
    };
  }

  /* Copia ligera del proyecto vista desde otra página: no toca el original. */
  function at(project, index) {
    if (count(project) < 2) return project;
    const pages = project.pages.map(function (page, position) {
      return Object.assign({ id: page.id, name: page.name }, pick(content(project, position)));
    });
    return Object.assign({}, project, pick(pages[index]), { pages: pages, page: index });
  }

  /* Guarda la página activa en su hueco y saca la pedida. */
  function activate(project, index) {
    if (index < 0 || index >= count(project) || index === current(project)) return false;
    const next = project.pages[index];
    Object.assign(project.pages[current(project)], pick(project));
    Object.assign(project, pick(next));
    project.pages[index] = { id: next.id, name: next.name };
    project.page = index;
    return true;
  }

  function freeName(project) {
    let number = project.pages.length + 1;
    const taken = function (page) { return page.name === 'Página ' + number; };
    while (project.pages.some(taken)) number += 1;
    return 'Página ' + number;
  }

  /* Añade una página vacía al final y devuelve su posición; -1 si no caben más. */
  function add(project, id, name) {
    if (count(project) >= MAX) return -1;
    if (!project.pages) {
      project.pages = [{ id: id + '-1', name: 'Página 1' }];
      project.page = 0;
    }
    project.pages.push({
      id: id, name: name || freeName(project),
      view: { x: 80, y: 80, zoom: 1 }, components: [], wires: [], notes: []
    });
    return project.pages.length - 1;
  }

  /* Quita la página activa. Con una sola, el proyecto vuelve a ser sencillo. */
  function removeCurrent(project) {
    if (count(project) < 2) return false;
    const index = current(project);
    activate(project, index ? index - 1 : 1);
    project.pages.splice(index, 1);
    project.page = index ? index - 1 : 0;
    if (project.pages.length < 2) {
      delete project.pages;
      delete project.page;
    }
    return true;
  }

  function rename(project, index, name) {
    const clean = String(name == null ? '' : name).trim().slice(0, 40);
    if (!clean || !project.pages || !project.pages[index]) return false;
    project.pages[index].name = clean;
    return true;
  }

  /* Página donde está una pieza, un cable o una nota; -1 si no existe. */
  function pageOf(project, id) {
    const same = function (item) { return item.id === id; };
    for (let index = 0; index < count(project); index += 1) {
      const page = content(project, index);
      if (CONTENT.some(function (key) { return (page[key] || []).some(same); })) return index;
    }
    return -1;
  }

  /* Los cables se numeran seguidos en todo el proyecto: cuántos hay antes. */
  function wireOffset(project) {
    let total = 0;
    for (let index = 0; index < current(project); index += 1) {
      total += (content(project, index).wires || []).length;
    }
    return total;
  }

  CADE.Pages = {
    max: MAX,
    count: count,
    current: current,
    nameOf: nameOf,
    whole: whole,
    at: at,
    activate: activate,
    add: add,
    removeCurrent: removeCurrent,
    rename: rename,
    pageOf: pageOf,
    wireOffset: wireOffset
  };
})(window);
