/* 🛠️ እርማት + 📜 የስራ ታሪክ */
(function () {
  const ms = v => !v ? 0 : v.toMillis ? v.toMillis() : v.seconds ? v.seconds * 1000 : +new Date(v) || 0;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const g = id => document.getElementById(id);

  // ታሪክ ከምዝገባ ጀምሮ (የቆዩ ስራዎችም ካሉት ቀኖች ይዘጋጃል)
  window.heHistory = function (o) {
    const h = [];
    const add = (t, text, by) => { if (ms(t)) h.push({ t: ms(t), text, by: by || '' }); };
    add(o.createdAt, '📝 ትዕዛዙ ተመዘገበ', o.createdByName);
    add(o.assignedAt, '📋 ለ ' + (o.technician || '—') + ' ተመደበ');
    if (o.status === 'Completed' && !(o.history || []).some(x => /✅/.test(x.text))) add(o.completedAt, '✅ ተጠናቋል', o.technician);
    (o.history || []).forEach(x => add(x.t, x.text, x.by));
    return h.sort((a, b) => a.t - b.t);
  };
  window.heHistoryHtml = o => '<details><summary>📜 ታሪክ</summary>' + window.heHistory(o).map(x =>
    `<div style="font-size:.78rem">• ${esc(new Date(x.t).toLocaleString('en-GB'))} — ${esc(x.text)}${x.by ? ' (' + esc(x.by) + ')' : ''}</div>`).join('') + '</details>';

  document.addEventListener('DOMContentLoaded', () => {
    // ---- ኦፕሬተር: በፍለጋ ውጤት ላይ «እርማት ጠይቅ» ----
    if (typeof phoneLookupShow === 'function' && g('opSearch')) {
      const orig = phoneLookupShow;
      phoneLookupShow = async function (fieldId, key) {
        await orig.apply(this, arguments);
        if (fieldId !== 'opSearch') return;
        const box = g('opSearchInfo'); const res = await lookupPhoneHistory(key);
        if (!box) return;
        const blocks = box.querySelectorAll('.po');
        // ያልተጠናቀቁ ስራዎች — በተኑ በስራው ካርድ ውስጥ
        res.open.slice(0, 5).forEach((o, n) => { if (blocks[n]) blocks[n].appendChild(corBtn(o)); });
        // የተጠናቀቁ ሁሉ (በአጠናቅ የተመዘገቡ እርማት/ተጨማሪ ስራዎችም ጭምር)
        const all = await findByPhone(key);
        all.filter(o => o.status === 'Completed').forEach(o => {
          const row = document.createElement('div'); row.style.cssText = 'border-top:1px solid #ddd;padding:6px 0';
          row.innerHTML = `✅ ${esc(o.appliance || '—')} · ${esc(o.technician || '—')} `;
          row.appendChild(corBtn(o, all.some(x => x.id === 'corr_' + o.id))); box.appendChild(row);
        });
      };
    }
    async function findByPhone(raw) {
      const d = String(raw).replace(/\D/g, '').slice(-9), found = {};
      if (d.length < 9) return [];
      for (const field of ['phone', 'altPhone']) {
        (await db.collection('orders').where(field, 'in', ['0' + d, '+251' + d, '251' + d, d]).get()).forEach(x => { found[x.id] = Object.assign({ id: x.id }, x.data()); });
      }
      return Object.values(found).filter(o => o.orderType !== 'referral' && o.workTag !== 'referral' && !['Cancelled', 'Canceled', 'Rescheduled'].includes(o.status));
    }
    function corBtn(o, asked) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-primary';
      b.style.cssText = 'display:block;width:100%;margin-top:8px;padding:10px;background:#D97706;color:#fff';
      b.disabled = !!asked || (o.orderType === 'correction' && o.status !== 'Completed');
      b.textContent = b.disabled ? 'እርማት ተጠይቋል' : '🛠️ እርማት ጠይቅ';
      b.onclick = () => ask(o, b);
      return b;
    }
    async function ask(o, btn) {
      btn.disabled = true;
      const isOp = !!g('opSearch');
      const who = isOp ? me : { name: typeof admWho === 'function' ? admWho() : 'አድሚን', id: '' };
      try {
        if (o.status !== 'Completed') {   // ያልተጠናቀቀ ስራ → ራሱ ወደ እርማት ይቀየራል (አዲስ አይፈጠርም)
          const patch = {
            orderType: 'correction', orderTypeLabel: '🛠️ እርማት', needsAdminAssign: o.status !== 'Assigned', urgent: false,
            correctionTechnician: o.technician || o.previousTechnician || '',
            history: firebase.firestore.FieldValue.arrayUnion({ t: Date.now(), by: who.name, text: '🛠️ እርማት ተጠየቀ' })
          };
          if (!['Pending', 'Assigned'].includes(o.status)) { patch.status = 'Pending'; patch.onHold = false; }
          await db.collection('orders').doc(o.id).update(patch);
          o.orderType = 'correction';
          btn.textContent = '✅ ወደ እርማት ካርድ ገብቷል';
          try { hePushNotify(['admins'], '🛠️ እርማት ጥያቄ', (o.fullName || '') + ' — ' + (o.appliance || '')); } catch (e) {}
          return;
        }
        const id = 'corr_' + o.id, ref = db.collection('orders').doc(id);   // አንድ ስራ = አንድ እርማት (ድርብ አይፈጠርም)
        const old = await ref.get();
        if (old.exists) { btn.textContent = 'እርማት ቀድሞ ተጠይቋል'; return; }
        const n = {};
        ['fullName', 'phone', 'altPhone', 'address', 'appliance'].forEach(k => { if (o[k]) n[k] = o[k]; });
        if (!n.fullName || o.workTag) {
          try {
            const c = (await db.collection('customers').doc('0' + String(o.phone || '').replace(/\D/g, '').slice(-9)).get()).data();
            if (c && c.name) n.fullName = c.name;
            if (c && c.address && !n.address) n.address = c.address;
          } catch (e) {}
        }
        const hist = window.heHistory(o);
        hist.push({ t: Date.now(), by: who.name, text: '🛠️ እርማት ተጠየቀ' });
        Object.assign(n, {
          orderType: 'correction', orderTypeLabel: '🛠️ እርማት', status: 'Pending', needsAdminAssign: true,
          correctionOf: o.id, correctionTechnician: o.technician || '', problem: 'እርማት ጥያቄ',
          source: 'phone_admin', createdBy: isOp ? 'operator' : 'admin', createdById: who.id || '', createdByName: who.name,
          createdAt: new Date(), history: hist.map(x => ({ t: x.t, by: x.by, text: x.text }))
        });
        await ref.set(n);
        btn.textContent = '✅ ወደ አድሚን ተልኳል';
        try { hePushNotify(['admins'], '🛠️ እርማት ጥያቄ', n.fullName + ' — ' + n.appliance); } catch (e) {}
      } catch (e) { console.warn(e); btn.disabled = false; alert('አልተላከም — እንደገና ይሞክሩ'); }
    }

    // ---- አድሚን: በስልክ ፈልጎ «እርማት ጠይቅ» ----
    if (g('statCorrectionJobs')) {
      const grid = g('statCorrectionJobs').closest('.stat-card').parentElement;
      const card = document.createElement('div');
      card.className = 'card'; card.style.marginBottom = '12px';
      card.innerHTML = `<b>🛠️ እርማት ለመጠየቅ — ስራውን በስልክ ፈልግ</b>
        <div style="display:flex;gap:6px;margin-top:6px"><input id="admCorPhone" type="tel" inputmode="tel" placeholder="09XXXXXXXX" style="flex:1;min-width:0;padding:8px">
        <button type="button" class="btn btn-primary" id="admCorFind">ፈልግ</button></div><div id="admCorRes"></div>`;
      grid.before(card);
      g('admCorFind').onclick = async () => {
        const res = g('admCorRes'), d = g('admCorPhone').value.replace(/\D/g, '').slice(-9);
        if (d.length < 9) { res.textContent = '⚠️ ሙሉ ስልክ ቁጥር ያስገቡ'; return; }
        res.textContent = '⏳ እየፈለገ...';
        let done;
        try { done = await findByPhone(d); }
        catch (e) { console.warn(e); res.textContent = '❌ ፍለጋው አልተሳካም — እንደገና ይሞክሩ'; return; }
        res.textContent = done.length ? '' : 'ስራ አልተገኘም';
        done.forEach(o => {
          const row = document.createElement('div'); row.style.cssText = 'border-top:1px solid #ddd;padding:8px 0';
          row.innerHTML = `${o.status === 'Completed' ? '✅' : '⏳'} ${esc(o.fullName || '—')} · ${esc(o.appliance || '—')} · ${esc(o.technician || 'ያልተመደበ')} ${window.heHistoryHtml(o)}`;
          row.appendChild(corBtn(o, done.some(x => x.id === 'corr_' + o.id))); res.appendChild(row);
        });
      };
    }

    // ---- ቴክኒሻን: እርማት ስራ በሀ ሥር ብቻ ይጠናቀቃል ----
    if (typeof techDoneSetType !== 'function' || !g('doneCorCard')) return;
    let choice = '', lockedId = '';
    const job = () => {
      const id = (g('completeOrderId').value || '').trim();
      const o = myOrders.find(x => x.id === id);
      return o && o.orderType === 'correction' && !o.workTag && !['Completed', 'CorrectionFailed'].includes(o.status) ? o : null;
    };
    const box = document.createElement('div');
    box.style.display = 'none';
    box.innerHTML = `<p><b>🛠️ የእርማት ስራ</b></p>
      <button type="button" class="btn btn-success btn-sm" id="corYes">✅ ተሰራ</button>
      <button type="button" class="btn btn-danger btn-sm" id="corNo">❌ አልተሰራም</button>
      <div id="corNoBox" style="display:none;margin-top:8px"><textarea id="corReason" rows="3" style="width:100%" placeholder="ያልተሰራበት ምክንያት"></textarea>
      <button type="button" class="btn btn-primary btn-sm" id="corSend">አጠናቅ</button></div>`;
    g('doneCorCard').before(box);
    const origType = techDoneSetType;
    const draw = () => {
      const on = !!job();
      box.style.display = on ? '' : 'none';
      ['doneTypeNew', 'doneTypeRef', 'doneTypeCor'].forEach(i => { if (g(i)) g(i).style.display = on ? 'none' : ''; });
      g('corNoBox').style.display = on && choice === 'no' ? '' : 'none';
    };
    techDoneSetType = function (t) {
      const o = job();
      if (o) { if (lockedId !== o.id) { lockedId = o.id; choice = ''; } t = 'cor'; }
      origType(t);
      if (o && choice !== 'yes') { g('doneCorCard').style.display = 'none'; g('submitDone').style.display = 'none'; }
      if (o && g('doneTypeHint')) g('doneTypeHint').style.display = 'none';
      draw();
    };
    const openA = () => { if (job()) { document.querySelector('.option-btn[data-value="done"]').click(); } else techDoneSetType(''); };
    const origStart = window.startCompletion;
    window.startCompletion = function (id) { origStart(id); if (job()) openA(); };
    const origPick = window.techPickCompleteJob;
    window.techPickCompleteJob = function (v) { origPick(v); openA(); };
    // ሌሎች አማራጮች (ለ–ሰ) ለእርማት ስራ ዝግ ናቸው
    document.addEventListener('click', e => {
      const b = e.target.closest('.option-btn');
      if (b && b.dataset.value !== 'done' && job()) {
        e.stopPropagation(); e.preventDefault();
        showToast('🛠️ የእርማት ስራ የሚጠናቀቀው በ «ሀ» ሥር ብቻ ነው', 'error'); openA();
      }
    }, true);
    g('corYes').onclick = () => { choice = 'yes'; techDoneSetType('cor'); };
    g('corNo').onclick = () => { choice = 'no'; techDoneSetType('cor'); };
    g('corSend').onclick = async () => {
      const o = job(), why = g('corReason').value.trim();
      if (!o) return;
      if (!why) { showToast('⚠️ ምክንያት ይጻፉ', 'error'); return; }
      g('corSend').disabled = true;
      try {
        await db.collection('orders').doc(o.id).update({
          status: 'CorrectionFailed', correctionFailReason: why, correctionFailedAt: new Date(), urgent: false,
          history: firebase.firestore.FieldValue.arrayUnion({ t: Date.now(), by: technicianName, text: '❌ እርማቱ አልተሰራም፦ ' + why })
        });
        o.status = 'CorrectionFailed';
        g('corReason').value = ''; g('completeOrderId').value = ''; choice = '';
        origType(''); draw(); renderMyJobs();
        showToast('✅ ተመዝግቧል — ለአድሚን ተልኳል', 'success');
      } catch (e) { console.warn(e); showToast('❌ አልተላከም — እንደገና ይሞክሩ', 'error'); }
      g('corSend').disabled = false;
    };
  });
})();

/* ⭐ VIP — ስራው እስኪጠናቀቅ ልዩ ቀለም + ታሪክ */
(function () {
  const list = () => { let a = [];
    try { a = a.concat(allOrders); } catch (e) {}
    try { a = a.concat(myOrders); } catch (e) {}
    return a.filter(o => o && o.vip && o.status !== 'Completed'); };
  const st = document.createElement('style');
  st.textContent = '.he-vip{background:#F3E8FF!important;border:2px solid #7C3AED!important;border-left:7px solid #7C3AED!important;color:#111!important}.he-vip:not(tr)::before{content:"⭐ VIP";display:inline-block;background:#7C3AED;color:#fff;border-radius:6px;padding:1px 8px;font-weight:800;font-size:.75rem}tr.he-vip td{background:#F3E8FF!important}';
  document.head.appendChild(st);
  let timer;
  const paint = () => {
    const found = new Set();
    list().forEach(o => {
      const i = String(o.id).replace(/["\\]/g, '');
      document.querySelectorAll(`[onclick*="${i}"],[data-id="${i}"],[id="ord-${i}"]`).forEach(el => {
        const c = el.closest('.stat-row,.job,.order-row,.job-card,tr'); if (c) found.add(c);
      });
    });
    document.querySelectorAll('.he-vip').forEach(c => { if (!found.has(c)) c.classList.remove('he-vip'); });
    found.forEach(c => c.classList.add('he-vip'));
  };
  new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(paint, 150); }).observe(document.body, { childList: true, subtree: true });

  // የ VIP ስራ እያንዳንዱ የሁኔታ ለውጥ ወደ ታሪክ ይጻፋል
  try {
    const P = firebase.firestore.DocumentReference.prototype, orig = P.update;
    P.update = function (d) {
      if (arguments.length === 1 && d && d.status && !d.history && this.parent.id === 'orders' && list().some(o => o.id === this.id)) {
        const names = { Pending: '↩️ ወደ መጠባበቅ ተመለሰ', Assigned: '📋 ተመደበ', Completed: '✅ ተጠናቋል' };
        const why = d.returnReason || d.notTodayReason || d.otherReason || d.cancelReason || '';
        d = Object.assign({}, d, { history: firebase.firestore.FieldValue.arrayUnion({ t: Date.now(), by: d.technician || '',
          text: (names[d.status] || '❌ አልተሰራም (' + d.status + ')') + (why ? '፦ ' + why : '') }) });
        return orig.call(this, d);
      }
      return orig.apply(this, arguments);
    };
  } catch (e) { console.warn('vip history', e); }
})();
