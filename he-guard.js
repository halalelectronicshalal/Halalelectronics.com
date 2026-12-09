/* 🛡️ he-guard.js — አድሚን ገጽን «ለጊዜው ሲያግድ» ሰራተኛው ገጹን እንዳይጠቀም ሙሉ ማያ ይሸፍናል።
 *  • በሁሉም የሰራተኛ ገጾች (technician / operator / new-orders / finance / new-entry / staff) ይካተታል:
 *      <script src="he-guard.js" defer></script>   (</body> ከመዘጋቱ በፊት)
 *  • የሰራተኛው የራሱ መዝገብ (staff/<id>) ላይ pageBlocked === true (እና pageBlockedUntil ካለፈ በኋላ ራሱ ይከፈታል)
 *  • አድሚን ገጽ ላይ አይሰራም (admin session ይዘለላል)።
 *  • ተጨማሪ ንባብ፦ አንድ ሰነድ (የራሱ) ብቻ — በዳታ ለውጥ ብቻ ይደርሳል። */
(function () {
  'use strict';
  var curId = null, unsub = null, overlay = null, expireTimer = null;

  function sessionIds() {
    var out = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf('he_session_') !== 0) continue;
        var s = JSON.parse(localStorage.getItem(k) || 'null');
        if (!s || !s.staff || !s.staff.id || !s.exp || s.exp * 1000 < Date.now()) continue;
        if (s.staff.role === 'admin') continue;   // አድሚን አይታገድም
        out.push(String(s.staff.id));
      }
    } catch (e) {}
    return out;
  }

  function hide() {
    if (expireTimer) { clearTimeout(expireTimer); expireTimer = null; }
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null;
    try { document.documentElement.style.overflow = ''; } catch (e) {}
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function show(d) {
    var until = Number(d.pageBlockedUntil) || 0;
    var reason = d.pageBlockReason ? '<p style="margin:10px 0 0;font-size:15px;opacity:.9;">ምክንያት፦ ' + esc(d.pageBlockReason) + '</p>' : '';
    var untilTxt = '';
    if (until) { try { untilTxt = '<p style="margin:10px 0 0;font-size:14px;opacity:.8;">እስከ ' + esc(new Date(until).toLocaleString()) + ' ድረስ</p>'; } catch (e) {} }
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'heGuardOverlay';
      overlay.setAttribute('style', 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,.98);color:#fff;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;font-family:system-ui,sans-serif;');
      (document.body || document.documentElement).appendChild(overlay);
      try { document.documentElement.style.overflow = 'hidden'; } catch (e) {}
    }
    overlay.innerHTML = '<div style="max-width:420px;"><div style="font-size:54px;">⛔</div><h2 style="margin:10px 0 0;font-size:22px;">ገጽዎ ለጊዜው ታግዷል</h2>' +
      '<p style="margin:12px 0 0;font-size:16px;">ስራ ለመስራት አድሚኑን ያናግሩ።</p>' + reason + untilTxt +
      '<button onclick="location.reload()" style="margin-top:22px;padding:10px 22px;border:0;border-radius:10px;background:#2563EB;color:#fff;font-size:15px;cursor:pointer;">🔄 እንደገና ሞክር</button></div>';
    if (expireTimer) clearTimeout(expireTimer);
    if (until) expireTimer = setTimeout(function () { apply(d); }, Math.max(1000, until - Date.now() + 500));
  }

  function apply(d) {
    var blocked = !!d && d.pageBlocked === true && (!Number(d.pageBlockedUntil) || Number(d.pageBlockedUntil) > Date.now());
    if (blocked) show(d); else hide();
  }

  function listen(id) {
    try {
      if (!window.firebase || !firebase.firestore) return false;
      unsub = firebase.firestore().collection('staff').doc(id).onSnapshot(function (snap) {
        apply(snap.exists ? snap.data() : null);
      }, function () {
        // ፈቃድ/አውታረ መረብ ጊዜያዊ ስህተት — ማዳመጫው ስለተቋረጠ በቀጣዩ ፍተሻ እንደገና ይጀምራል
        try { if (unsub) unsub(); } catch (e) {}
        unsub = null; curId = null;
      });
      return true;
    } catch (e) { return false; }
  }

  function check() {
    var id = sessionIds()[0] || null;
    if (id === curId) return;
    try { if (unsub) unsub(); } catch (e) {}
    unsub = null; curId = id; hide();
    if (id && !listen(id)) curId = null;   // firebase ገና ካልተጫነ በቀጣዩ ፍተሻ ይሞክራል
  }

  check();
  setInterval(check, 4000);
})();
