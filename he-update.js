/**
 * ሀላል ኤሌክትሮኒክስ — 🔄 አዲስ ስሪት ማሳወቂያ
 * አዲስ ኮድ ሲሰማራ (deploy) የተከፈተው/የተጫነው App ራሱ ይፈትሻል፤ አዲስ ስሪት ካለ
 * በራሱ ይታደሳል (ቁልፍ የለም)። እየተሞላ ያለ ነገር ካለ እስኪላክ ወይም እስኪጸዳ ይጠብቃል።
 * ምንም የስሪት ቁጥር መቀየር አያስፈልግም — የገጹን ፋይል አሻራ (ETag/Last-Modified) በማነጻጸር ነው የሚያውቀው።
 */
(function () {
    'use strict';
    if (window.__heUpdateInit) return; window.__heUpdateInit = true;

    var FILES = [location.pathname.split('/').pop() || 'index.html', 'he-common.js', 'service-worker.js'];
    var CHECK_EVERY = 5 * 60 * 1000;   // በየ 5 ደቂቃው
    var MIN_GAP = 60 * 1000;           // ከአንድ ፍተሻ በኋላ ቢያንስ 1 ደቂቃ
    var LATER_MS = 30 * 60 * 1000;     // «በኋላ» ካለ ከ 30 ደቂቃ በኋላ ድጋሜ ያሳያል
    var base = null, lastCheck = 0, updating = false, laterUntil = 0, shown = false, busy = false;

    function sigOf(url) {
        return fetch(url + (url.indexOf('?') < 0 ? '?' : '&') + '_hv=' + Date.now(), { method: 'HEAD', cache: 'no-store' })
            .then(function (r) {
                if (!r.ok) return null;
                var s = (r.headers.get('etag') || '') + '|' + (r.headers.get('last-modified') || '') + '|' + (r.headers.get('content-length') || '');
                if (s === '||') return null;
                return s;
            }).catch(function () { return null; });
    }
    function sigAll() {
        return Promise.all(FILES.map(sigOf)).then(function (a) { return a.some(function (x) { return x; }) ? a.join('#') : null; });
    }

    // ✅ በራሱ ይታደሳል — ግን እየተሞላ ያለ ነገር እንዳይጠፋ፦ ገጹ ሲደበቅ ወይም ምንም ሳይጻፍ ሲቆም ብቻ
    var lastTouch = 0, touched = false;
    ['input', 'change'].forEach(function (n) { document.addEventListener(n, function (e) { if (e.isTrusted) { touched = true; lastTouch = Date.now(); } }, true); });
    ['pointerdown', 'keydown', 'scroll'].forEach(function (n) { document.addEventListener(n, function () { lastTouch = Date.now(); }, true); });
    function unsent() {   // ተጠቃሚው የጻፈው ገና በቦክሱ ውስጥ አለ
        if (!touched) return false;
        return Array.prototype.some.call(document.querySelectorAll('textarea, input'), function (x) {
            if (/^(hidden|button|submit|search|password|range|color)$/.test(x.type) || !x.getClientRects().length) return false;
            if (x.type === 'file') return !!(x.files && x.files.length);
            if (x.type === 'checkbox' || x.type === 'radio') return x.checked !== x.defaultChecked;
            return x.value !== x.defaultValue;
        });
    }
    function tryUpdate() {
        var typing = !document.hidden && /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
        var idle = document.hidden || Date.now() - lastTouch > 20000;
        if (!typing && idle && !unsent() && navigator.onLine !== false) { doUpdate(); return; }
        setTimeout(tryUpdate, 10000);
    }
    function newVersion() {
        if (shown) return;
        shown = true;
        document.addEventListener('visibilitychange', function () { if (document.hidden && !unsent()) doUpdate(); });
        tryUpdate();
    }

    function doUpdate() {
        if (updating) return;
        updating = true;
        var p = [];
        try { if (window.caches) p.push(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); })); } catch (e) {}
        try {
            if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations)
                p.push(navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.update().catch(function () {}); })); }));
        } catch (e) {}
        // የአሳሹ HTTP መሸጎጫ ውስጥ ያለውን የድሮ ፋይል ለማደስ
        FILES.forEach(function (f) { p.push(fetch(f, { cache: 'reload' }).catch(function () {})); });
        var done = false;
        function go() { if (done) return; done = true; location.reload(); }
        Promise.all(p).then(go, go);
        setTimeout(go, 6000);
    }

    function check(force) {
        var now = Date.now();
        if (busy || shown || document.hidden) return;
        if (!force && (now - lastCheck < MIN_GAP || now < laterUntil)) return;
        busy = true; lastCheck = now;
        sigAll().then(function (s) {
            busy = false;
            if (!s) return;
            if (base === null) { base = s; return; }
            if (s !== base) newVersion();
        }).catch(function () { busy = false; });
    }

    function start() {
        sigAll().then(function (s) { if (s) base = s; });
        setInterval(function () { check(false); }, CHECK_EVERY);
        document.addEventListener('visibilitychange', function () { if (!document.hidden) check(false); });
        window.addEventListener('online', function () { check(false); });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

/* 🔔 ገጹ ክፍት ሲሆን የሚታይ ማሳወቂያ — ሲነኩት ይዘጋል፣ ራሱም ከ8 ሰከንድ በኋላ ይዘጋል (በስክሪኑ ላይ እንዳይቆይ) */
window.heShowNotif = function (title, opts) {
    try {
        if (!('Notification' in window) || Notification.permission !== 'granted') return null;
        var o = opts || {};
        if (!o.tag) o.tag = 'he-' + Date.now();
        var n = new Notification(title, o);
        n.onclick = function () { try { n.close(); } catch (e) {} try { window.focus(); } catch (e) {} };
        setTimeout(function () { try { n.close(); } catch (e) {} }, 8000);
        return n;
    } catch (e) { return null; }
};
