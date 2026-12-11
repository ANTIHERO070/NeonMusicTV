/* Neón Música — núcleo de la interfaz para TV.
 * Dibuja una capa propia encima de music.apple.com y usa MusicKit (la librería
 * oficial que ya trae la página) para pedir datos y reproducir.
 * Nunca toca formularios, contraseñas ni cookies. */
(function () {
  'use strict';
  const T = window.__neonT || ((s) => s);
  const N = (window.__neon = {});
  N.t = T;
  N.lang = window.__neonLang || 'es';
  const native = window.NeonNative || { state() {}, ready() {}, status() {}, keyboard() {}, hideKeyboard() {}, exit() {}, voice() {}, keepScreen() {} };
  N.native = native;
  const W = 1920, H = 1080;

  // ---------------------------------------------------------------- utilidades
  const LS = {
    get(k, d) { try { const v = localStorage.getItem('neon.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('neon.' + k, JSON.stringify(v)); } catch (e) {} },
  };
  N.LS = LS;
  N.mk = () => { try { return window.MusicKit && MusicKit.getInstance(); } catch (e) { return null; } };
  N.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  N.waitFor = async (fn, timeout) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) { const v = fn(); if (v) return v; await N.sleep(250); }
    return fn();
  };

  /** Crea elementos. El texto siempre va como texto (nunca como HTML). */
  function h(tag, a, ...kids) {
    const el = document.createElement(tag);
    if (a) for (const k in a) {
      const v = a[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('_') || k.startsWith('on')) el[k] = v;
      else el.setAttribute(k, v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }
  N.h = h;

  const ICON = {
    play: '<path d="M7 4.5v15l12.5-7.5z"/>',
    pause: '<path d="M6 4.5h4.2v15H6zM13.8 4.5H18v15h-4.2z"/>',
    next: '<path d="M5 5.5l10 6.5-10 6.5zM16.5 5.5h2.5v13h-2.5z"/>',
    prev: '<path d="M19 5.5L9 12l10 6.5zM5 5.5h2.5v13H5z"/>',
    shuffle: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h4v4M4 20L20 4M20 16v4h-4M14.5 14.5L20 20M4 4l5 5"/></g>',
    repeat: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l3 3-3 3M4 11V9a4 4 0 014-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 01-4 4H4"/></g>',
    back: '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
    pin: '<path d="M14 3l7 7-2 1-3 3 .5 5-1.5 1.5-4-4L5 22l-1-1 5.5-6-4-4L7 9.5l5 .5 3-3z"/>',
    search: '<g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></g>',
    mic: '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21M8.5 21h7"/></g>',
    queue: '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 6h12M4 11h12M4 16h7"/></g><path d="M15 14.5v6l5-3z"/>',
  };
  N.icon = (name, size = 26) => {
    const s = h('span', { class: 'ic' });
    s.innerHTML = '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="currentColor" aria-hidden="true">' + ICON[name] + '</svg>';
    return s;
  };

  /** Plantilla de portada de Apple -> URL real del tamaño pedido. */
  N.art = (url, size) => (url ? url.replace('{w}', size).replace('{h}', size).replace('{c}', 'bb').replace('{f}', 'jpg') : '');

  const PLACEHOLDER = ['#3a1538', '#12263f', '#2d1f0e', '#10392c', '#2e1554', '#46141f'];
  N.placeholder = (name) => { let x = 0; for (const c of String(name)) x = (x * 31 + c.charCodeAt(0)) | 0; return PLACEHOLDER[Math.abs(x) % PLACEHOLDER.length]; };

  N.fmt = (sec) => {
    if (!isFinite(sec) || sec < 0) sec = 0;
    sec = Math.floor(sec);
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  };

  N.ago = (ts) => {
    if (!ts) return '';
    const d = Math.floor((Date.now() - ts) / 60000);
    if (d < 2) return T('Escuchada hace un momento');
    if (d < 60) return T('Escuchada hace {n} min', { n: d });
    const hrs = Math.floor(d / 60);
    if (hrs < 24) return hrs === 1 ? T('Escuchada hace 1 hora') : T('Escuchada hace {n} horas', { n: hrs });
    const days = Math.floor(hrs / 24);
    return days === 1 ? T('Escuchada hace 1 día') : T('Escuchada hace {n} días', { n: days });
  };

  // ---------------------------------------------------------------- datos (API de Apple Music vía MusicKit)
  N.sf = 'us';
  const cache = new Map();
  N.api = async (path, params, ttl = 300000) => {
    const key = path + '?' + JSON.stringify(params || {});
    const c = cache.get(key);
    if (c && Date.now() - c.t < ttl) return c.v;
    const mk = N.mk();
    let res;
    try { res = await mk.api.music(path, params || {}); }
    catch (e) { await N.sleep(800); res = await mk.api.music(path, params || {}); }
    const v = res && res.data;
    cache.set(key, { t: Date.now(), v });
    return v;
  };
  N.cat = (p) => '/v1/catalog/' + N.sf + '/' + p;
  /** Pide todas las páginas (hasta "max" elementos). */
  N.apiAll = async (path, params, max = 300) => {
    let j = await N.api(path, params);
    let out = (j && j.data) || [];
    while (j && j.next && out.length < max) {
      j = await N.api(j.next, {});
      out = out.concat((j && j.data) || []);
    }
    return out;
  };

  /** Convierte un recurso de Apple en un elemento sencillo para la interfaz. */
  N.item = (r) => {
    if (!r || !r.attributes) return null;
    const a = r.attributes, t = r.type || '';
    const kind = t.includes('playlist') ? 'playlist' : t.includes('album') ? 'album'
      : t.includes('station') ? 'station' : t.includes('song') ? 'song' : null;
    if (!kind) return null;
    return {
      kind, id: r.id, lib: t.startsWith('library-'),
      name: a.name || '',
      sub: a.artistName || a.curatorName || (a.editorialNotes && a.editorialNotes.short) || '',
      art: (a.artwork && a.artwork.url) || '',
      modified: a.lastModifiedDate || a.dateAdded || '',
      tracks: a.trackCount || 0,
      dur: a.durationInMillis || 0,
      album: a.albumName || '',
      globalId: a.playParams && a.playParams.globalId,
    };
  };
  N.items = (arr) => (arr || []).map(N.item).filter(Boolean);
  N.slim = (it) => ({ kind: it.kind, id: it.id, lib: it.lib, name: it.name, sub: it.sub, art: it.art, tracks: it.tracks });

  // ---------------------------------------------------------------- mis playlists: conteo propio y fijadas
  N.counts = () => LS.get('counts', {});
  N.lastPlayed = () => LS.get('last', {});
  N.pins = () => LS.get('pins', []);
  N.isPinned = (it) => N.pins().some((p) => p.id === it.id);

  N.togglePin = (it) => {
    if (!it || it.kind !== 'playlist') { N.toast(T('Solo puedes fijar playlists')); return; }
    let pins = N.pins();
    if (pins.some((p) => p.id === it.id)) {
      pins = pins.filter((p) => p.id !== it.id);
      N.toast(T('Quitada de Fijadas: {name}', { name: it.name }));
    } else {
      if (pins.length >= 4) { N.toast(T('Ya tienes 4 fijadas. Mantén OK sobre una para quitarla.')); return; }
      pins.push(N.slim(it));
      N.toast(T('Fijada: {name}', { name: it.name }));
    }
    LS.set('pins', pins);
    N.emit('pins');
  };

  /** Tus playlists, de la que más escuchas a la que menos. */
  N.myPlaylists = async () => {
    const list = N.items(await N.apiAll('/v1/me/library/playlists', { limit: 100 }, 400));
    let recent = [];
    try { recent = (await N.api('/v1/me/recent/played', { limit: 10 }, 120000)).data || []; } catch (e) {}
    const rank = (it) => {
      const i = recent.findIndex((r) => r.id === it.id || (it.globalId && r.id === it.globalId) ||
        (r.attributes && r.attributes.name === it.name && String(r.type).includes('playlist')));
      return i < 0 ? 999 : i;
    };
    const counts = N.counts(), last = N.lastPlayed();
    return list.sort((a, b) =>
      (counts[b.id] || 0) - (counts[a.id] || 0) ||
      (last[b.id] || 0) - (last[a.id] || 0) ||
      rank(a) - rank(b) ||
      String(b.modified).localeCompare(String(a.modified)));
  };

  /** "23 canciones" (se guarda un día para no pedirlo siempre). */
  N.trackCount = async (it) => {
    if (it.tracks) return it.tracks;
    const tc = LS.get('tc', {});
    const c = tc[it.id];
    if (c && Date.now() - c.t < 86400000) return c.n;
    const path = it.lib ? '/v1/me/library/playlists/' + it.id + '/tracks' : N.cat('playlists/' + it.id + '/tracks');
    const j = await N.api(path, { limit: 100 });
    let n = (j && j.meta && j.meta.total) || ((j && j.data) || []).length;
    if (!(j && j.meta && j.meta.total) && j && j.next) n = n + '+';
    tc[it.id] = { n, t: Date.now() };
    LS.set('tc', tc);
    return n;
  };
  N.fillCount = (el, it, prefix) => {
    N.trackCount(it).then((n) => { el.textContent = (prefix || '') + (n === 1 ? T('1 canción') : T('{n} canciones', { n })); }).catch(() => {});
  };

  // ---------------------------------------------------------------- reproducir
  N.play = async (it, opts = {}) => {
    N._userAt = Date.now();
    const mk = N.mk();
    if (!mk || !it) return;
    const key = { playlist: 'playlist', album: 'album', station: 'station', song: 'song' }[it.kind];
    try {
      if (it.kind !== 'station') mk.shuffleMode = opts.shuffle ? 1 : 0;
      const q = { [key]: it.id, startPlaying: true };
      if (opts.startWith != null) q.startWith = opts.startWith;
      await mk.setQueue(q);
      if (mk.playbackState !== 2) await mk.play();
      if (it.kind === 'playlist') {
        const c = N.counts(); c[it.id] = (c[it.id] || 0) + 1; LS.set('counts', c);
        const l = N.lastPlayed(); l[it.id] = Date.now(); LS.set('last', l);
        N.homeDirty = true;
      }
      if (opts.openNow !== false) N.openNow();
    } catch (e) {
      // Solo el tipo de error (nunca datos de la cuenta), para poder diagnosticar.
      try { console.error('NEON play error', e && (e.errorCode || e.name), e && e.message, e && e.description); } catch (x) {}
      N.toast(T('No se pudo reproducir. Intenta de nuevo.'));
    }
  };

  /** Llega desde la app cuando terminas de hablar en la búsqueda por voz. */
  N.voiceResult = (text) => {
    if (!N.started || !text) return;
    N.wake && N.wake();
    N.showTab('search');
    if (N.searchFor) N.searchFor(String(text));
  };

  N.command = (cmd) => {
    const mk = N.mk();
    if (!mk) return;
    N._userAt = Date.now(); // lo pidió la persona (no la tele)
    try {
      if (cmd === 'play') mk.play();
      else if (cmd === 'pause') mk.pause();
      else if (cmd === 'toggle') (mk.playbackState === 2 ? mk.pause() : mk.play());
      else if (cmd === 'next') mk.skipToNextItem();
      else if (cmd === 'prev') (mk.currentPlaybackTime > 4 ? mk.seekToTime(0) : mk.skipToPreviousItem());
      else if (cmd.startsWith('seek:')) mk.seekToTime(Number(cmd.slice(5)));
    } catch (e) {}
  };

  /** Le cuenta a la app qué suena (para la MediaSession y el servicio). */
  N.report = () => {
    const mk = N.mk();
    if (!mk) return;
    const np = mk.nowPlayingItem;
    const a = (np && np.attributes) || {};
    native.state(JSON.stringify({
      state: mk.playbackState,
      title: a.name || '', artist: a.artistName || '', album: a.albumName || '',
      art: N.art(a.artwork && a.artwork.url, 600),
      dur: mk.currentPlaybackDuration || 0, pos: mk.currentPlaybackTime || 0,
      userAgo: Date.now() - (N._userAt || 0), // hace cuánto la persona tocó play/pausa
    }));
  };

  // ---------------------------------------------------------------- eventos internos
  const listeners = {};
  N.on = (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); };
  N.emit = (ev, x) => { (listeners[ev] || []).forEach((fn) => { try { fn(x); } catch (e) {} }); };

  // ---------------------------------------------------------------- estilos
  const FONT_CSS =
    "@font-face{font-family:'NeonChakra';src:url(/neontv/fonts/ChakraPetch-Medium.ttf) format('truetype');font-weight:500}" +
    "@font-face{font-family:'NeonChakra';src:url(/neontv/fonts/ChakraPetch-SemiBold.ttf) format('truetype');font-weight:600}" +
    "@font-face{font-family:'NeonChakra';src:url(/neontv/fonts/ChakraPetch-Bold.ttf) format('truetype');font-weight:700}" +
    "@font-face{font-family:'NeonInter';src:url(/neontv/fonts/Inter.ttf) format('truetype');font-weight:100 900}" +
    // Registrar los colores del marco permite que cambien de forma suave (animación de color).
    "@property --bd{syntax:'<color>';inherits:true;initial-value:transparent}" +
    "@property --bg{syntax:'<color>';inherits:true;initial-value:transparent}" +
    // La página de Apple queda cargada debajo (la necesitamos para sonar), pero oculta.
    'html,body{overflow:hidden!important;background:#07060c!important}' +
    'body>:not(#neon-host){visibility:hidden!important}' +
    // Los avisos propios de la página de Apple (p. ej. "Authorization failed") no se usan en la tele.
    'dialog,[role=dialog],[role=alertdialog]{display:none!important}' +
    '#neon-host{position:fixed;inset:0;z-index:2147483646;background:#07060c;contain:strict}';

  N.CSS = `
:host{all:initial}
*{box-sizing:border-box;margin:0;padding:0}
#stage{position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;overflow:hidden;
  font-family:'NeonInter',system-ui,sans-serif;color:#e9e8f2;background:#07060c;-webkit-font-smoothing:antialiased}
.bg{position:absolute;inset:0;background:
  radial-gradient(1100px 700px at 88% 8%,rgba(196,92,255,.16),transparent 60%),
  radial-gradient(900px 600px at 0% 100%,rgba(94,242,255,.06),transparent 60%),#07060c}
.grid{position:absolute;left:0;right:0;bottom:104px;height:90px;opacity:.55;pointer-events:none}
.ch{font-family:'NeonChakra','NeonInter',sans-serif;text-transform:uppercase}
.k{font-family:'NeonChakra',sans-serif;text-transform:uppercase;letter-spacing:.22em;color:#5EF2FF;font-weight:600;font-size:21px}
.dim{color:#8d8ca3}
.ic{display:inline-flex;align-items:center;justify-content:center;line-height:0}

/* marcos con esquinas cortadas */
.fr{position:relative;--c:16px;--bw:2px;--bd:rgba(94,242,255,.16);--bg:#0c0e19;
  --clip:polygon(var(--c) 0,100% 0,100% calc(100% - var(--c)),calc(100% - var(--c)) 100%,0 100%,0 var(--c))}
.fr::before{content:'';position:absolute;inset:0;background:var(--bd);clip-path:var(--clip)}
.fr::after{content:'';position:absolute;inset:var(--bw);background:var(--bg);clip-path:var(--clip)}
.fr>*{position:relative;z-index:1}
.f{outline:none;transition:transform .12s ease-out}
/* animaciones suaves (solo al hacer algo; nada parpadea ni se repite sin fin) */
@keyframes cIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.card,.pin,.trk{animation:cIn .2s ease-out backwards;animation-delay:var(--d,0ms)}
.card.on{transform:translateY(-6px)}
.pin.on{transform:translateY(-4px)}
.trk.on{transform:translateX(6px)}
.btn.on,.cbtn.on,.tab.on{transform:translateY(-3px)}
.f.on{filter:drop-shadow(0 0 12px rgba(196,92,255,.55))}
.f.on.fr,.f.on .fr{--bd:#C45CFF}
.btn{display:inline-flex;align-items:center;gap:14px;height:68px;padding:0 34px;white-space:nowrap;flex:none;font-family:'NeonChakra',sans-serif;
  font-weight:700;font-size:25px;letter-spacing:.14em;text-transform:uppercase;color:#e9e8f2;--c:14px}
.btn.pri{--bg:#5EF2FF;--bd:#5EF2FF;color:#07060c}
.btn.pri.on{filter:drop-shadow(0 0 16px rgba(94,242,255,.75));--bd:#fff}
.btn.vio{--bg:#C45CFF;--bd:#C45CFF;color:#07060c}
.btn.vio.on{filter:drop-shadow(0 0 16px rgba(196,92,255,.8));--bd:#fff}

/* barra superior */
#top{position:absolute;left:78px;right:78px;top:38px;height:70px;display:flex;align-items:center;gap:14px}
#logo{font-family:'NeonChakra',sans-serif;font-weight:700;font-size:38px;letter-spacing:.14em;color:#5EF2FF;margin-right:28px;
  text-shadow:0 0 18px rgba(94,242,255,.35)}
.tab{height:64px;padding:0 24px;white-space:nowrap;flex:none;display:flex;align-items:center;font-family:'NeonChakra',sans-serif;font-weight:600;
  font-size:22px;letter-spacing:.16em;text-transform:uppercase;color:#d9d8e6;--c:0px;
  --clip:polygon(0 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%)}
#top.tight{gap:8px}
#top.tight .tab{padding:0 15px;letter-spacing:.08em}
#top.tight #logo{margin-right:12px}
.tab.sel{--bg:#5EF2FF;--bd:#5EF2FF;color:#07060c}
.tab.on{--bd:#C45CFF}
.tab.sel.on{--bd:#fff;filter:drop-shadow(0 0 14px rgba(94,242,255,.7))}
.nowchip{height:64px;margin-right:10px;padding:0 18px 0 8px;display:flex;align-items:center;gap:12px;max-width:260px;--c:0px;
  --clip:polygon(0 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%);--bd:rgba(196,92,255,.5)}
.nowchip.off{display:none}
.nowchip .art{width:48px;height:48px;flex:0 0 48px;--c:8px}
.nowchip .tx{min-width:0}
.nowchip .k{font-size:13px;letter-spacing:.2em;margin:0}
.nowchip .n{font-size:20px;font-weight:600;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#clock{margin-left:auto;font-family:'NeonChakra',sans-serif;font-weight:700;font-size:44px;letter-spacing:.04em;color:#fff}

/* pantallas */
#screens{position:absolute;left:0;right:0;top:128px;bottom:104px}
.screen{position:absolute;inset:0;overflow:hidden;padding:12px 78px 60px}
.vs{overflow:hidden}
.hs{display:flex;gap:28px;overflow:hidden;padding:14px 16px 18px;margin:0 -16px}
.sec{margin-top:34px}
.sech{display:flex;align-items:center;gap:22px}
.sech .t{font-family:'NeonChakra',sans-serif;font-weight:700;font-size:27px;letter-spacing:.2em;text-transform:uppercase;color:#fff}
.sech .s{font-size:20px;color:#a9a8bd}
.sech .ln{flex:1;height:1px;background:linear-gradient(90deg,rgba(94,242,255,.35),rgba(94,242,255,.04))}
.loading{font-family:'NeonChakra',sans-serif;letter-spacing:.2em;color:#5EF2FF;opacity:.7;font-size:22px;text-transform:uppercase;padding:40px 0}
.empty{color:#8d8ca3;font-size:22px;padding:30px 0}

/* tarjetas */
.card{flex:0 0 auto;width:224px}
.card .art{width:224px;height:224px;--c:20px;--bw:3px;--bd:transparent}
.card.on .art{--bd:#C45CFF}
.art::after{background:var(--ph,#1a1a2a)}
.art img{position:absolute;inset:var(--bw);width:calc(100% - var(--bw)*2);height:calc(100% - var(--bw)*2);object-fit:cover;
  clip-path:var(--clip);z-index:1}
.card .n{margin-top:14px;font-size:22px;font-weight:500;color:#f1f0f8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.card .d{margin-top:4px;font-size:19px;color:#9a99b0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.card .pinmark{position:absolute;right:12px;top:12px;z-index:2;color:#5EF2FF;filter:drop-shadow(0 0 6px rgba(94,242,255,.8))}
.wrapgrid{display:flex;flex-wrap:wrap;gap:30px 30px;padding:14px 0}

/* inicio */
.home-top{display:flex;gap:40px;margin-top:6px}
.hero{width:874px;height:356px;--c:26px;--bg:#2a1130;--bd:rgba(196,92,255,.95);padding:62px 40px 0}
.hero::after{background:linear-gradient(120deg,#33133a,#1d0d24)}
.hero .t{font-family:'NeonChakra',sans-serif;font-weight:700;font-size:62px;line-height:1.05;margin-top:12px;text-transform:uppercase;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#fff}
.hero .s{font-size:25px;color:#c9c3d6;margin-top:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hero .b{display:flex;gap:16px;margin-top:30px}
.pins{flex:1}
.pins .k2{font-family:'NeonChakra',sans-serif;letter-spacing:.24em;font-size:20px;color:#a9a8bd;text-transform:uppercase;margin:4px 0 16px}
.pgrid{display:grid;grid-template-columns:1fr 1fr;gap:18px}
.pin{height:136px;display:flex;align-items:center;gap:20px;padding:0 20px;--c:14px;--bg:#0c0f1d}
.pin.on{--bg:#24102c}
.pin .art{width:80px;height:80px;flex:0 0 80px;--c:10px;--bw:0px;--bd:transparent}
.pin .n{font-size:23px;font-weight:600;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pin .d{font-size:18px;color:#9a99b0;margin-top:6px}
.pin .tx{min-width:0;flex:1}
.pin.empty-slot{justify-content:center;color:#6e6d86;font-size:19px;text-align:center;--bd:rgba(94,242,255,.10)}

/* mini reproductor */
#mini{position:absolute;left:0;right:0;bottom:0;height:104px;display:flex;align-items:center;gap:26px;padding:0 78px;
  background:linear-gradient(0deg,#07060c,rgba(7,6,12,.94));border-top:1px solid rgba(94,242,255,.22)}
#mini.off{display:none}
#mini .info{display:flex;align-items:center;gap:22px;width:470px;height:84px;padding:0 10px;--c:10px;--bd:transparent;--bg:transparent}
#mini .info.on{--bd:#C45CFF;--bg:#1b0d22}
#mini .art{width:76px;height:76px;flex:0 0 76px;--c:10px;--bw:0px;--bd:transparent}
#mini .n{font-size:24px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#mini .d{font-size:19px;color:#a9a8bd;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
#mini .tx{min-width:0}
.cbtn{width:66px;height:66px;display:flex;align-items:center;justify-content:center;--c:0px;color:#e9e8f2;--bg:#0c0e19}
.cbtn.main{--bg:#5EF2FF;--bd:#5EF2FF;color:#07060c}
.cbtn.on{--bd:#C45CFF}
.cbtn.main.on{--bd:#fff;filter:drop-shadow(0 0 14px rgba(94,242,255,.75))}
.cbtn.act{color:#5EF2FF;--bd:rgba(94,242,255,.6)}
.cbtn .one{position:absolute;right:9px;top:7px;font-size:12px;font-weight:800;color:#5EF2FF;z-index:2}
#mini .ctr{display:flex;gap:10px}
.prog{display:flex;align-items:center;gap:20px;flex:1}
.prog .tm{font-size:19px;color:#b9b8cc;width:56px;font-variant-numeric:tabular-nums}
.prog .tm.r{text-align:right}
.bar{flex:1;height:6px;background:rgba(255,255,255,.12);position:relative}
.bar i{position:absolute;left:0;top:0;bottom:0;width:100%;transform-origin:0 50%;transform:scaleX(0);transition:transform .5s linear;
  background:#C45CFF;box-shadow:0 0 12px rgba(196,92,255,.8)}
.badge{font-family:'NeonChakra',sans-serif;font-weight:600;font-size:19px;letter-spacing:.18em;color:#5EF2FF;
  border:2px solid rgba(94,242,255,.75);padding:12px 18px;text-transform:uppercase;white-space:nowrap}

/* detalle */
.dhead{display:flex;gap:50px;align-items:flex-end}
.dhead .art{width:330px;height:330px;flex:0 0 330px;--c:24px;--bw:3px;--bd:#C45CFF}
.dhead .t{font-family:'NeonChakra',sans-serif;font-weight:700;font-size:58px;line-height:1.05;text-transform:uppercase;margin-top:14px;
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:#fff}
.dhead .s{font-size:25px;color:#c9c3d6;margin-top:14px}
.dhead .b{display:flex;gap:16px;margin-top:30px}
.tracks{margin-top:36px;display:flex;flex-direction:column;gap:8px}
.trk{display:flex;align-items:center;gap:26px;height:70px;padding:0 26px;--c:10px;--bg:#0b0d17;--bd:rgba(94,242,255,.08)}
.trk.on{--bg:#1f0e27}
.trk .no{width:44px;color:#7d7c95;font-family:'NeonChakra',sans-serif;font-size:22px}
.trk .n{flex:1;font-size:23px;color:#f1f0f8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.trk .a{width:430px;font-size:20px;color:#9a99b0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.trk .du{width:70px;text-align:right;color:#9a99b0;font-size:20px}

/* buscar */
.sbox{display:flex;align-items:center;gap:20px;height:84px;padding:0 30px;width:1100px;--c:16px;--bg:#0c0e19;color:#5EF2FF}
.sbox input{flex:1;background:transparent;border:0;outline:0;color:#fff;font:500 30px 'NeonInter',sans-serif;caret-color:#5EF2FF}
.sbox input::placeholder{color:#6e6d86}
.hint{margin-top:16px;color:#7d7c95;font-size:19px}

/* inicio de sesión */
.signin{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
.signin .box{width:1000px;padding:70px 80px;--c:30px;--bd:rgba(196,92,255,.9);--bg:#140a1c;text-align:left}
.signin h1{font-family:'NeonChakra',sans-serif;font-weight:700;font-size:64px;letter-spacing:.06em;text-transform:uppercase;margin:14px 0 22px}
.signin p{font-size:25px;line-height:1.5;color:#c9c3d6;margin-bottom:12px}

/* aviso */
#toast{position:absolute;left:50%;bottom:140px;transform:translate(-50%,16px);opacity:0;transition:opacity .28s ease,transform .28s cubic-bezier(.2,.7,.3,1);
  padding:18px 30px;--c:12px;--bd:#5EF2FF;--bg:#0a1a22;font-size:22px;color:#e9fbff;pointer-events:none;white-space:nowrap;z-index:50}
#toast.show{opacity:1;transform:translate(-50%,0)}

/* pantallas completas (Reproduciendo) */
#layer{position:absolute;inset:0;display:none;z-index:20}
#layer.show{display:block}
`;

  // ---------------------------------------------------------------- estructura
  let root, stage, screensEl, layerEl, topEl, miniEl, toastEl, clockEl;
  N.root = () => root;

  function install() {
    if (document.getElementById('neon-host')) return;
    const st = document.createElement('style');
    st.id = 'neon-doc-style';
    st.textContent = FONT_CSS;
    (document.head || document.documentElement).appendChild(st);

    const host = document.createElement('div');
    host.id = 'neon-host';
    document.documentElement.appendChild(host);
    root = host.attachShadow({ mode: 'open' });
    const css = document.createElement('style');
    css.textContent = N.CSS;
    root.appendChild(css);

    stage = h('div', { id: 'stage' });
    root.appendChild(stage);
    // Clics de ratón (útil en el emulador o con un ratón en la tele): funcionan como OK.
    stage.addEventListener('click', (e) => {
      if (N.wake && N.wake()) return; // primer clic solo quita el protector
      const f = e.composedPath().find((n) => n.classList && n.classList.contains('f'));
      if (!f) return;
      if (f !== N.searchInput && f.contains && !f.contains(N.searchInput)) e.preventDefault();
      N.focus(f);
      if (f._ok) f._ok();
    });
    stage.append(h('div', { class: 'bg' }));
    const grid = h('div', { class: 'grid' });
    grid.innerHTML = gridSvg();
    stage.append(grid);
    screensEl = h('div', { id: 'screens' });
    topEl = h('div', { id: 'top' });
    miniEl = h('div', { id: 'mini', class: 'off' });
    layerEl = h('div', { id: 'layer' });
    toastEl = h('div', { id: 'toast', class: 'fr' }, h('span'));
    stage.append(topEl, screensEl, miniEl, layerEl, toastEl);
    fit();
    window.addEventListener('resize', fit);
  }
  N.layer = () => layerEl;
  N.screensEl = () => screensEl;

  // Escala el diseño (1920x1080) al tamaño real de la pantalla.
  let scale = 1;
  function fit() {
    scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    stage.style.transform = 'scale(' + scale + ')';
    // Si la pantalla no es 16:9, centramos el diseño (en la tele no cambia nada).
    stage.style.left = Math.max(0, (window.innerWidth - W * scale) / 2) + 'px';
    stage.style.top = Math.max(0, (window.innerHeight - H * scale) / 2) + 'px';
  }

  function gridSvg() {
    let s = '<svg viewBox="0 0 1920 90" width="1920" height="90" preserveAspectRatio="none"><g stroke="#C45CFF" stroke-opacity=".35" stroke-width="1.2" fill="none">';
    for (let i = -6; i <= 6; i++) s += '<line x1="960" y1="0" x2="' + (960 + i * 260) + '" y2="90"/>';
    s += '<line x1="0" y1="30" x2="1920" y2="30" stroke-opacity=".25"/><line x1="0" y1="89" x2="1920" y2="89" stroke="#5EF2FF" stroke-opacity=".35"/></g></svg>';
    return s;
  }

  N.toast = (msg) => {
    if (!toastEl) return;
    toastEl.firstChild.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(N._toastT);
    N._toastT = setTimeout(() => toastEl.classList.remove('show'), 2600);
  };

  // ---------------------------------------------------------------- foco y navegación con flechas
  N.cur = null;
  N.focus = (el) => {
    if (!el) return;
    settle();
    if (N.cur && N.cur !== el) N.cur.classList.remove('on');
    N.cur = el;
    el.classList.add('on');
    const g = el.closest('[data-group]');
    if (g) g._last = el;
    const sc = currentScope();
    if (sc && sc.el && sc.el.contains(el)) sc.last = el;
    ensureVisible(el);
    if (el._focus) el._focus();
  };

  // Desplazamiento suave. Si llega otra tecla antes de que termine, se completa al instante
  // ("settle"), así las posiciones siempre son las finales y el foco nunca se salta una fila.
  const moving = new Set();
  function smoothScroll(p, prop, v) {
    v = Math.max(0, Math.round(v));
    if (p[prop] === v) return;
    p.style.scrollBehavior = 'auto'; // en la tele, el desplazamiento instantáneo se siente más rápido
    p[prop] = v;
    p._t = p._t || {};
    p._t[prop] = v;
    moving.add(p);
    clearTimeout(p._tt);
    p._tt = setTimeout(() => { moving.delete(p); p._t = {}; }, 600);
  }
  function settle() {
    moving.forEach((p) => {
      p.style.scrollBehavior = 'auto';
      for (const k in p._t) p[k] = p._t[k];
      p._t = {};
      clearTimeout(p._tt);
    });
    moving.clear();
  }
  N.settle = settle;

  function ensureVisible(el) {
    let p = el.parentElement;
    const er = el.getBoundingClientRect();
    while (p && p !== stage) {
      if (p.classList.contains('hs')) {
        const pr = p.getBoundingClientRect(), pad = 70 * scale;
        if (er.left < pr.left + pad) smoothScroll(p, 'scrollLeft', p.scrollLeft - (pr.left + pad - er.left) / scale);
        else if (er.right > pr.right - pad) smoothScroll(p, 'scrollLeft', p.scrollLeft + (er.right - pr.right + pad) / scale);
      } else if (p.classList.contains('vs')) {
        const pr = p.getBoundingClientRect(), padT = 150 * scale, padB = 90 * scale;
        if (er.top < pr.top + padT) smoothScroll(p, 'scrollTop', p.scrollTop - (pr.top + padT - er.top) / scale);
        else if (er.bottom > pr.bottom - padB) smoothScroll(p, 'scrollTop', p.scrollTop + (er.bottom - pr.bottom + padB) / scale);
      }
      p = p.parentElement;
    }
  }

  /** Entrada suave de una pantalla (desvanecido + pequeño deslizamiento). */
  N.enterAnim = (el, dy) => {
    try {
      el.animate([{ opacity: 0, transform: 'translateY(' + (dy == null ? 8 : dy) + 'px)' }, { opacity: 1, transform: 'none' }],
        { duration: 160, easing: 'ease-out' });
    } catch (e) {}
  };

  const gap = (a1, a2, b1, b2) => Math.max(0, Math.max(a1, b1) - Math.min(a2, b2));
  function pick(cur, dir, list) {
    const a = cur.getBoundingClientRect();
    const acx = (a.left + a.right) / 2, acy = (a.top + a.bottom) / 2;
    let best = null, bs = Infinity;
    for (const el of list) {
      if (el === cur) continue;
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      const bcx = (b.left + b.right) / 2, bcy = (b.top + b.bottom) / 2;
      let prim, orth;
      if (dir === 'right') { if (b.left < a.right - 3) continue; prim = b.left - a.right; orth = gap(a.top, a.bottom, b.top, b.bottom) * 3 + Math.abs(bcy - acy) * 0.05; }
      else if (dir === 'left') { if (b.right > a.left + 3) continue; prim = a.left - b.right; orth = gap(a.top, a.bottom, b.top, b.bottom) * 3 + Math.abs(bcy - acy) * 0.05; }
      else if (dir === 'down') { if (b.top < a.bottom - 3) continue; prim = b.top - a.bottom; orth = gap(a.left, a.right, b.left, b.right) * 1.5 + Math.abs(bcx - acx) * 0.05; }
      else { if (b.bottom > a.top + 3) continue; prim = a.top - b.bottom; orth = gap(a.left, a.right, b.left, b.right) * 1.5 + Math.abs(bcx - acx) * 0.05; }
      const s = prim + orth;
      if (s < bs) { bs = s; best = el; }
    }
    return best;
  }

  function focusables(container) {
    return [...container.querySelectorAll('.f')].filter((e) => e.offsetParent !== null);
  }

  // ---------------------------------------------------------------- pantallas, pestañas y "atrás"
  N.screens = {};
  N.TABS = [['home', T('Inicio')], ['playlists', T('Mis playlists')], ['library', T('Biblioteca')], ['radio', T('Radio')], ['explore', T('Explorar')], ['search', T('Buscar')]];
  N.tab = 'home';
  const tabState = {};   // name -> {el, last, api}
  const stack = [];      // pantallas encima de la pestaña: {name, el, last, full, api}

  function currentScope() {
    if (stack.length) return stack[stack.length - 1];
    return tabState[N.tab];
  }
  N.scope = currentScope;

  function scopeLists() {
    const top = stack[stack.length - 1];
    if (top && top.full) return focusables(top.api.focusRoot ? top.api.focusRoot() : top.el);
    const sc = currentScope();
    return [...focusables(topEl), ...(sc ? focusables(sc.el) : []), ...focusables(miniEl)];
  }

  function enter(sc) {
    // Al entrar a una pantalla, vuelve a la tarjeta donde estabas.
    if (sc && sc.last && sc.last.isConnected && sc.last.offsetParent !== null) { N.focus(sc.last); return true; }
    const l = sc ? focusables(sc.el) : [];
    if (l.length) { N.focus(sc.api && sc.api.first ? (sc.api.first() || l[0]) : l[0]); return true; }
    return false;
  }

  function move(dir) {
    const cur = N.cur;
    if (!cur || !cur.isConnected || cur.offsetParent === null) { enter(currentScope()) || focusTab(); return; }
    if (cur._key && cur._key(dir)) return;
    settle();
    const sc = currentScope();
    const inTop = topEl.contains(cur), inMini = miniEl.contains(cur);
    const top = stack[stack.length - 1];
    if (inTop && dir === 'up') return;
    if (inMini && dir === 'down') return;
    if (dir === 'up' && cur.closest('[data-up=tabs]')) { focusTab(); return; }
    if (!(top && top.full) && sc) {
      if (inTop && dir === 'down') { if (enter(sc)) return; }
      if (inMini && dir === 'up') { if (enter(sc)) return; }
    }
    // Primero buscamos dentro de la pantalla; solo si no hay nada, en la barra de arriba o el mini reproductor.
    let target = null;
    if (!inTop && !inMini && !(top && top.full) && sc) {
      target = pick(cur, dir, focusables(sc.el));
      if (!target && dir === 'up') { focusTab(); return; }
      if (!target && dir === 'down') {
        const g = miniEl.querySelector('[data-group]');
        target = (g && g._last && g._last.isConnected && g._last) || miniEl.querySelector('.cbtn.main');
        if (!target || target.offsetParent === null) return;
      }
    }
    if (!target) target = pick(cur, dir, scopeLists());
    if (!target) return;
    // Memoria por grupo (fila): al llegar a otra fila, vuelve a la última tarjeta usada ahí.
    const g = target.closest('[data-group]');
    if (g && g !== cur.closest('[data-group]') && g._last && g._last.isConnected && g._last.offsetParent !== null && (dir === 'up' || dir === 'down')) target = g._last;
    N.focus(target);
  }

  function focusTab() {
    const t = topEl.querySelector('.tab.sel');
    if (t) N.focus(t);
  }

  N.showTab = (name, focusContent) => {
    if (!N.screens[name]) return;
    const changed = N.tab !== name || stack.length > 0;
    while (stack.length) popScreen(true);
    N.tab = name;
    for (const k in tabState) tabState[k].el.style.display = k === name ? '' : 'none';
    if (!tabState[name]) {
      const api = N.screens[name]();
      const el = api.el;
      el.classList.add('screen');
      screensEl.append(el);
      tabState[name] = { el, last: null, api };
    } else if (tabState[name].api.onShow) {
      tabState[name].api.onShow();
    }
    topEl.querySelectorAll('.tab').forEach((t) => t.classList.toggle('sel', t._tab === name));
    if (changed) N.enterAnim(tabState[name].el);
    if (focusContent) enter(tabState[name]);
  };

  /** Abre una pantalla encima (detalle o Reproduciendo). */
  N.push = (name, arg, full) => {
    const api = N.screens[name](arg);
    const el = api.el;
    el.classList.add('screen');
    const prevFocus = N.cur;
    const sc = currentScope();
    if (full) { layerEl.innerHTML = ''; layerEl.append(el); layerEl.classList.add('show'); }
    else { if (sc) sc.el.style.display = 'none'; screensEl.append(el); }
    const entry = { name, el, last: null, full: !!full, api, prevFocus };
    stack.push(entry);
    N.enterAnim(el, full ? 0 : 8);
    if (api.onShow) api.onShow();
    enter(entry);
    return entry;
  };

  function popScreen(silent) {
    const e = stack.pop();
    if (!e) return;
    if (e.api.onHide) e.api.onHide();
    if (e.full) {
      layerEl.innerHTML = '';
      const under = stack[stack.length - 1];
      // Si debajo había otra pantalla completa (p. ej. Cola sobre Reproduciendo), la volvemos a mostrar.
      if (under && under.full) { layerEl.append(under.el); if (under.api.onShow) under.api.onShow(); }
      else layerEl.classList.remove('show');
    } else e.el.remove();
    const sc = currentScope();
    if (sc && !e.full) sc.el.style.display = '';
    if (!silent) {
      if (e.prevFocus && e.prevFocus.isConnected && e.prevFocus.offsetParent !== null) N.focus(e.prevFocus);
      else enter(sc) || focusTab();
    }
  }
  N.pop = () => popScreen(false);
  N.topName = () => (stack.length ? stack[stack.length - 1].name : N.tab);

  function back() {
    if (N.searchInput && root.activeElement === N.searchInput) { N.searchInput.blur(); native.hideKeyboard(); return true; }
    if (stack.length) {
      const t = stack[stack.length - 1];
      if (t.api.onBack && t.api.onBack()) return true; // p. ej. cerrar el panel de Cola
      popScreen(false); return true;
    }
    if (N.cur && !topEl.contains(N.cur)) { focusTab(); return true; }
    if (N.tab !== 'home') { N.showTab('home'); focusTab(); return true; }
    return false; // la app se va al fondo (la música sigue)
  }

  N.key = (k) => {
    if (!N.started) {
      if (N.signinBtn && (k === 'ok')) N.signinBtn._ok();
      return false;
    }
    if (N.searchInput && root.activeElement === N.searchInput && k !== 'ok' && k !== 'back') {
      N.searchInput.blur(); native.hideKeyboard();
    }
    try {
      if (k === 'back') return back();
      if (k === 'ok') { if (N.cur && N.cur._ok) N.cur._ok(); return true; }
      if (k === 'hold') { if (N.cur && N.cur._hold) N.cur._hold(); else if (N.cur && N.cur._ok) N.cur._ok(); return true; }
      move(k);
    } catch (e) {}
    return true;
  };

  // ---------------------------------------------------------------- piezas reutilizables
  N.frameArt = (url, name, size) => {
    const a = h('div', { class: 'fr art' });
    a.style.setProperty('--ph', N.placeholder(name || ''));
    if (url) a.append(h('img', { src: N.art(url, size || 300), loading: 'lazy', decoding: 'async', alt: '' }));
    return a;
  };

  /** Tarjeta de portada con nombre. OK abre/reproduce, mantener OK fija (playlists). */
  N.card = (it) => {
    const sub = h('div', { class: 'd', text: it.sub || kindName(it) });
    const el = h('div', { class: 'f card' }, N.frameArt(it.art, it.name, 300), h('div', { class: 'n', text: it.name }), sub);
    if (it.kind === 'playlist' && it.lib && !it.sub) N.fillCount(sub, it);
    if (N.isPinned(it)) el.firstChild.append(N.pinMark());
    el._ok = () => N.open(it);
    el._hold = () => N.togglePin(it);
    el._item = it;
    return el;
  };
  N.pinMark = () => { const m = N.icon('pin', 22); m.classList.add('pinmark'); return m; };
  function kindName(it) { return { playlist: T('Playlist'), album: T('Álbum'), station: T('Estación'), song: T('Canción') }[it.kind] || ''; }
  N.kindName = kindName;

  N.open = (it) => {
    if (it.kind === 'playlist' || it.kind === 'album') N.push('detail', it);
    else N.play(it);
  };

  N.row = (title, subtitle, items, group) => {
    const sc = h('div', { class: 'hs', 'data-group': group || title });
    items.forEach((it, i) => { const c = N.card(it); c.style.setProperty('--d', Math.min(i, 6) * 18 + 'ms'); sc.append(c); });
    return h('div', { class: 'sec' },
      h('div', { class: 'sech' }, h('div', { class: 't', text: title }), subtitle ? h('div', { class: 's', text: subtitle }) : null, h('div', { class: 'ln' })),
      sc);
  };

  N.button = (label, cls, onOk, icon) => {
    const b = h('div', { class: 'f fr btn ' + (cls || '') }, icon ? N.icon(icon, 24) : null, h('span', { text: label }));
    b._ok = onOk;
    return b;
  };

  // ---------------------------------------------------------------- barra superior, reloj y mini reproductor
  // En idiomas con palabras largas (francés, alemán...) las pestañas se compactan si no caben.
  N.fitTop = () => {
    if (!topEl) return;
    topEl.classList.remove('tight');
    if (topEl.scrollWidth > topEl.clientWidth + 1) topEl.classList.add('tight');
  };
  function buildTop() {
    topEl.append(h('div', { id: 'logo', text: 'MÚSICA' }));
    const nav = h('div', { style: 'display:flex;gap:14px', 'data-group': 'tabs' });
    N.TABS.forEach(([name, label]) => {
      const t = h('div', { class: 'f fr tab' }, h('span', { text: label }));
      t._tab = name;
      t._ok = () => { N.showTab(name, true); };
      t._focus = () => {
        clearTimeout(N._tabT);
        if (N.tab !== name || stack.length) N._tabT = setTimeout(() => { if (N.cur === t) N.showTab(name); }, 260);
      };
      nav.append(t);
    });
    topEl.append(nav);
    // Acceso rápido: lo que suena ahora, antes de la pestaña Inicio (no hay que bajar hasta el final).
    mini.chipArt = h('div', { class: 'fr art' });
    mini.chipN = h('div', { class: 'n' });
    mini.chip = h('div', { class: 'f fr nowchip off' }, mini.chipArt, h('div', { class: 'tx' }, h('div', { class: 'k', text: T('Reproduciendo') }), mini.chipN));
    mini.chip._ok = () => N.openNow();
    nav.prepend(mini.chip); // va primero, antes de "Inicio"
    clockEl = h('div', { id: 'clock' });
    topEl.append(clockEl);
    const tick = () => {
      const d = new Date();
      clockEl.textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      N.fitTop();
    };
    tick();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => N.fitTop());
    setInterval(tick, 10000);
  }

  const mini = {};
  function buildMini() {
    mini.art = h('div', { class: 'fr art' });
    mini.n = h('div', { class: 'n' });
    mini.d = h('div', { class: 'd' });
    mini.info = h('div', { class: 'f fr info' }, mini.art, h('div', { class: 'tx' }, mini.n, mini.d));
    mini.info._ok = () => N.openNow();
    const cb = (icon, cmd, main) => { const b = h('div', { class: 'f fr cbtn' + (main ? ' main' : '') }, N.icon(icon, 28)); b._ok = () => N.command(cmd); return b; };
    mini.prev = cb('prev', 'prev');
    mini.play = cb('pause', 'toggle', true);
    mini.next = cb('next', 'next');
    mini.cur = h('div', { class: 'tm' }, '0:00');
    mini.dur = h('div', { class: 'tm r' }, '0:00');
    mini.bar = h('i');
    miniEl.append(mini.info, h('div', { class: 'ctr', 'data-group': 'minictl' }, mini.prev, mini.play, mini.next),
      h('div', { class: 'prog' }, mini.cur, h('div', { class: 'bar' }, mini.bar), mini.dur),
      h('div', { class: 'badge', text: T('Segundo plano · ON') }));
  }

  let lastArt = '';
  N.updateNowPlaying = () => {
    const mk = N.mk();
    const np = mk && mk.nowPlayingItem;
    if (!np) { miniEl.classList.add('off'); if (mini.chip) mini.chip.classList.add('off'); N.fitTop(); return; }
    miniEl.classList.remove('off');
    if (mini.chip) mini.chip.classList.remove('off');
    N.fitTop();
    const a = np.attributes || {};
    mini.n.textContent = a.name || '';
    mini.d.textContent = a.artistName || '';
    if (mini.chipN) mini.chipN.textContent = a.name || '';
    const url = a.artwork && a.artwork.url;
    if (url !== lastArt) {
      lastArt = url;
      mini.art.innerHTML = '';
      mini.art.style.setProperty('--ph', N.placeholder(a.name || ''));
      if (url) mini.art.append(h('img', { src: N.art(url, 160), alt: '' }));
      if (mini.chipArt) { mini.chipArt.innerHTML = ''; mini.chipArt.style.setProperty('--ph', N.placeholder(a.name || '')); if (url) mini.chipArt.append(h('img', { src: N.art(url, 96), alt: '' })); }
    }
    const playing = mk.playbackState === 2 || mk.playbackState === 1 || mk.playbackState === 8;
    mini.play.innerHTML = '';
    mini.play.append(N.icon(playing ? 'pause' : 'play', 28));
    N.emit('np');
  };
  N.updateTime = () => {
    const mk = N.mk();
    if (!mk) return;
    const t = mk.currentPlaybackTime || 0, d = mk.currentPlaybackDuration || 0;
    mini.cur.textContent = N.fmt(t);
    mini.dur.textContent = N.fmt(d);
    mini.bar.style.transform = 'scaleX(' + (d ? Math.min(1, t / d) : 0) + ')';
    N.emit('time', t);
  };

  // ---------------------------------------------------------------- arranque
  N.start = async () => {
    if (N.started) return;
    native.status(T('Cargando tu música…'));
    const mk = N.mk();
    try {
      const sf = await N.api('/v1/me/storefront', {}, 86400000);
      if (sf && sf.data && sf.data[0]) N.sf = sf.data[0].id;
    } catch (e) { N.sf = mk.storefrontCountryCode || mk.storefrontId || 'us'; }
    // Reproducir en la tienda de TU país (la de tu cuenta), no en la de EE. UU. de la página.
    try { if (N.sf && mk.storefrontId !== N.sf) mk.storefrontId = N.sf; } catch (e) {}
    stage.querySelectorAll('.signin').forEach((e) => e.remove());
    N.signinBtn = null;
    topEl.style.display = '';
    screensEl.style.display = '';
    buildTop();
    buildMini();
    N.started = true;
    N.showTab('home');
    focusTab();
    N.updateNowPlaying();
    native.ready();
  };

  N.showSignin = () => {
    topEl.style.display = 'none';
    screensEl.style.display = 'none';
    const btn = N.button(T('Iniciar sesión'), 'pri on', async () => {
      try { await N.mk().authorize(); } catch (e) { N.toast(T('No se completó el inicio de sesión')); }
    });
    N.signinBtn = btn;
    stage.append(h('div', { class: 'signin' }, h('div', { class: 'fr box' },
      h('div', { class: 'k', text: T('// Bienvenido') }),
      h('h1', { text: 'Neón Música' }),
      h('p', { text: T('Para escuchar tu música, inicia sesión con tu Apple ID.') }),
      h('p', { class: 'dim', text: T('Se abrirá la página oficial de Apple. Esta app nunca ve ni guarda tu contraseña.') }),
      h('div', { style: 'margin-top:34px' }, btn))));
    native.ready();
  };

  N.boot = async () => {
    install();
    native.status(T('Conectando con Apple Music…'));
    const mk = await N.waitFor(() => N.mk(), 60000);
    if (!mk) { native.status(T('No se pudo conectar con Apple Music. Presiona OK para reintentar')); return; }
    // Eventos de MusicKit
    let rt = 0;
    mk.addEventListener('playbackStateDidChange', () => { N.report(); if (N.started) N.updateNowPlaying(); });
    mk.addEventListener('nowPlayingItemDidChange', () => { N.report(); if (N.started) { N.updateNowPlaying(); N.updateTime(); } });
    mk.addEventListener('playbackTimeDidChange', () => {
      // Al cambiar de canción la duración llega un momento después: se avisa otra vez en cuanto se conoce, para
      // que la barra de avance de la tele (y la del launcher) tenga la duración correcta.
      const d = Math.round(mk.currentPlaybackDuration || 0);
      if (d > 0 && d !== N._durSent) { N._durSent = d; N.report(); }
      if (!N.started) return;
      const now = Date.now();
      if (now - rt > 450) { rt = now; N.updateTime(); }
    });
    mk.addEventListener('shuffleModeDidChange', () => N.emit('modes'));
    mk.addEventListener('repeatModeDidChange', () => N.emit('modes'));
    mk.addEventListener('authorizationStatusDidChange', () => {
      if (mk.isAuthorized && !N.started) N.start();
      else if (!mk.isAuthorized && N.started) location.reload();
    });
    await N.waitFor(() => mk.isAuthorized, 6000);
    if (mk.isAuthorized) N.start(); else N.showSignin();
  };
})();
