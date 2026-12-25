/* ==========================================================================
   MandoLab · aviso del borrador (fase 18)
   Ofrece recuperar la copia que dejó el autoguardado al arrancar y mantiene
   la pista de la ficha del proyecto. Guardar y validar viven en js/io/draft.js
   y en js/io/index.js; aquí solo hay diálogo y texto.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const utils = CADE.util;
  const bus = utils.bus;

  const DEFAULT_NAME = 'Sin título';

  let ready = false;
  /* Una sola decisión por arranque: recuperar o descartar. Cerrar el aviso
     sin decidir conserva el borrador. */
  let decided = false;
  /* La guía de inicio se aparta mientras se pregunta por el borrador: si el
     usuario decide empezar de cero, vuelve a su sitio. */
  let welcomeHidden = false;

  function byId(id) {
    return document.getElementById(id);
  }

  function toast(message, type, duration) {
    if (CADE.Layout) CADE.Layout.toast(message, type, duration);
  }

  function openDialog(id) {
    return CADE.Archive ? CADE.Archive.openDialog(id) : null;
  }

  function closeDialog(dialog) {
    if (CADE.Archive) CADE.Archive.closeDialog(dialog);
  }

  /* Fecha y hora en lenguaje llano. */
  function whenLabel(at) {
    const date = new Date(Number(at) || Date.now());
    const now = new Date();
    const time = ('0' + date.getHours()).slice(-2) + ':' +
      ('0' + date.getMinutes()).slice(-2);
    const sameDay = date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() && date.getDate() === now.getDate();

    if (sameDay) return 'hoy a las ' + time;
    return 'el ' + date.getDate() + '/' + (date.getMonth() + 1) + ' a las ' + time;
  }

  function countLabel(source) {
    const project = CADE.Pages.whole(source);
    const components = project.components.length;
    const wires = project.wires.length;
    const notes = project.notes.length;
    const parts = [
      components === 1 ? '1 componente' : components + ' componentes',
      wires === 1 ? '1 cable' : wires + ' cables'
    ];

    if (notes) parts.push(notes === 1 ? '1 nota' : notes + ' notas');
    return parts.slice(0, -1).join(', ') + ' y ' + parts[parts.length - 1] + '.';
  }

  /* Pista de la ficha del proyecto: cuándo se escribió el borrador. */
  function updateHint(info) {
    const hint = byId('draft-hint');
    if (!hint) return;

    const at = info && info.draftAt;
    hint.hidden = !at;
    if (at) hint.textContent = 'Borrador automático · ' + whenLabel(at);
  }

  function hideWelcome() {
    const welcome = byId('welcome');
    if (!welcome || welcome.hidden || welcome.classList.contains('is-hidden')) return;

    welcomeHidden = true;
    welcome.classList.add('is-hidden');
  }

  function restoreWelcome() {
    if (!welcomeHidden) return;
    welcomeHidden = false;

    const welcome = byId('welcome');
    if (welcome) welcome.classList.remove('is-hidden');
  }

  /* Diálogo de arranque. Un borrador vacío se descarta sin molestar. */
  function offer() {
    const entry = CADE.io.draftInfo ? CADE.io.draftInfo() : null;
    if (!entry) return;

    const project = entry.project;
    const all = CADE.Pages.whole(project);
    if (!all.components.length && !all.wires.length && !all.notes.length) {
      CADE.io.discardDraft();
      return;
    }

    const text = byId('draft-text');
    const detail = byId('draft-detail');
    const name = project.meta.name || DEFAULT_NAME;

    if (text) {
      text.textContent = 'Hay un borrador sin guardar de «' + name + '», de ' +
        whenLabel(entry.savedAt) + '.';
    }
    if (detail) {
      detail.textContent = countLabel(project) + ' Recupéralo para seguir donde lo ' +
        'dejaste, o empieza de cero. Este borrador solo vive en este navegador.';
    }

    decided = false;
    hideWelcome();
    openDialog('dlg-draft');
  }

  function recover() {
    const entry = CADE.io.recoverDraft();
    if (!entry) {
      restoreWelcome();
      toast('El borrador ya no está disponible.', 'error');
      return;
    }

    /* El esquema recuperado ocupa el lienzo: la guía de inicio ya no hace
       falta y lo taparía. Se devuelve el control a la guía para que se retire
       como cuando la cierra el usuario. */
    const welcome = byId('welcome');
    if (welcome && welcomeHidden) {
      welcomeHidden = false;
      welcome.classList.remove('is-hidden');
    }
    if (CADE.Layout && CADE.Layout.dismissWelcome) CADE.Layout.dismissWelcome();
    toast('Borrador recuperado: ' + entry.project.meta.name, 'success');
  }

  function init() {
    if (ready) return;
    ready = true;

    const form = byId('form-draft');
    if (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        decided = true;
        closeDialog(byId('dlg-draft'));
        recover();
      });
    }

    const discardBtn = byId('draft-discard');
    if (discardBtn) {
      discardBtn.addEventListener('click', function () {
        decided = true;
        CADE.io.discardDraft();
        closeDialog(byId('dlg-draft'));
        restoreWelcome();
        toast('Borrador descartado. Empiezas de cero.', 'info');
      });
    }

    const dialog = byId('dlg-draft');
    if (dialog) {
      dialog.addEventListener('close', function () {
        /* Cerrar sin decidir no borra nada: se conserva el borrador y se
           pausa el autoguardado para que una edición nueva no lo pise. */
        if (!decided) {
          CADE.io.keepDraft();
          restoreWelcome();
          toast('Borrador conservado. Recarga la página si quieres recuperarlo.', 'info');
        }
        decided = false;
      });
    }

    bus.on('project:state', updateHint);
    bus.on('project:draft-error', function () {
      toast('No se pudo guardar el borrador en este navegador. Guarda el proyecto ' +
        'en un archivo para no perderlo.', 'error', 10000);
    });

    updateHint(CADE.io.state());

    /* Se deja pintar la pantalla antes de ofrecer el borrador. */
    global.setTimeout(offer, 320);
  }

  CADE.DraftUI = {
    init: init,
    offer: offer
  };
})(window);
