/* mockup-feedback 2
   A "Give feedback" button for any web page. The person looking at the page can highlight words, draw a box
   round any area, point at a picture, button or section, or comment on the whole page; then save a feedback
   file and send it back.

   It needs nothing but the page: no other file, no tags in the page, no setup. Load it with a script tag
   or paste it inline at the end of the page. It works on a page opened from a folder.

   It makes no network request of any kind. Comments are kept in this browser (localStorage) until the
   person saves, copies or emails them. It never changes the page: everything it draws is inside one
   shadow root, on one element placed after <body>.

   Optional, in the page's <head>:
     <meta name="mockup-feedback-id" content="...">       a lasting name for this page (else file name + title)
     <meta name="mockup-feedback-version" content="...">  which revision of the page this is
     <meta name="mockup-feedback-email" content="...">    where the Email button should send to

   ON A WORKING WEBSITE (see references/feedback-on-a-live-site.md). Put these on the script tag:
     data-feedback="invited"        the tool does nothing at all (no button, no listeners) until a person opens
                                    a link ending ?feedback=on (or #feedback=on). That browser then keeps the
                                    button on every page of the site until they press "Stop giving feedback".
                                    The word is taken out of the address bar straight away.
     data-feedback="on"             the same, but shown to everyone: for a test copy of a site.
     data-feedback-key="word"       the link must then end ?feedback=word. A courtesy gate, NOT security:
                                    this script and the word are public to anyone who reads the page's source.
     data-feedback-site="name"      keep this site's comments apart from another site at the same address.
     data-feedback-keep-query       the part of an address after "?" names the page here (it is left out
                                    of every recorded address otherwise).
     data-feedback-email="a@b.c"    where the Email button should send to.
   Comments are then kept for the whole site, each with the page it was made on; the panel lists the other
   pages' comments as links, and one feedback file covers every page. Pages that change without loading
   again (single-page apps) are noticed. On any page, and in every mode, the tool never reads what has been
   typed into a field, a text box or an editable area, nor anything inside an element marked
   data-feedback-private.
   It runs no code from text (no eval), sets no inline handlers and never writes page text as HTML. Its
   styles go into its shadow root as a constructed stylesheet, which a Content-Security-Policy does not
   block. A browser too old for that gets a <style> element, which needs style-src 'unsafe-inline' or the
   page's nonce on the script tag.

   The feedback file is plain text for a person, then the same thing as JSON for a program, between the
   lines "-----BEGIN MOCKUP FEEDBACK DATA-----" and "-----END MOCKUP FEEDBACK DATA-----". Each of those is
   a whole line by itself and can occur once only: nothing a person types can produce one. A comment's
   "kind" is words, thing, area or page ("area" was added after the first version-1 files: a reader that
   does not know it can still use the comment's "thing", which is the part of the page the box lies in).
   A file made on a website says "version": 2 and holds a "pages" list; each comment names its page's path.

   For tests and other tools: window.__mockupFeedback (see the end of this file).
   Review tooling only. It is not part of the design; do not port it to the real build. */
(function () {
  'use strict';
  if (window.__mockupFeedback) return;

  // ---------------------------------------------------------------- how it was put on the page
  // Read from the script tag, or from window.__mockupFeedbackSetup when there is no tag (the bookmark).
  var me = document.currentScript || null, setup = null;
  try { setup = window.__mockupFeedbackSetup || null; if (setup) delete window.__mockupFeedbackSetup; } catch (e) { setup = null; }
  function opt(name) {
    var v = setup && typeof setup === 'object' && typeof setup[name || 'mode'] === 'string' ? setup[name || 'mode'] : null;
    if (v == null && me && me.getAttribute) v = me.getAttribute('data-feedback' + (name ? '-' + name : ''));
    return v == null ? null : String(v).trim();
  }
  var MODE = (opt('') || '').toLowerCase();
  var INVITED = MODE === 'invited', BOOKMARK = MODE === 'bookmark', SITE = INVITED || BOOKMARK || MODE === 'on' || MODE === 'site';
  var SITE_NAME = SITE ? (opt('site') || '').slice(0, 80) : '', KEEP_QUERY = SITE && opt('keep-query') != null;
  var WORD = opt('key') || 'on', FLAG = 'mockup-feedback:on' + (SITE_NAME ? ':' + SITE_NAME : ''), GOTO = 'mockup-feedback:goto';
  // An address without the word that switches the tool on, so the word is not copied around with a link.
  function unasked(part) { return part.replace(/([?&#])feedback=[^&#]*&?/, '$1').replace(/[?&#]$/, '').replace(/([?#])&/, '$1'); }
  // Was this browser asked to give feedback: by the link just opened, or by one opened here before?
  function invited() {
    var m = /[?&#]feedback=([^&#]*)/.exec(location.search + location.hash), got = null, on = false;
    try { got = m ? decodeURIComponent(m[1]) : null; } catch (e) { got = null; }
    try {
      if (got === WORD) localStorage.setItem(FLAG, WORD);
      else if (got === 'off') localStorage.removeItem(FLAG);
      on = localStorage.getItem(FLAG) === WORD;
    } catch (e) { on = got === WORD; }   // a browser that keeps nothing: on for this one page
    if (got === WORD || got === 'off') {
      try { history.replaceState(history.state, '', location.pathname + unasked(location.search) + unasked(location.hash)); } catch (e) { /* the address stays as it was */ }
    }
    return on;
  }
  // Not invited: stop here, having drawn nothing, kept nothing and listened to nothing.
  if (INVITED && !invited()) return;
  // Everything listened to on the page is noted, so "Stop giving feedback" can take all of it away again.
  var heard = [], timer = null, watcher = null;
  function listen(target, type, fn, how) { target.addEventListener(type, fn, how); heard.push([target, type, fn, how]); }

  var VERSION = 1;
  var BEGIN = '-----BEGIN MOCKUP FEEDBACK DATA-----', END = '-----END MOCKUP FEEDBACK DATA-----';
  var MOST_WORDS = 1200;    // more characters than this in one highlight is a section, not a phrase
  var MOST_TYPED = 4000;    // longest comment
  var MAIL_FITS = 1500;     // more than this in a mailto: link may be cut short by the mail program

  // ---------------------------------------------------------------- small helpers

  function h(tag, props) {
    var n = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (k) {
      if (k === 'class') n.className = props[k];
      else if (k === 'text') n.textContent = props[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), props[k]);
      else n.setAttribute(k, props[k]);
    });
    for (var i = 2; i < arguments.length; i++) add(n, arguments[i]);
    return n;
  }
  function add(parent, child) {
    if (child == null || child === false) return;
    if (Array.isArray(child)) child.forEach(function (c) { add(parent, c); });
    else parent.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  function tidy(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  // Shortened at a space where there is one, so a description never ends in half a word.
  function clip(s, n) {
    s = tidy(s);
    if (s.length <= n) return s;
    var cut = s.slice(0, n), sp = cut.lastIndexOf(' ');
    return (sp > n * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:.\-]+$/, '') + '…';
  }
  function capital(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function meta(name) {
    var m = document.querySelector('meta[name="' + name + '"]');
    return m ? tidy(m.getAttribute('content')) : '';
  }
  function narrow() { return window.innerWidth <= 600; }
  // Smooth scrolling is motion: someone who asked their device for less of it gets an instant jump.
  function smoothOrNot() { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'; }
  // Rendered at all: has a box, is not hidden, and is not inside something closed.
  function shown(el) {
    if (!el || !el.getClientRects().length) return false;
    if (el.checkVisibility && !el.checkVisibility()) return false;
    return getComputedStyle(el).visibility !== 'hidden';
  }

  // ---------------------------------------------------------------- what page this is, and what is kept

  var FILE = 'index.html';
  function fileNow() { try { FILE = decodeURIComponent(location.pathname.split('/').pop() || 'index.html'); } catch (e) { /* an odd address: keep the last one */ } }
  fileNow();
  function pageTitle() { return tidy(document.title) || FILE; }
  var PAGE_ID = '', KEY = '', NAME_KEY = 'mockup-feedback:name';

  // On a website: which page of the site this is. The path only. What follows "?" is left out unless the site
  // says it names the page, and what follows "#" counts only when it is a route ("#/orders"), not a place on a page.
  var WEB = /^https?:$/.test(location.protocol), ROOT = location.protocol + '//' + location.host, PAGE = null;
  function pathNow() {
    var p = location.pathname || '/', hash = location.hash;
    if (WEB) p = p.replace(/\/index\.html?$/i, '/');
    if (KEEP_QUERY) p += unasked(location.search);
    if (/^#[\/!]/.test(hash)) p += KEEP_QUERY ? unasked(hash) : hash.split('?')[0];
    return p.slice(0, 600);
  }
  function pageRecord() {
    return { path: pathNow(), title: pageTitle().slice(0, 200), id: meta('mockup-feedback-id').slice(0, 300), file: FILE.slice(0, 200), revision: meta('mockup-feedback-version').slice(0, 100) };
  }
  function cleanPage(p) {
    if (!p || typeof p !== 'object' || !/^\/(?!\/)[^\\\s]*$/.test(str(p.path, 600))) return null;   // a path on this site, never another site's address
    return { path: str(p.path, 600), title: str(p.title, 200), id: str(p.id, 300), file: str(p.file, 200), revision: str(p.revision, 100) };
  }
  function here(c) { return !SITE || (!!c.page && !!PAGE && c.page.path === PAGE.path); }
  function addressOf(p) { return WEB ? ROOT + p.path : ''; }

  var comments = [];        // {id, kind: 'words' | 'thing' | 'area' | 'page', quote, area, before, after, thing, comment, suggested, time, edited, width}
  var reviewer = '';
  var storeOK = true, warned = false;
  var ui = { open: false, view: 'list', mode: null, side: 'right', draft: null, sel: null, asking: null,
    hover: null, walk: -1, drag: null, flash: null, flashUntil: 0, wasOpen: false, result: '' };

  function readStore(key) {
    try { return localStorage.getItem(key); } catch (e) { storeOK = false; return null; }
  }
  function writeStore(key, value) {
    try { localStorage.setItem(key, value); return true; } catch (e) { storeOK = false; return false; }
  }
  function str(v, most) { return typeof v === 'string' ? v.slice(0, most || 400) : ''; }
  function cleanThing(t) {
    if (!t || typeof t !== 'object') return null;
    var p = t.place && typeof t.place === 'object' ? t.place : {};
    return { description: str(t.description), path: str(t.path, 600), tag: str(t.tag, 60), text: str(t.text), label: str(t.label),
      heading: str(t.heading), bp: t.bp ? str(String(t.bp), 120) : null,
      place: { x: +p.x || 0, y: +p.y || 0, w: +p.w || 0, h: +p.h || 0 } };
  }
  function cleanBox(p) {
    return p && typeof p === 'object' ? { x: +p.x || 0, y: +p.y || 0, w: +p.w || 0, h: +p.h || 0 } : null;
  }
  function cleanArea(a) {
    if (!a || typeof a !== 'object' || !cleanBox(a.on_page)) return null;
    return { description: str(a.description), in_thing: cleanBox(a.in_thing), by_things: cleanBox(a.by_things), on_page: cleanBox(a.on_page),
      inside: (Array.isArray(a.inside) ? a.inside : []).slice(0, 8).map(cleanThing).filter(Boolean), more: +a.more || 0, words: str(a.words) };
  }
  function cleanComment(c) {
    if (!c || typeof c !== 'object' || ['words', 'thing', 'area', 'page'].indexOf(c.kind) < 0) return null;
    if (c.kind === 'words' && !str(c.quote, MOST_WORDS)) return null;
    var thing = cleanThing(c.thing), area = c.kind === 'area' ? cleanArea(c.area) : null;
    if ((c.kind === 'thing' && !thing) || (c.kind === 'area' && !area)) return null;
    var out = { area: area, id: str(c.id, 60) || newId(), kind: c.kind, quote: c.kind === 'words' ? str(c.quote, MOST_WORDS) : '',
      before: c.kind === 'words' ? str(c.before, 64) : '', after: c.kind === 'words' ? str(c.after, 64) : '',
      thing: c.kind === 'page' ? null : thing, comment: str(c.comment, MOST_TYPED), suggested: str(c.suggested, MOST_TYPED),
      time: str(c.time, 40), edited: str(c.edited, 40), width: +c.width || 0 };
    // on a website: the page it was made on, and whether its place was still there when that page was last seen
    if (SITE) { out.page = cleanPage(c.page) || PAGE || pageRecord(); out.ok = c.ok !== false; }
    return out;
  }
  function restore() {
    PAGE = pageRecord();
    PAGE_ID = SITE ? PAGE.path : meta('mockup-feedback-id') || (FILE + ' | ' + pageTitle());
    KEY = SITE ? 'mockup-feedback::site' + (SITE_NAME ? ':' + SITE_NAME : '') : 'mockup-feedback:' + PAGE_ID;
    try {
      // a first write tells us now, not at the first comment, whether this browser will keep anything
      localStorage.setItem('mockup-feedback:probe', '1');
      localStorage.removeItem('mockup-feedback:probe');
    } catch (e) { storeOK = false; }
    try {
      var saved = JSON.parse(readStore(KEY) || '{}') || {};
      comments = (Array.isArray(saved.comments) ? saved.comments : []).map(cleanComment).filter(Boolean);
      ui.side = saved.side === 'left' ? 'left' : 'right';
    } catch (e) { comments = []; }
    reviewer = str(readStore(NAME_KEY) || '', 80);
  }
  // The page shown has become another page of the site without loading again.
  function pageChanged() {
    fileNow();
    PAGE = pageRecord(); PAGE_ID = PAGE.path;
    pageText = null; epoch++;
    ui.sel = null;
    seekStart();
    if (ui.open && ui.view === 'edit') sync(); else render();   // a comment being written is left alone
  }
  function checkPage() { if (SITE && PAGE && pathNow() !== PAGE.path) pageChanged(); }
  function soon() { setTimeout(checkPage, 0); setTimeout(checkPage, 300); }
  // Arriving from "On other pages": show the comment that was asked for, once its place has loaded.
  var seek = null;
  function seekStart() {
    var id = null;
    try { id = sessionStorage.getItem(GOTO); if (id) sessionStorage.removeItem(GOTO); } catch (e) { id = null; }
    if (id) seek = { id: id, until: Date.now() + 6000 };
  }
  function foundNow(c) { return c.kind === 'page' || (c.kind === 'words' ? !!locate(c) : c.kind === 'area' ? areaBox(c).sure : !!findThing(c.thing)); }
  function seekStep() {
    if (!seek) return;
    var late = Date.now() > seek.until, c = comments.filter(function (x) { return x.id === seek.id; })[0];
    if (!c || !here(c)) { if (late) seek = null; return; }
    if (!late && (document.readyState !== 'complete' || !foundNow(c))) return;   // content that arrives late: look again shortly
    seek = null;
    ui.open = true; ui.view = 'list'; ui.mode = null;
    showPlace(c);
  }
  function persist() {
    writeStore(KEY, JSON.stringify({ v: VERSION, side: ui.side, comments: comments.map(cleanComment) }));
  }
  function newId() { return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  // ---------------------------------------------------------------- finding words again
  // Taken from blueprint-viewer.js, where it is tested: a comment on words remembers the words and a little
  // of what stands before and after them, and finds them again from that after the page has changed.

  // Never read: code, anything a person has typed or chosen (a text box, a list of choices, an editable area),
  // and anything the site has marked private.
  var EDITABLE = '[contenteditable]:not([contenteditable="false"])', PRIVATE = '[data-feedback-private]';
  var UNREAD = 'script, style, noscript, template, textarea, select, ' + EDITABLE + ', ' + PRIVATE;
  function privateOf(el) {
    var p = el && el.closest ? el.closest(PRIVATE) : null;
    while (p && p.parentElement && p.parentElement.closest(PRIVATE)) p = p.parentElement.closest(PRIVATE);
    return p;
  }
  var INLINE = /^(A|ABBR|B|BDI|BDO|BIG|CITE|CODE|DATA|DFN|EM|FONT|I|KBD|MARK|Q|S|SAMP|SMALL|SPAN|STRONG|SUB|SUP|TIME|TT|U|VAR|WBR)$/;
  function blockOf(el) {
    while (el && el !== document.body && INLINE.test(el.tagName)) el = el.parentElement;
    return el;
  }
  // The page's words as one string with every run of white space made one space, and where each character came from.
  var pageText = null, epoch = 0;
  function readPage() {
    if (pageText) return pageText;
    var text = '', at = [], lastBlock = null, node;
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    while ((node = walker.nextNode())) {
      var parent = node.parentElement;
      if (!parent || parent.closest(UNREAD)) continue;
      var block = blockOf(parent);
      if (block !== lastBlock && text && text.charAt(text.length - 1) !== ' ') { text += ' '; at.push([node, 0]); }
      lastBlock = block;
      for (var i = 0; i < node.data.length; i++) {
        var ch = node.data.charAt(i);
        if (/\s/.test(ch)) { if (text && text.charAt(text.length - 1) !== ' ') { text += ' '; at.push([node, i]); } }
        else { text += ch; at.push([node, i]); }
      }
    }
    return (pageText = { text: text, at: at });
  }
  // Where a selection lies in that string.
  function spanOf(range) {
    var page = readPage(), from = -1, to = -1, last = null, inside = false, s = 0, e = 0;
    for (var i = 0; i < page.at.length; i++) {
      var node = page.at[i][0], off = page.at[i][1];
      if (node !== last) {
        last = node;
        inside = range.intersectsNode(node);
        s = node === range.startContainer ? range.startOffset : 0;
        e = node === range.endContainer ? range.endOffset : node.length;
      }
      if (!inside || off < s || off >= e) continue;
      if (from < 0) from = i;
      to = i + 1;
    }
    while (from >= 0 && from < to && page.text.charAt(from) === ' ') from++;
    while (to > from && page.text.charAt(to - 1) === ' ') to--;
    return from >= 0 && to > from ? { from: from, to: to } : null;
  }
  function alike(a, b, fromEnd) {
    var n = 0;
    while (n < a.length && n < b.length && (fromEnd ? a.charAt(a.length - 1 - n) === b.charAt(b.length - 1 - n) : a.charAt(n) === b.charAt(n))) n++;
    return n;
  }
  function tagged(id) {
    var all = document.querySelectorAll('[data-bp]');
    for (var i = 0; i < all.length; i++) if (all[i].getAttribute('data-bp') === id) return all[i];
    return null;
  }
  // Find a comment's words on the page as it is now. Where they occur more than once, the place whose surroundings fit best.
  function locate(w) {
    var page = readPage();
    if (w._page === page) return w._range;
    var scope = w.thing && w.thing.bp ? tagged(w.thing.bp) : null, best = -1, bestScore = -1, bestFit = 0, places = 0, pos = -1;
    while ((pos = page.text.indexOf(w.quote, pos + 1)) >= 0) {
      var fit = alike(page.text.slice(Math.max(0, pos - w.before.length), pos), w.before, true) +
        alike(page.text.slice(pos + w.quote.length, pos + w.quote.length + w.after.length), w.after, false);
      var score = fit + (scope && scope.contains(page.at[pos][0]) ? 1000 : 0);
      places++;
      if (score > bestScore) { bestScore = score; best = pos; bestFit = fit; }
    }
    // A place counts only if what stands round the words is still much as it was when the comment was made, or if
    // the words are long enough to be known by themselves and stand in one place only. A short phrase whose
    // sentence has been rewritten is gone, even when the same phrase is somewhere else on the page: better to say
    // so than to settle on a different sentence.
    var known = bestFit >= Math.min(6, w.before.length + w.after.length) || (places === 1 && w.quote.length >= 40);
    if (!known) best = -1;
    var range = null;
    if (best >= 0) {
      var a = page.at[best], b = page.at[best + w.quote.length - 1];
      range = document.createRange();
      range.setStart(a[0], a[1]);
      range.setEnd(b[0], Math.min(b[0].length, b[1] + 1));
    }
    Object.defineProperty(w, '_page', { value: page, writable: true, enumerable: false, configurable: true });
    Object.defineProperty(w, '_range', { value: range, writable: true, enumerable: false, configurable: true });
    return range;
  }
  function pickedRange() {
    var sel = window.getSelection && window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount || !String(sel).trim()) return null;
    var range = sel.getRangeAt(0);
    return document.body.contains(range.commonAncestorContainer) ? range : null;   // not the tool's own words
  }

  // ---------------------------------------------------------------- things on the page, in plain words

  var HEADINGS = 'h1, h2, h3, h4, h5, h6';
  var BUTTONISH = 'button, [role=button], [role=tab], [role=switch], [role=menuitem], summary, input[type=submit], input[type=button], input[type=reset]';
  var FIELDISH = 'input, select, textarea, [role=checkbox]';
  var PICTURE = /^(img|svg|picture|canvas|video)$/;
  // custom elements (web components) that act as controls, recognised by the end of their tag name
  var CUSTOM = /-(button|copy-button|tab|menu-item|dropdown-item|option|input|textarea|select|combobox|checkbox|switch|radio-group|slider|range|rating|color-picker|file-input|number-input|toggle)$/;

  // The thing a person means when they click or tap at `t`: the whole button, not the word inside it; the
  // whole picture, not one line of the drawing; the paragraph, not the bold word.
  function thingFrom(t) {
    if (t && t.nodeType !== 1) t = t.parentElement;
    if (!t || t === host || !document.documentElement.contains(t)) return null;
    if (t === document.documentElement) return document.body;
    var el = privateOf(t);
    if (el) return el;   // a private part is one thing, whatever is inside it
    el = t.closest(BUTTONISH);
    if (el) return el;
    for (var n = t; n && n !== document.body; n = n.parentElement) if (n.localName.indexOf('-') > 0 && CUSTOM.test(n.localName)) return n;
    el = t.closest('picture, svg, video, canvas, [role=img]');
    if (el) { while (el.parentElement && el.parentElement.closest('picture, svg, [role=img]')) el = el.parentElement.closest('picture, svg, [role=img]'); return el; }
    if (t.localName === 'img') return t;
    el = t.closest('a[href], [role=link], ' + FIELDISH + ', ' + EDITABLE);
    return el || blockOf(t) || document.body;
  }
  // The words of a thing as a person reads them: a space where one line or block ends and the next begins (a
  // title and the line under it do not run together), and without the choices of a drop-down list, what has
  // been typed into a box, or code. Only the start is needed, so a long section is not read to its end.
  function wordsOf(el) {
    var out = '', last = null, node, walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    while (out.length < 400 && (node = walker.nextNode())) {
      var parent = node.parentElement, block = parent;
      if (parent.closest(UNREAD)) continue;
      // the nearest thing round these words that the page lays out as a block of its own, whatever its tag: a
      // span the styles put on its own line, or one item of a row, is as much a break as a paragraph
      while (block !== el && block.parentElement && /^inline$|^contents$|^ruby/.test(getComputedStyle(block).display)) block = block.parentElement;
      var br = node.previousSibling && node.previousSibling.localName === 'br';
      out += (block !== last || br ? ' ' : '') + node.data;
      last = block;
    }
    return tidy(out);
  }
  function isField(el) { return (/^(input|select|textarea)$/.test(el.localName) && !/^(submit|button|reset)$/i.test(el.getAttribute('type') || '')) || el.matches(EDITABLE); }
  // The name a person would know a thing by. Never what has been typed into a field.
  function nameOf(el) {
    if (el.matches(PRIVATE)) return '';
    var tag = el.localName, t = el.getAttribute('aria-label') || '', by = el.getAttribute('aria-labelledby');
    if (!t && by) t = by.split(/\s+/).map(function (id) { var x = document.getElementById(id); return x ? wordsOf(x) : ''; }).join(' ');
    if (t) return tidy(t);
    if (isField(el)) {
      var lab = el.labels && el.labels[0];
      return tidy((lab && wordsOf(lab)) || el.getAttribute('placeholder') || el.getAttribute('title') || (el.getAttribute('name') || '').replace(/[_\-\[\]]+/g, ' '));
    }
    if (tag === 'input') return tidy(el.value || el.getAttribute('type'));
    if (tag === 'img') return tidy(el.getAttribute('alt') || el.getAttribute('title'));
    if (tag === 'picture') { var img = el.querySelector('img'); return img ? nameOf(img) : ''; }
    if (tag === 'svg') { var ti = el.querySelector('title'); return ti ? tidy(ti.textContent) : ''; }
    if (tag === 'canvas' || tag === 'video') return tidy(el.getAttribute('title'));
    t = wordsOf(el);
    if (!t) { var inner = el.querySelector('img, svg'); if (inner) t = nameOf(inner); }   // a link or button that holds only a picture
    return t;
  }
  // The heading a thing sits under: the nearest one before it, looking outwards.
  function headingNear(el) {
    for (var n = el, steps = 0; n && n !== document.body && steps < 400; n = n.parentElement) {
      for (var s = n.previousElementSibling; s && steps < 400; s = s.previousElementSibling, steps++) {
        if (s.matches(HEADINGS)) return clip(wordsOf(s), 80);
        var inside = s.querySelectorAll(HEADINGS);
        if (inside.length) return clip(wordsOf(inside[inside.length - 1]), 80);
      }
    }
    return '';
  }
  // What was picked, said the way a person would say it. No tag names, nothing technical.
  function describe(el, short) {
    var len = short || 48;   // an area names several things at once, each more briefly
    var tag = el.localName, name = nameOf(el), type = (el.getAttribute('type') || '').toLowerCase(), role = el.getAttribute('role') || '';
    function say(the, a) {
      if (name) return the + ' "' + clip(name, len) + '"';
      var head = headingNear(el);
      return a + (head ? ' under the heading "' + clip(head, 40) + '"' : '');
    }
    if (el === document.body) return 'an empty part of the page';
    if (el.matches(PRIVATE)) return 'a private part of the page';
    if (el.matches(BUTTONISH) || (tag.indexOf('-') > 0 && /-(button|copy-button|tab|menu-item|dropdown-item|toggle)$/.test(tag))) return say('the button', 'a button with no words on it');
    if (PICTURE.test(tag) || role === 'img') return tag === 'video' ? say('the video', 'a video') : say('the picture', 'a picture');
    if (tag === 'a' || role === 'link') return say('the link', 'a link with no words on it');
    if (isField(el) || role === 'checkbox' || CUSTOM.test(tag)) {
      return type === 'checkbox' || role === 'checkbox' ? say('the tick box', 'a tick box') : type === 'radio' ? say('the choice', 'a choice')
        : tag === 'select' ? say('the drop-down list', 'a drop-down list') : type === 'range' ? say('the slider', 'a slider') : say('the form field', 'a form field');
    }
    if (/^h[1-6]$/.test(tag)) return say('the heading', 'an empty heading');
    var plain = { p: 'paragraph', li: 'list item', blockquote: 'quote', figcaption: 'caption', label: 'label', td: 'table cell', th: 'table heading', caption: 'caption', dt: 'list item', dd: 'list item' }[tag];
    if (plain) return say('the ' + plain, 'an empty ' + plain);
    var inner = el.querySelector(HEADINGS), head = inner ? clip(wordsOf(inner), len) : '';
    var whole = { nav: 'the menu', form: 'the form', table: 'the table', ul: 'the list', ol: 'the list', dialog: 'the pop-up box', figure: 'the picture and its caption',
      header: el.parentElement === document.body ? 'the top of the page' : '', footer: el.parentElement === document.body ? 'the foot of the page' : '' }[tag];
    if (whole) return whole + (head ? ' "' + head + '"' : tag === 'nav' || tag === 'header' || tag === 'footer' ? '' : (headingNear(el) ? ' under the heading "' + clip(headingNear(el), 40) + '"' : ''));
    if (head) return 'this section: "' + head + '"';
    if (name) return 'this part: "' + clip(name, len) + '"';
    return say('', 'an empty part of the page');
  }
  function textOf(el) { return isField(el) ? '' : PICTURE.test(el.localName) ? clip(nameOf(el), 200) : clip(wordsOf(el), 200); }
  // An address for the thing that still works after small changes to the page: from the nearest part with a
  // name of its own (an id), then which one of its kind at each step down.
  function pathOf(el) {
    var parts = [];
    for (var n = el; n && n.nodeType === 1 && n !== document.documentElement; n = n.parentElement) {
      if (n === document.body) { parts.unshift('body'); break; }
      if (n.id && /^[A-Za-z][\w-]*$/.test(n.id) && document.querySelectorAll('#' + n.id).length === 1) { parts.unshift('#' + n.id); break; }
      var i = 1, k = 1, s = n;
      while ((s = s.previousElementSibling)) { k++; if (s.localName === n.localName) i++; }
      parts.unshift(/^[a-z][a-z0-9-]*$/.test(n.localName) ? n.localName + ':nth-of-type(' + i + ')' : '*:nth-child(' + k + ')');
    }
    return parts.join(' > ');
  }
  // Where on the whole page, as percentages, so "top right" still means something on another screen.
  function placeOf(el) {
    var r = el.getBoundingClientRect(), d = document.documentElement;
    var W = Math.max(d.scrollWidth, 1), H = Math.max(d.scrollHeight, 1), pc = function (v, of) { return Math.round(v / of * 1000) / 10; };
    return { x: pc(r.left + window.pageXOffset, W), y: pc(r.top + window.pageYOffset, H), w: pc(r.width, W), h: pc(r.height, H) };
  }
  function remember(t, el) {
    Object.defineProperty(t, '_el', { value: el, writable: true, enumerable: false, configurable: true });
    Object.defineProperty(t, '_seen', { value: epoch, writable: true, enumerable: false, configurable: true });
    return t;
  }
  function thingInfo(el) {
    var bp = el.closest('[data-bp]');
    return remember({ description: describe(el), path: pathOf(el), tag: el.localName, text: textOf(el), label: clip(nameOf(el), 120),
      heading: headingNear(el), bp: bp ? bp.getAttribute('data-bp') : null, place: placeOf(el) }, el);
  }
  // Find a picked thing on the page as it is now. Its address alone is not trusted: the thing found there must
  // also say the same, or be called the same, or sit under the same heading. Otherwise look for the one thing of
  // its kind with the same words. If neither settles it, it is not found, and the comment says so.
  function findThing(t) {
    if (!t) return null;
    if (t._seen === epoch && (!t._el || t._el.isConnected)) return t._el || null;
    var el = null, at = null, i;
    try { at = t.path ? document.querySelector(t.path) : null; } catch (e) { at = null; }
    if (at && at.localName !== t.tag) at = null;
    function exact(c) { return (!!t.text && textOf(c) === t.text) || (!!t.label && clip(nameOf(c), 120) === t.label); }
    function under(c) { return !t.heading || headingNear(c) === t.heading; }
    if (at && exact(at) && under(at)) el = at;
    if (!el && (t.text || t.label) && /^[a-z][a-z0-9-]*$/.test(t.tag)) {
      var all = document.getElementsByTagName(t.tag), hits = [];
      for (i = 0; i < all.length && i < 3000 && hits.length < 40; i++) if (exact(all[i])) hits.push(all[i]);
      var close = hits.filter(under);
      el = close.length === 1 ? close[0] : hits.length === 1 ? hits[0] : null;
    }
    if (!el && at) {
      var now = textOf(at), same = t.text && now ? alike(t.text, now, false) : 0;
      if (!t.text && !t.label ? under(at) : (same >= Math.min(12, Math.ceil(Math.min(t.text.length, now.length) / 2)) && same > 0) || (!!t.heading && headingNear(at) === t.heading)) el = at;
    }
    remember(t, el);
    return el;
  }

  // ---------------------------------------------------------------- the tool's own look

  var host = document.createElement('div');
  host.id = 'mockup-feedback-root';
  // set here, and marked important, so that nothing in the page's own styles can move or size the tool's one element
  host.style.cssText = 'all:initial !important;position:fixed !important;top:0 !important;left:0 !important;width:0 !important;height:0 !important;z-index:2147483600 !important';
  var root = host.attachShadow({ mode: 'open' });
  var cssText = [
    '*{box-sizing:border-box}',
    '.ui{--bg:#fff;--fg:#16181d;--soft:#f1f3f6;--line:#d5d9e0;--edge:#6b7280;--muted:#4b5563;--go:#1d4ed8;--go-fg:#fff;--note:#fff4e0;--note-fg:#6b3005;--done:#e6f5ea;--done-fg:#14532d;--quote:#fffbeb;' +
      'font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--fg);text-align:left}',
    '@media (prefers-color-scheme:dark){.ui{--bg:#1b1e25;--fg:#f2f4f7;--soft:#2a2f39;--line:#454c59;--edge:#9aa3b2;--muted:#c5cad3;--go:#a9c4ff;--go-fg:#0c1730;--note:#43300f;--note-fg:#ffdcae;--done:#163a26;--done-fg:#cdf3d9;--quote:#2f2a1c}}',
    'button,textarea,input{font:inherit;color:inherit;margin:0}',
    'button{cursor:pointer}',
    'button:focus-visible,textarea:focus-visible,input:focus-visible,summary:focus-visible,[tabindex]:focus-visible{outline:3px solid var(--go);outline-offset:2px}',
    // the button, the markers and the bars sit on the page itself, whose colours are unknown: a two-colour ring shows on any of them
    '.fab:focus-visible,.pin:focus-visible,.wbtn:focus-visible,.hint button:focus-visible{outline:3px solid #ffbf47;outline-offset:0;box-shadow:0 0 0 6px #111827}',
    '.fab{position:fixed;right:16px;bottom:16px;display:flex;align-items:center;gap:8px;min-height:48px;padding:0 18px;border:2px solid #fff;border-radius:999px;' +
      'background:#111827;color:#fff;font-weight:600;box-shadow:0 4px 16px rgba(0,0,0,.35)}',
    '.fab.left{right:auto;left:16px}',
    '.fab svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round}',
    '.fab b{min-width:26px;height:26px;padding:0 7px;border-radius:13px;background:#fff;color:#111827;font-size:14px;line-height:26px;text-align:center}',
    '.panel{position:fixed;right:16px;bottom:16px;width:min(380px,calc(100vw - 32px));max-height:min(700px,calc(100vh - 32px));max-height:min(700px,calc(100dvh - 32px));' +
      'display:flex;flex-direction:column;background:var(--bg);border:1px solid var(--edge);border-radius:14px;box-shadow:0 8px 32px rgba(0,0,0,.3);overflow:hidden}',
    '.panel.left{right:auto;left:16px}',
    '.head{display:flex;align-items:center;gap:8px;padding:8px 8px 8px 16px;border-bottom:1px solid var(--line)}',
    '.head h2{flex:1;margin:0;font-size:18px;font-weight:700}',
    '.body{flex:1;overflow:auto;padding:14px 16px;overscroll-behavior:contain}',
    '.foot{padding:10px 16px 12px;border-top:1px solid var(--line)}',
    '.ghost{min-height:44px;min-width:44px;padding:0 14px;border:1px solid var(--edge);border-radius:8px;background:transparent;font-weight:600;font-size:15px}',
    '.ghost:hover,.way:hover{background:var(--soft)}',
    '.primary{display:block;width:100%;min-height:48px;padding:0 16px;border:0;border-radius:10px;background:var(--go);color:var(--go-fg);font-weight:700}',
    '.way{display:block;width:100%;min-height:48px;margin:0 0 8px;padding:10px 14px;border:1px solid var(--edge);border-radius:10px;background:var(--bg);text-align:left}',
    '.way b{display:block;font-weight:700}',
    '.pair{display:flex;gap:8px}',
    '.pair .way{flex:1;padding:10px 6px;font-size:15px;text-align:center}',
    '.lead{margin:0 0 6px}',
    '.way span{display:block;margin-top:2px;font-size:14.5px;color:var(--muted)}',
    'p{margin:0 0 10px;overflow-wrap:anywhere}',
    'h3{margin:16px 0 8px;font-size:16px;font-weight:700}',
    '.small{font-size:14px;color:var(--muted)}',
    '.note{padding:10px 12px;border-radius:8px;background:var(--note);color:var(--note-fg);font-size:15px}',
    '.done{background:var(--done);color:var(--done-fg)}',
    'ol{list-style:none;margin:0;padding:0}',
    '.item{margin:0 0 10px;padding:6px 10px 10px;border:1px solid var(--line);border-radius:10px}',
    '.item.sel{border-color:var(--go);box-shadow:0 0 0 2px var(--go)}',
    '.about{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:4px 0;border:0;background:none;text-align:left;font-weight:600}',
    '.about span:last-child{text-decoration:underline;text-underline-offset:3px;overflow-wrap:anywhere}',
    'a.about{color:inherit;text-decoration:none}',
    'h4{margin:14px 0 6px;font-size:15px;font-weight:700;overflow-wrap:anywhere}',
    '.stop{margin-top:14px;padding-top:10px;border-top:1px solid var(--line)}',
    '.num{flex:none;min-width:28px;height:28px;padding:0 6px;border-radius:14px;background:#b45309;color:#fff;font-size:14px;font-weight:700;line-height:28px;text-align:center}',
    '.said{white-space:pre-wrap}',
    '.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px}',
    '.row .primary{width:auto;flex:1}',
    '.old{margin:0 0 12px;padding:8px 10px;border-left:4px solid #b45309;border-radius:0 6px 6px 0;background:var(--quote);overflow-wrap:anywhere}',
    'label{display:block;margin:0 0 12px;font-weight:600}',
    'textarea,input{display:block;width:100%;margin-top:6px;padding:10px;border:1px solid var(--edge);border-radius:8px;background:var(--bg);font-weight:400}',
    'textarea{min-height:92px;resize:vertical}',
    'input{min-height:44px}',
    '::placeholder{color:var(--muted);opacity:1}',
    '.err{color:var(--note-fg);background:var(--note);padding:8px 10px;border-radius:8px}',
    '.err:empty{display:none}',
    '.stack>*{margin-bottom:8px}',
    '.stack .ghost{display:block;width:100%}',
    'details{margin:0 0 12px}',
    'summary{min-height:44px;display:flex;align-items:center;cursor:pointer;color:var(--go);text-decoration:underline;font-weight:600}',
    'pre{margin:0;padding:10px;max-height:220px;overflow:auto;border:1px solid var(--line);border-radius:8px;background:var(--soft);font:13px/1.45 ui-monospace,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}',
    '.layer,.pins{position:fixed;top:0;left:0;right:0;bottom:0;pointer-events:none;overflow:hidden}',
    '.pins{z-index:1}',
    '.fab,.panel,.hint,.wbtn,.say{z-index:2}',
    '.wmark{position:absolute;background:rgba(250,204,21,.4);border-bottom:2px solid #b45309;border-radius:2px}',
    '.wmark.sel{background:rgba(249,115,22,.45)}',
    '.box{position:absolute;border:3px solid #b45309;border-radius:4px;box-shadow:0 0 0 2px #fff,inset 0 0 0 2px #fff}',
    '.box.hover{border-color:#1d4ed8;background:rgba(29,78,216,.1)}',
    '.box.faint{border:2px dashed #b45309;box-shadow:0 0 0 1px rgba(255,255,255,.7);background:rgba(250,204,21,.07)}',
    '.box i{position:absolute;left:-3px;bottom:100%;max-width:min(92vw,460px);padding:5px 9px;border-radius:6px 6px 6px 0;background:#111827;color:#fff;' +
      'font:600 14px/1.3 system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.box i.in{bottom:auto;top:0;left:0;border-radius:0 0 6px 0}',
    '.pin{position:absolute;pointer-events:auto;width:28px;height:28px;padding:0;border:2px solid #fff;border-radius:14px;background:#b45309;color:#fff;' +
      'font-size:14px;font-weight:700;line-height:1;box-shadow:0 2px 6px rgba(0,0,0,.4)}',
    '@media (pointer:coarse){.pin::after{content:"";position:absolute;top:-8px;left:-8px;right:-8px;bottom:-8px}}',
    '.wbtn{position:fixed;min-height:44px;padding:0 16px;border:2px solid #fff;border-radius:8px;background:#b45309;color:#fff;font-weight:700;white-space:nowrap;box-shadow:0 4px 16px rgba(0,0,0,.4)}',
    '.hint{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);display:flex;gap:12px;align-items:center;width:max-content;max-width:calc(100vw - 16px);padding:8px 8px 8px 16px;' +
      'border:2px solid #fff;border-radius:14px;background:#111827;color:#fff;font-weight:600;font-size:15px;line-height:1.35;box-shadow:0 4px 16px rgba(0,0,0,.4)}',
    '.hint:focus{outline:none}',
    '.hint small{display:block;font-size:13.5px;font-weight:400;color:#d7dbe2}',
    '.hint button{flex:none;min-height:44px;padding:0 16px;border:1px solid #fff;border-radius:10px;background:#fff;color:#111827;font-weight:700}',
    '@media (pointer:coarse),(max-width:600px){.hint small{display:none}}',
    '.say{position:fixed;right:16px;bottom:76px;max-width:min(340px,calc(100vw - 32px));padding:10px 14px;border:2px solid #fff;border-radius:10px;background:#111827;color:#fff;' +
      'font-size:15px;font-weight:600;box-shadow:0 4px 16px rgba(0,0,0,.35);pointer-events:none}',
    '.say.left{right:auto;left:16px}',
    '.say.up{top:16px;bottom:auto !important}',
    '.say:empty{visibility:hidden}',
    '.sr{position:fixed;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}',
    '@media (max-width:600px){.panel,.panel.left{left:0;right:0;bottom:0;width:100%;max-height:64vh;max-height:64dvh;border-radius:16px 16px 0 0;border-width:1px 0 0}' +
      '.move{display:none}.body{padding:12px 14px}.say,.say.left{left:16px;right:16px;max-width:none}}',
    '@media (prefers-reduced-motion:no-preference){.fab,.ghost,.way,.primary{transition:background-color .15s,transform .15s}.fab:active{transform:scale(.97)}}',
    '@media print{.ui{display:none}}'
  ].join('\n');

  // ---------------------------------------------------------------- the parts

  function bubble() {
    var NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', 'M4 5h16v11H10l-5 4v-4H4z');
    s.appendChild(p);
    return s;
  }
  var fab = h('button', { class: 'fab', type: 'button', onclick: function () { openPanel(); } });
  var heading = h('h2', { tabindex: '-1', text: 'Your feedback' });
  var moveBtn = h('button', { class: 'ghost move', type: 'button', onclick: function () {
    ui.side = ui.side === 'left' ? 'right' : 'left'; persist(); render(); moveBtn.focus();
  } });
  var body = h('div', { class: 'body' });
  var foot = h('div', { class: 'foot' });
  var panel = h('section', { class: 'panel', 'aria-label': 'Your feedback on this page' },
    h('div', { class: 'head' }, heading, moveBtn,
      h('button', { class: 'ghost', type: 'button', text: 'Close', onclick: function () { closePanel(); } })),
    body, foot);
  // offered beside words the person has highlighted on the page
  var wbtn = h('button', { class: 'wbtn', type: 'button', text: 'Comment on this', onclick: function () { commentOnWords(); } });
  wbtn.style.display = 'none';
  ['mousedown', 'pointerdown'].forEach(function (type) { wbtn.addEventListener(type, function (e) { e.preventDefault(); }); });   // pressing it must not drop the highlight
  var hintText = h('span');
  var hint = h('div', { class: 'hint', role: 'group', tabindex: '-1', 'aria-label': 'Choosing what to comment on' }, hintText,
    h('button', { type: 'button', text: 'Cancel', onclick: function () { stopMode(true); } }));
  var pins = h('div', { class: 'pins', role: 'group', 'aria-label': 'Your comments, marked on the page' });
  var layer = h('div', { class: 'layer', 'aria-hidden': 'true' });
  var sayBox = h('div', { class: 'say', role: 'status', 'aria-live': 'polite' });
  var srBox = h('div', { class: 'sr', role: 'status', 'aria-live': 'polite' });   // spoken, not shown: what is outlined while pointing by keyboard
  var ui_ = h('div', { class: 'ui' }, fab, panel, hint, wbtn, pins, layer, sayBox, srBox);
  // The styles go in as a constructed stylesheet: a site's Content-Security-Policy has no say over those. An older
  // browser gets a <style> element instead, carrying the page's nonce when the script tag was given one.
  var styled = false;
  try { var sheet = new CSSStyleSheet(); sheet.replaceSync(cssText); root.adoptedStyleSheets = [sheet]; styled = true; } catch (e) { styled = false; }
  if (!styled) {
    var css = document.createElement('style');
    if (me && me.nonce) css.setAttribute('nonce', me.nonce);
    css.textContent = cssText;
    root.appendChild(css);
  }
  root.appendChild(ui_);

  var sayTimer = null;
  function say(text, ms) {
    clearTimeout(sayTimer);
    sayBox.textContent = text;
    if (text) sayTimer = setTimeout(function () { sayBox.textContent = ''; }, ms || 5000);
  }
  function count(n) { return n + (n === 1 ? ' comment' : ' comments'); }
  function about(c) {
    if (c.kind === 'page') return 'The whole page';
    if (c.kind === 'words') return 'The words "' + clip(c.quote, 90) + '"';
    return capital(c.kind === 'area' ? c.area.description : c.thing.description);
  }

  // ---------------------------------------------------------------- markers on the page

  var marks = { w: [], b: [], p: [] };
  function pooled(kind, i, make) {
    var pool = marks[kind];
    if (!pool[i]) pool[i] = make();
    pool[i].style.display = '';
    return pool[i];
  }
  function put(box, r, grow) {
    box.style.left = (r.left - grow) + 'px'; box.style.top = (r.top - grow) + 'px';
    box.style.width = (r.width + 2 * grow) + 'px'; box.style.height = (r.height + 2 * grow) + 'px';
  }
  function onScreen(r) { return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; }
  function outline(n, el, cls, label) { return outlineBox(n, el.getBoundingClientRect(), cls, label); }
  function outlineBox(n, r, cls, label) {
    if (!onScreen(r)) return n;
    var box = pooled('b', n, function () { return layer.appendChild(h('div', { class: 'box' }, h('i'))); });
    box.className = 'box' + (cls ? ' ' + cls : '');
    put(box, r, 3);
    box.firstChild.textContent = label || '';
    box.firstChild.style.display = label ? '' : 'none';
    box.firstChild.className = r.top < 34 ? 'in' : '';   // no room above: write the name inside the top edge
    return n + 1;
  }
  function sync() {
    var nw = 0, nb = 0, np = 0, taken = {};
    var flashing = ui.flash && Date.now() < ui.flashUntil ? ui.flash : null;
    var list = comments.concat(ui.draft && !ui.draft.id && ui.view === 'edit' && ui.open ? [ui.draft] : []);
    list.forEach(function (c, i) {
      var saved = i < comments.length, chosen = !saved || c === flashing || (ui.open && !ui.mode && c.id === ui.sel), at = null;
      if (saved && (!here(c) || churn.off)) return;
      if (c.kind === 'words') {
        var range = locate(c), rects = range ? range.getClientRects() : [];
        for (var k = 0; k < rects.length && nw < 400; k++) {
          var r = rects[k];
          if (!onScreen(r)) continue;
          var mark = pooled('w', nw++, function () { return layer.appendChild(h('div', { class: 'wmark' })); });
          mark.className = 'wmark' + (chosen ? ' sel' : '');
          put(mark, r, 0);
          at = at || { left: r.left - 16, top: r.top - 20 };
        }
      } else if (c.kind === 'area') {
        var a = areaBox(c);
        nb = outlineBox(nb, a, chosen ? '' : 'faint', '');
        if (onScreen(a) && a.top > -20) at = { left: a.left - 10, top: a.top - 10 };
      } else if (c.kind === 'thing') {
        var el = findThing(c.thing);
        if (el && shown(el)) {
          var b = el.getBoundingClientRect();
          if (chosen) nb = outline(nb, el, '', '');
          if (onScreen(b) && b.top > -20) at = { left: b.left - 10, top: b.top - 10 };
        }
      }
      if (!saved || !at || ui.mode === 'point' || ui.mode === 'area') return;
      // a marker never leaves the window, and two on the same spot sit side by side
      at.left = Math.max(2, Math.min(innerWidth - 30, at.left)); at.top = Math.max(2, at.top);
      var spot = function () { return Math.round(at.left / 24) + ':' + Math.round(at.top / 24); };
      while (taken[spot()]) at.left += 26;
      taken[spot()] = true;
      var pin = pooled('p', np++, function () {
        var b2 = pins.appendChild(h('button', { class: 'pin', type: 'button' }));
        b2.addEventListener('click', function () { openComment(b2.__id); });
        return b2;
      });
      pin.__id = c.id;
      pin.textContent = String(i + 1);
      pin.setAttribute('aria-label', 'Comment ' + (i + 1) + ', about ' + about(c));
      pin.style.left = at.left + 'px'; pin.style.top = at.top + 'px';
    });
    if (ui.mode === 'point' && ui.hover && ui.hover.isConnected) nb = outline(nb, ui.hover, 'hover', capital(describe(ui.hover)));
    if (ui.mode === 'area' && ui.drag) nb = outlineBox(nb, drawn(), 'hover', '');
    ['w', 'b', 'p'].forEach(function (kind) {
      for (var j = kind === 'w' ? nw : kind === 'b' ? nb : np; j < marks[kind].length; j++) marks[kind][j].style.display = 'none';
    });
    if (wbtn.style.display !== 'none') offer();
  }
  // Keep the button clear of anything the page itself pins to the bottom of the screen (a call bar, a
  // cookie banner, a chat button), so it never covers the page's own controls.
  function dock() {
    var x = ui.side === 'left' ? 70 : innerWidth - 70, bottom = 16;
    var stack = document.elementsFromPoint ? document.elementsFromPoint(x, innerHeight - 34) : [];
    stack.forEach(function (el) {
      for (var n = el; n && n.nodeType === 1 && n !== host && n !== document.body && n !== document.documentElement; n = n.parentElement) {
        var pos = getComputedStyle(n).position;
        if (pos !== 'fixed' && pos !== 'sticky') continue;
        var r = n.getBoundingClientRect();
        if (r.height < innerHeight / 2 && r.bottom >= innerHeight - 4) bottom = Math.max(bottom, Math.round(innerHeight - r.top) + 12);
      }
    });
    fab.style.bottom = bottom + 'px';
    sayBox.style.bottom = (bottom + 60) + 'px';
  }
  // A page that keeps changing (a ticker, a feed) is not chased: after three busy spells in a row the markers
  // are put away and comments show in the list only, until the page has been still for a while.
  var churn = { n: 0, since: Date.now(), bad: 0, off: false }, placing = null;
  function changed() {
    pageText = null; epoch++; churn.n++;
    if (!churn.off && !placing) placing = setTimeout(function () { placing = null; queueSync(); }, 200);
  }
  function tick() {
    var now = Date.now();
    if (!window.MutationObserver) { pageText = null; epoch++; }
    if (now - churn.since >= 2000) { churn.bad = churn.n > 80 ? churn.bad + 1 : 0; churn.off = churn.bad >= 3; churn.n = 0; churn.since = now; }
    if (SITE) {
      checkPage();
      seekStep();
      if (!churn.off && !ui.mode) {
        var differs = false;
        comments.forEach(function (c) { var f = here(c) ? foundNow(c) : c.ok !== false; if (f !== (c.ok !== false)) { c.ok = f; differs = true; } });
        if (differs) persist();
      }
    }
    sync(); dock();
  }
  var queued = false;
  function queueSync() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; sync(); });
  }

  function bring(el) {
    try {
      // on a phone the comments cover the lower part of the screen: bring the place into the part still in view
      if (narrow() && ui.open) { el.scrollIntoView({ block: 'center' }); window.scrollBy(0, Math.round(innerHeight * 0.25)); }
      else el.scrollIntoView({ block: 'center', behavior: smoothOrNot() });
    } catch (e) { el.scrollIntoView(); }
  }
  // Scroll to a comment's place and make it stand out for a moment.
  function showPlace(c) {
    ui.sel = c.id;
    var range = c.kind === 'words' ? locate(c) : null;
    var el = range ? range.startContainer.parentElement : c.kind === 'thing' ? findThing(c.thing) : null;
    if (c.kind === 'page') say('This comment is about the whole page.');
    else if (c.kind === 'area') {
      var b = areaBox(c);
      try { window.scrollBy({ top: Math.round(b.top + b.height / 2 - innerHeight * (narrow() && ui.open ? 0.2 : 0.5)), behavior: narrow() ? 'auto' : smoothOrNot() }); } catch (e) { window.scrollBy(0, b.top - 100); }
      ui.flash = c; ui.flashUntil = Date.now() + 2500; setTimeout(queueSync, 2600);
    }
    else if (!el || !shown(el)) say('This can no longer be found on the page. Your comment is still kept.');
    else { bring(el); ui.flash = c; ui.flashUntil = Date.now() + 2500; setTimeout(queueSync, 2600); }
    render();
  }

  // ---------------------------------------------------------------- starting a comment

  function offer() {
    var range = ui.mode !== 'point' && !(ui.open && ui.view === 'edit') ? pickedRange() : null;
    var rects = range ? range.getClientRects() : [], last = rects[rects.length - 1];
    if (!last) { wbtn.style.display = 'none'; return; }
    wbtn.style.display = '';
    var touch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    var top = last.bottom + (touch ? 30 : 10);   // on a phone, below the two handles that stretch the highlight
    if (top > innerHeight - 56) top = rects[0].top - 54;
    wbtn.style.left = Math.max(8, Math.min(innerWidth - (wbtn.offsetWidth || 180) - 8, last.right - 90)) + 'px';
    wbtn.style.top = Math.max(8, Math.min(innerHeight - 56, top)) + 'px';
  }
  var offering = null;
  listen(document, 'selectionchange', function () { clearTimeout(offering); offering = setTimeout(offer, 150); });

  function startDraft(d) {
    ui.wasOpen = ui.open;
    ui.mode = null; ui.hover = null;
    if (SITE && !d.id) d.page = pageRecord();
    ui.draft = d; ui.view = 'edit'; ui.open = true;
    render();
    var box = root.getElementById('fb-comment');
    if (box) box.focus();
  }
  function commentOnWords() {
    var range = pickedRange(), span = range ? spanOf(range) : null, page = readPage();
    wbtn.style.display = 'none';
    var held = range && range.commonAncestorContainer, inside = held && (held.nodeType === 1 ? held : held.parentElement);
    if (!span && inside && inside.closest(PRIVATE + ', textarea, select, ' + EDITABLE)) return say('Those words are private or were typed in, so they are not copied. Use "Point at something" to comment on that part.', 8000);
    if (!span) return say('Those words could not be picked up. Try "Point at something" instead.', 7000);
    if (span.to - span.from > MOST_WORDS) return say('That is a lot of words for one comment. Choose a sentence or a paragraph at a time.', 7000);
    var common = range.commonAncestorContainer, el = blockOf(common.nodeType === 1 ? common : common.parentElement) || document.body;
    var d = { kind: 'words', quote: page.text.slice(span.from, span.to), before: page.text.slice(Math.max(0, span.from - 32), span.from),
      after: page.text.slice(span.to, span.to + 32), thing: thingInfo(el), comment: '', suggested: '' };
    if (window.getSelection) window.getSelection().removeAllRanges();
    startDraft(d);
  }
  function startMode(mode) {
    ui.wasOpen = ui.open;
    ui.mode = mode; ui.hover = null; ui.walk = -1; ui.drag = null;
    if (mode !== 'words' && window.getSelection) window.getSelection().removeAllRanges();
    render();
    hint.focus();
  }
  function stopMode(back) {
    if (!ui.mode) return;
    ui.mode = null; ui.hover = null; ui.drag = null;
    ui.open = ui.wasOpen;
    render();
    if (back) (ui.open ? heading : fab).focus();
  }
  function pick(el) {
    if (!el) return;
    swallowUntil = Date.now() + 500;
    startDraft({ kind: 'thing', thing: thingInfo(el), comment: '', suggested: '' });
  }


  // ---------------------------------------------------------------- highlighting an area
  // A box drawn round anything: part of a picture, several things at once, an empty gap. It is remembered three
  // ways, most trusted first: against the things that were inside it, against the smallest part of the page it
  // lay wholly within, and as a place on the whole page. So it lands on the same things after the page is
  // revised or shown on a different screen.

  function rectOf(l, t, w, hgt) { return { left: l, top: t, width: w, height: hgt, right: l + w, bottom: t + hgt }; }
  // The box being drawn, whichever corner it was started from.
  function drawn() {
    var d = ui.drag;
    return rectOf(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
  }
  function within(b, a) {   // box b as percentages of rectangle a
    var pc = function (v, of) { return Math.round(v / Math.max(of, 1) * 10000) / 100; };
    return { x: pc(b.left - a.left, a.width), y: pc(b.top - a.top, a.height), w: pc(b.width, a.width), h: pc(b.height, a.height) };
  }
  function from(p, a) { return rectOf(a.left + p.x * a.width / 100, a.top + p.y * a.height / 100, p.w * a.width / 100, p.h * a.height / 100); }
  // The room a thing takes up to the eye. A heading or a line of words is as wide as its column however few
  // words it holds, so for those go by the words themselves.
  function seen(el) {
    var q = el.getBoundingClientRect(), words = null;
    if (!PICTURE.test(el.localName) && !isField(el) && el.firstChild) { words = document.createRange(); words.selectNodeContents(el); words = words.getBoundingClientRect(); }
    return words && words.width > 0 && words.height > 0 ? words : q;
  }
  function around(els) {
    var l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    els.forEach(function (el) { var q = seen(el); l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom); });
    return rectOf(l, t, r - l, b - t);
  }
  function wholePage() {
    var d = document.documentElement;
    return rectOf(-window.pageXOffset, -window.pageYOffset, Math.max(d.scrollWidth, 1), Math.max(d.scrollHeight, 1));
  }
  // The things a box covers: each one that lies mostly inside it, and the outermost only (a section, not also
  // every line in it).
  function thingsIn(b) {
    var all = stops().filter(function (el) {
      var q = seen(el), w = Math.min(q.right, b.right) - Math.max(q.left, b.left), hgt = Math.min(q.bottom, b.bottom) - Math.max(q.top, b.top);
      return w > 0 && hgt > 0 && w * hgt >= 0.6 * q.width * q.height;
    });
    return all.filter(function (el) { return !all.some(function (o) { return o !== el && o.contains(el); }); });
  }
  function areaName(inside, holder, b) {
    if (inside.length) {
      var names = inside.slice(0, 3).map(function (el) { return describe(el, 26); }), more = inside.length - names.length;
      if (more) names.push(more + ' more');
      return 'an area covering ' + (names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' : '') + names[names.length - 1];
    }
    if (PICTURE.test(holder.localName) || holder.getAttribute('role') === 'img' || /^(p|li|blockquote|figure|table|td|th|h[1-6])$/.test(holder.localName)) return 'part of ' + describe(holder);
    var at = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2), near = at && at !== host ? thingFrom(at) : null;
    var head = near && near !== document.body ? (near.matches(HEADINGS) ? wordsOf(near) : headingNear(near)) : '';
    if (!head) {   // an empty gap: the last heading that starts above the middle of the box
      Array.prototype.forEach.call(document.body.querySelectorAll(HEADINGS), function (x) { if (shown(x) && x.getBoundingClientRect().top < b.top + b.height / 2) head = wordsOf(x); });
    }
    return 'an area of the page' + (head ? ' near the heading "' + clip(head, 48) + '"' : '');
  }
  function pickArea(b) {
    swallowUntil = Date.now() + 500;
    ui.drag = null;
    var inside = thingsIn(b), holder = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    if (!holder || holder === host || !document.body.contains(holder)) holder = document.body;
    var fits = function (el) { var q = el.getBoundingClientRect(); return q.left <= b.left + 1 && q.top <= b.top + 1 && q.right >= b.right - 1 && q.bottom >= b.bottom - 1; };
    while (holder !== document.body && !fits(holder)) holder = holder.parentElement || document.body;
    startDraft({ kind: 'area', thing: thingInfo(holder), comment: '', suggested: '', area: {
      description: areaName(inside, holder, b), in_thing: within(b, holder.getBoundingClientRect()), by_things: inside.length ? within(b, around(inside)) : null,
      on_page: within(b, wholePage()), inside: inside.slice(0, 8).map(thingInfo), more: Math.max(0, inside.length - 8),
      words: clip(inside.map(textOf).filter(Boolean).join(' '), 300) } });
  }
  // Where a saved box is on the page as it is now. `sure` is false when neither the things that were in it nor
  // the part of the page it lay within could be found, and only its old place on the page is left to go by.
  function areaBox(c) {
    var a = c.area, els = a.inside.map(findThing), el = null, r = null;
    var sure = !!a.by_things && els.length > 0 && els.every(function (x) { return x && shown(x); });
    if (sure) r = from(a.by_things, around(els));
    else if (a.in_thing && (el = findThing(c.thing)) && shown(el)) { r = from(a.in_thing, el.getBoundingClientRect()); sure = !a.inside.length; }   // a box that held things is only sure when they are all still there
    var out = r || from(a.on_page, wholePage());
    out.sure = sure;
    return out;
  }
  function endDrag() {
    var b = drawn();
    if (b.width < 12 || b.height < 12) { ui.drag = null; say('Press and drag to draw a box round what you mean.'); queueSync(); }
    else pickArea(b);
  }

  // While pointing or drawing, the page's own buttons and links must not fire: a click means "this one", nothing else.
  var swallowUntil = 0, down = null;
  function ours(e) { return e.target === host || (e.composedPath && e.composedPath().indexOf(host) >= 0); }
  function thingAt(x, y) { var el = document.elementFromPoint(x, y); return el && el !== host ? thingFrom(el) : null; }
  function guard(e) {
    var pointing = ui.mode === 'point', drawing = ui.mode === 'area';
    if ((!pointing && !drawing && Date.now() > swallowUntil) || ours(e)) return;
    e.stopImmediatePropagation();
    if (e.type.indexOf('pointer') < 0) e.preventDefault();
    if (drawing) {
      if (e.type === 'pointerdown' && !e.button) { ui.drag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY }; queueSync(); }
      else if (e.type === 'pointerup' && ui.drag && !ui.drag.keys) { ui.drag.x1 = e.clientX; ui.drag.y1 = e.clientY; endDrag(); }
      return;
    }
    if (!pointing) return;
    if (e.type === 'pointerdown') { down = { x: e.clientX, y: e.clientY }; ui.hover = thingAt(e.clientX, e.clientY); queueSync(); }
    // Chosen when the press ends where it began (so a finger scrolling the page chooses nothing). Taken from the
    // place, not from the click, because a greyed-out button gives no click at all.
    else if (e.type === 'pointerup' && down && Math.abs(e.clientX - down.x) < 10 && Math.abs(e.clientY - down.y) < 10 && !e.button) pick(thingAt(e.clientX, e.clientY));
    else if (e.type === 'click') pick(thingFrom(e.target));   // a click made without a pointer
  }
  ['click', 'dblclick', 'auxclick', 'contextmenu', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'submit'].forEach(function (type) {
    listen(window, type, guard, true);
  });
  listen(window, 'pointermove', function (e) {
    if (ui.mode === 'area' && ui.drag && !ui.drag.keys) { ui.drag.x1 = e.clientX; ui.drag.y1 = e.clientY; queueSync(); return; }
    if (ui.mode !== 'point' || ours(e)) return;
    var el = thingAt(e.clientX, e.clientY);
    if (el !== ui.hover) { ui.hover = el; ui.walk = -1; queueSync(); }
  }, true);
  listen(window, 'pointercancel', function () { down = null; if (ui.drag && !ui.drag.keys) { ui.drag = null; queueSync(); } }, true);
  // A finger drawing a box must not also scroll the page. Only while a box is being drawn: at every other
  // moment the page scrolls as it always does.
  listen(window, 'touchmove', function (e) {
    if (ui.mode === 'area' && ui.drag && !ui.drag.keys && e.touches.length === 1 && e.cancelable) e.preventDefault();
  }, { capture: true, passive: false });
  // Drawing by keyboard: the first arrow key puts a box in the middle of the window; arrows move it, and with
  // Shift they stretch or shrink it. At the edge of the window the page scrolls under it.
  function nudge(e) {
    var dx = e.key === 'ArrowLeft' ? -20 : e.key === 'ArrowRight' ? 20 : 0, dy = e.key === 'ArrowUp' ? -20 : e.key === 'ArrowDown' ? 20 : 0, d = ui.drag;
    if (!d || !d.keys) {
      d = ui.drag = { keys: true, x0: innerWidth / 2 - 110, y0: innerHeight / 2 - 70, x1: innerWidth / 2 + 110, y1: innerHeight / 2 + 70 };
      srBox.textContent = 'A box is on the page. Arrow keys move it. Shift and the arrow keys change its size. Press Enter to comment on what is inside it.';
    } else if (e.shiftKey) { d.x1 = Math.max(d.x0 + 20, Math.min(innerWidth - 4, d.x1 + dx)); d.y1 = Math.max(d.y0 + 20, Math.min(innerHeight - 4, d.y1 + dy)); }
    else {
      var w = d.x1 - d.x0, hgt = d.y1 - d.y0;
      if ((dy > 0 && d.y1 + dy > innerHeight - 4) || (dy < 0 && d.y0 + dy < 4)) window.scrollBy(0, dy);   // the page moves, the box stays
      d.x0 = Math.max(4, Math.min(innerWidth - 4 - w, d.x0 + dx)); d.y0 = Math.max(4, Math.min(innerHeight - 4 - hgt, d.y0 + dy));
      d.x1 = d.x0 + w; d.y1 = d.y0 + hgt;
    }
    queueSync();
  }

  // By keyboard: Tab walks through the page's headings, paragraphs, pictures, buttons and sections in order.
  var WALK = HEADINGS + ', p, li, img, svg, picture, video, canvas, a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], ' +
    'blockquote, figcaption, th, td, section, article, nav, header, footer, form, table';
  function stops() {
    var out = [];
    Array.prototype.forEach.call(document.body.querySelectorAll(WALK), function (el) {
      var t = thingFrom(el);
      if (t && t !== document.body && out.indexOf(t) < 0 && shown(t)) out.push(t);
    });
    return out;
  }
  listen(window, 'keydown', function (e) {
    if (ui.mode) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); stopMode(true); return; }
      if (ui.mode === 'area') {
        if (/^Arrow/.test(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); nudge(e); }
        else if (e.key === 'Enter' && ui.drag && ui.drag.keys) { e.preventDefault(); e.stopImmediatePropagation(); pickArea(drawn()); }
        return;
      }
      if (ui.mode !== 'point') return;
      var step = e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (step) {
        e.preventDefault(); e.stopImmediatePropagation();
        var list = stops();
        if (!list.length) return;
        var from = ui.hover ? list.indexOf(ui.hover) : -1;
        ui.walk = (from < 0 ? (step > 0 ? 0 : list.length - 1) : from + step + list.length) % list.length;
        ui.hover = list[ui.walk];
        try { ui.hover.scrollIntoView({ block: 'center' }); } catch (err) { ui.hover.scrollIntoView(); }
        srBox.textContent = capital(describe(ui.hover)) + '. Press Enter to comment on it.';
        queueSync();
      } else if ((e.key === 'Enter' || e.key === ' ') && ui.walk >= 0 && ui.hover) {
        e.preventDefault(); e.stopImmediatePropagation();
        pick(ui.hover);
      }
      return;
    }
    if (e.key !== 'Escape' || !ui.open || !ours(e)) return;   // only when the person is in the tool: the page keeps its own Escape
    e.preventDefault();
    if (ui.view === 'edit') cancelDraft();
    else if (ui.view === 'send') { ui.view = 'list'; render(); heading.focus(); }
    else closePanel();
  }, true);

  // ---------------------------------------------------------------- the panel

  function openPanel() { ui.open = true; ui.view = 'list'; ui.mode = null; render(); heading.focus(); }
  function closePanel() { ui.open = false; ui.view = 'list'; ui.draft = null; ui.asking = null; render(); fab.focus(); }
  function openComment(id) {
    ui.sel = id; ui.open = true; ui.view = 'list'; ui.mode = null;
    render();
    var item = root.getElementById('c-' + id);
    if (item) { item.scrollIntoView({ block: 'nearest' }); item.querySelector('button').focus(); }
  }
  function cancelDraft() {
    ui.draft = null; ui.view = 'list';
    if (!ui.wasOpen) return closePanel();
    render(); heading.focus();
  }
  function saveDraft(commentBox, suggestBox, err) {
    var d = ui.draft, text = commentBox.value.trim(), instead = suggestBox ? suggestBox.value.trim() : '';
    if (!text && !instead) { err.textContent = 'Please write your comment first.'; commentBox.focus(); return; }
    var now = new Date().toISOString();
    if (d.id) {
      comments.forEach(function (c) { if (c.id === d.id) { c.comment = text; c.suggested = instead; c.edited = now; } });
    } else {
      d.id = newId(); d.comment = text; d.suggested = instead; d.time = now; d.edited = ''; d.width = window.innerWidth;
      // on a website a page's comments stand together, pages in the order they were first commented on
      var after = -1;
      if (SITE) { d.ok = true; comments.forEach(function (c, i) { if (c.page.path === d.page.path) after = i; }); }
      if (after >= 0) comments.splice(after + 1, 0, d); else comments.push(d);
    }
    persist();
    ui.sel = d.id; ui.draft = null; ui.view = 'list'; ui.wasOpen = true;
    var lost = !storeOK && !warned;
    warned = warned || lost;
    say(lost ? 'Comment saved for now. This browser will not keep it once you close the page, so save your feedback file before you leave.' : 'Comment saved.', lost ? 12000 : 4000);
    render();
    var item = root.getElementById('c-' + ui.sel);
    if (item) { item.scrollIntoView({ block: 'nearest' }); item.querySelector('button').focus(); }
  }

  function way(title, sub, fn) {
    return h('button', { class: 'way', type: 'button', onclick: fn }, h('b', { text: title }), comments.length || !sub ? null : h('span', { text: sub }));
  }
  function listView() {
    var n = comments.length, out = [];
    if (!storeOK) out.push(h('p', { class: 'note', text: 'This browser will not keep your comments after you close the page. Save your feedback file before you leave.' }));
    out.push(h('p', { text: n ? 'Add another comment:' : 'Tell us what you think of this page. There are three ways:' }));
    // highlighting is one idea with two tools: select words to say exactly which words, or draw a box round anything else
    if (!n) out.push(h('p', { class: 'small lead' }, h('strong', { text: 'Highlight: ' }), 'select words, or draw a box round anything.'));
    out.push(h('div', { class: 'pair' },
      way('Highlight words', '', function () { startMode('words'); }),
      way('Highlight an area', '', function () { startMode('area'); })));
    out.push(way('Point at something', 'Then click or tap a picture, a button or any part of the page.', function () { startMode('point'); }));
    out.push(way('About the whole page', 'For anything that is not about one spot.', function () { startDraft({ kind: 'page', thing: null, comment: '', suggested: '' }); }));
    if (!n) { out.push(h('p', { class: 'small', text: 'Nothing is sent anywhere until you choose to send it. Your comments stay on this device.' })); out.push(stopper()); return out; }
    var mine = [], away = {}, order = [];
    comments.forEach(function (c, i) {
      if (here(c)) return mine.push(itemFor(c, i));
      if (!away[c.page.path]) { away[c.page.path] = []; order.push(c.page); }
      away[c.page.path].push(itemFor(c, i));
    });
    out.push(h('h3', { text: SITE ? 'On this page (' + mine.length + ')' : 'Your comments (' + n + ')' }));
    out.push(mine.length ? h('ol', {}, mine) : h('p', { class: 'small', text: 'No comments on this page yet.' }));
    if (order.length) {
      out.push(h('h3', { text: 'On other pages (' + (n - mine.length) + ')' }));
      if (BOOKMARK) out.push(h('p', { class: 'small', text: 'After you go to another page, press your feedback bookmark again to bring this back.' }));
      order.forEach(function (p) { out.push(h('h4', { text: p.title || p.path })); out.push(h('ol', {}, away[p.path])); });
    }
    out.push(stopper());
    return out;
  }
  // "Stop giving feedback": only where the tool was switched on by a link or a bookmark, and so can be switched off.
  function stopper() {
    if (!INVITED && !BOOKMARK) return null;
    if (ui.asking !== 'stop') {
      return h('div', { class: 'stop' }, h('button', { class: 'ghost', type: 'button', id: 'fb-stop', text: 'Stop giving feedback', onclick: function () {
        ui.asking = 'stop'; render(); var yes = root.getElementById('fb-stop-yes'); if (yes) { yes.scrollIntoView({ block: 'nearest' }); yes.focus(); }
      } }));
    }
    return h('div', { class: 'stop' },
      h('p', { text: 'Stop giving feedback? The button goes away. ' + (comments.length ? 'Your ' + count(comments.length) + ' stay on this device: ' : 'To carry on later, ') +
        (BOOKMARK ? 'press your feedback bookmark again' : 'open your feedback link again') + (comments.length ? ' to carry on or to send them.' : '.') }),
      h('div', { class: 'row' },
        h('button', { class: 'ghost', type: 'button', id: 'fb-stop-yes', text: 'Yes, stop', onclick: function () { stopAll(); } }),
        h('button', { class: 'ghost', type: 'button', text: 'Carry on', onclick: function () { ui.asking = null; render(); heading.focus(); } })));
  }
  function itemFor(c, i) {
    var onPage = here(c), found = onPage ? c.kind === 'page' || (c.kind === 'words' ? !!locate(c) : c.kind === 'area' ? true : !!findThing(c.thing)) : true;
    var num = h('span', { class: 'num', text: String(i + 1) }), what = h('span', { text: about(c) });
    var item = h('li', { class: 'item' + (c.id === ui.sel ? ' sel' : ''), id: 'c-' + c.id },
      onPage ? h('button', { class: 'about', type: 'button', 'aria-label': 'Comment ' + (i + 1) + '. Show on the page: ' + about(c), onclick: function () { showPlace(c); } }, num, what)
        // a link to the comment's own page; that page is told which comment to show when it opens
        : h('a', { class: 'about', href: ROOT + c.page.path, 'aria-label': 'Comment ' + (i + 1) + '. Go to its page: ' + about(c), onclick: function () {
          try { sessionStorage.setItem(GOTO, c.id); } catch (e) { /* it still goes to the page */ }
          soon();
        } }, num, what),
      found ? null : h('p', { class: 'small', text: 'This can no longer be found on the page. Your comment is still kept.' }),
      onPage && c.kind === 'area' && !areaBox(c).sure ? h('p', { class: 'small', text: 'The page has changed here, so the box may not be in quite the right place. Your comment is still kept.' }) : null,
      c.comment ? h('p', { class: 'said', text: c.comment }) : null,
      c.suggested ? h('p', { class: 'said' }, h('strong', { text: 'Should say instead: ' }), c.suggested) : null);
    if (ui.asking === c.id) {
      add(item, h('div', { class: 'row' }, h('span', { text: 'Delete this comment?' }),
        h('button', { class: 'ghost', type: 'button', id: 'fb-yes', text: 'Yes, delete', onclick: function () {
          comments = comments.filter(function (x) { return x !== c; });
          ui.asking = null; persist(); say('Comment deleted.'); render(); heading.focus();
        } }),
        h('button', { class: 'ghost', type: 'button', text: 'Keep', onclick: function () { ui.asking = null; render(); } })));
    } else {
      add(item, h('div', { class: 'row' },
        h('button', { class: 'ghost', type: 'button', text: 'Edit', 'aria-label': 'Edit comment ' + (i + 1), onclick: function () {
          ui.wasOpen = true; ui.sel = c.id;
          startDraft({ id: c.id, kind: c.kind, quote: c.quote, thing: c.thing, area: c.area, comment: c.comment, suggested: c.suggested });
        } }),
        h('button', { class: 'ghost', type: 'button', text: 'Delete', 'aria-label': 'Delete comment ' + (i + 1), onclick: function () {
          ui.asking = c.id; render(); var yes = root.getElementById('fb-yes'); if (yes) yes.focus();
        } })));
    }
    return item;
  }
  function editView() {
    var d = ui.draft, err = h('p', { class: 'err', role: 'alert' });
    var box = h('textarea', { id: 'fb-comment', maxlength: String(MOST_TYPED), placeholder: 'What do you think? What should change?' });
    var instead = d.kind === 'words' ? h('textarea', { id: 'fb-instead', maxlength: String(MOST_TYPED), placeholder: 'The exact words you would like here' }) : null;
    box.value = d.comment || '';
    if (instead) { instead.value = d.suggested || ''; instead.style.minHeight = '64px'; }
    var save = function () { saveDraft(box, instead, err); };
    [box, instead].forEach(function (t) {
      if (t) t.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); } });
    });
    return [h('p', { class: 'small', text: d.id ? 'Changing your comment about:' : 'Your comment is about:' }),
      h('p', { class: 'old', text: about(d) }),
      h('label', {}, 'Your comment', box),
      instead ? h('label', {}, 'What should it say instead? (optional)', instead) : null,
      err,
      h('div', { class: 'row' }, h('button', { class: 'primary', type: 'button', text: 'Save comment', onclick: save }),
        h('button', { class: 'ghost', type: 'button', text: 'Cancel', onclick: cancelDraft }))];
  }
  function sendView() {
    var name = h('input', { type: 'text', id: 'fb-name', maxlength: '80', autocomplete: 'name' });
    name.value = reviewer;
    name.addEventListener('input', function () { reviewer = name.value.trim(); writeStore(NAME_KEY, reviewer); });
    var result = h('p', { class: 'note', role: 'status', id: 'fb-result' });
    result.style.display = 'none';
    var tell = function (text, good) { result.textContent = text; result.className = 'note' + (good ? ' done' : ''); result.style.display = ''; result.scrollIntoView({ block: 'nearest' }); };
    var preview = h('pre', { tabindex: '0' });
    var hold = h('div');
    var spread = SITE ? pagesListed().length : 1;
    return [h('p', { text: SITE ? 'You have ' + count(comments.length) + (spread > 1 ? ' on ' + spread + ' pages' : '') + '. Save them as one file, then send that file to whoever asked for your feedback.'
      : 'You have ' + count(comments.length) + '. Save them as a file, then send that file back to whoever sent you this page.' }),
      SITE ? h('p', { class: 'small', id: 'fb-privacy', text: 'The file quotes words from the pages you commented on. It never holds anything typed into a form. Nothing is sent until you send the file yourself.' }) : null,
      h('label', {}, 'Your name (optional)', name),
      h('div', { class: 'stack' },
        h('button', { class: 'primary', type: 'button', id: 'fb-save', text: 'Save feedback file', onclick: function () { saveFile(tell); } }),
        h('button', { class: 'ghost', type: 'button', id: 'fb-copy', text: 'Copy the text instead', onclick: function () { copyText(tell, hold); } }),
        h('button', { class: 'ghost', type: 'button', id: 'fb-mail', text: 'Send by email instead', onclick: function () { sendMail(tell); } })),
      result, hold,
      h('details', { ontoggle: function () { preview.textContent = readable().join('\n'); } }, h('summary', { text: 'See what will be sent' }), preview),
      h('button', { class: 'ghost', type: 'button', text: 'Back to my comments', onclick: function () { ui.view = 'list'; render(); heading.focus(); } })];
  }

  // ---------------------------------------------------------------- the feedback file

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function day(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  // What someone typed, laid out so that a line of theirs can never be read as the start of something else.
  function typed(text) { return String(text).replace(/\r?\n/g, '\n   | '); }
  // What goes into the file's data for one comment. `found` is whether its place was still on the page when saved.
  function exported(c, i) {
    var on = here(c);   // a comment made on another page of the site is written as it was last seen there
    var el = on && c.kind === 'thing' ? findThing(c.thing) : null, t = c.thing ? cleanThing(c.thing) : null, area = c.kind === 'area' ? cleanArea(c.area) : null;
    if (el) t.place = placeOf(el);
    if (on && area && areaBox(c).sure) area.on_page = within(areaBox(c), wholePage());   // where it is now
    if (!on) {
      return { area: area, id: c.id, number: i + 1, kind: c.kind, page: c.page.path, quote: c.kind === 'words' ? c.quote : null, before: c.kind === 'words' ? c.before : null,
        after: c.kind === 'words' ? c.after : null, thing: t, comment: c.comment, suggested: c.suggested || '', time: c.time, edited: c.edited || null,
        window_width: c.width || null, found: c.ok !== false };
    }
    return { area: area, page: SITE ? c.page.path : undefined, id: c.id, number: i + 1, kind: c.kind, quote: c.kind === 'words' ? c.quote : null, before: c.kind === 'words' ? c.before : null,
      after: c.kind === 'words' ? c.after : null, thing: t, comment: c.comment, suggested: c.suggested || '', time: c.time, edited: c.edited || null,
      window_width: c.width || null, found: c.kind === 'page' ? true : c.kind === 'words' ? !!locate(c) : c.kind === 'area' ? areaBox(c).sure : !!el };
  }
  // Where the page lives, when it is on the web: the site and the path only, never what follows a "?" or "#"
  // (which can hold private things), and never the place of a file on the person's own computer.
  function address() { return /^https?:$/.test(location.protocol) ? location.origin + location.pathname : ''; }
  // On a website: each page that has comments, in the order the comments are written in.
  function pagesListed() {
    var seen = {}, out = [];
    comments.forEach(function (c) {
      var p = c.page;
      if (!seen[p.path]) out.push(seen[p.path] = { path: p.path, title: p.title, id: p.id || null, file: p.file, address: addressOf(p) || null, revision: p.revision || null, comments: 0 });
      seen[p.path].comments++;
    });
    return out;
  }
  function data() {
    var out = { format: 'mockup-feedback', version: SITE ? 2 : VERSION,
      page: { id: PAGE_ID, title: pageTitle(), file: FILE, address: address() || null, revision: meta('mockup-feedback-version') || null },
      reviewer: reviewer, saved: new Date().toISOString(), window: { width: window.innerWidth, height: window.innerHeight },
      comments: comments.map(exported) };
    if (SITE) { out.site = { name: SITE_NAME || null, root: WEB ? ROOT : null }; out.pages = pagesListed(); }
    return out;
  }
  function aboutLine(c) { return c.kind === 'page' ? 'the whole page' : c.kind === 'words' ? 'the words "' + typed(c.quote) + '"' : c.kind === 'area' ? c.area.description : c.thing.description; }
  function readableSite() {
    var now = new Date(), pages = pagesListed(), n = 0, lines = ['FEEDBACK ON A WEBSITE', ''].concat(WEB ? ['Site:  ' + ROOT] : [], [
      'From:  ' + (reviewer || '(no name given)'),
      'Saved: ' + now.getDate() + ' ' + MONTHS[now.getMonth()] + ' ' + now.getFullYear() + ', ' + pad(now.getHours()) + ':' + pad(now.getMinutes()),
      'Comments: ' + comments.length + ', on ' + pages.length + (pages.length === 1 ? ' page' : ' pages'), '']);
    pages.forEach(function (p) {
      lines.push('PAGE: ' + (p.title || p.file) + ' (' + p.path + ')', '');
      comments.forEach(function (c) {
        if (c.page.path !== p.path) return;
        lines.push((++n) + '. About ' + aboutLine(c));
        if (c.kind === 'words' && c.thing && c.thing.description) lines.push('   (in ' + c.thing.description + ')');
        if (c.kind === 'area' && c.area.words) lines.push('   (it holds the words "' + clip(c.area.words, 120) + '")');
        if (c.comment) lines.push('   Comment: ' + typed(c.comment));
        if (c.suggested) lines.push('   Should say instead: ' + typed(c.suggested));
        lines.push('');
      });
    });
    return lines;
  }
  function readable() {
    if (SITE) return readableSite();
    var now = new Date(), lines = ['FEEDBACK ON A PAGE', '',
      'Page:  ' + pageTitle() + ' (' + FILE + ')'].concat(address() ? ['At:    ' + address()] : [], [
      'From:  ' + (reviewer || '(no name given)'),
      'Saved: ' + now.getDate() + ' ' + MONTHS[now.getMonth()] + ' ' + now.getFullYear() + ', ' + pad(now.getHours()) + ':' + pad(now.getMinutes()),
      'Comments: ' + comments.length, '']);
    comments.forEach(function (c, i) {
      lines.push((i + 1) + '. About ' + (c.kind === 'page' ? 'the whole page' : c.kind === 'words' ? 'the words "' + typed(c.quote) + '"' : c.kind === 'area' ? c.area.description : c.thing.description));
      if (c.kind === 'words' && c.thing && c.thing.description) lines.push('   (in ' + c.thing.description + ')');
      if (c.kind === 'area' && c.area.words) lines.push('   (it holds the words "' + clip(c.area.words, 120) + '")');
      if (c.comment) lines.push('   Comment: ' + typed(c.comment));
      if (c.suggested) lines.push('   Should say instead: ' + typed(c.suggested));
      lines.push('');
    });
    return lines;
  }
  function fileText() {
    // "-----" at the start of a typed line is written with its first dash as an escape, so the two marker lines
    // can each occur once only; a program reading the JSON gets the dashes back unchanged.
    var json = JSON.stringify(data(), null, 1).replace(/-----(BEGIN|END) MOCKUP/g, '\\u002d----$1 MOCKUP');
    return readable().concat(['----------------------------------------------------------------',
      'The rest of this file is the same feedback, written for a computer to read.',
      'Please leave it as it is.', BEGIN, json, END, '']).join('\n');
  }
  function slug(s) { return tidy(s).toLowerCase().replace(/[^a-z0-9À-￿]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, ''); }
  function fileName() {
    if (SITE) return ['feedback', slug(SITE_NAME || location.hostname) || 'site', slug(reviewer), day(new Date())].filter(Boolean).join('-') + '.txt';
    return ['feedback', slug(document.title) || slug(FILE.replace(/\.[a-z0-9]+$/i, '')) || 'page', slug(reviewer), day(new Date())].filter(Boolean).join('-') + '.txt';
  }
  function saveFile(tell) {
    var name = fileName();
    try {
      var url = URL.createObjectURL(new Blob([fileText()], { type: 'text/plain;charset=utf-8' }));
      var a = h('a', { href: url, download: name });
      a.style.display = 'none';
      ui_.appendChild(a);   // inside the tool, never in the page
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 10000);
      tell('Saved as ' + name + ', most likely in your Downloads folder. Send this file back to whoever sent you the page.', true);
    } catch (e) { tell('This browser would not save a file. Use "Copy the text instead", then paste it into an email or message.'); }
  }
  function copyText(tell, hold) {
    var text = fileText();
    var done = function () { tell('Copied. Paste it into an email or message to whoever sent you the page.', true); };
    var byHand = function () {
      hold.textContent = '';
      var t = hold.appendChild(h('textarea', { readonly: '', 'aria-label': 'Your feedback, to copy' }));
      t.value = text; t.focus(); t.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      if (ok) { hold.textContent = ''; done(); } else tell('Copy the text in the box below (it is all selected), then paste it into an email or message.');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, byHand);
    else byHand();
  }
  // The mail link, and whether everything fitted in it.
  function mailLink() {
    var full = fileText(), plain = readable().join('\n'), name = fileName(), whole = full.length <= MAIL_FITS;
    var bodyText = whole ? full : plain.length <= MAIL_FITS ? plain + '\n(The full details are in the feedback file, ' + name + '. Please attach it.)'
      : 'My feedback on "' + (SITE ? location.host || pageTitle() : pageTitle()) + '" is in the attached file, ' + name + '.';
    return { whole: whole, href: 'mailto:' + encodeURIComponent(meta('mockup-feedback-email') || opt('email') || '').replace(/%40/g, '@') +
      '?subject=' + encodeURIComponent('Feedback on ' + (SITE ? location.host || pageTitle() : pageTitle())) + '&body=' + encodeURIComponent(bodyText) };
  }
  function sendMail(tell) {
    var link = mailLink();
    try {
      var a = h('a', { href: link.href });
      a.style.display = 'none';
      ui_.appendChild(a); a.click(); a.remove();
    } catch (e) { /* no mail program: the line below still says what to do */ }
    tell(link.whole ? 'Your email program should open with your feedback in it. If nothing opens, save the feedback file and send that.'
      : 'Your email program should open. Your feedback is too long to fit in an email safely, so press "Save feedback file" as well and attach that file to the email.');
  }

  // ---------------------------------------------------------------- drawing it all

  function render() {
    var n = comments.length, showPanel = ui.open && !ui.mode;
    fab.textContent = '';
    add(fab, [bubble(), 'Give feedback', n ? h('b', { text: String(n) }) : null]);
    fab.setAttribute('aria-label', 'Give feedback' + (n ? ', ' + count(n) + ' so far' : ''));
    fab.className = 'fab' + (ui.side === 'left' ? ' left' : '');
    fab.style.display = ui.open || ui.mode ? 'none' : '';
    panel.className = 'panel' + (ui.side === 'left' ? ' left' : '');
    panel.style.display = showPanel ? '' : 'none';
    sayBox.className = 'say' + (ui.side === 'left' ? ' left' : '') + (showPanel ? ' up' : '');   // never over the panel
    moveBtn.textContent = ui.side === 'left' ? 'Move right' : 'Move left';
    hint.style.display = ui.mode ? '' : 'none';
    hintText.textContent = '';
    if (ui.mode === 'point') add(hintText, ['Click or tap what you want to comment on.', h('small', { text: 'Keyboard: Tab to move, Enter to choose, Esc to stop.' })]);
    if (ui.mode === 'area') add(hintText, ['Drag a box round what you mean.', h('small', { text: 'Keyboard: arrow keys move a box, Shift and arrows size it, Enter to choose, Esc to stop.' })]);
    if (ui.mode === 'words') add(hintText, ['Select the words you mean, then press "Comment on this".']);
    dock();
    if (showPanel) {
      heading.textContent = ui.view === 'edit' ? (ui.draft && ui.draft.id ? 'Change your comment' : 'Add a comment') : ui.view === 'send' ? 'Finish and send' : 'Your feedback';
      body.textContent = '';
      add(body, ui.view === 'edit' ? editView() : ui.view === 'send' ? sendView() : listView());
      body.scrollTop = 0;
      foot.textContent = '';
      foot.style.display = ui.view === 'list' && n ? '' : 'none';
      if (ui.view === 'list' && n) add(foot, h('button', { class: 'primary', type: 'button', id: 'fb-finish', text: 'Finish and send', onclick: function () { ui.view = 'send'; say(''); render(); heading.focus(); } }));
    }
    sync();
  }

  // For reading feedback back: where a comment taken from a feedback file is on the page as it is now, found
  // with the same code that finds a person's own comments again. Nothing is kept and nothing is drawn.
  function whereNow(c) {
    c = cleanComment(c);
    if (!c) return null;
    var el = null, box = null, found = true, span = null;
    if (c.kind === 'words') {
      var range = locate(c);
      found = !!range;
      if (range) { el = blockOf(range.startContainer.parentElement) || document.body; box = range.getBoundingClientRect(); span = spanOf(range); }
    } else if (c.kind === 'thing') { el = findThing(c.thing); found = !!el; box = el ? el.getBoundingClientRect() : null; }
    else if (c.kind === 'area') { box = areaBox(c); found = box.sure; el = findThing(c.thing); }
    var bp = el ? el.closest('[data-bp]') : null;
    return { kind: c.kind, found: found, hidden: !!el && !shown(el), path: el ? pathOf(el) : '', tag: el ? el.localName : '',
      bp: bp ? bp.getAttribute('data-bp') : null, description: el && c.kind !== 'area' ? describe(el) : '', heading: el ? headingNear(el) : '',
      place: box ? within(box, wholePage()) : null, span: span ? [span.from, span.to] : null };
  }

  // For tests and for other tools. Nothing here is needed to use the button.
  window.__mockupFeedback = {
    version: VERSION,
    comments: function () { return comments.map(exported); },   // as they would be written into the file
    data: data,                                                 // the whole of the file's data block
    fileText: fileText,                                         // exactly what "Save feedback file" writes
    fileName: fileName,
    mailLink: function () { return mailLink().href; },
    find: function (list) { return (Array.isArray(list) ? list : []).map(whereNow); },   // where comments read from a file are now
    clear: function () { comments = []; ui.sel = null; ui.draft = null; ui.view = 'list'; persist(); render(); },
    open: function () { openPanel(); },
    close: function () { closePanel(); },
    toggle: function () { if (ui.open) closePanel(); else openPanel(); },                // what pressing the bookmark again does
    site: SITE,                                                                          // true on a website: comments are kept for every page
    page: function () { return PAGE ? PAGE.path : null; },
    stop: function () { stopAll(); }
  };

  // Take the tool off the page altogether, and forget that this browser was asked. Comments already made are
  // kept in the browser, so opening the link again carries on where the person left off.
  function stopAll() {
    if (INVITED) { try { localStorage.removeItem(FLAG); } catch (e) { /* nothing was kept */ } }
    heard.forEach(function (x) { x[0].removeEventListener(x[1], x[2], x[3]); });
    heard = [];
    clearInterval(timer); clearTimeout(placing); clearTimeout(sayTimer); clearTimeout(offering);
    if (watcher) watcher.disconnect();
    if (host.parentNode) host.parentNode.removeChild(host);
    try { delete window.__mockupFeedback; } catch (e) { window.__mockupFeedback = undefined; }
  }

  function start() {
    restore();
    document.documentElement.appendChild(host);
    // the page's words are read once and read again only when the page changes
    // (the page's body only: the tool's own element stands outside it, so the tool never watches itself)
    if (window.MutationObserver) { watcher = new MutationObserver(changed); watcher.observe(document.body, { subtree: true, childList: true, characterData: true }); }
    listen(window, 'scroll', queueSync, true);
    listen(window, 'resize', function () { dock(); queueSync(); });
    timer = setInterval(tick, 500);   // menus, pop-ups and bars that appear later; and, on a website, a page that became another
    if (SITE) {
      // a page that changes its address without loading again: looked for after anything that could have caused it.
      // The site's own history functions are left untouched.
      ['popstate', 'hashchange'].forEach(function (type) { listen(window, type, soon); });
      listen(window, 'click', soon, true);
      // comments added in another tab of the same site
      listen(window, 'storage', function (e) { if (e.key === KEY && !(ui.open && ui.view === 'edit')) { restore(); render(); } });
      seekStart();
    }
    // with nowhere to keep them, comments not yet saved to a file would be lost without a word
    listen(window, 'beforeunload', function (e) { if (!storeOK && comments.length) { e.preventDefault(); e.returnValue = ''; } });
    render();
    if (getComputedStyle(fab).position !== 'fixed') {
      // only in a browser without constructed stylesheets, on a site whose policy also refuses a <style> element
      fab.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2;padding:12px 18px;border:2px solid #fff;border-radius:999px;background:#111827;color:#fff;font:600 16px system-ui,sans-serif';
      if (window.console) console.warn('mockup-feedback: this site\'s Content-Security-Policy blocked the tool\'s styles. Allow them with style-src \'unsafe-inline\', or put the page\'s nonce on the script tag.');
    }
    if (BOOKMARK) say('Press "Give feedback" to comment on this page.', 6000);
    seekStep();
  }
  if (document.readyState === 'loading') listen(document, 'DOMContentLoaded', start);
  else start();
})();
