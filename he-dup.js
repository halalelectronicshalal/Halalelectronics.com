/* 👯 «ድርብ ×2» ምልክቱን ሲጫኑ ተደራቢዎቹ ይታያሉ፤ አንዱን ማጥፋት ይቻላል */
(function () {
  function open(id) {
    const o = (allOrders || []).find(x => x.id === id);
    if (!o) return;
    const back = document.createElement('div');
    back.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:14px';
    const box = document.createElement('div');
    box.style.cssText = 'background:#fff;color:#111;border-radius:14px;padding:14px;width:100%;max-width:440px;max-height:85vh;overflow:auto';
    const add = (tag, text, css, parent) => { const e = document.createElement(tag); e.textContent = text; e.style.cssText = css || ''; (parent || box).appendChild(e); return e; };
    add('h3', '👯 ተደራቢ ትዕዛዞች — የትኛው ይጥፋ?', 'margin:0 0 8px;font-size:1rem');
    [o].concat(heDupOpenOrders(o)).forEach(x => {
      const card = add('div', '', 'border:1px solid #FCA5A5;border-radius:10px;padding:10px;margin-top:8px;white-space:pre-wrap;font-size:.85rem');
      let when = '';
      try { when = formatEthDateTime(x.createdAt); } catch (e) {}
      const who = x.technician || x.scheduledTechnician;
      add('div', `${x.fullName || '—'} · ${x.appliance || '—'}\n📍 ${x.address || '—'}\n🕒 ${when}\n${who ? '👷 ' + who : '⏳ ያልተመደበ'} · #${heJobCode(x.id, 6)}`, '', card);
      const b = add('button', '🗑 ይህን አጥፋ', 'display:block;width:100%;margin-top:8px;padding:10px;border:0;border-radius:8px;background:#DC2626;color:#fff;font-weight:700', card);
      b.type = 'button';
      b.onclick = async () => {
        b.disabled = true;
        await (typeof heDupDelete === 'function' ? heDupDelete : deleteOrder)(x.id);   // ሁለቱም መጀመሪያ ያረጋግጣሉ
        const gone = !(await db.collection('orders').doc(x.id).get()).exists;
        if (gone) back.remove(); else b.disabled = false;
      };
    });
    const c = add('button', 'ዝጋ', 'display:block;width:100%;margin-top:10px;padding:10px;border:1px solid #ccc;border-radius:8px;background:#fff;color:#111');
    c.type = 'button';
    c.onclick = () => back.remove();
    back.appendChild(box);
    document.body.appendChild(back);
  }
  document.addEventListener('click', e => {
    const badge = e.target.closest && e.target.closest('[data-dup]');
    if (!badge) return;
    e.preventDefault(); e.stopPropagation();
    open(badge.dataset.dup);
  }, true);
})();
