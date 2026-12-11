/* Neón Música — pantalla "Reproduciendo" con letra sincronizada. */
(function () {
  'use strict';
  const T = window.__neonT || ((s) => s);
  const N = window.__neon;
  if (!N) return;
  const h = N.h;

  const CSS = `
.now{padding:0!important;background:#07060c}
.now .nbg{position:absolute;inset:-60px;background-size:cover;background-position:center;filter:blur(46px) brightness(.42) saturate(1.15);transform:scale(1.08)}
.now .shade{position:absolute;inset:0;background:
  linear-gradient(90deg,rgba(7,6,12,.78) 0%,rgba(7,6,12,.55) 40%,rgba(7,6,12,.86) 100%),
  linear-gradient(0deg,rgba(7,6,12,.96) 0%,rgba(7,6,12,0) 45%),
  linear-gradient(180deg,rgba(7,6,12,.85) 0%,rgba(7,6,12,0) 30%)}
.now .tl{position:absolute;left:84px;top:60px}
.now .tr{position:absolute;right:84px;top:72px}
.now .back{height:64px;padding:0 30px;font-size:23px;--c:0px;--clip:polygon(0 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%);--bg:rgba(12,14,25,.85)}
.now .nmain{position:absolute;left:84px;right:84px;top:270px;display:flex;gap:86px;align-items:center}
.now .bigart{width:600px;height:600px;flex:0 0 600px;--c:34px;--bw:3px;--bd:#C45CFF;filter:drop-shadow(0 0 26px rgba(196,92,255,.35))}
.now .info{flex:1;min-width:0}
.now .tt{font-family:'NeonChakra',sans-serif;font-weight:700;font-size:76px;line-height:1.02;margin-top:16px;text-transform:uppercase;
  color:#fff;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.now .ar{font-size:30px;color:#d6d2e2;margin-top:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.now .ly{margin-top:34px;border-left:3px solid rgba(94,242,255,.35);padding-left:24px;height:168px;overflow:hidden;position:relative;
  -webkit-mask-image:linear-gradient(180deg,transparent 0,#000 22%,#000 78%,transparent 100%)}
.now .lyl{will-change:transform;transition:transform .45s cubic-bezier(.25,.8,.3,1)}
.now .lyl div{height:56px;line-height:56px;font-size:32px;font-weight:600;color:#8f8ca6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
  transform-origin:0 50%;transition:color .35s ease,transform .35s ease,opacity .35s ease;opacity:.75}
.now .lyl div.c{color:#5EF2FF;transform:scale(1.12);opacity:1;text-shadow:0 0 16px rgba(94,242,255,.4)}
.now .lyl div.msg{color:#8f8ca6;opacity:1}
.now .prog{margin-top:42px}
.now .pbar{flex:1;height:8px;background:rgba(255,255,255,.14);position:relative}
.now .pbar i{position:absolute;inset:0;transform-origin:0 50%;transform:scaleX(0);transition:transform .5s linear;background:#C45CFF;box-shadow:0 0 14px rgba(196,92,255,.85)}
.now .pwrap{flex:1;padding:16px 0;--c:0px;--bd:transparent;--bg:transparent}
.now .pwrap.f.on{--bd:transparent;--bg:transparent;filter:none;transform:none}
.now .pbar{transition:height .15s ease}
.now .pwrap.on .pbar{height:12px}
.now .pwrap.on .pbar i{background:#5EF2FF;box-shadow:0 0 16px rgba(94,242,255,.8)}
.now .knob{position:absolute;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:#fff;
  box-shadow:0 0 14px rgba(94,242,255,.9);opacity:0;transition:opacity .15s ease,left .5s linear}
.now .pwrap.on .knob{opacity:1}
.now .seekhint{position:absolute;left:0;right:0;top:-34px;text-align:center;font-size:18px;letter-spacing:.12em;color:#5EF2FF;opacity:0;transition:opacity .15s}
.now .pwrap.on .seekhint{opacity:1}
.now .nwrap{position:absolute;inset:0;transition:opacity .25s ease}
.now.qopen .nwrap{opacity:.35}
.now .qpanel{position:absolute;top:0;right:0;bottom:0;width:860px;background:rgba(7,6,12,.95);border-left:2px solid rgba(94,242,255,.35);
  box-shadow:-30px 0 60px rgba(0,0,0,.6);transform:translateX(105%);transition:transform .25s cubic-bezier(.25,.8,.3,1);padding:64px 56px 40px 60px;
  display:flex;flex-direction:column}
.now.qopen .qpanel{transform:none}
.now .qpanel .qt{font-family:'NeonChakra',sans-serif;font-weight:700;font-size:46px;text-transform:uppercase;color:#fff;margin:10px 0 22px}
.now .qpanel .qwrap{flex:1;overflow:hidden;padding-left:12px}
.now .qpanel .trk{height:84px}
.now .qpanel .trk .n span:first-child{display:block;overflow:hidden;text-overflow:ellipsis}
.now .qpanel .trk .a{display:none}
.now .qpanel .trk.cur .n,.now .qpanel .trk.cur .no{color:#5EF2FF}
.now .qpanel .trk .sub{display:block;font-size:20px;color:#8f8ca6;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.now .ctl{display:flex;gap:20px;align-items:center;margin-top:34px}
.now .cbtn{width:82px;height:82px}
.now .cbtn.main{width:118px;height:118px;--c:20px}
.now .btn.vio{margin-left:36px;height:82px}
.now .btn.qb{height:82px}
.now.lyr .bigart{display:none}
/* letra completa: todo sube para que los botones sigan a la vista */
.now.lyr .nmain{top:150px}
.now.lyr .tt{-webkit-line-clamp:1;font-size:58px}
.now.lyr .ly{height:448px}
`;

  let styled = false;
  let lyrics = null;     // [{t, e, text}] o null
  let lyricsFor = '';
  let synced = false;
  let showFull = false;

  function tm(s) {
    if (!s) return NaN;
    if (/s$/.test(s)) return parseFloat(s);
    return s.split(':').map(parseFloat).reduce((a, b) => a * 60 + b, 0);
  }
  function parseTTML(ttml) {
    const doc = new DOMParser().parseFromString(ttml, 'text/xml');
    const ps = [...doc.getElementsByTagName('p')];
    const lines = ps.map((p) => ({ t: tm(p.getAttribute('begin')), e: tm(p.getAttribute('end')), text: (p.textContent || '').replace(/\s+/g, ' ').trim() }))
      .filter((l) => l.text);
    synced = lines.length > 0 && lines.every((l) => isFinite(l.t));
    return lines;
  }

  async function loadLyrics(np) {
    const a = (np && np.attributes) || {};
    const cid = (a.playParams && a.playParams.catalogId) || (np && !String(np.id).startsWith('i.') ? np.id : null);
    const key = cid || (np && np.id) || '';
    if (key === lyricsFor) return;
    lyricsFor = key;
    lyrics = null;
    N.emit('lyrics');
    if (!cid || a.hasLyrics === false) return;
    try {
      const j = await N.api(N.cat('songs/' + cid + '/lyrics'), {}, 3600000);
      const ttml = j && j.data && j.data[0] && j.data[0].attributes && j.data[0].attributes.ttml;
      if (ttml && lyricsFor === key) { lyrics = parseTTML(ttml); N.emit('lyrics'); }
    } catch (e) { /* sin letra */ }
  }

  let built = null; // la pantalla se construye una sola vez y se reutiliza
  N.screens.now = () => built || (built = buildNow());

  function buildNow() {
    if (!styled) { const st = document.createElement('style'); st.textContent = CSS; N.root().appendChild(st); styled = true; }
    const el = h('div', { class: 'now' });
    const bg = h('div', { class: 'nbg' });
    const art = h('div', { class: 'fr art bigart' });
    const title = h('div', { class: 'tt' });
    const artist = h('div', { class: 'ar' });
    const ly = h('div', { class: 'ly' });
    const tCur = h('div', { class: 'tm' }, '0:00');
    const tDur = h('div', { class: 'tm r' }, '0:00');
    const bar = h('i');
    const knob = h('b', { class: 'knob' });
    const pwrap = h('div', { class: 'f fr pwrap', style: 'position:relative' },
      h('div', { class: 'seekhint', text: '◀  10 s  ▶' }), h('div', { class: 'pbar' }, bar, knob));
    const setBar = (f) => { bar.style.transform = 'scaleX(' + f + ')'; knob.style.left = (f * 100) + '%'; };

    // En la barra: izquierda/derecha adelantan o atrasan 10 segundos.
    let seekTo = null, seekT = 0;
    pwrap._key = (dir) => {
      if (dir !== 'left' && dir !== 'right') return false;
      const mk = N.mk(); if (!mk) return true;
      const d = mk.currentPlaybackDuration || 0;
      if (seekTo == null) seekTo = mk.currentPlaybackTime || 0;
      seekTo = Math.max(0, Math.min(d - 1, seekTo + (dir === 'right' ? 10 : -10)));
      tCur.textContent = N.fmt(seekTo);
      setBar(d ? seekTo / d : 0);
      clearTimeout(seekT);
      seekT = setTimeout(() => { N.command('seek:' + Math.floor(seekTo)); seekTo = null; }, 600);
      return true;
    };

    const cb = (icon, fn, cls) => { const b = h('div', { class: 'f fr cbtn ' + (cls || '') }, N.icon(icon, cls === 'main' ? 44 : 32)); b._ok = fn; return b; };
    const shuffle = cb('shuffle', () => { const mk = N.mk(); mk.shuffleMode = mk.shuffleMode ? 0 : 1; modes(); });
    const prev = cb('prev', () => N.command('prev'));
    const play = cb('pause', () => N.command('toggle'), 'main');
    const next = cb('next', () => N.command('next'));
    const repeat = cb('repeat', () => { const mk = N.mk(); mk.repeatMode = mk.repeatMode === 0 ? 2 : mk.repeatMode === 2 ? 1 : 0; modes(); });
    const setFull = (on) => { showFull = on; el.classList.toggle('lyr', on); lyrBtn.querySelector('span') && (lyrBtn.querySelector('span').textContent = on ? T('Cerrar letra') : T('Letra')); renderLyrics(true); };
    const lyrBtn = N.button(T('Letra'), 'vio', () => setFull(!showFull));
    const queueBtn = N.button(T('Cola'), 'qb', () => openQueue(), 'queue');
    const backBtn = N.button(T('Atrás'), 'back', () => N.pop(), 'back');

    // Panel de Cola: se abre desde la derecha, encima de Reproduciendo (sin cambiar de pantalla).
    const qlist = h('div', { class: 'tracks', 'data-group': 'queue' });
    const qwrap = h('div', { class: 'qwrap vs' }, qlist);
    const qpanel = h('div', { class: 'qpanel' }, h('div', { class: 'k', text: T('// A continuación') }),
      h('div', { class: 'qt', text: T('Cola') }), qwrap);
    const nwrap = h('div', { class: 'nwrap' },
      h('div', { class: 'tl' }, backBtn),
      h('div', { class: 'tr badge', text: T('Sigue sonando al salir') }),
      h('div', { class: 'nmain' }, art, h('div', { class: 'info' },
        h('div', { class: 'k', text: T('// Reproduciendo') }), title, artist, ly,
        h('div', { class: 'prog' }, tCur, pwrap, tDur),
        h('div', { class: 'ctl', 'data-group': 'nowctl' }, shuffle, prev, play, next, repeat, lyrBtn, queueBtn))));
    el.append(bg, h('div', { class: 'shade' }), nwrap, qpanel);

    let qOpen = false;
    function renderQueue() {
      const mk = N.mk();
      const q = mk && mk.queue;
      const items = (q && q.items) || [];
      const pos = q ? q.position : -1;
      qlist.innerHTML = '';
      qwrap.scrollTop = 0;
      if (!items.length) { qlist.append(h('div', { class: 'empty', text: T('La cola está vacía.') })); return; }
      const start = Math.max(0, pos);
      items.slice(start, start + 100).forEach((it, k) => {
        const i = start + k;
        const a = it.attributes || {};
        const isNow = i === pos;
        const row = h('div', { class: 'f fr trk' + (isNow ? ' cur' : '') },
          h('div', { class: 'no', text: isNow ? '▶' : String(k).padStart(2, '0') }),
          h('div', { class: 'n' }, h('span', { text: a.name || it.title || '' }),
            h('span', { class: 'sub', text: isNow ? T('Sonando ahora') : (a.artistName || it.artistName || '') })),
          h('div', { class: 'du', text: a.durationInMillis ? N.fmt(a.durationInMillis / 1000) : '' }));
        row._ok = () => {
          if (!isNow) { try { mk.changeToMediaAtIndex(i); } catch (e) { N.toast(T('No se pudo cambiar de canción')); } }
          closeQueue();
        };
        qlist.append(row);
      });
    }
    function openQueue() {
      renderQueue();
      qOpen = true;
      el.classList.add('qopen');
      const rows = qlist.querySelectorAll('.f');
      N.focus(rows[1] || rows[0] || queueBtn);
    }
    function closeQueue() {
      if (!qOpen) return false;
      qOpen = false;
      el.classList.remove('qopen');
      N.focus(queueBtn);
      return true;
    }

    function modes() {
      const mk = N.mk(); if (!mk) return;
      shuffle.classList.toggle('act', !!mk.shuffleMode);
      repeat.classList.toggle('act', mk.repeatMode !== 0);
      const one = repeat.querySelector('.one');
      if (mk.repeatMode === 1 && !one) repeat.append(h('span', { class: 'one', text: '1' }));
      if (mk.repeatMode !== 1 && one) one.remove();
    }

    let lastArt = '', lastIdx = -2;
    function item() {
      const mk = N.mk();
      const np = mk && mk.nowPlayingItem;
      const a = (np && np.attributes) || {};
      title.textContent = a.name || T('Nada sonando');
      artist.textContent = [a.artistName, a.albumName].filter(Boolean).join(' · ');
      const url = a.artwork && a.artwork.url;
      if (url !== lastArt) {
        lastArt = url;
        art.innerHTML = '';
        art.style.setProperty('--ph', N.placeholder(a.name || ''));
        if (url) {
          const im = h('img', { src: N.art(url, 600), alt: '' }); art.append(im);
          im.style.opacity = '0'; im.style.transition = 'opacity .45s ease';
          im.onload = () => requestAnimationFrame(() => { im.style.opacity = '1'; });
          bg.style.backgroundImage = 'url("' + N.art(url, 300) + '")';
          try { bg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease-out' }); } catch (e) {}
        } else bg.style.backgroundImage = 'none';
      }
      const playing = mk && (mk.playbackState === 2 || mk.playbackState === 1 || mk.playbackState === 8);
      play.innerHTML = '';
      play.append(N.icon(playing ? 'pause' : 'play', 44));
      modes();
      loadLyrics(np);
    }

    // Letra: todas las líneas en una columna que se desliza suavemente hacia arriba.
    // Solo cambia la posición y el color de la línea actual (nada se borra ni se vuelve a dibujar).
    const LINE = 56;
    let lyFor = null, lyRows = [];
    function buildLyricRows() {
      lyFor = lyrics;
      ly.innerHTML = '';
      const col = h('div', { class: 'lyl' });
      lyRows = lyrics.map((l) => h('div', { text: l.text }));
      col.append(...lyRows);
      ly.append(col);
    }
    function renderLyrics(force) {
      const mk = N.mk();
      const t = (mk && mk.currentPlaybackTime) || 0;
      if (!lyrics || !lyrics.length) {
        if (force || lastIdx !== -1) {
          lastIdx = -1; lyFor = null; lyRows = [];
          ly.innerHTML = '';
          ly.append(h('div', { class: 'lyl' }, h('div', { class: 'msg', text: lyricsFor ? T('Letra no disponible para esta canción') : '' })));
        }
        return;
      }
      if (lyFor !== lyrics) { buildLyricRows(); lastIdx = -2; }
      let idx = synced ? -1 : 0;
      if (synced) { for (let i = 0; i < lyrics.length; i++) if (lyrics[i].t <= t + 0.25) idx = i; }
      if (!force && idx === lastIdx) return;
      const prev = lyRows[lastIdx];
      if (prev) prev.classList.remove('c');
      lastIdx = idx;
      const cur = lyRows[idx];
      if (cur && synced) cur.classList.add('c');
      // La línea actual queda en la 2.ª fila (o en la 4.ª con la letra completa).
      const before = showFull ? 3 : 1;
      const off = Math.max(0, idx - before) * LINE;
      const col = ly.firstChild;
      if (col) col.style.transform = 'translateY(' + (-off) + 'px)';
    }

    function time() {
      const mk = N.mk(); if (!mk) return;
      if (seekTo == null) {
        const t = mk.currentPlaybackTime || 0, d = mk.currentPlaybackDuration || 0;
        tCur.textContent = N.fmt(t);
        tDur.textContent = N.fmt(d);
        setBar(d ? Math.min(1, t / d) : 0);
      }
      renderLyrics(false);
    }

    let active = false;
    N.on('np', () => { if (active) { item(); if (qOpen) { renderQueue(); const r = qlist.querySelector('.f'); if (r) N.focus(r); } } });
    N.on('time', () => { if (active) time(); });
    N.on('lyrics', () => { if (active) { lastIdx = -2; renderLyrics(true); } });
    N.on('modes', () => { if (active) modes(); });

    return {
      el,
      first: () => play,
      focusRoot: () => (qOpen ? qpanel : nwrap), // con la Cola abierta, las flechas solo se mueven dentro del panel
      onBack: () => { if (closeQueue()) return true; if (showFull) { setFull(false); N.focus(lyrBtn); return true; } return false; },
      onShow: () => { active = true; item(); time(); renderLyrics(true); },
      onHide: () => { active = false; if (qOpen) { qOpen = false; el.classList.remove('qopen'); } },
    };
  }

  // ================================================================ PROTECTOR DE PANTALLA PROPIO
  // Si suena música y no tocas el control en 2 minutos, muestra portada, canción y letra.
  // Se mueve muy despacio (cada 45 s, en 4 s) para no marcar la pantalla. Sin parpadeos.
  const IDLE_MS = 120000;
  const AMB_CSS = `
#amb{position:absolute;inset:0;z-index:60;background:#05040a;opacity:0;visibility:hidden;transition:opacity 1.2s ease,visibility 0s 1.2s}
#amb.on{opacity:1;visibility:visible;transition:opacity 1.2s ease}
#amb .abg{position:absolute;inset:-80px;background-size:cover;background-position:center;filter:blur(60px) brightness(.32) saturate(1.2);transform:scale(1.1);transition:opacity 1s ease}
#amb .ashade{position:absolute;inset:0;background:linear-gradient(0deg,rgba(5,4,10,.92),rgba(5,4,10,.15) 60%,rgba(5,4,10,.6))}
#amb .aw{position:absolute;left:150px;bottom:150px;display:flex;gap:64px;align-items:flex-end;transition:transform 4s ease-in-out}
#amb .aart{width:420px;height:420px;flex:0 0 420px;--c:28px;--bw:3px;--bd:#C45CFF;filter:drop-shadow(0 0 30px rgba(196,92,255,.35))}
#amb .ainfo{max-width:1100px;min-width:0}
#amb .at{font-family:'NeonChakra',sans-serif;font-weight:700;font-size:66px;line-height:1.04;text-transform:uppercase;color:#fff;margin-top:14px;
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
#amb .aa{font-size:30px;color:#d6d2e2;margin-top:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#amb .al{margin-top:36px;min-height:60px;font-size:42px;font-weight:700;color:#5EF2FF;text-shadow:0 0 20px rgba(94,242,255,.45)}
#amb .ack{position:absolute;right:120px;top:90px;font-family:'NeonChakra',sans-serif;font-weight:700;font-size:72px;color:#fff;transition:transform 4s ease-in-out}
#amb .ahint{position:absolute;right:120px;top:180px;font-size:20px;color:#8d8ca3;transition:transform 4s ease-in-out}
`;
  let lastInput = Date.now(), amb = null, ambOn = false, ambIdx = -2, ambArt = '';
  const ambEl = {};

  function buildAmb() {
    const st = document.createElement('style'); st.textContent = AMB_CSS; N.root().appendChild(st);
    amb = h('div', { id: 'amb' });
    ambEl.bg = h('div', { class: 'abg' });
    ambEl.art = h('div', { class: 'fr art aart' });
    ambEl.t = h('div', { class: 'at' });
    ambEl.a = h('div', { class: 'aa' });
    ambEl.l = h('div', { class: 'al' });
    ambEl.w = h('div', { class: 'aw' }, ambEl.art, h('div', { class: 'ainfo' }, h('div', { class: 'k', text: T('// Reproduciendo') }), ambEl.t, ambEl.a, ambEl.l));
    ambEl.ck = h('div', { class: 'ack' });
    ambEl.hint = h('div', { class: 'ahint', text: T('Presiona cualquier botón para volver') });
    amb.append(ambEl.bg, h('div', { class: 'ashade' }), ambEl.w, ambEl.ck, ambEl.hint);
    amb.addEventListener('click', () => hideAmb());
    N.root().getElementById('stage').append(amb);
  }

  function ambUpdate() {
    if (!ambOn) return;
    const mk = N.mk();
    const np = mk && mk.nowPlayingItem;
    const a = (np && np.attributes) || {};
    ambEl.t.textContent = a.name || '';
    ambEl.a.textContent = [a.artistName, a.albumName].filter(Boolean).join(' · ');
    const url = a.artwork && a.artwork.url;
    if (url !== ambArt) {
      ambArt = url;
      ambEl.art.innerHTML = '';
      ambEl.art.style.setProperty('--ph', N.placeholder(a.name || ''));
      if (url) {
        const im = h('img', { src: N.art(url, 600), alt: '' });
        im.style.opacity = '0'; im.style.transition = 'opacity .8s ease';
        im.onload = () => requestAnimationFrame(() => { im.style.opacity = '1'; });
        ambEl.art.append(im);
        ambEl.bg.style.backgroundImage = 'url("' + N.art(url, 300) + '")';
      } else ambEl.bg.style.backgroundImage = 'none';
      loadLyrics(np);
      ambIdx = -2;
    }
    ambLyric();
    N.native.keepScreen(!!mk && mk.playbackState === 2);
  }

  function ambLyric() {
    if (!ambOn) return;
    const mk = N.mk();
    let idx = -1, text = '';
    if (lyrics && lyrics.length && synced) {
      const t = (mk && mk.currentPlaybackTime) || 0;
      idx = 0;
      for (let i = 0; i < lyrics.length; i++) if (lyrics[i].t <= t + 0.25) idx = i;
      text = lyrics[idx].text;
    }
    if (idx === ambIdx) return;
    ambIdx = idx;
    ambEl.l.textContent = text;
    try { ambEl.l.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: 'ease-out' }); } catch (e) {}
  }

  function ambClock() {
    if (!ambOn) return;
    const d = new Date();
    ambEl.ck.textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function ambDrift() {
    if (!ambOn) return;
    const r = (a, b) => Math.round(a + Math.random() * (b - a));
    ambEl.w.style.transform = 'translate(' + r(-70, 90) + 'px,' + r(-60, 30) + 'px)';
    const c = 'translate(' + r(-60, 20) + 'px,' + r(-20, 50) + 'px)';
    ambEl.ck.style.transform = c;
    ambEl.hint.style.transform = c;
  }

  function showAmb() {
    if (!amb) buildAmb();
    ambOn = true;
    ambArt = '';
    amb.classList.add('on');
    ambUpdate(); ambClock(); ambDrift();
  }

  function hideAmb() {
    lastInput = Date.now();
    if (!ambOn) return;
    ambOn = false;
    amb.classList.remove('on');
    N.native.keepScreen(false);
  }

  /** Cualquier tecla o clic: si el protector está visible, solo lo quita. */
  N.wake = () => { lastInput = Date.now(); if (ambOn) { hideAmb(); return true; } return false; };
  const baseKey = N.key;
  N.key = (k) => (N.wake() ? true : baseKey(k));

  N.on('np', ambUpdate);
  N.on('time', ambLyric);
  N.on('lyrics', () => { ambIdx = -2; ambLyric(); });
  setInterval(() => {
    if (ambOn) { ambClock(); return; }
    const mk = N.mk();
    if (!N.started || !mk || mk.playbackState !== 2) return;
    if (N.searchInput && N.root().activeElement === N.searchInput) return;
    if (Date.now() - lastInput > IDLE_MS) showAmb();
  }, 5000);
  setInterval(ambDrift, 45000);

  N.openNow = () => {
    if (!N.started) return;
    const mk = N.mk();
    if (!mk || !mk.nowPlayingItem) { if (N.topName() !== 'now') N.push('now', null, true); return; }
    if (N.topName() === 'now') return;
    N.push('now', null, true);
  };
})();
