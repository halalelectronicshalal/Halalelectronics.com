/* 📤 ዕለታዊ ሪፖርት — ሁኔታ ማያ እና በእጅ መላኪያ (አድሚን) */
document.addEventListener('DOMContentLoaded', function () {
  const tab = document.getElementById('tab-settings');   // ⚙️ ቅንብሮች → ከታች
  if (!tab || typeof callWorker !== 'function') return;
  const box = document.createElement('div');
  box.style.cssText = 'margin:10px 0;padding:12px;border:1px solid #ccc;border-radius:12px';
  const btn = (text, fn) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = text; b.style.cssText = 'display:block;width:100%;margin-top:6px;padding:10px';
    b.onclick = async () => { b.disabled = true; try { await fn(); } catch (e) { out.textContent = '❌ ' + (e.message || e); } b.disabled = false; };
    return b;
  };
  const out = document.createElement('div'); out.style.cssText = 'margin-top:8px;white-space:pre-wrap;font-size:.85rem';
  let pw = '';   // በማህደረ ትውስታ ብቻ
  const ask = () => pw || (pw = prompt('የአድሚን ይለፍ ቃል') || '');
  const call = async (name, body) => {
    if (!ask()) throw new Error('ይለፍ ቃል ያስፈልጋል');
    const r = await callWorker(name, Object.assign({ password: pw }, body));
    if (!r || r.ok === false || r.error) { if (!r || !r.days) pw = ''; throw new Error((r && r.error) || 'አልተሳካም'); }
    return r;
  };
  async function check() {
    out.textContent = '⏳ እያጣራ ነው…';
    const r = await call('autoReportHealth', { days: 4 });
    out.textContent = 'የመጨረሻ ራስ-ሰር ሩጫ፦ ' + JSON.stringify(r.lastRun || 'የለም').slice(0, 700);
    (r.days || []).forEach(d => {
      const row = document.createElement('div'); row.style.cssText = 'border-top:1px solid #ddd;margin-top:8px;padding-top:6px';
      row.textContent = `${d.label || d.date}፦ ሪፖርት ${d.reports}፣ የጸደቀ ${d.approved}፣ የሚጠብቅ ${d.pending}\nቴሌግራም፦ ${d.telegramSentAt ? '✅' : '❌'}  ሺት፦ ${d.sheetMark ? '✅' : '❌'}\n${d.verdict || ''}`;
      row.appendChild(btn('📤 ይህን ቀን አሁን ላክ', async () => {
        const note = document.createElement('div'); note.textContent = '⏳ እየላከ ነው…'; row.appendChild(note);
        try {
          const run = (date, extra) => call('runAutoReport', Object.assign({ date: date, kinds: ['daily'], dryRun: false }, extra));
          const s = await run(d.date);
          const lines = (s.results || []).map(x => (x.error ? '❌ ' + x.error
            : x.sheet && x.sheet.ok === false ? '❌ ' + x.sheet.error
            : x.sheet && x.sheet.ok ? '✅ ሺት ተጽፏል' : 'ℹ️ ሺት አልተጻፈም') + (x.skipped ? '፣ ' + x.skipped : ''));
          // ሉሁ እስከተላከው ቀን ብቻ ይጻፋል → የቆየ ቀን ከተላከ የቅርቡ ቀን እንዳይጠፋ ደግሞ ይጻፋል
          const latest = r.days.map(x => x.date).sort().pop();
          if (d.date !== latest) {
            const t = await run(latest, { sheetOnly: true });
            const bad = (t.results || []).find(x => x.error || (x.sheet && x.sheet.ok === false));
            lines.push(bad ? '❌ የቅርቡ ቀን ሺት፦ ' + (bad.error || bad.sheet.error) : '✅ ሺቱ እስከ ቅርቡ ቀን ታድሷል');
          }
          note.textContent = lines.join('\n') || 'ምንም የሚላክ አልተገኘም';
        } catch (e) { note.textContent = '❌ ' + (e.message || e); }
      }));
      // 📨 «ተልኳል» ተብሎ ተመዝግቦ ቴሌግራም ላይ ካልደረሰ → በግድ እንደገና መላክ (የቴሌግራምን ምላሽ ያሳያል)
      row.appendChild(btn('📨 ይህን ቀን ቴሌግራም ላይ እንደገና ላክ', async () => {
        if (!confirm(d.date + ' ሪፖርት ለሁሉም ተቀባዮች እንደገና ይላክ?')) return;
        const note = document.createElement('div'); note.textContent = '⏳ እየላከ ነው…'; row.appendChild(note);
        try {
          const run = (date, extra) => call('runAutoReport', Object.assign({ date: date, kinds: ['daily'], dryRun: false }, extra));
          const s = await run(d.date, { force: true });
          note.textContent = (s.results || []).map(x => x.error ? '❌ ' + x.error : x.sent ? '✅ ቴሌግራም ተቀብሏል' : 'ℹ️ ' + (x.note || x.skipped || 'አልተላከም')).join('\n') || 'ምንም የሚላክ አልተገኘም';
          const latest = r.days.map(x => x.date).sort().pop();
          if (d.date !== latest) await run(latest, { sheetOnly: true });   // ሉሁ እስከ ቅርቡ ቀን እንዳለ ይቆያል
        } catch (e) { note.textContent = '❌ ' + (e.message || e); }
      }));
      out.appendChild(row);
    });
  }
  box.append(btn('📤 ሪፖርት Push (አስቸኳይ ሲሆን በእጅ ላክ)', check), out);
  // 📚 ሺት ወደ ቆየ ስሪት ከተመለሰ፦ የጎደሉ የ«አዲስ ደንበኞች» ረድፎችን እንደገና ላክ (ድርብ አይገባም)
  const note = document.createElement('div'); note.style.cssText = 'margin-top:8px;font-size:.85rem';
  box.append(btn('📚 የጎደሉ «አዲስ ደንበኞች» ወደ ሺት ላክ', async () => {
    note.textContent = '⏳ እየላከ ነው… (ጥቂት ደቂቃ ሊወስድ ይችላል)';
    try {
      const r = await callWorker('backfillNewCustomers', {});
      note.textContent = r && r.ok ? `✅ ${r.added} ረድፍ ተጨመረ (ከ ${r.total} የተፈተሹ)`
        : '❌ ' + ((r && (r.error || r.skipped)) || 'አልተሳካም') + (r && r.added ? ` — ${r.added} ተጨምሯል` : '');
    } catch (e) { note.textContent = '❌ ' + (e.message || e); }
  }), note);
  // 🧾 የደረሰኝ ፎቶ ምርመራ ሁኔታ — ለምን እንደቆመ ለማየት
  const diag = document.createElement('div'); diag.style.cssText = 'margin-top:8px;white-space:pre-wrap;font-size:.82rem';
  box.append(btn('🧾 የደረሰኝ ፎቶ ምርመራ ሁኔታ', async () => {
    diag.textContent = '⏳ እያነበበ ነው…';
    try {
      const from = new Date(Date.now() - 18 * 86400000).toISOString().slice(0, 10);
      const snap = await db.collection('dailyReports').where('dateKey', '>=', from).get();
      const days = {}, errors = {};
      snap.docs.forEach(doc => {
        const r = doc.data(), d = days[r.dateKey] || (days[r.dateKey] = { reports: 0, checked: 0, read: 0, failed: 0 });
        d.reports++;
        let st = null;
        try { st = JSON.parse(r.receiptCheckJson || ''); } catch (e) {}
        if (!st || !Array.isArray(st.items)) return;
        d.checked++;
        st.items.forEach(x => {
          if (x && x.amount != null) d.read++;
          if (x && x.err) { d.failed++; errors[x.err] = (errors[x.err] || 0) + 1; }
        });
      });
      const rows = Object.keys(days).sort().map(k => `${k}፦ ሪፖርት ${days[k].reports}፣ የተመረመረ ${days[k].checked}፣ የተነበበ ደረሰኝ ${days[k].read}፣ ስህተት ${days[k].failed}`);
      const top = Object.entries(errors).sort((a, b) => b[1] - a[1]).slice(0, 6).map(e => `${e[1]}× ${e[0]}`);
      diag.textContent = rows.join('\n') + '\n\nስህተቶች፦\n' + (top.join('\n') || 'የተመዘገበ ስህተት የለም');
    } catch (e) { diag.textContent = '❌ ' + (e.message || e); }
  }), diag);
  // 🧾 የደረሰኝ ማረጋገጫ ውጤት ወደ ሺት እንደገና መጻፍ (ያለፉት 14 ቀናት)
  const sync = document.createElement('div'); sync.style.cssText = 'margin-top:8px;white-space:pre-wrap;font-size:.82rem';
  box.append(btn('🧾 የደረሰኝ ውጤት ወደ ሺት እንደገና ጻፍ', async () => {
    const lines = [];
    for (let i = 14; i >= 0; i--) {
      const day = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      sync.textContent = lines.concat('⏳ ' + day + '…').join('\n');
      const r = await callWorker('resyncReceipts', { date: day });
      const bad = !r || r.error || r.skipped;
      lines.push(day + '፦ ' + (bad ? '❌ ' + ((r && (r.error || r.skipped)) || 'አልተሳካም')
        : `${r.added || 0} ረድፍ ተጽፏል${r.pending ? '፣ ያልተነበበ ' + r.pending : ''}${r.blocked ? '፣ ተይዟል ' + r.blocked : ''}`));
      if (r && (r.error === 'too many' || r.error === 'unknown action')) break;
    }
    sync.textContent = lines.join('\n');
  }), sync);
  // 💰 የገቢ ፋይል (halal-income.xlsx) — በእጅ መላኪያ፤ ካልተላከ የቴሌግራሙን/አገልጋዩን ስህተት ያሳያል
  const inc = document.createElement('div'); inc.style.cssText = 'margin-top:8px;white-space:pre-wrap;font-size:.85rem';
  box.append(btn('💰 የገቢ ፋይል (halal-income) አሁን ላክ', async () => {
    if (!confirm('የዚህ ወር የገቢ ፋይል እስከ ትላንት ድረስ ለተቀባዮች አሁን ይላክ?')) return;
    inc.textContent = '⏳ እየላከ ነው… (እስከ አንድ ደቂቃ)';
    try {
      const day = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      const r = await call('runAutoReport', { date: day, kinds: ['income'], dryRun: false, force: true });
      inc.textContent = (r.results || []).map(x => x.error ? '❌ ' + x.error : x.sent ? '✅ ተልኳል — ' + x.file : 'ℹ️ ' + (x.note || x.skipped || 'አልተላከም')).join('\n') || 'ምንም የሚላክ አልተገኘም';
    } catch (e) { inc.textContent = '❌ ' + (e.message || e); }
  }), inc);
  tab.appendChild(box);
});
