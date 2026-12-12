/* he-once.js — 🔒 አንድ ትዕዛዝ አንድ ጊዜ ብቻ እንዲመዘገብ (ድርብ መታ ማድረግ / ያልደረሰ መስሎ እንደገና መላክ / ሁለት መሳሪያ ድርብ ትዕዛዝ እንዳይፈጥር)
 *
 *   ከዚህ በፊት:  const ref = await db.collection('orders').add(order);
 *   አሁን:         const r = await heCreateOrderOnce(db, order);   // r.ref, r.id, r.existed
 *                 if (r.existed) { ...«ቀድሞ ተመዝግቧል» ብለህ ተመለስ... }
 *
 * 🤖 አውቶ፦ ይህ ፋይል ከ Firebase ስክሪፕቶች በኋላ ሲጫን በገጹ ውስጥ ያለ `db.collection('orders').add({phone, appliance, ...})`
 *    በራሱ አንድ-ጊዜ-ብቻ ይሆናል — operator.html / customer.html ኮዳቸውን መቀየር አያስፈልግም፤ ይህንን አንድ መስመር ብቻ ይጨምሩ፦
 *      <script src="he-once.js"></script>   (</body> ከመዝጋቱ በፊት፣ Firebase ስክሪፕቶች በኋላ)
 *    (የቀድሞው he-once-auto.js ከዚህ ጋር ተዋህዷል — ፋይሉን ይሰርዙት።)
 *
 * እንዴት ይሰራል: (ስልክ + እቃ + የምዝገባ አይነት + የመዘገበው ሰው) አሻራ ለ10 ደቂቃ በዚሁ መሳሪያ ይታወሳል፤ ተመሳሳይ ሙከራ
 * ተመሳሳይ ትዕዛዝ መለያ (document id) ይጠቀማል። ትዕዛዙ ቀድሞ ካለ transaction ምንም አይጽፍም (ያለውን አይተካም)።
 */
(function () {
  var WINDOW_MS = 10 * 60 * 1000;
  function l9(v) { var d = String(v || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : d; }
  function read(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  window.heCreateOrderOnce = async function (db, data, opts) {
    opts = opts || {};
    var win = opts.windowMs || WINDOW_MS;
    var fp = [l9(data.phone), String(data.appliance || '').toLowerCase().trim(), String(data.orderType || data.workType || 'new'), String(data.createdById || data.createdBy || '')].join('|');
    var K = 'he_once_order:' + fp;
    var rec = read(K), now = Date.now();
    var id = (rec && rec.id && (now - rec.t) < win) ? rec.id : db.collection('orders').doc().id;
    if (!rec || rec.id !== id) write(K, { id: id, t: now });
    var ref = db.collection('orders').doc(id);
    var existed = false;
    await db.runTransaction(async function (tx) {
      var s = await tx.get(ref);
      if (s.exists) { existed = true; return; }
      tx.set(ref, data);
    });
    return { id: id, ref: ref, existed: existed };
  };
})();

// 🤖 አውቶ መጠቅለያ — ገጹ በቀጥታ orders.add() ሲጠራ እንኳ ድርብ እንዳይፈጠር
(function () {
  try {
    if (!window.firebase || !firebase.firestore || !firebase.firestore.CollectionReference || typeof window.heCreateOrderOnce !== 'function') return;
    var proto = firebase.firestore.CollectionReference.prototype;
    if (proto.__heOnceWrapped) return;
    var orig = proto.add;
    proto.add = function (data) {
      try {
        if (this.path === 'orders' && data && data.phone && data.appliance) {
          return window.heCreateOrderOnce(this.firestore, data).then(function (r) { return r.ref; });
        }
      } catch (e) { /* ወደ መደበኛው add ይመለሳል */ }
      return orig.apply(this, arguments);
    };
    proto.__heOnceWrapped = true;
  } catch (e) { /* ጥበቃው ባይጫን ገጹ እንደነበረው ይሰራል */ }
})();
