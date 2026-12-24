/* 🙋 «ልስራው» ጥያቄዎች — አድሚን ገጽ (መዳቢ ገጽ ላይ ያለው በአድሚንም ይታያል) */
document.addEventListener('DOMContentLoaded', function () {
  const tab = document.getElementById('tab-dashboard');
  if (!tab) return;
  const card = document.createElement('div');
  card.className = 'card';
  card.style.display = 'none';
  const appt = document.getElementById('dashApptBadge');
  const before = appt && appt.closest('.card');
  if (before) before.before(card); else tab.prepend(card);

  const who = () => { try { return heActorName(); } catch (e) { return 'admin'; } };
  const log = text => firebase.firestore.FieldValue.arrayUnion({ t: Date.now(), by: who(), text: text, st: 'work-request' });
  const at = o => { const v = o.workRequest && o.workRequest.at; return v && v.toMillis ? v.toMillis() : +new Date(v || 0) || 0; };
  const add = (parent, tag, text, css) => { const e = document.createElement(tag); e.textContent = text; if (css) e.style.cssText = css; parent.appendChild(e); return e; };

  async function approve(o) {
    const wr = o.workRequest || {}, ref = db.collection('orders').doc(o.id);
    const tech = (allTechnicians || []).find(t => t.id === wr.techId) || (allTechnicians || []).find(t => t.name === wr.techName);
    if (!tech) return showToast('ቴክኒሻኑ አልተገኘም', 'error');
    const cur = (await ref.get()).data() || {};
    if (!cur.workRequest || cur.workRequest.status !== 'pending') return showToast('ℹ️ ይህ ጥያቄ ቀድሞ ተወስኗል', 'info');
    if (cur.status === 'Completed') return showToast('✅ ስራው ቀድሞ ተጠናቋል', 'info');
    await assignOrder(o.id, tech.name);   // እግድ፣ ዋርኒግ፣ ቀጠሮ እና ማሳወቂያዎች እዚያ ይፈተሻሉ
    const now = (await ref.get()).data() || {};
    if (!((now.status === 'Assigned' && now.technician === tech.name) || now.scheduledTechnician === tech.name)) return;
    await ref.update({
      onHold: false, 'workRequest.status': 'approved', 'workRequest.decidedAt': new Date(), 'workRequest.decidedBy': who(),
      history: log('🙋✅ «ልስራው» ጥያቄ ጸድቋል — ለ ' + tech.name)
    });
  }

  async function reject(o) {
    const wr = o.workRequest || {};
    await db.collection('orders').doc(o.id).update({
      'workRequest.status': 'rejected', 'workRequest.decidedAt': new Date(), 'workRequest.decidedBy': who(),
      history: log('✖ የ«ልስራው» ጥያቄ ውድቅ ተደርጓል (' + (wr.techName || '') + ')')
    });
    showToast('ጥያቄው ውድቅ ተደርጓል', 'info');
    if (wr.techId) callWorker('pushNotify', { audience: ['staff:' + wr.techId], title: '✖ «ልስራው» ጥያቄዎ ውድቅ ተደርጓል', body: '#' + heJobCode(o.id, 8) }).catch(() => {});
  }

  function render(rows) {
    card.textContent = '';
    card.style.display = rows.length ? '' : 'none';
    add(card, 'h3', `🙋 «ልስራው» ጥያቄዎች (${rows.length})`);
    rows.sort((a, b) => at(b) - at(a)).forEach(o => {
      const wr = o.workRequest || {};
      const row = add(card, 'div', '', 'border-top:1px solid #ddd;padding:10px 0');
      const tech = (allTechnicians || []).find(t => t.id === wr.techId);
      add(row, 'div', `🙋 ${wr.techName || '—'}${tech && tech.phone ? ' 📱 ' + tech.phone : ''}`, 'font-weight:700');
      add(row, 'div', `${o.fullName || '—'} • ${o.appliance || '—'} • 📱 ${o.phone || '—'} • #${heJobCode(o.id, 8)}`, 'font-size:.8rem');
      let when = '';
      try { when = at(o) ? ' • ጠየቀ፦ ' + formatEthDateTime(new Date(at(o))) : ''; } catch (e) {}
      add(row, 'div', (o.status === 'Completed' ? '✅ ቀድሞ ተጠናቋል' : o.status === 'Assigned' && o.technician ? '📋 አሁን ለ ' + o.technician + ' ተመድቧል' : '⏳ ' + (o.status || 'Pending')) + when, 'font-size:.8rem;color:#7C3AED;font-weight:700');
      const bar = add(row, 'div', '', 'display:flex;gap:8px;margin-top:8px');
      const button = (text, cls, fn) => {
        const b = add(bar, 'button', text); b.type = 'button'; b.className = 'btn btn-sm ' + cls;
        b.onclick = async () => { b.disabled = true; try { await fn(o); } catch (e) { showToast('❌ ' + (e.message || e), 'error'); } b.disabled = false; };
      };
      if (o.status !== 'Completed') button('✓ ፍቀድ', 'btn-success', approve);
      button('✕ ውድቅ', 'btn-danger', reject);
    });
  }

  let stop = null;
  const listen = () => {
    if (stop) return;
    stop = db.collection('orders').where('workRequest.status', '==', 'pending').onSnapshot(
      s => render(s.docs.map(d => Object.assign({ id: d.id }, d.data()))),
      e => { console.warn('workRequest', e); stop = null; setTimeout(listen, 15000); });   // ከመግባት በፊት ከተከለከለ እንደገና
  };
  listen();
});
