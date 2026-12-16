/* mockup-feedback-loader 1
   For a working website. Ordinary visitors run these few lines and nothing else: the feedback tool itself
   (mockup-feedback.js) is fetched only for someone who opened the feedback link, or who opened it earlier
   in this browser. Load this file, or paste it inline, with the tool's address on the tag:
     <script src="/mockup-feedback-loader.js" data-feedback-src="/mockup-feedback.js"></script>
   data-feedback-key, data-feedback-site and the tool's other data-feedback-... settings go on this same
   tag and are handed on. See references/feedback-on-a-live-site.md. */
(function () {
  var me = document.currentScript, on = false;
  if (!me) return;
  var src = me.getAttribute('data-feedback-src'), word = (me.getAttribute('data-feedback-key') || '').trim() || 'on';
  var site = (me.getAttribute('data-feedback-site') || '').trim().slice(0, 80);
  var m = /[?&#]feedback=([^&#]*)/.exec(location.search + location.hash);
  try { on = !!m && decodeURIComponent(m[1]) === word; } catch (e) { on = false; }
  try { on = on || localStorage.getItem('mockup-feedback:on' + (site ? ':' + site : '')) === word; } catch (e) { /* a browser that keeps nothing */ }
  if (!on || !src) return;
  var s = document.createElement('script'), a = me.attributes;
  for (var i = 0; i < a.length; i++) if (/^data-feedback-/.test(a[i].name) && a[i].name !== 'data-feedback-src') s.setAttribute(a[i].name, a[i].value);
  s.setAttribute('data-feedback', 'invited');
  if (me.nonce) s.setAttribute('nonce', me.nonce);
  try {   // a site that asks for Trusted Types: the address is the one its own page gave, passed through unchanged
    if (window.trustedTypes && trustedTypes.createPolicy) src = trustedTypes.createPolicy('mockup-feedback', { createScriptURL: function (u) { return u; } }).createScriptURL(src);
  } catch (e) { /* the site does not allow this policy name: the plain address is tried */ }
  s.src = src;
  (document.head || document.documentElement).appendChild(s);
})();
