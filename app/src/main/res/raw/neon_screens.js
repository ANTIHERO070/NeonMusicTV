/* Neón Música — pantallas: Inicio, Mis playlists, Biblioteca, Radio, Explorar, Buscar y Detalle. */
(function () {
  'use strict';
  const T = window.__neonT || ((s) => s);
  const N = window.__neon;
  if (!N) return;
  const h = N.h;
  const S = N.screens;

  const loading = (txt) => h('div', { class: 'loading', text: txt || T('Cargando…') });
  const safe = async (fn) => { try { return await fn(); } catch (e) { return null; } };

  // ================================================================ INICIO
  S.home = () => {
    const el = h('div', { class: 'vs' });
    const topWrap = h('div', { class: 'home-top' });
    const heroBox = h('div', { 'data-group': 'hero', 'data-up': 'tabs' });
    const pinsBox = h('div', { class: 'pins' });
    const playlistsBox = h('div');
    const recsBox = h('div');
    topWrap.append(heroBox, pinsBox);
    el.append(topWrap, playlistsBox, recsBox);
    playlistsBox.append(loading(T('Cargando tus playlists…')));
    let mine = [];

    function renderHero() {
      heroBox.innerHTML = '';
      const top = mine[0];
      if (!top) {
        heroBox.append(h('div', { class: 'fr hero' },
          h('div', { class: 'k', text: T('// Tu música') }),
          h('div', { class: 't', text: T('Aún no hay playlists') }),
          h('div', { class: 's', text: T('Crea una playlist en Apple Music y aparecerá aquí.') })));
        return;
      }
      const sub = h('span', { text: T('Playlist') });
      N.fillCount(sub, top);
      const last = N.lastPlayed()[top.id];
      const when = last ? N.ago(last) : (top.modified ? T('Actualizada {date}', { date: new Date(top.modified).toLocaleDateString(N.lang) }) : '');
      heroBox.append(h('div', { class: 'fr hero' },
        h('div', { class: 'k', text: T('// Tu playlist más escuchada') }),
        h('div', { class: 't', text: top.name }),
        h('div', { class: 's' }, sub, when ? ' · ' + when : ''),
        h('div', { class: 'b' },
          N.button(T('Reproducir'), 'pri', () => N.play(top, { shuffle: false }), 'play'),
          N.button(T('Aleatorio'), '', () => N.play(top, { shuffle: true }), 'shuffle'))));
    }

    function renderPins() {
      pinsBox.innerHTML = '';
      const pins = N.pins();
      const grid = h('div', { class: 'pgrid', 'data-group': 'pins' });
      for (let i = 0; i < 4; i++) {
        const it = pins[i];
        if (!it) {
          const slot = h('div', { class: 'f fr pin empty-slot' }, h('span', { text: T('Mantén OK sobre una playlist para fijarla aquí') }));
          slot._ok = () => N.toast(T('Ve a una playlist y mantén presionado OK'));
          grid.append(slot);
          continue;
        }
        const d = h('div', { class: 'd', text: T('Playlist') });
        N.fillCount(d, it);
        const p = h('div', { class: 'f fr pin' }, N.frameArt(it.art, it.name, 160), h('div', { class: 'tx' }, h('div', { class: 'n', text: it.name }), d));
        p._ok = () => N.open(it);
        p._hold = () => N.togglePin(it);
        p.style.setProperty('--d', i * 30 + 'ms'); grid.append(p);
      }
      pinsBox.append(h('div', { class: 'k2', text: T('Fijadas') }), grid);
    }

    function renderMine() {
      playlistsBox.innerHTML = '';
      if (!mine.length) return;
      playlistsBox.append(N.row(T('Mis playlists'), T('Ordenadas por las que más escuchas'), mine.slice(0, 24), 'mine'));
    }

    async function loadRecs() {
      const j = await safe(() => N.api('/v1/me/recommendations', { limit: 8 }, 900000));
      recsBox.innerHTML = '';
      ((j && j.data) || []).forEach((rec, i) => {
        const title = (rec.attributes && rec.attributes.title && rec.attributes.title.stringForDisplay) || T('Recomendado para ti');
        const items = N.items(rec.relationships && rec.relationships.contents && rec.relationships.contents.data);
        if (items.length) recsBox.append(N.row(title, i === 0 ? T('Recomendaciones de Apple Music') : '', items.slice(0, 20), 'rec' + i));
      });
    }

    async function load() {
      mine = (await safe(N.myPlaylists)) || [];
      N.homeDirty = false;
      renderHero(); renderPins(); renderMine();
      const sc = N.scope();
      if (sc && sc.el === el && (!N.cur || !N.cur.isConnected)) N.focus(el.querySelector('.f'));
      loadRecs();
    }

    renderPins();
    load();
    N.on('pins', () => {
      const had = N.cur && pinsBox.contains(N.cur);
      renderPins();
      el.querySelectorAll('.card').forEach((c) => {
        const m = c.querySelector('.pinmark');
        const pinned = c._item && N.isPinned(c._item);
        if (pinned && !m) c.firstChild.append(N.pinMark());
        if (!pinned && m) m.remove();
      });
      if (had) N.focus(pinsBox.querySelector('.f'));
    });
    return {
      el,
      first: () => el.querySelector('.btn.pri') || el.querySelector('.f'),
      onShow: () => { if (N.homeDirty && !(N.cur && el.contains(N.cur))) { const s = N.scope(); if (s) s.last = null; load(); } },
    };
  };

  // ================================================================ MIS PLAYLISTS
  S.playlists = () => {
    const el = h('div', { class: 'vs' });
    const grid = h('div', { class: 'wrapgrid', 'data-group': 'allpl' });
    el.append(h('div', { class: 'sech', style: 'margin-top:20px' },
      h('div', { class: 't', text: T('Mis playlists') }),
      h('div', { class: 's', text: T('Mantén OK para fijar o quitar de Inicio') }), h('div', { class: 'ln' })), grid);
    grid.append(loading());
    safe(N.myPlaylists).then((list) => {
      grid.innerHTML = '';
      if (!list || !list.length) { grid.append(h('div', { class: 'empty', text: T('No encontramos playlists en tu biblioteca.') })); return; }
      list.forEach((it, i) => { const c = N.card(it); c.style.setProperty('--d', Math.min(i, 8) * 15 + 'ms'); grid.append(c); });
    });
    N.on('pins', () => grid.querySelectorAll('.card').forEach((c) => {
      const m = c.querySelector('.pinmark'), pinned = N.isPinned(c._item);
      if (pinned && !m) c.firstChild.append(N.pinMark());
      if (!pinned && m) m.remove();
    }));
    return { el };
  };

  // ================================================================ pantallas de filas
  function rowsScreen(sources) {
    const el = h('div', { class: 'vs' });
    const box = h('div');
    el.append(box);
    box.append(loading());
    (async () => {
      const parts = await Promise.all(sources.map(async (s) => ({ s, items: (await safe(s.get)) || [] })));
      box.innerHTML = '';
      let any = false;
      parts.forEach(({ s, items }, i) => {
        if (!items.length) return;
        any = true;
        box.append(N.row(s.title, s.sub || '', items.slice(0, 30), s.title + i));
      });
      if (!any) box.append(h('div', { class: 'empty', text: T('No hay nada que mostrar por ahora.') }));
    })();
    return { el };
  }

  S.library = () => rowsScreen([
    { title: T('Agregado recientemente'), get: async () => N.items((await N.api('/v1/me/library/recently-added', { limit: 25 })).data) },
    { title: T('Álbumes'), get: async () => N.items(await N.apiAll('/v1/me/library/albums', { limit: 100 }, 100)) },
    { title: T('Canciones'), get: async () => N.items(await N.apiAll('/v1/me/library/songs', { limit: 100 }, 100)) },
  ]);

  S.radio = () => rowsScreen([
    { title: T('Radio en vivo'), get: async () => N.items((await N.api(N.cat('stations'), { 'filter[featured]': 'apple-music-live-radio' })).data) },
    { title: T('Tu estación'), sub: T('Música basada en tus gustos'), get: async () => N.items((await N.api(N.cat('stations'), { 'filter[identity]': 'personal' })).data) },
    { title: T('Escuchadas recientemente'), get: async () => N.items((await N.api('/v1/me/recent/radio-stations', { limit: 10 })).data) },
  ]);

  S.explore = () => {
    const charts = async (type) => {
      const j = await N.api(N.cat('charts'), { types: 'playlists,albums,songs', limit: 25 }, 1800000);
      const r = j && j.results && j.results[type];
      return N.items(r && r[0] && r[0].data);
    };
    return rowsScreen([
      { title: T('Playlists populares'), get: () => charts('playlists') },
      { title: T('Álbumes populares'), get: () => charts('albums') },
      { title: T('Canciones populares'), get: () => charts('songs') },
    ]);
  };

  // ================================================================ BUSCAR
  S.search = () => {
    const el = h('div', { class: 'vs' });
    const input = h('input', { type: 'text', placeholder: T('Canciones, artistas, álbumes, playlists…'), autocomplete: 'off', spellcheck: 'false' });
    N.searchInput = input;
    const box = h('div', { class: 'f fr sbox' }, N.icon('search', 34), input);
    box._ok = () => {
      if (N.root().activeElement === input) return; // ya está escribiendo (evita repetir el toque)
      const r = input.getBoundingClientRect();
      const fx = (r.left + Math.min(r.width / 2, 200)) / window.innerWidth, fy = (r.top + r.height / 2) / window.innerHeight;
      if (window.NeonNative && NeonNative.tap) NeonNative.tap(fx, fy); // la app la toca como un dedo
      else { input.focus(); N.native.keyboard(); }
    };
    const results = h('div');
    const mic = N.button(T('Voz'), 'vio', () => N.native.voice(), 'mic');
    mic.style.height = '84px';
    el.append(h('div', { 'data-group': 'sbox', style: 'margin-top:20px;display:flex;gap:18px;align-items:center' }, box, mic),
      h('div', { class: 'hint', text: T('OK en el cuadro para escribir, o "Voz" para buscar hablando. Luego usa las flechas para ver los resultados.') }), results);

    let t = 0, lastTerm = '';
    async function run() {
      const term = input.value.trim();
      if (!term || term === lastTerm) return;
      lastTerm = term;
      results.innerHTML = '';
      results.append(loading(T('Buscando…')));
      const j = await safe(() => N.api(N.cat('search'), { term, types: 'songs,albums,playlists,stations', limit: 20 }, 600000));
      if (term !== lastTerm) return;
      results.innerHTML = '';
      const r = (j && j.results) || {};
      const add = (title, key) => { const items = N.items(r[key] && r[key].data); if (items.length) results.append(N.row(title, '', items, 'sr-' + key)); };
      add(T('Canciones'), 'songs'); add(T('Álbumes'), 'albums'); add(T('Playlists'), 'playlists'); add(T('Estaciones'), 'stations');
      if (!results.children.length) results.append(h('div', { class: 'empty', text: T('Sin resultados para "{term}"', { term }) }));
    }
    input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 650); });
    // Resultado de la búsqueda por voz: escribe el texto y busca.
    N.searchFor = (text) => {
      input.value = text;
      clearTimeout(t);
      run().then(() => { const first = results.querySelector('.f'); if (first) N.focus(first); });
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); clearTimeout(t); run(); input.blur(); N.native.hideKeyboard(); }
    });
    return { el, first: () => box };
  };

  // ================================================================ DETALLE (playlist o álbum)
  S.detail = (it) => {
    const el = h('div', { class: 'vs' });
    const list = h('div', { class: 'tracks', 'data-group': 'tracks' });
    const sub = h('div', { class: 's', text: (it.sub ? it.sub + ' · ' : '') + N.kindName(it) });
    const btns = h('div', { class: 'b', 'data-group': 'dbtn' },
      N.button(T('Reproducir'), 'pri', () => N.play(it, { shuffle: false }), 'play'),
      N.button(T('Aleatorio'), '', () => N.play(it, { shuffle: true }), 'shuffle'));
    let pinBtn = null;
    if (it.kind === 'playlist') {
      const label = () => (N.isPinned(it) ? T('Quitar de fijadas') : T('Fijar en Inicio'));
      pinBtn = N.button(label(), '', () => { N.togglePin(it); pinBtn.lastChild.textContent = label(); }, 'pin');
      btns.append(pinBtn);
    }
    el.append(h('div', { class: 'dhead', style: 'margin-top:20px' }, N.frameArt(it.art, it.name, 500),
      h('div', { style: 'min-width:0;flex:1' },
        h('div', { class: 'k', text: '// ' + N.kindName(it) }),
        h('div', { class: 't', text: it.name }), sub, btns)), list);
    list.append(loading(T('Cargando canciones…')));

    (async () => {
      let path;
      if (it.kind === 'playlist') path = it.lib ? '/v1/me/library/playlists/' + it.id + '/tracks' : N.cat('playlists/' + it.id + '/tracks');
      else path = it.lib ? '/v1/me/library/albums/' + it.id + '/tracks' : N.cat('albums/' + it.id + '/tracks');
      const tracks = N.items((await safe(() => N.apiAll(path, { limit: 100 }, 300))) || []);
      list.innerHTML = '';
      if (!tracks.length) { list.append(h('div', { class: 'empty', text: T('No se pudieron cargar las canciones.') })); return; }
      if (it.kind === 'playlist') sub.textContent = (it.sub ? it.sub + ' · ' : '') + (tracks.length === 1 ? T('1 canción') : T('{n} canciones', { n: tracks.length }));
      tracks.forEach((t, i) => {
        const row = h('div', { class: 'f fr trk' },
          h('div', { class: 'no', text: String(i + 1).padStart(2, '0') }),
          h('div', { class: 'n', text: t.name }),
          h('div', { class: 'a', text: t.sub }),
          h('div', { class: 'du', text: t.dur ? N.fmt(t.dur / 1000) : '' }));
        row._ok = () => N.play(it, { shuffle: false, startWith: i });
        row.style.setProperty('--d', Math.min(i, 8) * 15 + 'ms'); list.append(row);
      });
    })();
    return { el, first: () => btns.firstChild };
  };
})();
