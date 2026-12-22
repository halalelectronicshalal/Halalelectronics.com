/* 📜 he-agree.js — «የሥራ መመሪያና የሥነ-ምግባር ደንብ» ስምምነት (ከአድሚን በስተቀር ለሁሉም ሰራተኛ)
 *  • በሁሉም የሰራተኛ ገጾች (technician / operator / new-orders / new-entry / finance) ይካተታል:
 *      <script src="he-agree.js" defer></script>   (</body> ከመዘጋቱ በፊት)
 *  • ጽሁፉ፣ የሚታይበት ሰዓት፣ ማብሪያው እና ስሪቱ በአድሚን «ሴቲንግ» ውስጥ ይቀመጣሉ → settings/code_of_conduct
 *      { enabled, title, text, showAt (ms፤ 0 = ወዲያው), version }
 *  • ሰራተኛው የዚህን ስሪት ስምምነት ካላደረገ (እና showAt ካለፈ) ሙሉ ማያ ጽሁፉን ያሳያል።
 *    እያንዳንዱ አንቀጽ ከስሩ የራሱ «✅» አለው፤ ሁሉም ✅ ከሆኑ በኋላ ብቻ በመጨረሻ ያለው «🤝» ይከፈታል።
 *  • በ «+» የሚጀምር መስመር = አዲስ የተጨመረ ህግ። ከዚህ በፊት (ስሪት ≥ 1) የተስማማ ሰራተኛ የ «+» መስመሮችን ብቻ ያያል፤
 *    ገና ያልተስማማ ሰራተኛ ሁሉንም ያያል («+» ይወገዳል፣ በ 🆕 ይተካል)።
 *  • 🤝 ሲነካ staff/<id> ላይ conductAgreedVersion + conductAgreedAt ይጻፋል → ከዚያ በኋላ በየትኛውም ገጽ/ስልክ አይታይም።
 *  • አድሚን «ለሁሉም እንደገና አሳይ» ሲነካ ስሪቱ ይጨምራል → ሁሉም አንዴ እንደገና ይስማማሉ። አድሚን (role=admin) አይታይም። */
(function () {
  'use strict';
  var curId = null, unsubStaff = null, unsubCfg = null, cfg = undefined, me = undefined;
  var overlay = null, shownKey = '', ticker = null, busy = false;
  var MIN_GAP_MS = 3000;   // በእያንዳንዱ ✅ መካከል ዝቅተኛ የንባብ ጊዜ (3 ሰከንድ)

  // ዳታቤዙ (rules) መጻፍ ከከለከለ ሰራተኛው እንዳይቆም — ስምምነቱ በዚህ ስልክ ላይ ይታወሳል
  function localOk(id) { try { return Number(localStorage.getItem('he_conduct_' + id)) || 0; } catch (e) { return 0; } }
  // 🖥️ Firestore ሩልስ ከከለከለ በ Worker በኩል ይመዘገባል — አድሚን እንዲያየው፣ በሌላ ስልክም እንዳይጠየቅ
  function saveViaWorker(id, v) {
    var token = null;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf('he_session_') !== 0) continue;
        var s = JSON.parse(localStorage.getItem(k) || 'null');
        if (s && s.token && s.staff && String(s.staff.id) === id && s.exp * 1000 > Date.now()) { token = s.token; break; }
      }
    } catch (e) {}
    if (!token) return Promise.resolve(false);
    return fetch('https://halalelectronics.ashenafi6275.workers.dev/acceptConduct', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token }, body: JSON.stringify({ version: v })
    }).then(function (r) { return r.json(); }).then(function (r) { return !!(r && r.ok); }).catch(function () { return false; });
  }
  var synced = '';   // በዚህ ስልክ ብቻ የቀረ ስምምነት ወደ ዳታቤዝ አንዴ እንደገና ይላካል
  function syncLocal() {
    var v = localOk(curId), key = curId + '|' + v;
    if (!v || !me || (Number(me.conductAgreedVersion) || 0) >= v || synced === key) return;
    synced = key; saveViaWorker(curId, v);
  }
  function sessionId() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf('he_session_') !== 0) continue;
        var s = JSON.parse(localStorage.getItem(k) || 'null');
        if (!s || !s.staff || !s.staff.id || !s.exp || s.exp * 1000 < Date.now()) continue;
        if (s.staff.role === 'admin') continue;   // አድሚን አይታይም
        return String(s.staff.id);
      }
    } catch (e) {}
    return null;
  }
  function hash(t) { var h = 0; for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return h; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function hide() {
    if (ticker) { clearInterval(ticker); ticker = null; }
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null; shownKey = '';
    try { document.documentElement.style.overflow = ''; } catch (e) {}
  }

  function needAgree() {
    if (!curId || cfg === undefined || me === undefined) return false;   // ገና አልተጫነም — አይታይም
    if (!cfg || cfg.enabled !== true || !String(cfg.text || '').trim()) return false;
    if (!me) return false;                                               // የሰራተኛ መዝገብ የለም
    if ((Number(cfg.showAt) || 0) > Date.now()) return false;            // አድሚን ባስቀመጠው ሰዓት ገና አልደረሰም
    var v = Number(cfg.version) || 1;
    return Math.max(Number(me.conductAgreedVersion) || 0, localOk(curId)) < v;
  }

  // ጽሁፉን ወደ መስመሮች ይከፍላል፦ title / head / sub / lead / clause(✅ ያለው) / gap
  function parse(text) {
    var raw = String(text).split('\n'), items = [], seenHead = false, carryNew = false;
    var nextNonBlank = function (i) { for (var k = i + 1; k < raw.length; k++) if (raw[k].trim()) return raw[k].replace(/^\s*\+\s*/, '').trim(); return ''; };
    for (var i = 0; i < raw.length; i++) {
      var r = raw[i].replace(/\s+$/, ''), isNew = /^\s*\+/.test(r), t = r.replace(/^\s*\+\s*/, '').trim();
      if (!t) { items.push({ k: 'gap' }); continue; }
      var head = (/^\d{1,2}\.\s/.test(t) || /^መግቢያ\s*$/.test(t)) && t.length < 90;
      if (/^⸻+$/.test(t)) { items.push({ k: 'rule' }); continue; }
      if (head) { seenHead = true; items.push({ k: 'head', t: t }); continue; }
      if (!seenHead) { items.push({ k: 'title', t: t }); continue; }
      if (/^\d{1,2}\.\d{1,2}\s/.test(t) && !/[።.፦:]$/.test(t) && t.length < 70 && !/^\d{1,2}\.\d{1,2}\s/.test(nextNonBlank(i))) {
        items.push({ k: 'sub', t: t, n: isNew }); carryNew = carryNew || isNew; continue;
      }
      if (/[፦:]$/.test(t)) { items.push({ k: 'lead', t: t, n: isNew }); continue; }
      items.push({ k: 'clause', t: t, n: isNew || carryNew }); carryNew = false;
    }
    return items;
  }
  // ከዚህ በፊት የተስማማ ሰራተኛ → «+» መስመሮች ብቻ (ከክፍሉ ርዕስ ጋር)
  function onlyNew(items) {
    var out = [], head = null, headDone = false, sub = null;
    items.forEach(function (it) {
      if (it.k === 'head') { head = it; headDone = false; sub = null; return; }
      if (it.k === 'sub') { sub = it; return; }
      if (it.k === 'clause' && it.n) {
        if (head && !headDone) { out.push({ k: 'gap' }); out.push(head); headDone = true; }
        if (sub) { out.push(sub); sub = null; }
        out.push(it);
      } else if (it.k !== 'gap') { if (it.k === 'clause') sub = null; }
    });
    return out;
  }
  function hasNew(items) { return items.some(function (it) { return it.n && it.k === 'clause'; }); }

  function show() {
    var v = Number(cfg.version) || 1;
    var items = parse(cfg.text);
    var partial = (Number(me.conductAgreedVersion) || 0) > 0 && hasNew(items);
    if (partial) items = onlyNew(items);
    var key = curId + '|' + v + '|' + String(cfg.text).length + '|' + hash(String(cfg.text)) + '|' + (partial ? 'p' : 'f');
    if (overlay && shownKey === key) return;
    hide(); shownKey = key;
    var total = items.filter(function (it) { return it.k === 'clause'; }).length, done = 0, n = 0;
    var body = items.map(function (it) {
      if (it.k === 'gap') return '<div style="height:8px"></div>';
      if (it.k === 'rule') return '<div style="height:1px;background:rgba(255,255,255,.15);margin:10px 0;"></div>';
      if (it.k === 'title') return '<div style="text-align:center;font-weight:800;color:#fff;font-size:17px;">' + esc(it.t) + '</div>';
      if (it.k === 'head') return '<div style="font-weight:800;margin-top:14px;color:#fff;font-size:16px;">' + esc(it.t) + '</div>';
      if (it.k === 'sub') return '<div style="font-weight:700;margin-top:10px;color:#e2e8f0;">' + esc(it.t) + '</div>';
      if (it.k === 'lead') return '<div style="margin-top:6px;">' + esc(it.t) + '</div>';
      var id = 'heAgreeChk' + (n++);
      return '<div class="heAgreeClause" style="margin:8px 0 12px;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);">' +
        '<div>' + (it.n ? '<span style="background:#f59e0b;color:#111;border-radius:6px;padding:1px 6px;font-size:12px;font-weight:800;margin-right:6px;">🆕</span>' : '') + esc(it.t) + '</div>' +
        '<label for="' + id + '" style="display:flex;align-items:center;gap:8px;margin-top:8px;cursor:pointer;font-size:14px;color:#cbd5e1;user-select:none;">' +
          '<input type="checkbox" id="' + id + '" class="heAgreeChk" style="width:22px;height:22px;accent-color:#16A34A;cursor:pointer;"> <span>✅ አንብቤ ተረድቻለሁ</span></label></div>';
    }).join('');
    overlay = document.createElement('div');
    overlay.id = 'heAgreeOverlay';
    overlay.setAttribute('style', 'position:fixed;inset:0;z-index:2147483646;background:rgba(15,23,42,.99);color:#e5e7eb;display:flex;flex-direction:column;font-family:system-ui,sans-serif;');
    overlay.innerHTML =
      '<div style="padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.12);text-align:center;">' +
        '<div style="font-size:22px;font-weight:800;color:#fff;">📜 ' + esc(cfg.title || 'የሥራ መመሪያና የሥነ-ምግባር ደንብ') + '</div>' +
        '<div style="font-size:13px;opacity:.85;margin-top:4px;">' + (partial ? '🆕 አዲስ የተጨመሩ ህጎች ብቻ — ' : '') + 'እያንዳንዱን አንቀጽ አንብበው ✅ ያድርጉ፤ ሁሉንም ሲጨርሱ 🤝 ይከፈታል</div>' +
      '</div>' +
      '<div id="heAgreeText" style="flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:16px 18px;font-size:15px;line-height:1.75;max-width:760px;width:100%;margin:0 auto;box-sizing:border-box;">' + body + '</div>' +
      '<div style="padding:12px 16px;border-top:1px solid rgba(255,255,255,.12);text-align:center;">' +
        '<div id="heAgreeMsg" style="font-size:13px;margin-bottom:8px;min-height:18px;"></div>' +
        '<button id="heAgreeBtn" disabled style="padding:13px 28px;border:0;border-radius:12px;font-size:17px;font-weight:800;cursor:pointer;background:#475569;color:#fff;min-width:240px;">⏳</button>' +
      '</div>';
    (document.body || document.documentElement).appendChild(overlay);
    try { document.documentElement.style.overflow = 'hidden'; } catch (e) {}

    var btn = overlay.querySelector('#heAgreeBtn'), msg = overlay.querySelector('#heAgreeMsg');
    var chks = overlay.querySelectorAll('.heAgreeChk');
    function paint() {
      done = 0; for (var i = 0; i < chks.length; i++) if (chks[i].checked) done++;
      if (busy) return;
      if (done < total) { btn.disabled = true; btn.style.background = '#475569'; btn.textContent = '✅ ' + done + ' / ' + total + ' — ሁሉንም ✅ ያድርጉ'; }
      else { btn.disabled = false; btn.style.background = '#16A34A'; btn.textContent = '🤝 ተስማምቻለሁ — ወደ ስራ ግባ'; msg.textContent = ''; }
    }
    // ⏱️ ቶሎ ቶሎ ✅ እንዳይደረግ — በእያንዳንዱ ✅ መካከል ቢያንስ MIN_GAP_MS ማንበቢያ ጊዜ (የመጀመሪያው ከማያው መታየት ጀምሮ)
    var lastTick = Date.now(), warnT = null;
    function warn(waitMs) {
      msg.style.color = '#fbbf24';
      msg.textContent = '📖 በቅድሚያ አንቀጹን በደንብ ያንብቡ';
      if (warnT) clearTimeout(warnT);
      warnT = setTimeout(function () { if (msg.style.color === 'rgb(251, 191, 36)') msg.textContent = ''; }, 2500);
    }
    for (var c = 0; c < chks.length; c++) chks[c].addEventListener('change', function (ev) {
      var el = ev.target;
      if (el.checked) {
        var wait = MIN_GAP_MS - (Date.now() - lastTick);
        if (wait > 0) { el.checked = false; warn(wait); paint(); return; }   // ቶሎ ነክቷል → አይቆጠርም
        lastTick = Date.now();
      }
      paint();
    });
    paint();
    btn.onclick = function () {
      if (busy || btn.disabled || done < total) return;
      busy = true; btn.disabled = true; btn.textContent = '⏳ በመመዝገብ ላይ…'; msg.textContent = '';
      try {
        firebase.firestore().collection('staff').doc(curId).update({ conductAgreedVersion: v, conductAgreedAt: Date.now() }).then(function () {
          busy = false;
          if (me) me.conductAgreedVersion = v;
          hide();
        }).catch(function (e) {
          var id = curId;
          saveViaWorker(id, v).then(function (saved) {
            busy = false;
            if (saved || /permission/i.test(String(e && (e.code || e.message)))) {
              if (!saved) { try { localStorage.setItem('he_conduct_' + id, String(v)); } catch (x) {} synced = id + '|' + v; }
              if (me) me.conductAgreedVersion = v;
              hide(); return;
            }
            msg.style.color = '#fca5a5';
            msg.textContent = '❌ አልተመዘገበም — በይነመረብዎን ያረጋግጡና እንደገና ይሞክሩ';
            paint();
          });
        });
      } catch (e) { busy = false; msg.textContent = '❌ እንደገና ይሞክሩ'; paint(); }
    };
  }

  function apply() { if (curId && me) syncLocal(); if (needAgree()) show(); else hide(); }

  function stop() {
    try { if (unsubStaff) unsubStaff(); } catch (e) {} try { if (unsubCfg) unsubCfg(); } catch (e) {}
    unsubStaff = null; unsubCfg = null; cfg = undefined; me = undefined;
  }

  function listen(id) {
    try {
      if (!window.firebase || !firebase.firestore) return false;
      var db = firebase.firestore();
      unsubCfg = db.collection('settings').doc('code_of_conduct').onSnapshot(function (s) { cfg = s.exists ? s.data() : null; apply(); },
        function () { try { if (unsubCfg) unsubCfg(); } catch (e) {} unsubCfg = null; curId = null; });
      unsubStaff = db.collection('staff').doc(id).onSnapshot(function (s) { me = s.exists ? s.data() : null; apply(); },
        function () { try { if (unsubStaff) unsubStaff(); } catch (e) {} unsubStaff = null; curId = null; });
      return true;
    } catch (e) { return false; }
  }

  function check() {
    var id = sessionId();
    if (id === curId) return;
    stop(); hide(); curId = id;
    if (id && !listen(id)) curId = null;   // firebase ገና ካልተጫነ በቀጣዩ ፍተሻ ይሞክራል
  }

  check();
  setInterval(function () { check(); if (curId && cfg !== undefined && me !== undefined) apply(); }, 4000);   // የ showAt ሰዓት ሲደርስ ራሱ ይታያል
})();
