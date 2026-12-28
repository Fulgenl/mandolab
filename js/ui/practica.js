/* ==========================================================================
   MandoLab · interfaz de los retos de práctica
   Pinta la lista de retos, abre una copia del ejemplo incompleto y deja un
   panel sobre el lienzo para comprobar el ejercicio sin salir del esquema.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  let ready = false;
  let active = null;
  let loading = false;

  function byId(id) { return document.getElementById(id); }

  function toast(message, kind, duration) {
    if (CADE.Layout) CADE.Layout.toast(message, kind || 'info', duration);
  }

  function closeDialog() {
    const dialog = byId('dlg-practice');
    if (!dialog) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  function isDone(id) { return CADE.Practice.done().indexOf(id) !== -1; }

  /* Tarjeta de un reto. El botón dice «Repetir reto» si ya se consiguió. */
  function card(entry) {
    const done = isDone(entry.id);
    const article = document.createElement('article');
    article.className = 'example-card practice-card' + (done ? ' is-done' : '');

    const head = document.createElement('header');
    head.className = 'example-card-head';
    const title = document.createElement('h3');
    title.className = 'example-name';
    title.textContent = entry.name;
    const badge = document.createElement('span');
    badge.className = 'mini-badge';
    badge.textContent = done ? 'Conseguido' : 'Pendiente';
    head.appendChild(title);
    head.appendChild(badge);

    const goal = document.createElement('p');
    goal.className = 'example-text';
    goal.textContent = entry.goal;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn--sm ' + (done ? 'btn--ghost' : 'btn--primary');
    button.dataset.practiceOpen = entry.id;
    button.textContent = done ? 'Repetir reto' : 'Abrir reto';

    article.appendChild(head);
    article.appendChild(goal);
    article.appendChild(button);
    return article;
  }

  function render() {
    const box = byId('practice-list');
    if (!box || !CADE.Practice) return;

    const entries = CADE.Practice.list();
    const done = CADE.Practice.done();
    box.textContent = '';
    entries.forEach(function (entry) { box.appendChild(card(entry)); });

    const summary = byId('practice-summary');
    if (summary) summary.textContent = done.length + ' de ' + entries.length + ' retos conseguidos';
    const reset = byId('practice-reset');
    if (reset) reset.hidden = done.length === 0;
  }

  function renderHud() {
    const hud = byId('practice-hud');
    const entry = active && CADE.Practice ? CADE.Practice.find(active) : null;
    if (!hud) return;
    hud.hidden = !entry;
    if (!entry) return;

    byId('practice-hud-title').textContent = entry.name;
    byId('practice-goal').textContent = entry.goal;
    byId('practice-hint').textContent = entry.hint;
    byId('practice-hint').hidden = true;
    byId('practice-feedback').textContent = '';
    byId('practice-feedback').className = 'practice-feedback';
    byId('practice-show-hint').textContent = 'Ver pista';
    byId('practice-show-hint').setAttribute('aria-expanded', 'false');
    byId('practice-check').disabled = false;
  }

  function stopPractice(quiet) {
    active = null;
    renderHud();
    if (!quiet) toast('Práctica cerrada. El esquema sigue en el lienzo.', 'info', 3200);
  }

  function openChallenge(id) {
    const entry = CADE.Practice && CADE.Practice.find(id);
    if (!entry) return;

    function apply() {
      active = null;
      loading = true;
      try {
        const project = CADE.Practice.build(id);
        if (!project) return;
        CADE.io.loadExample(project);
        active = id;
      } finally {
        loading = false;
      }
      closeDialog();
      if (CADE.Layout && CADE.Layout.dismissWelcome) CADE.Layout.dismissWelcome();
      if (CADE.Canvas && CADE.Canvas.fit) CADE.Canvas.fit();
      renderHud();
      toast('Reto abierto: ' + entry.name + '. Pulsa F5, completa el esquema y pulsa «Comprobar».', 'success', 5600);
    }

    if (CADE.io.state().dirty && CADE.Archive && CADE.Archive.confirm) {
      CADE.Archive.confirm(
        'Abrir un reto',
        'Se descartarán los cambios sin guardar de este esquema. ¿Continuar?',
        apply
      );
      return;
    }
    apply();
  }

  function checkActive() {
    const entry = active && CADE.Practice ? CADE.Practice.find(active) : null;
    if (!entry) return;
    if (!CADE.Editor || typeof CADE.Editor.whole !== 'function') return;

    const feedback = byId('practice-feedback');
    const result = CADE.Practice.check(entry.id, CADE.Editor.whole());
    if (result.ok) {
      CADE.Practice.mark(entry.id);
      render();
      feedback.textContent = '¡Reto conseguido! ' + result.message;
      feedback.className = 'practice-feedback is-ok';
      byId('practice-check').disabled = true;
      toast('¡Reto conseguido!', 'success', 3600);
      return;
    }

    feedback.textContent = result.why;
    feedback.className = 'practice-feedback is-fail';
    toast('Todavía no: revisa el esquema y vuelve a probar.', 'info', 3600);
  }

  function toggleHint() {
    const hint = byId('practice-hint');
    const button = byId('practice-show-hint');
    if (!hint || !button) return;
    hint.hidden = !hint.hidden;
    button.textContent = hint.hidden ? 'Ver pista' : 'Ocultar pista';
    button.setAttribute('aria-expanded', hint.hidden ? 'false' : 'true');
  }

  function resetProgress() {
    function apply() {
      CADE.Practice.clearDone();
      render();
      toast('Progreso de práctica borrado.', 'info', 2800);
    }
    if (CADE.Archive && CADE.Archive.confirm) {
      CADE.Archive.confirm(
        'Borrar el progreso de práctica',
        'Se marcarán los tres retos como pendientes. Tus esquemas no se tocan. ¿Continuar?',
        apply
      );
      return;
    }
    apply();
  }

  function onClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;

    const open = target.closest('[data-practice-open]');
    if (open) {
      event.preventDefault();
      openChallenge(open.dataset.practiceOpen);
    }
  }

  function onProjectState() {
    if (!loading && active) stopPractice(true);
  }

  function init() {
    if (ready) return;

    const dialog = byId('dlg-practice');
    const hud = byId('practice-hud');

    if (dialog) {
      dialog.addEventListener('click', onClick);
      dialog.addEventListener('toggle', function () {
        if (dialog.open) render();
      });
    }

    if (hud) hud.addEventListener('click', function (event) {
      const target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      if (target.closest('#practice-check')) checkActive();
      else if (target.closest('#practice-show-hint')) toggleHint();
      else if (target.closest('#practice-exit')) stopPractice(false);
    });

    const reset = byId('practice-reset');
    if (reset) reset.addEventListener('click', resetProgress);

    if (CADE.util && CADE.util.bus) CADE.util.bus.on('project:state', onProjectState);

    render();
    ready = true;
  }

  CADE.PracticeUI = {
    init: init,
    open: function () {
      render();
      if (CADE.Layout) CADE.Layout.openDialog('dlg-practice');
    },
    openChallenge: openChallenge,
    render: render
  };
})(window);
