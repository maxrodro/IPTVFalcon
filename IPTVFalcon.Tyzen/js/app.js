(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var K = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 10009, ESC: 27, PLAY: 415, PAUSE: 19, TOGGLE: 10252, STOP: 413, RW: 412, FF: 417, CHUP: 427, CHDN: 428, YELLOW: 405, GREEN: 404, F: 70 };
  var TABS = [
    { id: 'live', name: 'TV en vivo', cats: 'get_live_categories', items: 'get_live_streams' },
    { id: 'movie', name: 'Películas', cats: 'get_vod_categories', items: 'get_vod_streams' },
    { id: 'series', name: 'Series', cats: 'get_series_categories', items: 'get_series' },
    { id: 'fav', name: 'Favoritos' },
    { id: 'out', name: 'Cuenta' }
  ];
  var api, tab = 0, zone = 'login', req = 0, playing = null, act = 0, saved = 0, detailTimer, toastTimer;

  /* Lista virtual: solo dibuja las filas visibles aunque haya miles de canales. */
  function VList(el, rows, draw) { this.el = el; this.rows = rows; this.draw = draw; this.data = []; this.i = 0; this.top = 0; this.focused = false; }
  VList.prototype.set = function (d, msg) { this.data = d || []; this.i = this.top = 0; this.msg = msg || ''; this.render(); };
  VList.prototype.move = function (n) {
    var i = Math.max(0, Math.min(this.data.length - 1, this.i + n));
    if (i === this.i || !this.data.length) return false;
    this.i = i; this.render(); return true;
  };
  VList.prototype.cur = function () { return this.data[this.i]; };
  VList.prototype.render = function () {
    var R = this.rows, C = this.cols || 1, line = Math.floor(this.i / C), first = Math.floor(this.top / C);
    if (line < first) first = line;
    if (line >= first + R / C) first = line - R / C + 1;
    this.top = first * C;
    this.el.textContent = '';
    if (!this.data.length) { var m = document.createElement('div'); m.className = 'empty'; m.textContent = this.msg; this.el.appendChild(m); if (this.after) this.after(); return; }
    for (var n = this.top; n < Math.min(this.data.length, this.top + R); n++) {
      var r = document.createElement('div');
      r.className = 'row' + (n === this.i ? (this.focused ? ' focus' : ' on') : '');
      this.draw(r, this.data[n]); this.el.appendChild(r);
    }
    if (this.after) this.after();
  };
  function span(p, c, t) { var s = document.createElement('span'); s.className = c; s.textContent = t; p.appendChild(s); }
  var favKeys = {};
  function loadFavs() { favKeys = {}; Store.favs().forEach(function (f) { favKeys[f.key] = 1; }); }

  /* Iconos (trazo de 24x24). Son constantes: nunca llevan datos del servidor. */
  var ICONS = {
    tv: 'M3 5h18v12H3z M8 20h8',
    play: 'M12 3a9 9 0 100 18 9 9 0 000-18z M10 8.5l5 3.5-5 3.5z',
    ball: 'M12 3a9 9 0 100 18 9 9 0 000-18z M3 12h18 M12 3v18 M6 5.5c3 3 3 10 0 13 M18 5.5c-3 3-3 10 0 13',
    star: 'M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2-5.6-3.2L6.4 20l1.3-6.2L3 9.5l6.3-.7z',
    cup: 'M7 4h10v5a5 5 0 01-10 0z M7 6H4v2a3 3 0 003 3 M17 6h3v2a3 3 0 01-3 3 M12 14v4 M8 20h8',
    film: 'M4 5h16v14H4z M8 5v14 M16 5v14 M4 12h16',
    mark: 'M6 3h12v18l-6-4-6 4z',
    masks: 'M3 5h10v7a5 5 0 01-10 0z M13 9h8v5a5 5 0 01-9 3 M6 9h.01 M10 9h.01',
    family: 'M8 4a2 2 0 100 4 2 2 0 000-4z M17 7a2 2 0 100 4 2 2 0 000-4z M5 20v-6a3 3 0 016 0v6 M14 20v-4a3 3 0 016 0v4',
    rocket: 'M5 15l4 4 M14 4c3-1 6-1 6-1s0 3-1 6l-7 8-5-5z M14.5 9.5h.01 M7 12H4l3-4h4 M12 17v3l4-3v-4',
    flame: 'M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-3 2-4 3-6 1 2 2 2 2 2s0-4 1-7z',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 9a3 3 0 100 6 3 3 0 000-6z',
    globe: 'M12 3a9 9 0 100 18 9 9 0 000-18z M3 12h18 M12 3c-5 5-5 13 0 18 5-5 5-13 0-18'
  };
  /* Quita los emojis del nombre solo al mostrarlo. */
  function clean(n) { return String(n).replace(/[\u2300-\u2BFF\uFE0F]|[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '').trim() || n; }
  function icon(name) {
    var t = String(name).toLowerCase();
    if (/^mi lista$/.test(t)) return ICONS.mark;
    if (/drama|teatro|comedia/.test(t)) return ICONS.masks;
    if (/animaci|familia|infantil|kids/.test(t)) return ICONS.family;
    if (/ficci|sci-?fi|fantas/.test(t)) return ICONS.rocket;
    if (/acci[oó]n|aventura/.test(t)) return ICONS.flame;
    if (/terror|thriller|suspen|horror|crimen/.test(t)) return ICONS.eye;
    if (/document/.test(t)) return ICONS.globe;
    if (/nba|nfl|mlb|liga|deport|sport|f[uú]tbol|fox|espn/.test(t)) return ICONS.ball;
    if (/famos|vip|estrella|reality/.test(t)) return ICONS.star;
    if (/premium|copa|mundial/.test(t)) return ICONS.cup;
    if (/cine|pel[ií]cula|movie|serie|cultura|document/.test(t)) return ICONS.film;
    if (/evento|24/.test(t)) return ICONS.play;
    return ICONS.tv;
  }

  var cats = new VList($('cats'), 11, function (r, c) {
    r.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + icon(c.category_name) + '"/></svg>';
    span(r, 'label', clean(c.category_name));
  });
  /* Muchos eventos vienen como "05:40 · Nombre": la hora se muestra en su columna. */
  function split(name) {
    var m = /^\s*(\d{1,2}:\d{2})\s*[\u00b7|\-\u2013]*\s*(.+)$/.exec(name);
    return m ? { time: m[1], text: m[2] } : { time: '', text: name };
  }
  /* "Título (2025)" o "Título - 2025": el año se muestra aparte. */
  function movieName(name) {
    var n = clean(name), m = /^(.*?)\s*[\(\[\-]\s*((?:19|20)\d\d)\s*[\)\]]?\s*$/.exec(n);
    return m && m[1] ? { title: m[1], year: m[2] } : { title: n, year: '' };
  }
  function stars(v) { var n = parseFloat(v); return n > 0 ? '★ ' + n.toFixed(1) : ''; }
  function posters() { return TABS[tab].id === 'movie' || TABS[tab].id === 'series'; }
  /* Año, género y duración solo vienen en la ficha: se piden para los pósters visibles. */
  function card(r, it) {
    var p = movieName(it.name), art = document.createElement('div');
    art.className = 'art';
    if (it.img) { var g = new Image(); g.onerror = function () { if (g.parentNode) g.parentNode.removeChild(g); }; g.src = it.img; art.appendChild(g); }
    r.appendChild(art);
    span(r, 'label', (favKeys[it.key] ? '★ ' : '') + p.title);
    span(r, 'meta', [p.year, stars(it.rating)].filter(Boolean).join(' · '));
  }
  var items = new VList($('items'), 9, function (r, it) {
    if (posters()) return card(r, it);
    var p = split(it.name);
    if (it.num) span(r, 'num', it.num);
    if (p.time) span(r, 'time', p.time);
    if (favKeys[it.key]) span(r, 'star', '★');
    span(r, 'label', p.text);
    span(r, 'go', '▶');
  });
  cats.after = function () { $('cat-count').textContent = TABS[tab].cats ? cats.data.length : ''; $('cat-count').hidden = !TABS[tab].cats || !cats.data.length; };
  items.after = function () {
    var t = TABS[tab], c = cats.cur(), n = items.data.length;
    var word = { live: 'canales', movie: 'películas', series: 'series', fav: 'favoritos' }[t.id];
    $('items-title').textContent = query ? 'Resultados de la búsqueda' : t.cats && c ? clean(c.category_name) : t.name;
    $('items-live').hidden = t.id !== 'live';
    if (posters()) word = n === 1 ? 'título disponible' : 'títulos disponibles';
    $('items-count').textContent = n && word ? n + ' ' + word : '';
    if (!n) clearDetail();
    $('sort').hidden = !SORTS[t.id] || !n;
    $('sort').textContent = '⇅ ' + SORT_NAMES[sortId()];
  };

  function norm(kind, d) {
    var id = kind === 'series' ? d.series_id : d.stream_id;
    return { key: kind + ':' + id, kind: kind, id: id, name: d.name || 'Sin nombre', num: kind === 'live' ? d.num : '', img: d.stream_icon || d.cover || '', ext: d.container_extension, plot: d.plot || '', rating: d.rating || '', added: +(d.added || d.last_modified) || 0, year: String(d.year || d.releaseDate || d.release_date || '').slice(0, 4), cat: d.category_id };
  }

  function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(function () { $('toast').hidden = true; }, 3500); }

  function setZone(z) {
    zone = z; cats.focused = z === 'cats'; items.focused = z === 'items';
    cats.render(); items.render(); drawTabs(); drawActions(); hint();
    $('sort').className = z === 'sort' ? 'focus' : '';
    if (TABS[tab].id === 'fav') FavView.focus(z === 'favs');
    if (TABS[tab].id === 'out') { AccountsView.focus(z === 'accounts'); hint(); }
    $('search').className = z === 'search' || z === 'typing' ? 'focus' : '';
  }
  function drawTabs() {
    $('tabs').textContent = '';
    TABS.forEach(function (t, n) { span($('tabs'), n === tab ? (zone === 'tabs' ? 'focus' : 'on') : '', t.name); });
  }
  function hint() {
    var k = zone === 'accounts' ? AccountsView.hint()
      : zone === 'sort' ? [['OK', 'Cambiar orden'], ['Flechas', 'Anterior / siguiente'], ['Abajo', 'Lista'], ['Arriba', posters() ? 'Acciones' : 'Menú']]
      : TABS[tab].id === 'movie' && zone === 'items' ? [['Flechas', 'Moverse'], ['OK', 'Elegir película'], ['Volver', 'Menú']]
      : zone === 'favs' ? [['Flechas', 'Moverse'], ['OK', 'Abrir título'], ['Amarillo', 'Quitar favorito'], ['Volver', 'Menú']]
      : zone === 'typing' ? [['OK', 'Ver resultados'], ['Volver', 'Cerrar teclado']]
      : zone === 'search' ? [['OK', 'Escribir'], ['Abajo', 'Géneros'], ['Derecha', TABS[tab].id === 'series' ? 'Series' : 'Películas'], ['Volver', 'Menú']]
      : posters() && zone === 'items' ? [['Flechas', 'Moverse'], ['OK', TABS[tab].id === 'series' ? 'Ver episodios' : 'Reproducir'], ['Arriba', 'Acciones'], ['Amarillo', 'Favorito'], ['Volver', 'Géneros']]
      : zone === 'items'
      ? [['OK', tab === 2 ? 'Ver episodios' : 'Reproducir'], ['Derecha', 'Acciones'], ['Amarillo', 'Favorito'], ['Volver', 'Categorías']]
      : zone === 'actions' ? [['Flechas', 'Moverse'], ['OK', 'Elegir'], ['Volver', 'Lista']]
      : [['Flechas', 'Moverse'], ['OK', 'Elegir'], ['Volver', zone === 'tabs' ? 'Salir' : 'Menú']];
    $('hint').textContent = '';
    k.forEach(function (x) { span($('hint'), 'key', x[0]); span($('hint'), 'what', x[1]); });
  }

  /* ---- Orden ---- */
  var SORTS = {
    live: ['server', 'num', 'az', 'za', 'new'],
    movie: ['server', 'az', 'za', 'new', 'rating', 'year'],
    series: ['server', 'az', 'za', 'new', 'rating', 'year']
  };
  var SORT_NAMES = { server: 'Original', num: 'Número', az: 'A – Z', za: 'Z – A', 'new': 'Recientes', rating: 'Puntuación', year: 'Año' };
  var raw = [], rawMsg = '';
  function sortId() {
    var t = TABS[tab].id, v = null;
    try { v = localStorage.getItem('orden.' + t); } catch (e) {}
    return SORTS[t] && SORTS[t].indexOf(v) >= 0 ? v : 'server';
  }
  function sortName(it) { return fold(it.kind === 'live' ? split(clean(it.name)).text : clean(it.name)); }
  function ordered(list) {
    var id = sortId();
    if (id === 'server') return list;
    /* Con el índice original como desempate: el sort de Chromium antiguo no es estable. */
    var rows = list.map(function (it, i) {
      var k = id === 'az' || id === 'za' ? sortName(it) : id === 'num' ? +it.num || 0 : id === 'new' ? it.added || 0
        : id === 'rating' ? parseFloat(it.rating) || 0 : +(movieName(it.name).year || it.year) || 0;
      return { it: it, k: k, i: i };
    });
    var dir = id === 'az' || id === 'num' ? 1 : -1;
    rows.sort(function (a, b) { return (a.k < b.k ? -dir : a.k > b.k ? dir : 0) || a.i - b.i; });
    return rows.map(function (r) { return r.it; });
  }
  function setList(list, msg) { raw = list; rawMsg = msg; items.set(ordered(list), msg); }
  function sortable() { return !!SORTS[TABS[tab].id] && items.data.length > 0; }
  function changeSort(step) {
    if (!sortable()) return;
    var t = TABS[tab].id, l = SORTS[t], id = l[(l.indexOf(sortId()) + step + l.length) % l.length];
    try { localStorage.setItem('orden.' + t, id); } catch (e) {}
    items.set(ordered(raw), rawMsg); detailSoon(); hint();
  }

  /* ---- Perfiles: filtro por nombre de categoría ---- */
  var ADULT = /xxx|adult|porn|er[oó]tic|\+\s?18|18\s?\+/i, KIDS = /infantil|kids|ni[ñn]os|animaci|dibujos|cartoon|disney|nick|familia/i;
  function restricted() { return Store.profile().type !== 'adult'; }
  function allowed(list) {
    var type = Store.profile().type;
    return type === 'adult' ? list : list.filter(function (c) {
      var n = String(c.category_name);
      return !ADULT.test(n) && (type !== 'kid' || KIDS.test(n));
    });
  }

  /* Sin emojis, mayúsculas, acentos ni signos iniciales. */
  function byName(list) {
    var rows = list.map(function (c, i) { return { c: c, i: i, k: fold(clean(c.category_name)).replace(/^[^a-z0-9]+/, '') }; });
    rows.sort(function (a, b) { return (a.k < b.k ? -1 : a.k > b.k ? 1 : 0) || a.i - b.i; });
    return rows.map(function (r) { return r.c; });
  }

  /* ---- Datos ---- */
  var MYLIST = 'mi-lista';
  function inMyList() { var c = cats.cur(); return !query && !!c && c.category_id === MYLIST; }
  function showMyList() {
    setList(Store.favs().filter(function (x) { return x.kind === 'movie'; }), 'Tu lista está vacía. Agrega películas con el botón amarillo.');
  }
  function openTab() {
    var t = TABS[tab], my = ++req; clearDetail(); clearSearch();
    var m = t.id === 'movie' || t.id === 'series';
    $('main').className = m ? 'screen movies films' : 'screen';
    items.cols = m ? 8 : 1;
    items.rows = m ? 16 : 9;
    cats.rows = m ? 10 : 11;
    $('cats-title').textContent = m ? 'Géneros' : 'Categorías';
    $('q').placeholder = t.id === 'series' ? 'Buscar serie' : 'Buscar película';
    $('sign').textContent = 'IPTV Falcon TV · ' + (m ? 'Catálogo VOD' : 'Guía en vivo');
    if (t.id === 'out') {
      cats.set([], ''); items.set([], '');
      $('main').className = 'screen accounts'; $('sign').textContent = 'IPTV Falcon TV · Cuenta y perfiles';
      return AccountsView.show();
    }
    if (t.id === 'fav') {
      loadFavs(); cats.set([], ''); items.set([], '');
      $('main').className = 'screen favs'; $('sign').textContent = 'IPTV Falcon TV · Favoritos';
      return FavView.show();
    }
    cats.set([], 'Cargando…'); items.set([], '');
    api.call(t.cats, null, function (d) {
      if (my !== req) return;
      var list = byName(allowed(Array.isArray(d) ? d : []));
      /* "Mi Lista" (películas favoritas) va arriba; se abre el primer género. */
      if (t.id === 'movie' && list.length) { cats.set([{ category_id: MYLIST, category_name: 'Mi Lista' }].concat(list)); cats.i = 1; cats.render(); }
      else cats.set(list, 'No hay categorías.');
      if (cats.data.length) openCat();
    }, function (m) { if (my === req) cats.set([], m); });
  }
  function openCat() {
    var t = TABS[tab], c = cats.cur(), my = ++req; clearSearch();
    if (!t.items || !c) return;
    items.set([], 'Cargando…'); clearDetail();
    if (c.category_id === MYLIST) { showMyList(); return detailSoon(); }
    api.call(t.items, { category_id: c.category_id }, function (d) {
      if (my !== req) return;
      setList((Array.isArray(d) ? d : []).map(function (x) { return norm(t.id, x); }), 'Esta categoría está vacía.');
      detailSoon();
    }, function (m) { if (my === req) items.set([], m); });
  }
  function openSeries(s) { clearTimeout(detailTimer); zone = 'serie'; SeriesView.open(api, s); }
  function seriesClosed() {
    if (TABS[tab].id === 'fav') { loadFavs(); FavView.refresh(); return setZone('favs'); }
    setZone(items.data.length ? 'items' : 'cats'); detailSoon();
  }

  /* ---- Buscador de películas (en todos los géneros) ---- */
  var query = '', all = {}, loadingAll = {}, typeTimer;
  /* Sin mayúsculas ni acentos: "accion" encuentra "Acción". */
  function fold(s) {
    s = String(s).toLowerCase();
    return s.normalize ? s.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : s;
  }
  function clearSearch() { clearTimeout(typeTimer); query = ''; $('q').value = ''; }
  function showResults() {
    var words = query.split(/\s+/), series = TABS[tab].id === 'series';
    var ids = {};
    cats.data.forEach(function (c) { ids[c.category_id] = 1; });
    setList(all[TABS[tab].id].filter(function (x) { return (!restricted() || ids[x.cat]) && words.every(function (w) { return x.find.indexOf(w) >= 0; }); }), 'Ninguna ' + (series ? 'serie' : 'película') + ' coincide con tu búsqueda.');
    detailSoon();
  }
  /* El catálogo completo de cada sección se descarga una sola vez, en la primera búsqueda. */
  function loadAll() {
    var t = TABS[tab], kind = t.id, from = api;
    if (loadingAll[kind] === from) return;
    loadingAll[kind] = from;
    function current() { return query && TABS[tab].id === kind; }
    from.call(t.items, null, function (d) {
      if (from !== api) return;
      loadingAll[kind] = null;
      all[kind] = (Array.isArray(d) ? d : []).map(function (x) { var it = norm(kind, x); it.find = fold(it.name); return it; });
      if (current()) showResults();
    }, function (m) {
      if (from !== api) return;
      loadingAll[kind] = null;
      if (current()) items.set([], m);
    });
  }
  function search() {
    clearTimeout(typeTimer);
    var q = fold($('q').value.trim());
    if (!posters() || q === query) return;
    clearTimeout(cats.t);
    if (!q) return openCat();
    query = q; req++; clearDetail();
    if (all[TABS[tab].id]) return showResults();
    items.set([], TABS[tab].id === 'series' ? 'Buscando en todas las series…' : 'Buscando en todas las películas…'); loadAll();
  }
  function type() { clearTimeout(cats.t); setZone('typing'); $('q').focus(); }
  function typingKey(k, e) {
    var done = k === K.OK || k === 65376, cancel = k === 65385 || k === K.BACK || k === K.ESC;
    if (!done && !cancel && k !== K.DOWN && k !== K.UP) return;
    e.preventDefault(); $('q').blur(); search();
    if (cancel || k === K.UP) return setZone('search');
    setZone(query && (items.data.length || !all[TABS[tab].id]) ? 'items' : 'cats'); detailSoon();
  }

  /* ---- Detalle y guía ---- */
  function detailSoon() { clearTimeout(detailTimer); detailTimer = setTimeout(detail, 250); }
  function para(t, c) { var p = document.createElement('p'); p.textContent = t; if (c) p.className = c; $('d-info').appendChild(p); $('d-info').hidden = false; }
  function hm(ts) { var d = new Date(ts * 1000); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function epg(it, cb) {
    api.call('get_short_epg', { stream_id: it.id, limit: 5 }, function (d) {
      cb(((d && d.epg_listings) || []).map(function (e) {
        return { a: +e.start_timestamp, b: +e.stop_timestamp, title: Xtream.b64(e.title), text: Xtream.b64(e.description) };
      }));
    }, function () { cb([]); });
  }
  function clearDetail() { $('detail').className = 'panel blank'; }
  function drawActions() {
    var it = items.cur();
    $('d-play').className = zone === 'actions' && act === 0 ? 'focus' : '';
    $('d-fav').className = zone === 'actions' && act === 1 ? 'focus' : '';
    if (!it) return;
    $('d-play').textContent = '▶  ' + (it.kind === 'live' ? 'Ver en vivo' : it.kind === 'series' ? 'Ver episodios' : 'Reproducir');
    if (TABS[tab].id === 'movie') $('d-fav').innerHTML = '<svg viewBox="0 0 24 24"><path' + (favKeys[it.key] ? ' class="fill"' : '') + ' d="' + ICONS.mark + '"/></svg>';
    else $('d-fav').textContent = favKeys[it.key] ? '★' : '☆';
  }
  function detail() {
    var it = items.cur(); if (!it) return clearDetail();
    var g = $('d-img'), c = cats.cur(), t = TABS[tab];
    $('detail').className = 'panel';
    g.hidden = true; g.onload = function () { g.hidden = false; };
    g.onerror = function () { g.hidden = true; };
    if (it.img) g.src = it.img; else g.removeAttribute('src');
    $('d-live').hidden = it.kind !== 'live';
    $('d-chip').textContent = it.num ? 'Canal ' + it.num : { live: 'Canal', movie: 'Película', series: 'Serie', episode: 'Episodio' }[it.kind];
    $('d-cat').textContent = it.show || (t.cats && c ? clean(c.category_name) : '');
    var p = split(it.name);
    $('d-title').textContent = (p.time ? p.time + ' · ' : '') + p.text;
    $('d-info').textContent = ''; $('d-info').hidden = true;
    drawActions();
    if (posters()) return it.kind === 'series' ? seriesDetail(it, c) : movieDetail(it, c);
    if (it.plot) para(it.plot);
    if (it.kind === 'live') epg(it, function (l) {
      if (items.cur() !== it) return;
      var now = Date.now() / 1000;
      $('d-info').textContent = '';
      if (!l.length) return para('Este canal no tiene guía de programación disponible en este momento.');
      l.forEach(function (e) {
        var on = e.a <= now && now < e.b;
        para(hm(e.a) + '–' + hm(e.b) + '  ' + e.title, on ? 'now' : ''); if (on && e.text) para(e.text);
      });
    });
    else if (it.kind === 'movie') api.call('get_vod_info', { vod_id: it.id }, function (d) {
      if (items.cur() !== it) return;
      var f = (d && d.info) || {}, line = [f.releasedate, f.duration, f.genre].filter(Boolean).join('  ·  ');
      if (line) para(line, 'now'); if (f.plot) para(f.plot);
    }, function () {});
  }
  function duration(f) {
    var s = +f.duration_secs;
    if (!s) return f.duration || '';
    var h = Math.floor(s / 3600), m = Math.round(s / 60) % 60;
    return (h ? h + 'h ' : '') + m + 'm';
  }
  /* Cabecera de Películas: solo se muestra lo que el servidor entrega. */
  function movieDetail(it, c) {
    var p = movieName(it.name);
    if (query) c = cats.data.filter(function (x) { return String(x.category_id) === String(it.cat); })[0];
    $('d-chip').textContent = c ? clean(c.category_name) : 'Película';
    $('d-cat').textContent = [p.year, stars(it.rating)].filter(Boolean).join(' · ');
    $('d-title').textContent = p.title;
    if (it.plot) para(it.plot);
    api.call('get_vod_info', { vod_id: it.id }, function (d) {
      if (items.cur() !== it || !posters()) return;
      var f = (d && d.info) || {}, year = p.year || String(f.releasedate || f.release_date || '').slice(0, 4);
      $('d-cat').textContent = [year, duration(f), f.genre, stars(f.rating || it.rating)].filter(Boolean).join(' · ');
      var back = [].concat(f.backdrop_path || [])[0] || f.cover_big;
      if (back) $('d-img').src = it.back = back;
      var plot = f.plot || f.description;
      if (plot) { $('d-info').textContent = ''; para(plot); }
    }, function () {});
  }
  function seriesDetail(it, c) {
    var p = movieName(it.name);
    if (query) c = cats.data.filter(function (x) { return String(x.category_id) === String(it.cat); })[0];
    $('d-chip').textContent = c ? clean(c.category_name) : 'Serie';
    $('d-cat').textContent = [p.year, stars(it.rating)].filter(Boolean).join(' · ');
    $('d-title').textContent = p.title;
    if (it.plot) para(it.plot);
    api.call('get_series_info', { series_id: it.id }, function (d) {
      if (items.cur() !== it || !posters()) return;
      var f = (d && d.info) || {}, year = p.year || String(f.releaseDate || f.releasedate || '').slice(0, 4);
      var seasons = Object.keys((d && d.episodes) || {}).length;
      $('d-cat').textContent = [year, seasons ? seasons + (seasons === 1 ? ' temporada' : ' temporadas') : '', f.genre, stars(f.rating || it.rating)].filter(Boolean).join(' · ');
      var back = [].concat(f.backdrop_path || [])[0] || f.cover;
      if (back) $('d-img').src = it.back = back;
      if (f.plot) { $('d-info').textContent = ''; para(f.plot); }
    }, function () {});
  }
  function activate(it) { return it.kind === 'series' ? openSeries(it) : start(it); }
  function categoryName(it) {
    if (inMyList()) return it.catName || '';
    var c = it.cat === undefined ? cats.cur() : cats.data.filter(function (x) { return String(x.category_id) === String(it.cat); })[0];
    return TABS[tab].cats && c ? clean(c.category_name) : '';
  }
  function favorite(it) {
    it.catName = categoryName(it) || it.catName || '';
    toast(Store.toggleFav(it) ? 'Agregado a favoritos' : 'Quitado de favoritos'); loadFavs();
    if (TABS[tab].id === 'movie' && inMyList()) {
      var n = items.i; showMyList(); items.move(n);
      if (!items.data.length) setZone('cats'); else setZone(was === 'actions' ? 'items' : was);
      return detailSoon();
    }
    items.render(); drawActions();
  }
  /* Abre un favorito. Para canales, la lista de reproducción son los favoritos (cambio con arriba/abajo). */
  function openFav(it, live, at) {
    if (it.kind === 'series') return openSeries(it);
    if (it.kind === 'live') { items.set(live); items.i = at; }
    start(it);
  }

  /* ---- Reproductor ---- */
  function start(it) {
    var urls = it.kind === 'live' ? [api.url('live', it.id, 'm3u8'), api.url('live', it.id, 'ts')] : [api.url(it.kind === 'episode' ? 'series' : 'movie', it.id, it.ext)];
    if (playing) { remember(); playing.done = false; }
    playing = it; zone = 'player'; saved = 0;
    var from = it.kind === 'episode' && Store.progress(it.id);
    document.body.classList.add('playing'); document.documentElement.classList.add('playing');
    var live = it.kind === 'live', view = live ? LiveView : VodView;
    if (live) VodView.close(); else LiveView.close();
    view.open(it);
    var started = false;
    Player.play(urls, {
      state: function (s) { if (s) loading(started ? 'Almacenando en búfer…' : live ? 'Cargando canal…' : 'Cargando video…'); else started = true; $('spin').hidden = !s; view.state(s); },
      progress: function (pct) { if (!$('spin').hidden) loading((started ? 'Almacenando en búfer… ' : live ? 'Cargando canal… ' : 'Cargando video… ') + pct + '%'); },
      subtitle: function (text, ms) { view.subtitle(text, ms); },
      error: function () { stop(); toast('No se pudo reproducir “' + it.name + '”.'); },
      end: function () { if (it.kind === 'episode') Store.saveProgress(it, 1e6, 1e6); playing.done = true; stop(); }
    }, from ? from.t : 0);
  }
  function loading(text) { $('spin').lastChild.textContent = text; }
  function remember() {
    if (!playing || playing.kind !== 'episode' || playing.sid === undefined || playing.done) return;
    var t = Player.time(); Store.saveProgress(playing, t.t, t.d);
  }
  function stop() {
    if (!playing) return;
    remember(); Player.stop(); $('spin').hidden = true; LiveView.close(); VodView.close(); playing.done = false; playing = null;
    document.body.classList.remove('playing'); document.documentElement.classList.remove('playing');
    if (SeriesView.visible()) { zone = 'serie'; SeriesView.refresh(); }
    else if (TABS[tab].id === 'fav') { FavView.refresh(); setZone('favs'); }
    else if (TABS[tab].id === 'movie' && inMyList()) {
      var n = items.i; showMyList(); items.move(n); setZone(items.data.length ? 'items' : 'cats');
    } else setZone('items');
  }
  /* Favorito desde el reproductor: no mueve el foco de la pantalla que queda detrás. */
  function vodFavorite(it) {
    it.catName = categoryName(it) || it.catName || '';
    toast(Store.toggleFav(it) ? 'Agregado a favoritos' : 'Quitado de favoritos'); loadFavs(); items.render();
  }
  /* Lo que se puede elegir sin salir del video. */
  function vodList(it) {
    if (it.kind === 'episode') return SeriesView.siblings(it);
    var cur = items.cur();
    return TABS[tab].id === 'movie' && cur && cur.key === it.key ? items.data : [];
  }
  function vodPlay(it) {
    if (it.kind === 'movie') { var at = items.data.indexOf(it); if (at >= 0) items.move(at - items.i); }
    start(it);
  }
  function tick() {
    var d = new Date(); $('clock').textContent = $('s-clock').textContent = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    if (playing && ++saved % 10 === 0) remember();
    if (playing) (playing.kind === 'live' ? LiveView : VodView).tick();
  }
  function playerKey(k) {
    (playing.kind === 'live' ? LiveView : VodView).key(k);
  }

  /* ---- Acceso ---- */
  var form = ['f-url', 'f-user', 'f-pass', 'f-ok'];
  /* editing: cuenta que se edita (null = nueva). back: se puede volver a la pantalla de cuentas. */
  var editing = null, loginBack = false, busy = false, attempt = 0;
  function showLogin(msg, account, back) {
    editing = account || null; loginBack = !!back; busy = false; attempt++;
    $('splash').hidden = true;
    $('main').hidden = true; $('login').hidden = false; zone = 'login'; $('login-msg').textContent = msg || '';
    $('f-url').value = account ? account.url : ''; $('f-user').value = account ? account.user : ''; $('f-pass').value = '';
    $('f-url').focus();
  }
  function enter() { $('splash').hidden = true; $('login').hidden = true; $('main').hidden = false; if (document.activeElement) document.activeElement.blur(); tab = 0; loadFavs(); setZone('cats'); openTab(); }
  /* Las cuentas guardadas y, en compilaciones de debug, la de prueba. */
  var debugAccount;
  function accounts() {
    var l = Store.accounts(), d = window.DEBUG_ACCOUNT;
    if (d && !debugAccount) debugAccount = { id: '', url: d.url, user: d.user, pass: d.pass, debug: true };
    if (d && !l.some(function (a) { return a.id === ''; })) l.unshift(debugAccount);
    return l;
  }
  function keep(a) {
    var l = Store.accounts(), at = -1;
    l.forEach(function (x, i) { if (x.id === a.id) at = i; });
    if (at < 0) l.push(a); else l[at] = a;
    Store.saveAccounts(l, function (ok) { if (!ok) toast('La cuenta no se guardó: habrá que escribirla de nuevo al abrir la app.'); });
  }
  /* Conecta con una cuenta; al lograrlo pasa a ser la activa y se vacían las cachés de la anterior. */
  function signIn(a, store, ok, fail) {
    var x = new Xtream(a), my = ++attempt;
    x.login(function (d) {
      if (my !== attempt) return;
      var u = (d && d.user_info) || {};
      a.exp = +u.exp_date || 0; a.max = u.max_connections ? String(u.max_connections) : '';
      api = x; req++; all = {}; loadingAll = {};
      Store.setActiveAccount(a.id);
      if (store && !a.debug) keep(a);
      ok();
    }, function (m) { if (my === attempt) fail(m); });
  }
  function connect() {
    if (busy) return;
    var old = editing, a = { url: Xtream.cleanUrl($('f-url').value), user: $('f-user').value.trim(), pass: $('f-pass').value.trim() || (old ? old.pass : '') };
    if (!a.url || !a.user || !a.pass) { $('login-msg').textContent = 'Completa los tres campos.'; return; }
    a.id = old ? old.id : accounts().length ? 'c' + Date.now() : '';
    busy = true; $('login-msg').textContent = 'Conectando…';
    signIn(a, true, function () {
      busy = false; $('f-pass').value = '';
      /* Si cambian el servidor o el usuario, los favoritos anteriores ya no corresponden. */
      if (old && (old.url !== a.url || old.user !== a.user)) Store.forgetAccount(a.id);
      enter();
    }, function (m) { busy = false; $('login-msg').textContent = m; });
  }
  function backToAccounts() {
    attempt++; busy = false;
    $('login').hidden = true; $('main').hidden = false; if (document.activeElement) document.activeElement.blur();
    setZone('accounts');
  }
  function useAccount(a, fail) {
    toast('Conectando…');
    signIn(a, false, function () {
      loadFavs(); AccountsView.refresh(); toast(zone === 'accounts' ? 'Lista conectada' : 'Listo');
    }, fail || function (m) { toast(m); });
  }
  function removeAccount(a) {
    var active = a.id === Store.activeAccount();
    Store.saveAccounts(Store.accounts().filter(function (x) { return x.id !== a.id; }), function () {});
    Store.forgetAccount(a.id);
    var rest = accounts();
    if (!rest.length) { api = null; Store.setActiveAccount(''); return showLogin('Cuenta eliminada de este TV.'); }
    AccountsView.refresh();
    if (active) useAccount(rest[0], function (m) { showLogin(m, rest[0]); }); else toast('Lista eliminada');
  }
  function useProfile(p) {
    Store.setProfile(p.id); loadFavs(); AccountsView.refresh(); toast('Perfil activo: ' + p.name);
  }
  function loginKey(k, e) {
    var i = form.indexOf(document.activeElement.id);
    if (k === K.DOWN || k === K.UP) { e.preventDefault(); $(form[Math.max(0, Math.min(3, i + (k === K.DOWN ? 1 : -1)))]).focus(); }
    else if (k === K.OK && i === 3) { e.preventDefault(); connect(); }
    else if (k === 65376 && i < 3) $(form[i + 1]).focus();
    else if (k === K.BACK || (k === K.ESC && loginBack)) { e.preventDefault(); if (loginBack) backToAccounts(); else exit(); }
  }
  /* Salir pide confirmación. Empieza en "Cancelar" para no cerrar por una pulsación de más. */
  var exitYes = false, exitFocus = null;
  function quit() { try { tizen.application.getCurrentApplication().exit(); } catch (e) {} }
  function drawExit() { $('x-no').className = exitYes ? '' : 'focus'; $('x-yes').className = exitYes ? 'focus' : ''; }
  function exit() {
    exitFocus = document.activeElement;
    if (exitFocus && exitFocus.blur) exitFocus.blur();
    exitYes = false; drawExit(); $('exit').hidden = false;
  }
  function closeExit() {
    $('exit').hidden = true;
    if (zone === 'login' && exitFocus && exitFocus.focus) exitFocus.focus();
  }
  function exitKey(k) {
    if (k === K.BACK || k === K.ESC) return closeExit();
    if (k === K.LEFT || k === K.RIGHT) { exitYes = k === K.RIGHT; drawExit(); }
    if (k === K.OK) { if (exitYes) quit(); else closeExit(); }
  }

  /* ---- Control remoto ---- */
  function key(e) {
    var k = e.keyCode;
    if (!$('exit').hidden) { e.preventDefault(); return exitKey(k); }
    if (zone === 'login') return loginKey(k, e);
    if (zone === 'typing') return typingKey(k, e);
    /* Con el campo de nombre activo (p. ej. tras un clic) las teclas son del formulario. */
    if (document.activeElement === $('a-name')) zone = 'accounts';
    if (zone === 'accounts') { AccountsView.key(k, e); return hint(); }
    if (zone === 'serie') { e.preventDefault(); return SeriesView.key(k); }
    e.preventDefault();
    if (zone === 'player') return playerKey(k);
    var back = k === K.BACK || k === K.ESC;
    if (zone === 'tabs') {
      if (back) return exit();
      if (k === K.LEFT && tab > 0) { tab--; drawTabs(); openTab(); }
      if (k === K.RIGHT && tab < TABS.length - 1) { tab++; drawTabs(); openTab(); }
      if (k === K.OK || k === K.DOWN) setZone(TABS[tab].id === 'out' ? 'accounts' : TABS[tab].id === 'fav' ? 'favs' : 'cats');
    } else if (zone === 'sort') {
      if (back || k === K.DOWN) return setZone('items');
      if (k === K.UP) { if (!posters()) return setZone('tabs'); act = 0; detail(); return setZone('actions'); }
      if (k === K.LEFT) changeSort(-1);
      if (k === K.RIGHT || k === K.OK) changeSort(1);
    } else if (zone === 'favs') {
      FavView.key(k);
    } else if (zone === 'search') {
      if (back || k === K.UP) return setZone('tabs');
      if (k === K.DOWN) return setZone('cats');
      if (k === K.RIGHT && items.data.length) { setZone('items'); detailSoon(); }
      if (k === K.OK) type();
    } else if (zone === 'cats') {
      if (k === K.UP && cats.i === 0 && posters() && cats.data.length) return setZone('search');
      if (back || (k === K.UP && cats.i === 0)) return setZone('tabs');
      if (k === K.UP || k === K.DOWN) { if (cats.move(k === K.UP ? -1 : 1)) { clearTimeout(cats.t); cats.t = setTimeout(openCat, 350); } }
      if ((k === K.RIGHT || k === K.OK) && items.data.length) { setZone('items'); detailSoon(); }
    } else if (zone === 'items' && posters()) {
      var cols = items.cols;
      if (back || (k === K.LEFT && items.i % cols === 0)) return setZone('cats');
      var m = items.cur(); if (!m) return k === K.UP ? setZone('tabs') : undefined;
      if (k === K.UP && items.i < cols) return setZone('sort');
      if (k === K.GREEN) return changeSort(1);
      if (k === K.LEFT || k === K.RIGHT) { items.move(k === K.LEFT ? -1 : 1); detailSoon(); }
      /* Abajo solo si queda otra fila; si es más corta, va a su último póster. */
      if (k === K.UP || (k === K.DOWN && Math.floor(items.i / cols) < Math.floor((items.data.length - 1) / cols))) { items.move(k === K.UP ? -cols : cols); detailSoon(); }
      if (k === K.CHUP || k === K.CHDN) { items.move(k === K.CHUP ? -items.rows : items.rows); detailSoon(); }
      if (k === K.OK || k === K.PLAY) return activate(m);
      if (k === K.YELLOW || k === K.F) favorite(m);
    } else if (zone === 'items') {
      if (back || k === K.LEFT) return setZone('cats');
      if (k === K.UP && items.i === 0) return setZone(sortable() ? 'sort' : 'tabs');
      if (k === K.GREEN) return changeSort(1);
      if (k === K.UP || k === K.DOWN) { items.move(k === K.UP ? -1 : 1); detailSoon(); }
      if (k === K.CHUP || k === K.CHDN) { items.move(k === K.CHUP ? -items.rows : items.rows); detailSoon(); }
      var it = items.cur(); if (!it) return;
      if (k === K.RIGHT) { act = 0; detail(); return setZone('actions'); }
      if (k === K.OK || k === K.PLAY) return activate(it);
      if (k === K.YELLOW || k === K.F) favorite(it);
    } else if (zone === 'actions') {
      var cur = items.cur();
      if (posters() && cur) {
        if (k === K.UP) return setZone('tabs');
        if (k === K.DOWN) return setZone(sortable() ? 'sort' : 'items');
        if (k === K.LEFT && act === 0) return setZone('cats');
      }
      if (back || (k === K.LEFT && act === 0) || !cur) return setZone('items');
      if (k === K.LEFT || k === K.RIGHT) { act = k === K.RIGHT ? 1 : 0; drawActions(); }
      if (k === K.OK) { if (act === 1) return favorite(cur); setZone('items'); activate(cur); }
      if (k === K.PLAY) { setZone('items'); activate(cur); }
      if (k === K.YELLOW || k === K.F) favorite(cur);
    }
  }

  window.onload = function () {
    ['MediaPlay', 'MediaPause', 'MediaPlayPause', 'MediaStop', 'MediaRewind', 'MediaFastForward', 'ChannelUp', 'ChannelDown', 'ColorF2Yellow', 'ColorF1Green', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].forEach(function (n) {
      try { tizen.tvinputdevice.registerKey(n); } catch (e) {}
    });
    SeriesView.init({
      play: start, closed: seriesClosed,
      isFav: function (k) { return !!favKeys[k]; },
      toggleFav: function (it) { it.catName = categoryName(it) || it.catName || ''; toast(Store.toggleFav(it) ? 'Agregado a favoritos' : 'Quitado de favoritos'); loadFavs(); items.render(); },
      title: function (n) { return movieName(n).title; },
      year: function (n) { return movieName(n).year; }
    });
    FavView.init({
      open: openFav, split: split, movieName: movieName, stars: stars,
      menu: function () { setZone('tabs'); },
      remove: function (it) { Store.toggleFav(it); loadFavs(); toast('Quitado de favoritos'); }
    });
    AccountsView.init({
      accounts: accounts, toast: toast, useProfile: useProfile, useAccount: function (a) { useAccount(a); }, removeAccount: removeAccount,
      addAccount: function () { showLogin('Escribe los datos de la nueva lista.', null, true); },
      editAccount: function (a) { showLogin('Deja la contraseña vacía para conservar la actual.', a, true); },
      menu: function () { setZone('tabs'); }
    });
    VodView.init({
      list: vodList, play: vodPlay, stop: stop, toast: toast,
      next: function (it) { return SeriesView.next(it); },
      isFav: function (k) { return !!favKeys[k]; }, favorite: vodFavorite,
      category: function (it) { return categoryName(it) || it.catName || ''; },
      title: function (n) { return movieName(n).title; },
      year: function (n) { return movieName(n).year; },
      backLabel: function (it) { return it.kind === 'episode' ? 'Volver a la serie' : TABS[tab].id === 'fav' ? 'Volver a Favoritos' : 'Volver a Películas'; }
    });
    LiveView.init({
      list: function () { return items.data; }, index: function () { return items.i; },
      tune: function (i) { items.move(i - items.i); start(items.cur()); },
      stop: stop, toast: toast, split: split, epg: epg,
      isFav: function (k) { return !!favKeys[k]; },
      favorite: favorite,
      category: function (it) { return categoryName(it) || it.catName || ''; }
    });
    $('accounts').addEventListener('click', function () { if (zone !== 'accounts') setZone('accounts'); });
    Player.init(); document.addEventListener('keydown', key); $('f-ok').addEventListener('click', connect);
    $('x-no').addEventListener('click', closeExit); $('x-yes').addEventListener('click', quit);
    $('q').addEventListener('input', function () { clearTimeout(typeTimer); typeTimer = setTimeout(search, 400); });
    $('q').addEventListener('click', function () { setZone('typing'); });
    $('sort').addEventListener('click', function () { changeSort(1); });
    $('d-play').addEventListener('click', function () { var it = items.cur(); if (it) activate(it); });
    $('d-fav').addEventListener('click', function () { var it = items.cur(); if (it) favorite(it); });
    var net = function () { var off = navigator.onLine === false; $('status').textContent = off ? 'Sin conexión' : 'Conectado'; $('status').className = off ? 'off' : ''; $('s-status').textContent = $('status').textContent; $('s-status').className = $('status').className; };
    window.addEventListener('online', net); window.addEventListener('offline', net); net(); setInterval(tick, 1000); tick();
    /* DEBUG_ACCOUNT solo existe en las compilaciones de debug; no está en el proyecto. */
    var list = accounts(), a = list.filter(function (x) { return x.id === Store.activeAccount(); })[0] || list[0];
    if (!a) return showLogin();
    /* Con cuenta guardada solo se ve el logo mientras conecta (al menos 1,5 s, sin parpadeo). */
    var since = Date.now();
    signIn(a, false, function () { setTimeout(enter, Math.max(0, 1500 - (Date.now() - since))); }, function (m) { showLogin(m, a); });
  };
})();
