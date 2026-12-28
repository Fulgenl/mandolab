/* MandoLab · idiomas de la interfaz.
   El español del código es la clave: los diccionarios (js/i18n/<idioma>-N.js) dan
   su traducción y aquí se sustituye el texto ya pintado, sin recargar. */
(function () {
  'use strict';
  var CADE = window.CADE = window.CADE || {};
  var LANGS = { es: 'Español', en: 'English', fr: 'Français', de: 'Deutsch',
                it: 'Italiano', pt: 'Português',
                ru: 'Русский' };
  var STORE = 'mandolab.idioma';
  var ATTRS = ['title', 'aria-label', 'placeholder', 'alt', 'data-tip', 'label'];
  /* Lo que escribe el usuario nunca se traduce. */
  var SKIP = 'script,style,[translate="no"]';
  /* Aquí el texto es del usuario: solo se traducen los atributos. */
  var SKIP_TEXT = SKIP + ',textarea,.note-text';
  var CONTACTS = { en: { NA: 'NO', NC: 'NC' }, fr: { NA: 'NO', NC: 'NF' },
                   de: { NA: 'NO', NC: 'NC' }, it: { NA: 'NA', NC: 'NC' },
                   pt: { NA: 'NA', NC: 'NF' },
                   ru: { NA: 'NO', NC: 'NC' } };
  var dicts = {};
  var patterns = {};
  var texts = new WeakMap();
  var attrs = new WeakMap();
  var lang = 'es';
  var observer = null;

  function add(code, entries) {
    var dict = dicts[code] || (dicts[code] = Object.create(null));
    Object.keys(entries).forEach(function (key) { dict[key] = entries[key]; });
    delete patterns[code];
  }

  function escape(text) { return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  /* Claves con huecos «{}»: las que más texto fijo tienen se prueban antes. */
  function patternsOf(code) {
    if (patterns[code]) return patterns[code];
    patterns[code] = Object.keys(dicts[code] || {}).filter(function (key) {
      return key.indexOf('{}') >= 0 && key.replace(/\{\}|[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '').length >= 3;
    }).map(function (key) {
      var parts = key.split('{}');
      return { re: new RegExp('^' + parts.map(escape).join('(.*?)') + '$'),
               out: dicts[code][key], weight: parts.join('').length };
    }).sort(function (a, b) { return b.weight - a.weight; });
    return patterns[code];
  }

  function lookup(text, code, depth) {
    var dict = dicts[code];
    if (dict[text] !== undefined) return dict[text];
    if (depth > 3) return text;
    var list = patternsOf(code);
    for (var i = 0; i < list.length; i++) {
      var found = list[i].re.exec(text);
      if (!found) continue;
      var index = 1;
      return list[i].out.replace(/\{\}/g, function () {
        return part(found[index++] || '', code, depth + 1);
      });
    }
    var cut = text.indexOf(' · ') >= 0 ? / · / : /([.!?:]) (?=\S)/;
    var pieces = text.split(cut);
    if (pieces.length < 2) return text;
    if (text.indexOf(' · ') >= 0) {
      return pieces.map(function (p) { return part(p, code, depth + 1); }).join(' · ');
    }
    var sentences = [];
    for (var k = 0; k < pieces.length; k += 2) {
      sentences.push(part(pieces[k] + (pieces[k + 1] || ''), code, depth + 1));
    }
    return sentences.join(' ');
  }

  /* Conserva los espacios de los extremos, que las claves no llevan. */
  function part(text, code, depth) {
    var clean = text.replace(/\s+/g, ' ').trim();
    if (!clean) return text;
    var out = lookup(clean, code, depth);
    if (out === clean) return text;
    return /^\s*/.exec(text)[0] + out + /\s*$/.exec(text)[0];
  }

  function translate(text, code) {
    code = code || lang;
    if (code === 'es' || !dicts[code]) return text;
    var out = part(String(text), code, 0);
    /* Contactos de las referencias cruzadas: «NA 13-14», «NC 21-22». */
    out = out.replace(/\b(NA|NC)(?= \d)/g, function (kind) { return CONTACTS[code] ? CONTACTS[code][kind] : kind; });
    /* En inglés los decimales de las medidas van con punto. */
    if (code === 'en') out = out.replace(/(\d),(\d+)(?=\s?(?:(?:k?V|[mk]?A|k?W|Ω)(?![A-Za-z])|%|mm²))/g, '$1.$2').replace(/^(\s*\d+),(\d+\s*)$/, '$1.$2');
    return out;
  }

  /* rec recuerda el original y lo último que puso este módulo. */
  function refresh(rec, current) {
    if (!rec || current !== rec.out) rec = { src: current, out: current };
    rec.out = translate(rec.src);
    return rec;
  }

  function doText(node) {
    var parent = node.parentElement;
    if (!parent || parent.closest(SKIP_TEXT) || !/\S/.test(node.data)) return;
    var rec = refresh(texts.get(node), node.data);
    texts.set(node, rec);
    if (node.data === rec.out) return;
    if (parent.tagName === 'OPTION' && !parent.hasAttribute('value')) {
      parent.setAttribute('value', parent.value);
    }
    node.data = rec.out;
  }

  function doAttr(element, name) {
    if (!element.hasAttribute(name) || element.closest(SKIP)) return;
    var map = attrs.get(element) || {};
    attrs.set(element, map);
    var current = element.getAttribute(name);
    map[name] = refresh(map[name], current);
    if (current !== map[name].out) element.setAttribute(name, map[name].out);
  }

  function walk(root) {
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1) return;
    ATTRS.forEach(function (name) { doAttr(root, name); });
    for (var child = root.firstChild; child; child = child.nextSibling) walk(child);
  }

  function onMutations(list) {
    list.forEach(function (m) {
      if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') doAttr(m.target, m.attributeName);
      else Array.prototype.forEach.call(m.addedNodes, walk);
    });
  }

  function watch() {
    if (observer) return;
    observer = new MutationObserver(onMutations);
    observer.observe(document.body, { subtree: true, childList: true, characterData: true,
                                      attributes: true, attributeFilter: ATTRS });
  }

  function set(code) {
    lang = LANGS[code] ? code : 'es';
    document.documentElement.lang = lang;
    walk(document.body);
    watch();
  }

  function preferred() {
    var saved = null;
    try { saved = window.localStorage.getItem(STORE); } catch (e) { saved = null; }
    var asked = /[?&]lang=([a-z]{2})/.exec(window.location.search);
    if (asked && LANGS[asked[1]]) return asked[1];
    var code = saved || String(navigator.language || 'es').slice(0, 2).toLowerCase();
    return LANGS[code] ? code : 'es';
  }

  function start(select) {
    Object.keys(LANGS).forEach(function (code) {
      var option = document.createElement('option');
      option.value = code;
      option.textContent = LANGS[code];
      select.appendChild(option);
    });
    select.value = preferred();
    select.addEventListener('change', function () {
      try { window.localStorage.setItem(STORE, select.value); } catch (e) { /* sin almacén */ }
      set(select.value);
    });
    set(select.value);
  }

  (CADE.I18nQueue || []).forEach(function (item) { add(item[0], item[1]); });

  CADE.I18n = { add: add, translate: translate, set: set, languages: LANGS,
                current: function () { return lang; },
                size: function (code) { return Object.keys(dicts[code] || {}).length; } };

  var select = document.getElementById('ui-lang');
  if (select) start(select);
})();
