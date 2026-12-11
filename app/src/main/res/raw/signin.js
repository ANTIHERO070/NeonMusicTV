/* Neón Música — ayuda para usar la página oficial de inicio de sesión de Apple con el control.
 * SOLO mueve el foco entre campos y botones, y los resalta.
 * NUNCA lee, copia ni guarda lo que escribes (ni el correo ni la contraseña). */
(function () {
  'use strict';
  if (window.__neonSignin) return;
  const SEL = 'input:not([type=hidden]):not([disabled]),button:not([disabled]),a[href],[role=button]:not([aria-disabled=true]),select';
  let cur = null;

  function docs() {
    const out = [{ doc: document, ox: 0, oy: 0 }];
    for (const f of document.querySelectorAll('iframe')) {
      try {
        const d = f.contentDocument; // solo iframes del mismo sitio de Apple
        if (d) { const r = f.getBoundingClientRect(); out.push({ doc: d, ox: r.left, oy: r.top }); }
      } catch (e) {}
    }
    return out;
  }
  function style(d) {
    if (d.getElementById('neon-signin-style')) return;
    const s = d.createElement('style');
    s.id = 'neon-signin-style';
    s.textContent = '.neon-focus{outline:4px solid #5EF2FF!important;outline-offset:3px!important;box-shadow:0 0 18px rgba(94,242,255,.8)!important}';
    (d.head || d.documentElement).appendChild(s);
  }
  function items() {
    const out = [];
    for (const { doc, ox, oy } of docs()) {
      style(doc);
      for (const el of doc.querySelectorAll(SEL)) {
        const r = el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) continue;
        const cs = doc.defaultView.getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none') continue;
        out.push({ el, l: r.left + ox, t: r.top + oy, r: r.right + ox, b: r.bottom + oy });
      }
    }
    return out;
  }
  function set(it) {
    if (cur && cur.el) cur.el.classList.remove('neon-focus');
    cur = it;
    if (!it) return;
    it.el.classList.add('neon-focus');
    try { it.el.scrollIntoView({ block: 'nearest' }); } catch (e) {}
  }
  function hint() {
    if (document.getElementById('neon-signin-hint')) return;
    const d = document.createElement('div');
    d.id = 'neon-signin-hint';
    d.textContent = 'Flechas: moverse   ·   OK: escribir o pulsar   ·   Atrás: cerrar';
    d.style.cssText = 'position:fixed;left:0;right:0;bottom:0;padding:14px;text-align:center;font:600 18px sans-serif;' +
      'letter-spacing:.08em;color:#5EF2FF;background:rgba(7,6,12,.92);border-top:1px solid rgba(94,242,255,.4);z-index:2147483647';
    document.body && document.body.appendChild(d);
  }

  function key(dir) {
    hint();
    const list = items();
    if (!list.length) return 'none';
    const found = cur && list.find((x) => x.el === cur.el);
    if (!found) { set(list.find((x) => x.el.tagName === 'INPUT') || list[0]); return 'moved'; }
    cur = found;
    if (dir === 'ok') {
      const el = cur.el;
      if (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') {
        if (el.type === 'checkbox' || el.type === 'radio') { el.click(); return 'click'; }
        // Le decimos a la app DÓNDE está la casilla (solo su posición en pantalla).
        // La app la "toca" como un dedo: así el teclado de la tele queda bien conectado.
        const W = window.innerWidth || 1, H = window.innerHeight || 1;
        const fx = Math.min(1, Math.max(0, ((cur.l + cur.r) / 2) / W));
        const fy = Math.min(1, Math.max(0, ((cur.t + cur.b) / 2) / H));
        return 'input:' + fx.toFixed(4) + ',' + fy.toFixed(4);
      }
      el.click();
      return 'click';
    }
    const a = cur;
    const cx = (a.l + a.r) / 2, cy = (a.t + a.b) / 2;
    let best = null, bs = Infinity;
    for (const b of list) {
      if (b.el === a.el) continue;
      const bx = (b.l + b.r) / 2, by = (b.t + b.b) / 2;
      let p, o;
      if (dir === 'down') { if (by <= cy + 2) continue; p = by - cy; o = Math.abs(bx - cx); }
      else if (dir === 'up') { if (by >= cy - 2) continue; p = cy - by; o = Math.abs(bx - cx); }
      else if (dir === 'right') { if (bx <= cx + 2) continue; p = bx - cx; o = Math.abs(by - cy) * 3; }
      else { if (bx >= cx - 2) continue; p = cx - bx; o = Math.abs(by - cy) * 3; }
      if (p + o < bs) { bs = p + o; best = b; }
    }
    if (best) {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      set(best);
    }
    return 'moved';
  }

  window.__neonSignin = { key };
  setTimeout(hint, 400);
})();
