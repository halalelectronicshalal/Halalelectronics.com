/* 🆔 የስራ ኮድ — አንድ ስራ ከተፈጠረ በኋላ እስከ መጨረሻው አንድ ኮድ ብቻ ይታያል።
   ሐ/መ ሲጸድቁ ለሚፈጠረው ተያያዥ ትዕዛዝ የመጀመሪያው ስራ ኮድ (rootId) ይወርሳል፤ እዚህ ሁሉም ቦታ የሚታየው ያ ኮድ ነው። */
(function () {
  var _c = { arr: null, len: -1, map: null };
  function orders() {
    var out = [];
    try { if (typeof allOrders !== 'undefined' && allOrders && allOrders.length) out = out.concat(allOrders); } catch (e) {}
    try { if (typeof myOrders !== 'undefined' && myOrders && myOrders.length) out = out.concat(myOrders); } catch (e) {}
    return out;
  }
  function mapOf() {
    var a = null, b = null, la = -1, lb = -1;
    try { a = (typeof allOrders !== 'undefined') ? allOrders : null; la = a ? a.length : -1; } catch (e) {}
    try { b = (typeof myOrders !== 'undefined') ? myOrders : null; lb = b ? b.length : -1; } catch (e) {}
    if (_c.map && _c.a === a && _c.b === b && _c.la === la && _c.lb === lb) return _c.map;
    var m = {}, list = orders();
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id) m[list[i].id] = list[i];
    _c = { map: m, a: a, b: b, la: la, lb: lb };
    return m;
  }
  /** የስራው ሙሉ root id (የመጀመሪያው ስራ doc id) */
  window.heJobRoot = function (x) {
    try {
      var m = mapOf(), o = (x && typeof x === 'object') ? x : null, id = o ? o.id : String(x || '');
      if (!o) o = m[id] || null;
      var cur = o, rid = (o && o.rootId) || '';
      for (var i = 0; i < 6 && !rid && cur && cur.rescheduledFrom && cur.rescheduledFrom !== cur.id; i++) {
        var p = m[cur.rescheduledFrom];
        if (!p) { rid = String(cur.rescheduledFrom); break; }
        if (p.rootId) { rid = p.rootId; break; }
        cur = p; rid = p.rescheduledFrom ? '' : p.id;
      }
      return String(rid || id || '').replace(/^(corr_)+/, '');   // 🛠️ እርማት የመጀመሪያውን ኮድ ይይዛል
    } catch (e) { return String((x && x.id) || x || ''); }
  };
  window.heJobCode = function (x, n) { return window.heJobRoot(x).substring(0, n || 8); };
})();
