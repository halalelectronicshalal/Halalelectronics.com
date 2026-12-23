/* ✖ ውድቅ የተደረገ ሪፖርት — ቴክኒሻኑ ምክንያቱን አይቶ አስተካክሎ እንደገና ይልካል */
document.addEventListener('DOMContentLoaded', function () {
  const tab = document.getElementById('tab-report');
  if (!tab) return;
  const box = document.createElement('div');
  tab.prepend(box);
  let rejected = {}, watched = '', stop = null, drawn = '';
  const ms = v => (v && v.toMillis) ? v.toMillis() : +new Date(v || 0) || 0;
  const id = () => { try { return String(technicianId || ''); } catch (e) { return ''; } };

  // ተመሳሳይ ቀን ሪፖርት ከውድቅ በኋላ ከተላከ ማሳሰቢያው ይጠፋል
  const open = () => {
    let sent = [];
    try { sent = techSentReports || []; } catch (e) {}
    return Object.values(rejected).filter(r => r && !sent.some(s => s.dateKey === r.dateKey && ms(s.submittedAt) > r.at))
      .sort((a, b) => b.at - a.at);
  };

  function fill(r) {
    const set = (el, v) => { const x = document.getElementById(el); if (x && v) { x.value = v; x.dispatchEvent(new Event('input', { bubbles: true })); } };
    set('reportDepositDebt', r.depositDebt);
    set('reportRemarks', r.remarks);
    const have = Array.from(document.querySelectorAll('.expense-item-row .expense-location-input')).map(x => x.value);
    (r.expenseItems || []).forEach(it => {
      if (it.orderId || have.includes(it.location)) return;   // ከስራ የመጣ ወጪ ራሱ ይገባል
      addExpenseItemRow(it.location, it.amount, { purchases: it.purchases });
    });
    try { calcProfit(); } catch (e) {}
    alert('የቀድሞው ወጪ እና ማስታወሻ ተሞልቷል። ቀኑን (' + r.dateKey + ') እና ቁጥሮቹን ያረጋግጡ፣ ፎቶዎቹን እንደገና ያስገቡ፣ ከዚያ ይላኩ።');
  }

  function draw() {
    const list = open(), sig = list.map(r => r.at).join();
    if (sig === drawn) return;
    drawn = sig;
    box.textContent = '';
    list.forEach(r => {
      const card = document.createElement('div');
      card.style.cssText = 'border:2px solid #EF4444;border-radius:12px;padding:12px;margin-bottom:10px;white-space:pre-wrap';
      card.textContent = `❌ የ ${r.dateKey} ሪፖርትዎ ውድቅ ተደርጓል\n📝 ምክንያት፦ ${r.reason}`;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn btn-success btn-block'; b.style.marginTop = '8px';
      b.textContent = '✏️ አስተካክለህ ላክ';
      b.onclick = () => fill(r);
      card.appendChild(b);
      box.appendChild(card);
    });
  }

  setInterval(() => {
    const me = id();
    if (me !== watched) {
      if (stop) stop();
      stop = null; watched = me; rejected = {};
      if (me) stop = db.collection('staff').doc(me).onSnapshot(d => { rejected = (d.data() || {}).rejectedReports || {}; draw(); }, e => console.warn('rejected reports', e));
    }
    draw();
  }, 3000);
});
