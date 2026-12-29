/* 🛠️ እርማት + 📜 የስራ ታሪክ */
(function () {
  const ms = v => !v ? 0 : v.toMillis ? v.toMillis() : v.seconds ? v.seconds * 1000 : +new Date(v) || 0;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const g = id => document.getElementById(id);
  const CORRECTION_MONTHS = 6;   // እርማት የሚጠየቅበት የጊዜ ገደብ (ወር)
  // ሪፖርት ከጸደቀ በኋላ technician ባዶ ይሆናል — የሰራው ሰው በ workedBy ነው
  const techOf = o => o.technician || o.workedBy || '';

  // ታሪክ ከምዝገባ ጀምሮ (የቆዩ ስራዎችም ካሉት ቀኖች ይዘጋጃል)
  // 🔗 አንድ ስራ፣ አንድ ታሪክ፦ የቀድሞ መዝገቦች (እርማት/ቀጠሮ ኮፒ) ከምዝገባ ጀምሮ
  window.heChain = function (o) {
    const all = [];
    try { all.push(...allOrders); } catch (e) {}
    try { all.push(...myOrders); } catch (e) {}
    const chain = [o], seen = { [o.id]: 1 };
    for (let cur = o; chain.length < 20;) {
      const pid = cur.correctionOf || cur.rescheduledFrom || (cur.rootId !== cur.id ? cur.rootId : '');
      const p = pid && !seen[pid] && all.find(x => x.id === pid);
      if (!p) break;
      seen[p.id] = 1; chain.unshift(p); cur = p;
    }
    return chain;
  };
  window.heFullHistoryRaw = function (o) {
    const got = {}, out = [];
    window.heChain(o).forEach(r => (r.history || []).forEach(x => {
      const k = Math.round((x.t || x.at || 0) / 1000) + '|' + x.text;
      if (x.text && !got[k]) { got[k] = 1; out.push(x); }
    }));
    return out.sort((a, b) => (a.t || a.at || 0) - (b.t || b.at || 0));
  };
  window.heHistory = function (o) {
    const h = [], chain = window.heChain(o), first = chain[0], saved = window.heFullHistoryRaw(o);
    const has = re => saved.some(x => re.test(x.text));
    const add = (t, text, by) => { if (ms(t)) h.push({ t: ms(t), text, by: by || '' }); };
    // ኮፒ መዝገብ «ተመዘገበ» ብሎ ታሪኩን እንደ አዲስ አይጀምርም
    if (!first.correctionOf && !first.rescheduledFrom && !has(/ተመዘገበ/)) add(first.createdAt, '📝 ትዕዛዙ ተመዘገበ', first.createdByName);
    chain.forEach(r => {
      add(r.assignedAt, '📋 ለ ' + (r.technician || r.workedBy || '—') + ' ተመደበ');
      if (r.status === 'Completed' && !(r.history || []).some(x => /✅/.test(x.text))) add(r.completedAt, '✅ ተጠናቋል', r.technician || r.workedBy);
    });
    saved.forEach(x => add(x.t || x.at, x.text, x.by));
    const got = {};
    return h.sort((a, b) => a.t - b.t).filter(x => { const k = Math.round(x.t / 1000) + '|' + x.text; if (got[k]) return false; got[k] = 1; return true; });
  };
  window.heHistoryHtml = o => '<details><summary>📜 ታሪክ</summary>' + window.heHistory(o).map(x =>
    `<div style="font-size:.78rem">• ${esc(new Date(x.t).toLocaleString('en-GB'))} — ${esc(x.text)}${x.by ? ' (' + esc(x.by) + ')' : ''}</div>`).join('') + '</details>';

  document.addEventListener('DOMContentLoaded', () => {
    // ---- ኦፕሬተር: በፍለጋ ውጤት ላይ «እርማት ጠይቅ» ----
    if (typeof phoneLookupShow === 'function' && g('opSearch')) {
      const orig = phoneLookupShow;
      if (typeof stageText === 'function') { const st = stageText; stageText = o => o.status === 'Completed' ? '✅ ተጠናቋል' : st(o); }
      let seq = 0;   // ተደራራቢ ፍለጋ በተኑን ደጋግሞ እንዳይጨምር
      phoneLookupShow = async function (fieldId, key) {
        if (fieldId !== 'opSearch') return orig.apply(this, arguments);
        const my = ++seq;
        await orig.apply(this, arguments);
        const box = g('opSearchInfo'); const res = await lookupPhoneHistory(key);
        if (!box) return;
        if (my !== seq) return;
        oneCard(box, res.open);
        const all = await findByPhone(key);
        if (my !== seq || !all.length) return;
        const picks = onePerItem(all);
        // ክፍት ስራ ካርድ ካለ → በተኑ በካርዱ ውስጥ ከ «ላክ» በታች
        if (!picks.length) return;
        const open = box.querySelector('.po');
        if (open) { open.appendChild(corOne(picks)); return; }
        // ክፍት ስራ ከሌለ → ለተጠናቀቀው ስራ ተመሳሳይ ካርድ
        const card = document.createElement('div'); card.className = 'po';
        const info = document.createElement('div');
        const show = i => doneCard(info, picks[i].o, res);
        card.append(info, corOne(picks, show));
        box.appendChild(card); show(0);
      };
    }
    // 🗂️ አንድ ካርድ ብቻ፦ በቴክኒሻን እጅ ያለው (ከሌለ የቅርብ ጊዜው) ይታያል፤ ሌሎቹ በአንድ መስመር ስር ይደበቃሉ
    function oneCard(box, open) {
      const cards = Array.from(box.querySelectorAll('.po'));
      if (cards.length < 2) return;
      const rank = o => (o.technician && !o.returnedToAdminAt && !o.returnedAt ? 1e15 : 0) + ms(o.createdAt);
      let best = 0;
      open.forEach((o, i) => { if (i < cards.length && rank(o) > rank(open[best])) best = i; });
      const more = document.createElement('details');
      const sum = document.createElement('summary'); sum.style.cssText = 'margin-top:8px;cursor:pointer';
      sum.textContent = '➕ ሌሎች ክፍት ስራዎች (' + (cards.length - 1) + ')';
      more.appendChild(sum);
      cards[0].before(cards[best]);
      cards[best].after(more);
      cards.forEach((c, i) => { if (i !== best) more.appendChild(c); });
    }
    // የተጠናቀቀ ስራ ካርድ፦ መረጃ + ለደንበኛው የሚነገር + «ላክ»
    function doneCard(el, o, res) {
      const who = techOf(o), k = 'opSearch_' + o.id, d = ms(o.completedAt || o.heldCompletedAt || o.createdAt);
      // «ላክ» (notifyTechForOpen) ስራውን ከ res.orders ያገኘዋል — በሪፖርት የተመዘገበም እዚህ ይጨመራል
      const job = Object.assign({}, o, { technician: who });
      const i = res.orders.findIndex(x => x.id === o.id);
      if (i < 0) res.orders.push(job); else res.orders[i] = job;
      const say = 'ስራዎ ተጠናቋል' + (who ? '፤ የሰራው ቴክኒሻን ' + who + ' ነው' : '') + '። ችግር ካለ እርማት እንጠይቃለን።';
      el.innerHTML = `🔌 ${esc(o.appliance || '—')}${d ? ' · 📅 ' + esc(typeof ethText === 'function' ? ethText(new Date(d)) : new Date(d).toLocaleDateString('en-GB')) : ''}<br><span class="stg">✅ ተጠናቋል${who ? ' — ' + esc(who) : ''}</span>
        <div style="margin-top:5px;padding:6px 8px;border-radius:8px;background:#ECFDF5;border:1px solid #A7F3D0;color:#065F46">🗣️ <b>ለደንበኛው ይንገሩ፦</b> «${esc(say)}»</div>`
        + (who ? `<select id="pr_${esc(k)}" style="margin-top:6px;padding:8px;font-size:.85rem;width:100%">
          <option value="ደንበኛው ደውሎ እቃው ተመልሶ እንደተበላሸ ተናግሯል">🔁 ተመልሶ ተበላሽቷል</option>
          <option value="ደንበኛው ደውሎ ስለ ተጠናቀቀው ስራ ቅሬታ አቅርቧል">🗣️ ቅሬታ አለው</option>
          <option value="ደንበኛው ደውሎ ስለ ተጠናቀቀው ስራ ጠይቋል">❓ ስለ ስራው ጠየቀ</option></select>
        <input id="pt_${esc(k)}" placeholder="ተጨማሪ መልእክት (አማራጭ)" style="margin-top:6px;padding:8px;font-size:.85rem;width:100%">
        <button type="button" class="pbtn" id="pn_${esc(k)}">🔔 ለ${esc(who)} ላክ (አዲስ ትዕዛዝ አይፈጠርም)</button>` : '');
      const send = el.querySelector('.pbtn');
      if (send) send.onclick = () => notifyTechForOpen('opSearch', o.id);
    }
    // እርማት የሚጠየቀው ለተጠናቀቀ ስራ ብቻ፦ ለአንድ ዕቃ የቅርብ ጊዜው የተጠናቀቀ ስራ ይመረጣል
    function onePerItem(all) {
      const kind = o => { const a = String(o.appliance || '').toLowerCase().replace(/\(.*?\)/g, '').trim();
        const m = [['fridge', /fridge|refrig|ፍሪጅ|ማቀዝቀዣ/], ['washer', /wash|ማጠቢያ/], ['tv', /tv|televi|ቴሌቪ/], ['oven', /oven|ኦቭን|ምድጃ/], ['boiler', /boiler|ቦይለር/]].find(x => x[1].test(a));
        return m ? m[0] : a; };
      const when = o => ms(o.completedAt || o.heldCompletedAt || o.createdAt);
      const limit = new Date(); limit.setMonth(limit.getMonth() - CORRECTION_MONTHS);
      const inTime = o => !when(o) || when(o) >= +limit;   // ቀን የሌለው የቆየ መዝገብ አይከለከልም
      const best = {};
      all.filter(o => o.status === 'Completed' && inTime(o)).forEach(o => { const k = kind(o); if (!best[k] || when(o) > when(best[k])) best[k] = o; });
      return Object.values(best).sort((a, b) => when(b) - when(a)).map(o => ({ o, asked: all.some(x => kind(x) === kind(o) && ((x.orderType === 'correction' && !x.workTag && x.status !== 'Completed') || (x.status === 'Completed' && all.some(y => y.id === 'corr_' + x.id && y.status !== 'Completed')))) }));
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
      b.disabled = !!asked;
      b.textContent = b.disabled ? 'እርማት ተጠይቋል' : '🛠️ እርማት ጠይቅ';
      b.onclick = () => ask(o, b);
      return b;
    }
    // 🛠️ ሁልጊዜ አንድ በተን ብቻ፦ ከአንድ በላይ ዕቃ ካለ መጀመሪያ ዕቃው ይመረጣል
    function corOne(picks, onPick) {
      const wrap = document.createElement('div');
      const btns = picks.map(p => corUnit(p.o, p.asked));
      if (picks.length === 1) { wrap.appendChild(btns[0]); return wrap; }
      const sel = document.createElement('select'); sel.style.cssText = 'display:block;width:100%;margin-top:8px;padding:8px';
      picks.forEach(({ o }, i) => sel.add(new Option(`${o.appliance || '—'} · ${techOf(o) || 'ያልተመደበ'}`, i)));
      const slot = document.createElement('div'); slot.appendChild(btns[0]);
      sel.onchange = () => { slot.replaceChildren(btns[sel.value]); if (onPick) onPick(+sel.value); };
      wrap.append(sel, slot);
      return wrap;
    }
    // 👷 ለመጨረሻ ጊዜ ያጠናቀቀው ሰራተኛ ይጠቆማል፤ አድሚን ሌላ መምረጥ ይችላል። ኦፕሬተር መመደብ አይችልም — ጥቆማውን ብቻ ያያል
    function corUnit(o, asked) {
      const b = corBtn(o, asked), last = techOf(o);
      if (b.disabled) return b;
      const box = document.createElement('div');
      const label = document.createElement('div'); label.style.cssText = 'margin-top:8px;font-size:.85rem';
      box.appendChild(label);
      if (g('opSearch') || typeof assignOrder !== 'function' || typeof techOptionsHtml !== 'function') {
        if (!last) return b;
        label.textContent = '👷 የመጨረሻ ያጠናቀቀው፦ ' + last;
      } else {
        label.textContent = '👷 የሚመደብ ሰራተኛ' + (last ? ' (የመጨረሻ ያጠናቀቀው፦ ' + last + ')' : '');
        const sel = document.createElement('select'); sel.style.cssText = 'display:block;width:100%;padding:8px';
        sel.innerHTML = '<option value="">— ወደ እርማት ካርድ (በኋላ ይመደብ) —</option>' + techOptionsHtml();
        if (Array.from(sel.options).some(x => x.value === last)) sel.value = last;
        b.onclick = () => ask(o, b, sel.value);
        box.appendChild(sel);
      }
      box.appendChild(b);
      return box;
    }
    async function ask(o, btn, tech) {
      btn.disabled = true;
      const isOp = !!g('opSearch');
      const who = isOp ? me : { name: typeof admWho === 'function' ? admWho() : 'አድሚን', id: '' };
      try {
        if (o.status !== 'Completed') return;   // አዲስ/ያልተጠናቀቀ ስራ እርማት አይጠየቅበትም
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
          correctionOf: o.id, rootId: window.heJobRoot ? window.heJobRoot(o) : o.id, correctionTechnician: techOf(o), problem: 'እርማት ጥያቄ',
          source: 'phone_admin', createdBy: isOp ? 'operator' : 'admin', createdById: who.id || '', createdByName: who.name,
          createdAt: new Date(), history: hist.map(x => ({ t: x.t, by: x.by, text: x.text }))
        });
        await ref.set(n);
        btn.textContent = '✅ ወደ አድሚን ተልኳል';
        try { hePushNotify(['admins'], '🛠️ እርማት ጥያቄ', n.fullName + ' — ' + n.appliance); } catch (e) {}
        if (tech) {   // ያሉት የመመደቢያ ፍተሻዎች (እግድ፣ ዋርኒግ...) በ assignOrder ይሰራሉ
          try {
            await assignOrder(id, tech);
            const a = (await ref.get()).data() || {};
            btn.textContent = a.status === 'Assigned' || a.scheduledTechnician ? '✅ ለ ' + tech + ' ተመድቧል' : '✅ ተጠይቋል — ገና አልተመደበም';
          } catch (e) { console.warn(e); btn.textContent = '✅ ተጠይቋል — ገና አልተመደበም'; }
        }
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
        const picks = onePerItem(done);
        // 👤 የደንበኛ ስም + የብልሽት አይነት + 👁 ሙሉ ታሪክ
        const key = String(g('admCorPhone').value).trim();
        if (done.length) {
          const info = document.createElement('div'); info.style.cssText = 'border-top:1px solid #ddd;padding:8px 0';
          const head = document.createElement('div'); head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px';
          const name = document.createElement('b');
          const named = done.find(o => !o.workTag && o.fullName);   // ከሪፖርት የመጣ መዝገብ ስም «እርማት (1 ስራ)» ሊሆን ይችላል
          name.textContent = '👤 ' + (named ? named.fullName : '—');
          if (!named) db.collection('customers').doc('0' + String(key).replace(/\D/g, '').slice(-9)).get()
            .then(c => { if (c.exists && c.data().name) name.textContent = '👤 ' + c.data().name; }).catch(() => {});
          const eye = document.createElement('button'); eye.type = 'button'; eye.className = 'btn btn-sm btn-primary';
          eye.textContent = '👁 ታሪክ'; eye.setAttribute('data-cust-history', key);
          head.append(name, eye); info.appendChild(head);
          (picks.length ? picks.map(p => p.o) : [done[0]]).forEach(o => {
            const same = done.find(x => x.problem && x.appliance === o.appliance);
            const line = document.createElement('div');
            line.textContent = '🔧 ' + (o.appliance || '—') + (o.problem || same ? ' — ' + (o.problem || same.problem) : '');
            info.appendChild(line);
          });
          res.appendChild(info);
        }
        if (picks.length) res.appendChild(corOne(picks));
        else res.appendChild(document.createTextNode(done.length ? 'እርማት የሚጠየቅበት የተጠናቀቀ ስራ (' + CORRECTION_MONTHS + ' ወር ውስጥ) የለም' : 'ስራ አልተገኘም'));
      };
    }

    // ---- ቴክኒሻን: እርማት ስራ በሀ ሥር ብቻ ይጠናቀቃል ----
    if (typeof techDoneSetType !== 'function' || !g('doneCorCard')) return;
    let choice = '', lockedId = '';
    // ⚡ ብዛት እና መሳሪያ ከስራው በራሱ ይሞላሉ (ቴክኒሻኑ መቀየር ይችላል) — ደግሞ መጻፍ ስለማያስፈልግ አይያዝም
    const prefill = () => {
      const o = job(), count = g('doneCorCount');
      if (!o || !count) return;
      if (!count.value) { count.value = '1'; ['input', 'change'].forEach(n => count.dispatchEvent(new Event(n, { bubbles: true }))); }
      const row = document.querySelector('#doneCorApplList .te-row');
      const sel = row && row.querySelector('select');
      if (!sel || sel.value || !o.appliance) return;
      const norm = v => String(v || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/\s+/g, '');
      const am = typeof techApplianceAm === 'function' ? techApplianceAm(o.appliance) : o.appliance;   // Refrigerator → ፍሪጅ
      const hit = Array.from(sel.options).find(x => x.value && (norm(x.value) === norm(am) || norm(x.value) === norm(o.appliance)));
      sel.value = hit ? hit.value : 'Other';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      if (!hit) { const other = row.querySelector('input'); if (other) other.value = o.appliance; }
    };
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
      <button type="button" class="btn btn-warning btn-sm" id="corLater">📅 ለሌላ ቀን</button>
      <div id="corLaterBox" style="display:none;margin-top:8px"><label>📅 ቀን</label><input type="date" id="corDate" style="width:100%">
      <textarea id="corLaterReason" rows="3" style="width:100%;margin-top:6px" placeholder="ምክንያት"></textarea>
      <button type="button" class="btn btn-primary btn-sm" id="corLaterSend">አጠናቅ</button></div>
      <div id="corNoBox" style="display:none;margin-top:8px"><textarea id="corReason" rows="3" style="width:100%" placeholder="ያልተሰራበት ምክንያት"></textarea>
      <button type="button" class="btn btn-primary btn-sm" id="corSend">አጠናቅ</button></div>`;
    g('doneCorCard').before(box);
    const origType = techDoneSetType;
    const draw = () => {
      const on = !!job();
      box.style.display = on ? '' : 'none';
      ['doneTypeNew', 'doneTypeRef', 'doneTypeCor'].forEach(i => { if (g(i)) g(i).style.display = on ? 'none' : ''; });
      g('corNoBox').style.display = on && choice === 'no' ? '' : 'none';
      g('corLaterBox').style.display = on && choice === 'later' ? '' : 'none';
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
    g('corYes').onclick = () => { choice = 'yes'; techDoneSetType('cor'); prefill(); };
    g('corNo').onclick = () => { choice = 'no'; techDoneSetType('cor'); };
    const today = () => typeof getBizDateKey === 'function' ? getBizDateKey() : new Date().toISOString().slice(0, 10);
    // አልተሰራም / ለሌላ ቀን → አድሚን ማጽደቂያ ይጠብቃል
    const send = async (button, why, retry, text) => {
      const o = job();
      if (!o) return;
      button.disabled = true;
      try {
        await db.collection('orders').doc(o.id).update({
          status: 'CorrectionFailed', correctionFailApproved: false, correctionFailReason: why, correctionFailedAt: new Date(), urgent: false,
          correctionRetryDate: retry, correctionFailRejectReason: '',
          history: firebase.firestore.FieldValue.arrayUnion({ t: Date.now(), by: technicianName, text: text })
        });
        o.status = 'CorrectionFailed';
        g('corReason').value = ''; g('corLaterReason').value = ''; g('corDate').value = ''; g('completeOrderId').value = ''; choice = '';
        origType(''); draw(); renderMyJobs();
        showToast('✅ ተመዝግቧል — አድሚን እስኪያፀድቅ ይጠብቁ', 'success');
        try { hePushNotify(['admins'], '🛠️ እርማት ማጽደቅ ይፈልጋል', (o.fullName || '') + ' — ' + why); } catch (e) {}
      } catch (e) { console.warn(e); showToast('❌ አልተላከም — እንደገና ይሞክሩ', 'error'); }
      button.disabled = false;
    };
    g('corLater').onclick = () => {
      choice = 'later'; techDoneSetType('cor');
      g('corDate').min = new Date(Date.parse(today()) + 86400000).toISOString().slice(0, 10);
    };
    g('corSend').onclick = () => {
      const why = g('corReason').value.trim();
      if (!why) { showToast('⚠️ ምክንያት ይጻፉ', 'error'); return; }
      send(g('corSend'), why, '', '❌ እርማቱ አልተሰራም፦ ' + why);
    };
    g('corLaterSend').onclick = () => {
      const date = g('corDate').value, why = g('corLaterReason').value.trim();
      if (!date || date <= today()) { showToast('⚠️ ከዛሬ በኋላ ያለ ቀን ይምረጡ', 'error'); return; }
      if (!why) { showToast('⚠️ ምክንያት ይጻፉ', 'error'); return; }
      let shown = date; try { shown = heEthDay(date); } catch (e) {}
      send(g('corLaterSend'), '📅 ለ ' + shown + ' ተቀጥሯል — ' + why, date, '📅 እርማቱ ለ ' + shown + ' ተላለፈ፦ ' + why);
    };
  });
})();

/* 👷 በአድሚን መመደቢያ ዝርዝር ላይ የእርማት ስራ የመጨረሻ ሰሪ ቀድሞ ይመረጣል (መቀየር ይቻላል) */
(function () {
  const chosen = {};   // ሰው የመረጠው ዝርዝሩ ሲታደስ እንዳይጠፋ
  const Q = 'select.dashAssignSelect[data-id], select.assignSelect[data-id]';
  document.addEventListener('change', e => { if (e.target.matches && e.target.matches(Q)) chosen[e.target.dataset.id] = e.target.value; }, true);
  const fill = () => {
    let orders = [];
    try { orders = allOrders; } catch (e) { return; }
    document.querySelectorAll(Q).forEach(sel => {
      if (sel.value) return;
      const id = sel.dataset.id, o = orders.find(x => x.id === id);
      if (!o || o.orderType !== 'correction' || o.status !== 'Pending') return;
      const want = id in chosen ? chosen[id] : o.correctionTechnician;
      if (want && Array.from(sel.options).some(x => x.value === want)) sel.value = want;
    });
  };
  let timer;
  new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(fill, 150); }).observe(document.documentElement, { childList: true, subtree: true });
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

/* ⏳ «አልተሰራም» የተባለ እርማት፦ አድሚን እስኪያፀድቅ በቴክኒሻን ገጽ ይታያል፤ ሲፀድቅ ይነሳል */
document.addEventListener('DOMContentLoaded', function () {
  const list = document.getElementById('myJobsContainer');
  if (!list) return;
  const box = document.createElement('div');
  list.before(box);
  let drawn = '';
  setInterval(() => {
    let jobs = [];
    try { jobs = myOrders.filter(o => (o.status === 'CorrectionFailed' && o.correctionFailApproved !== true) || (o.status === 'Assigned' && o.correctionFailRejectReason)); } catch (e) { return; }
    const sig = jobs.map(o => o.id + o.status).join();
    if (sig === drawn) return;
    drawn = sig;
    box.textContent = '';
    jobs.forEach(o => {
      const d = document.createElement('div');
      d.style.cssText = 'border:2px dashed #F59E0B;border-radius:10px;padding:10px;margin-bottom:8px;white-space:pre-wrap';
      d.textContent = o.status === 'Assigned'
        ? `✖ አድሚን ውድቅ አድርጓል — እርማቱን እንደገና ይስሩ\n${o.fullName || '—'} · ${o.appliance || '—'}\n📝 ${o.correctionFailRejectReason}`
        : `⏳ አድሚን እስኪያፀድቅ — እርማት አልተሰራም\n${o.fullName || '—'} · ${o.appliance || '—'}\n📝 ${o.correctionFailReason || ''}`;
      box.appendChild(d);
    });
  }, 2000);
});

/* ✅ አድሚን «አልተሰራም» የተባለውን እርማት ያፀድቃል */
async function admApproveCorFail(id, btn) {
  if (!confirm('ይህ «አልተሰራም» እርማት ይጽደቅ? ከቴክኒሻኑ ገጽ ይነሳል።')) return;
  if (btn) btn.disabled = true;
  try {
    await db.collection('orders').doc(id).update({
      correctionFailApproved: true, correctionFailApprovedAt: new Date(),
      history: firebase.firestore.FieldValue.arrayUnion({ t: Date.now(), by: heActorName(), text: '✅ አልተሰራም የተባለው እርማት ጸደቀ' })
    });
    showToast('✅ ጸድቋል', 'success');
    if (btn) btn.textContent = '✅ ጸድቋል';
  } catch (e) { if (btn) btn.disabled = false; showToast('❌ ' + e.message, 'error'); }
}

/* ✖ ውድቅ፦ እርማቱ ከነምክንያቱ ወደ ተመሳሳዩ ቴክኒሻን ይመለሳል */
async function admRejectCorFail(id, btn) {
  const why = (prompt('✖ ውድቅ የሚደረግበትን ምክንያት ይጻፉ፦') || '').trim();
  if (!why) { showToast('⚠️ ምክንያት ሳይጻፍ ውድቅ አይደረግም', 'error'); return; }
  if (btn) btn.disabled = true;
  try {
    const ref = db.collection('orders').doc(id), o = (await ref.get()).data() || {};
    if (o.status !== 'CorrectionFailed' || o.correctionFailApproved) { showToast('ℹ️ ይህ ስራ ቀድሞ ተወስኗል', 'info'); return; }
    if (!o.technician) { if (btn) btn.disabled = false; showToast('⚠️ የቴክኒሻኑ ስም የለም — ስራውን መመለስ አልተቻለም', 'error'); return; }
    await ref.update({
      status: 'Assigned', correctionFailRejectReason: why.slice(0, 500), correctionFailRejectedAt: new Date(),
      history: firebase.firestore.FieldValue.arrayUnion({ t: Date.now(), by: heActorName(), text: '✖ «አልተሰራም» ውድቅ ተደረገ፦ ' + why.slice(0, 500) })
    });
    if (o.technicianId) db.collection('pushQueue').add({ toStaffId: o.technicianId, title: '✖ እርማቱን እንደገና ይስሩ', body: why.slice(0, 200), createdAt: Date.now(), sent: false }).catch(e => console.warn(e));
    showToast('✖ ውድቅ ተደርጎ ለ ' + o.technician + ' ተመልሷል', 'success');
    if (btn) btn.textContent = '✖ ተመልሷል';
  } catch (e) { if (btn) btn.disabled = false; showToast('❌ ' + e.message, 'error'); }
}

/* 🛠️ «እርማት» ማጽደቂያ ካርድ (አድሚን) — አልተሰራም የተባሉ እርማቶች እስኪወሰኑ እዚህ ይቆያሉ */
document.addEventListener('DOMContentLoaded', function () {
  const tab = document.getElementById('tab-dashboard');
  if (!tab) return;
  const card = document.createElement('div');
  card.className = 'card'; card.id = 'corApprovalCard';
  card.style.cssText = 'display:none;border:2px solid #D97706';
  tab.prepend(card);
  const add = (parent, tag, text, css) => { const e = document.createElement(tag); e.textContent = text; if (css) e.style.cssText = css; parent.appendChild(e); return e; };
  const render = rows => {
    card.textContent = '';
    card.style.display = rows.length ? '' : 'none';
    add(card, 'h3', `🛠️ እርማት — ማጽደቂያ (አልተሰራም) · ${rows.length}`);
    // ከሁለት በላይ ከሆነ አይዘረጋም፤ በራሱ ውስጥ ስክሮል ይደረጋል
    const list = add(card, 'div', '');
    rows.forEach(o => {
      const row = add(list, 'div', '', 'border-top:1px solid #ddd;padding:10px 0');
      add(row, 'span', '🛠️ እርማት', 'background:#D97706;color:#fff;font-weight:800;border-radius:6px;padding:3px 10px');
      add(row, 'div', `${o.fullName || '—'} · ${o.appliance || '—'} · 📱 ${o.phone || '—'}`, 'font-weight:700;margin-top:6px');
      add(row, 'div', `👷 ${o.technician || '—'}\n📝 ያልተሰራበት ምክንያት፦ ${o.correctionFailReason || '—'}`, 'white-space:pre-wrap;font-size:.85rem');
      const bar = add(row, 'div', '', 'display:flex;gap:8px;margin-top:8px');
      const button = (text, cls, fn) => { const b = add(bar, 'button', text); b.type = 'button'; b.className = 'btn btn-sm ' + cls; b.onclick = () => fn(o.id, b); };
      button('✅ አፅድቅ', 'btn-success', admApproveCorFail);
      button('✖ ውድቅ', 'btn-danger', admRejectCorFail);
      // 👁 ዝርዝር እና ታሪክ
      const eye = add(bar, 'button', '👁 ታሪክ'); eye.type = 'button'; eye.className = 'btn btn-sm btn-primary';
      eye.onclick = () => viewOrder(o.id);
    });
    fit(list);
  };
  // ቁመቱ = የመጀመሪያዎቹ ሁለት ስራዎች (ገጹ ተደብቆ ከሆነ ግምታዊ)
  const fit = list => {
    const kids = list.children;
    if (kids.length <= 2) return;
    const h = kids[0].offsetHeight + kids[1].offsetHeight;
    list.style.cssText = 'max-height:' + (h ? h + 24 : 420) + 'px;overflow-y:auto;-webkit-overflow-scrolling:touch';
  };
  let stop = null;
  const listen = () => {
    stop = db.collection('orders').where('status', '==', 'CorrectionFailed').onSnapshot(
      s => render(s.docs.map(d => Object.assign({ id: d.id }, d.data())).filter(o => o.correctionFailApproved !== true)),
      e => { console.warn('correction approvals', e); setTimeout(listen, 15000); });
  };
  listen();
});

/* 👁 የደንበኛ ታሪክ (አድሚን ፍለጋ)፦ የደንበኛ ፋይል + ሁሉም መዝገቦች (ከሪፖርት የተመዘገቡም) */
document.addEventListener('click', async function (ev) {
  const btn = ev.target.closest && ev.target.closest('[data-cust-history]');
  if (!btn) return;
  const d = String(btn.dataset.custHistory).replace(/\D/g, '');
  if (d.length < 9) { showToast('⚠️ ታሪክ ለማየት በስልክ ቁጥር ይፈልጉ', 'error'); return; }
  const tail = d.slice(-9), vars = ['0' + tail, '+251' + tail, '251' + tail, tail, `+251 ${tail.slice(0, 2)} ${tail.slice(2, 5)} ${tail.slice(5)}`];
  btn.disabled = true;
  try {
    const found = {};
    const [snaps, cust] = await Promise.all([
      Promise.all(['phone', 'altPhone'].map(f => db.collection('orders').where(f, 'in', vars).get())),
      db.collection('customers').doc('0' + tail).get()
    ]);
    snaps.forEach(s => s.docs.forEach(x => { found[x.id] = Object.assign({ id: x.id }, x.data()); }));
    const ms = v => v && v.toMillis ? v.toMillis() : +new Date(v || 0) || 0;
    const when = v => { try { return ms(v) ? formatEthDateTime(new Date(ms(v))) : '—'; } catch (e) { return '—'; } };
    const back = document.createElement('div');
    back.style.cssText = 'position:fixed;inset:0;z-index:900;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:14px';
    const box = document.createElement('div');
    box.style.cssText = 'background:#fff;color:#111;border-radius:14px;padding:14px;width:100%;max-width:460px;max-height:85vh;overflow:auto';
    const add = (parent, tag, text, css) => { const e = document.createElement(tag); e.textContent = text; if (css) e.style.cssText = css; parent.appendChild(e); return e; };
    const c = cust.exists ? cust.data() : null;
    add(box, 'h3', '👁 የደንበኛ ታሪክ — ' + ((c && c.name) || ''), 'margin:0 0 8px;font-size:1rem');
    if (c) add(box, 'div', `📍 ${c.address || '—'}\n🕒 ፋይል የታደሰበት፦ ${when(c.updatedAt)}` + (c.lastTechnician ? `\n👷 የመጨረሻ ቴክኒሻን፦ ${c.lastTechnician} (${when(c.lastTechnicianAt)})` : ''), 'white-space:pre-wrap;font-size:.85rem');
    const list = Object.values(found).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
    if (!list.length) add(box, 'div', 'በዚህ ስልክ የተቀመጠ የስራ መዝገብ የለም (የደንበኛ ፋይል ብቻ አለ)።', 'margin-top:10px;font-weight:700');
    list.forEach(o => {
      const row = add(box, 'div', '', 'border-top:1px solid #ddd;margin-top:8px;padding-top:8px;font-size:.85rem');
      add(row, 'div', `${o.status === 'Completed' ? '✅' : '⏳'} ${o.appliance || '—'} · ${o.technician || o.workedBy || 'ያልተመደበ'}${o.workTag ? ' · (ከሪፖርት)' : ''}\n📅 ${when(o.createdAt)}`, 'white-space:pre-wrap;font-weight:700');
      const h = add(row, 'div', '');
      if (window.heHistoryHtml) h.innerHTML = window.heHistoryHtml(o);
    });
    const close = add(box, 'button', 'ዝጋ', 'display:block;width:100%;margin-top:12px;padding:10px;border:1px solid #ccc;border-radius:8px;background:#fff;color:#111');
    close.type = 'button'; close.onclick = () => back.remove();
    back.appendChild(box); document.body.appendChild(back);
  } catch (e) { showToast('❌ ' + (e.message || e), 'error'); }
  btn.disabled = false;
});

/* 📅 ቀኑ የደረሰ (የጸደቀ) እርማት ወደ ቴክኒሻኑ ይመለሳል — አድሚን ወይም ቴክኒሻኑ አፑን ሲከፍት */
(function () {
  const busy = {};
  const today = () => typeof getBizDateKey === 'function' ? getBizDateKey() : new Date().toISOString().slice(0, 10);
  const due = o => o && o.status === 'CorrectionFailed' && o.correctionFailApproved === true && o.correctionRetryDate && o.correctionRetryDate <= today();
  const run = () => {
    const seen = {};
    try { allOrders.forEach(o => { seen[o.id] = o; }); } catch (e) {}
    try { myOrders.forEach(o => { seen[o.id] = o; }); } catch (e) {}
    Object.values(seen).filter(o => due(o) && !busy[o.id]).forEach(async o => {
      busy[o.id] = true;
      try {
        const ref = db.collection('orders').doc(o.id);
        await db.runTransaction(async tx => {
          const d = (await tx.get(ref)).data();
          if (!due(d)) return;
          tx.update(ref, {
            status: d.technician ? 'Assigned' : 'Pending', needsAdminAssign: !d.technician, assignedAt: new Date(),
            correctionRetryDate: '', correctionFailApproved: false, correctionFailRejectReason: '',
            history: firebase.firestore.FieldValue.arrayUnion({ t: Date.now(), by: 'ሲስተም (ቀጠሮ)', text: '📋 የእርማት ቀጠሮ ደርሷል — ወደ ' + (d.technician || 'አድሚን') + ' ተመልሷል' })
          });
        });
      } catch (e) { console.warn('correction return', e); setTimeout(() => { delete busy[o.id]; }, 300000); }
    });
  };
  document.addEventListener('DOMContentLoaded', () => { setTimeout(run, 6000); setInterval(run, 60000); });
})();
