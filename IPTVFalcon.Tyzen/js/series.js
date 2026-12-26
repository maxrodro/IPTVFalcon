/* Pantalla de detalle de serie: cabecera, temporadas y episodios. */
(function (w) {
  'use strict';
  var PER = 4, SEASONS = 9;
  var K = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 10009, ESC: 27, PLAY: 415, CHUP: 427, CHDN: 428, YELLOW: 405, F: 70 };
  var host, api, series, seasons = [], season = 0, ep = 0, top = 0, zone = 'eps', act = 0, token = 0, message = '';
  function $(id) { return document.getElementById(id); }
  function el(parent, tag, cls, text) {
    var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text;
    parent.appendChild(e); return e;
  }
  function picture(parent, src) {
    if (!src) return;
    var g = new Image(); g.onerror = function () { if (g.parentNode) g.parentNode.removeChild(g); }; g.src = src; parent.appendChild(g);
  }
  function list() { return seasons[season] ? seasons[season].eps : []; }
  function minutes(info) {
    var s = +info.duration_secs, m;
    if (!s && (m = /^(\d+):(\d\d):(\d\d)/.exec(info.duration || ''))) s = m[1] * 3600 + m[2] * 60 + +m[3];
    return s ? Math.round(s / 60) + ' min' : '';
  }
  /* "Serie - S01E02 - Título" -> "Título". */
  function episodeTitle(e) {
    var t = String(e.title || '').replace(/^.*?\bS\d+\s*E\d+\b\s*[-–:·|]*\s*/i, '').trim();
    return t || 'Episodio ' + e.episode_num;
  }
  function parse(d) {
    var eps = (d && d.episodes) || {}, out = [], flat = [];
    Object.keys(eps).sort(function (a, b) { return a - b; }).forEach(function (key) {
      var rows = (eps[key] || []).map(function (e) {
        var info = e.info || {}, n = e.season || key;
        var it = { key: 'episode:' + e.id, kind: 'episode', id: e.id, sid: series.id, ext: e.container_extension, show: series.name,
          season: n, num: '', epnum: e.episode_num, title: episodeTitle(e), img: info.movie_image || series.img, plot: info.plot || '', length: minutes(info) };
        it.name = 'T' + n + ' E' + it.epnum + '  ' + it.title;
        flat.push(it); return it;
      });
      if (rows.length) out.push({ n: rows[0].season, eps: rows });
    });
    flat.forEach(function (it, i) { it.next = flat[i + 1] ? flat[i + 1].id : null; });
    return out;
  }
  /* Sitúa el foco en el último episodio visto. */
  function resume() {
    var id = Store.lastEpisode(series.id); season = ep = top = 0;
    seasons.forEach(function (s, i) { s.eps.forEach(function (e, j) { if (String(e.id) === String(id)) { season = i; ep = j; } }); });
  }

  function drawButtons() {
    var cur = list()[ep], b = $('s-play');
    var started = cur && (Store.progress(cur.id) || String(Store.lastEpisode(series.id)) === String(cur.id));
    b.textContent = cur ? '▶  ' + (started ? 'Continuar' : 'Reproducir') + ' T' + cur.season + ' · E' + cur.epnum : '▶  Reproducir';
    b.className = zone === 'actions' && act === 0 ? 'focus' : '';
    $('s-fav').textContent = host.isFav(series.key) ? '★' : '☆';
    $('s-fav').className = zone === 'actions' && act === 1 ? 'focus' : '';
    $('s-back').className = zone === 'back' ? 'focus' : '';
  }
  function drawSeasons() {
    var box = $('s-seasons'), from = Math.max(0, Math.min(season - 4, seasons.length - SEASONS));
    box.textContent = '';
    seasons.slice(from, from + SEASONS).forEach(function (s, i) {
      var n = from + i;
      el(box, 'span', n === season ? (zone === 'seasons' ? 'focus' : 'on') : '', 'Temporada ' + s.n).onclick = function () { season = n; ep = top = 0; zone = 'eps'; draw(); };
    });
    var count = list().length;
    $('s-count').textContent = count ? 'Temporada ' + seasons[season].n + ' · ' + count + (count === 1 ? ' episodio' : ' episodios') : '';
  }
  function drawEpisodes() {
    var box = $('s-eps'), data = list();
    if (ep < top) top = ep;
    if (ep >= top + PER) top = ep - PER + 1;
    box.textContent = '';
    if (!data.length) return el(box, 'div', 'empty', message);
    data.slice(top, top + PER).forEach(function (it, i) {
      var n = top + i, p = Store.progress(it.id);
      var card = el(box, 'div', 'ecard' + (n === ep ? (zone === 'eps' ? ' focus' : ' on') : ''));
      var art = el(card, 'div', 'art'); picture(art, it.img);
      if (p && p.d) el(el(art, 'div', 'bar'), 'i').style.width = Math.min(100, p.t / p.d * 100) + '%';
      var line = el(card, 'div', 'line');
      el(line, 'span', '', ['E' + it.epnum, it.length].filter(Boolean).join(' · '));
      if (p) el(line, 'b', '', 'En curso');
      el(card, 'div', 'name', it.epnum + '. ' + it.title);
      el(card, 'div', 'plot', it.plot);
      card.onclick = function () { ep = n; zone = 'eps'; draw(); host.play(it); };
    });
  }
  function hint() {
    var box = $('s-hint'), what = zone === 'eps' ? 'Reproducir episodio' : zone === 'back' ? 'Volver a Series' : 'Elegir';
    box.textContent = '';
    [['Flechas', 'Moverse'], ['OK', what], ['Volver', 'Atrás']].forEach(function (x) { el(box, 'span', 'key', x[0]); el(box, 'span', 'what', x[1]); });
  }
  function draw() { drawButtons(); drawSeasons(); drawEpisodes(); hint(); }

  function header(f) {
    var year = String(f.releaseDate || f.releasedate || '').slice(0, 4) || host.year(series.name), n = seasons.length;
    var rating = parseFloat(f.rating || series.rating);
    $('s-meta').textContent = [year, n ? n + (n === 1 ? ' Temporada' : ' Temporadas') : '', f.genre, rating > 0 ? '★ ' + rating.toFixed(1) : ''].filter(Boolean).join(' · ');
    $('s-plot').textContent = f.plot || series.plot || '';
    $('s-art').textContent = '';
    picture($('s-art'), [].concat(f.backdrop_path || [])[0] || f.cover || series.img);
  }
  function load() {
    var my = ++token; seasons = []; message = 'Cargando episodios…'; zone = 'eps'; act = 0; season = ep = top = 0;
    header({}); draw();
    api.call('get_series_info', { series_id: series.id }, function (d) {
      if (my !== token) return;
      seasons = parse(d); message = 'Esta serie no tiene episodios.'; resume(); header((d && d.info) || {});
      if (!seasons.length) zone = 'back';
      draw();
    }, function (m) { if (my === token) { message = m; zone = 'back'; draw(); } });
  }
  function close() { token++; $('serie').hidden = true; host.closed(); }
  function favorite() { host.toggleFav(series); drawButtons(); }
  function play() { var cur = list()[ep]; if (cur) host.play(cur); }

  function key(k) {
    if (k === K.BACK || k === K.ESC) return close();
    if (k === K.YELLOW || k === K.F) return favorite();
    if (k === K.PLAY) return play();
    var has = list().length;
    if (zone === 'back') { if (k === K.OK) return close(); if (k === K.DOWN) zone = 'actions'; }
    else if (zone === 'actions') {
      if (k === K.UP) zone = 'back';
      if (k === K.DOWN && has) zone = 'seasons';
      if (k === K.LEFT) act = 0;
      if (k === K.RIGHT) act = 1;
      if (k === K.OK) return act ? favorite() : play();
    } else if (zone === 'seasons') {
      if (k === K.UP) zone = 'actions';
      if (k === K.DOWN || k === K.OK) zone = 'eps';
      if (k === K.LEFT && season > 0) { season--; ep = top = 0; }
      if (k === K.RIGHT && season < seasons.length - 1) { season++; ep = top = 0; }
    } else {
      if (k === K.UP) zone = has ? 'seasons' : 'back';
      if (k === K.LEFT) ep = Math.max(0, ep - 1);
      if (k === K.RIGHT && has) ep = Math.min(has - 1, ep + 1);
      if (k === K.CHUP && has) ep = Math.max(0, ep - PER);
      if (k === K.CHDN && has) ep = Math.min(has - 1, ep + PER);
      if (k === K.OK) return play();
    }
    draw();
  }

  w.SeriesView = {
    init: function (h) {
      host = h;
      $('s-back').onclick = close; $('s-play').onclick = play; $('s-fav').onclick = favorite;
    },
    open: function (a, s) { api = a; series = s; $('serie').hidden = false; $('s-title').textContent = host.title(s.name); load(); },
    /* Tras reproducir: coloca el foco en el episodio donde se quedó. */
    refresh: function () { resume(); zone = 'eps'; draw(); },
    hide: function () { token++; $('serie').hidden = true; },
    visible: function () { return !$('serie').hidden; },
    /* Episodios de la temporada del que se está viendo, y el que le sigue. */
    siblings: function (it) {
      var found = seasons.filter(function (s) { return s.eps.some(function (e) { return e.id === it.id; }); })[0];
      return found ? found.eps : [];
    },
    next: function (it) {
      var all = seasons.reduce(function (l, s) { return l.concat(s.eps); }, []);
      return all.filter(function (e) { return e.id === it.next; })[0] || null;
    },
    key: key
  };
})(window);
