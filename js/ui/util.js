/* ==========================================================================
   MandoLab · utilidades compartidas
   Sin dependencias. Todo se cuelga del espacio global CADE.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  function qs(selector, root) {
    return (root || document).querySelector(selector);
  }

  function qsa(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function mod(value, divisor) {
    return ((value % divisor) + divisor) % divisor;
  }

  function normalize(text) {
    return String(text == null ? '' : text)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function escapeHtml(value) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return map[ch];
    });
  }

  function isTypingTarget(target) {
    if (!target || !target.tagName) return false;
    const tag = target.tagName.toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' ||
      target.isContentEditable === true;
  }

  function isInteractive(target) {
    if (!target || typeof target.closest !== 'function') return false;
    return Boolean(target.closest(
      'button, a[href], input, select, textarea, [contenteditable="true"], [role="button"], dialog'
    ));
  }

  // Almacenamiento tolerante a fallos: file:// o el modo privado pueden bloquearlo.
  const storage = {
    get: function (key, fallback) {
      try {
        const value = global.localStorage.getItem(key);
        return value === null ? fallback : value;
      } catch (error) {
        return fallback;
      }
    },
    set: function (key, value) {
      try {
        global.localStorage.setItem(key, value);
        return true;
      } catch (error) {
        return false;
      }
    },
    remove: function (key) {
      try {
        global.localStorage.removeItem(key);
      } catch (error) {
        // Sin almacenamiento disponible: no es un error crítico.
      }
    }
  };

  // Bus de eventos interno. Evita acoplar la UI al motor.
  const bus = {
    listeners: Object.create(null),
    on: function (event, handler) {
      if (!this.listeners[event]) this.listeners[event] = [];
      this.listeners[event].push(handler);
      return function () {
        bus.off(event, handler);
      };
    },
    off: function (event, handler) {
      const list = this.listeners[event];
      if (!list) return;
      this.listeners[event] = list.filter(function (item) {
        return item !== handler;
      });
    },
    emit: function (event, detail) {
      const list = this.listeners[event];
      if (!list) return;
      list.slice().forEach(function (handler) {
        try {
          handler(detail);
        } catch (error) {
          console.error('[MandoLab] Error en el evento "' + event + '":', error);
        }
      });
    }
  };

  let sequence = 0;

  function uid(prefix) {
    sequence += 1;
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + sequence.toString(36);
  }

  CADE.util = {
    qs: qs,
    qsa: qsa,
    clamp: clamp,
    mod: mod,
    normalize: normalize,
    escapeHtml: escapeHtml,
    isTypingTarget: isTypingTarget,
    isInteractive: isInteractive,
    storage: storage,
    bus: bus,
    uid: uid
  };

  CADE.bus = bus;
})(window);
