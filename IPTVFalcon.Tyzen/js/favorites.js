/* Pantalla de Favoritos: filtros, canales en vivo y películas/series. */
(function (w) {
  'use strict';
  var K = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 10009, ESC: 27, PLAY: 415, CHUP: 427, CHDN: 428, YELLOW: 405, F: 70 };
  var FILTERS = [{ id: 'all', name: 'Todos' }, { id: 'live', name: 'Canales en vivo' }, { id: 'vod', name: 'Películas y Series' }];
  var PER = { live: 3, vod: 4 };
  var host, filter = 0, row = 'filters', pos = { live: 0, vod: 0 }, top = { live: 0, vod: 0 }, data = { live: [], vod: [] }, focused = false;
  function $(id) { return document.getElementById(id); }
  function el(parent, tag, cls, text) {
    var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text;
    parent.appendChild(e); return e;
  }
  /* Filas visibles según el filtro y lo que haya guardado. */
  function rows() {
    var f = FILTERS[filter].id;
    return ['live', 'vod'].filter(function (r) { return (f === 'all' || f === r) && data[r].length; });
  }
  function read() {
    var all = Store.favs();
    data.live = all.filter(function (x) { return x.kind === 'live'; });
    data.vod = all.filter(function (x) { return x.kind !== 'live'; });
    ['live', 'vod'].forEach(function (r) { pos[r] = Math.max(0, Math.min(pos[r], data[r].length - 1)); top[r] = 0; });
    if (row !== 'filters' && rows().indexOf(row) < 0) row = rows()[0] || 'filters';
  }
  function cardClass(base, r, i) { return base + (focused && row === r && pos[r] === i ? ' focus' : ''); }
  function star(card, it) {
    el(card, 'span', 'fstar', '★').onclick = function (e) { e.stopPropagation(); remove(it); };
  }
  function liveCard(box, it, i) {
    var card = el(box, 'div', cardClass('lcard', 'live', i)), head = el(card, 'div', 'head'), p = host.split(it.name);
    if (it.num) el(head, 'span', 'num', String(it.num));
    el(head, 'span', 'live', 'EN VIVO'); el(head, 'span', 'gap'); star(head, it);
    el(card, 'div', 'name', p.text);
    el(card, 'div', 'meta', [p.time, it.catName].filter(Boolean).join(' · '));
    card.onclick = function () { row = 'live'; pos.live = i; draw(); open(); };
  }
  function vodCard(box, it, i) {
    var card = el(box, 'div', cardClass('vcard', 'vod', i)), art = el(card, 'div', 'art'), p = host.movieName(it.name), src = it.back || it.img;
    if (src) { var g = new Image(); g.onerror = function () { if (g.parentNode) g.parentNode.removeChild(g); }; g.src = src; art.appendChild(g); }
    star(art, it);
    var type = it.kind === 'movie' ? 'Película' : it.kind === 'series' ? 'Serie' : 'Episodio';
    if (it.kind === 'series' && Store.lastLabel(it.id)) type += ' · ' + Store.lastLabel(it.id);
    el(card, 'div', 'type', type);
    el(card, 'div', 'name', it.kind === 'episode' ? it.name : p.title);
    el(card, 'div', 'meta', [p.year, host.stars(it.rating), it.catName || it.show].filter(Boolean).join(' · '));
    card.onclick = function () { row = 'vod'; pos.vod = i; draw(); open(); };
  }
  function section(r, make) {
    var on = rows().indexOf(r) >= 0, box = $('f-' + r), n = data[r].length;
    $('f-' + r + '-sec').hidden = !on;
    if (!on) return;
    if (pos[r] < top[r]) top[r] = pos[r];
    if (pos[r] >= top[r] + PER[r]) top[r] = pos[r] - PER[r] + 1;
    box.textContent = '';
    data[r].slice(top[r], top[r] + PER[r]).forEach(function (it, i) { make(box, it, top[r] + i); });
    $('f-' + r + '-count').textContent = r === 'live' ? n + (n === 1 ? ' canal guardado' : ' canales guardados') : n + (n === 1 ? ' título guardado' : ' títulos guardados');
  }
  function draw() {
    var box = $('f-filters'), counts = [data.live.length + data.vod.length, data.live.length, data.vod.length];
    box.textContent = '';
    FILTERS.forEach(function (f, i) {
      var cls = (i === filter ? 'on' : '') + (focused && row === 'filters' && i === filter ? ' focus' : '');
      el(box, 'span', cls, f.name + ' (' + counts[i] + ')').onclick = function () { filter = i; row = 'filters'; draw(); };
    });
    section('live', liveCard); section('vod', vodCard);
    var none = !rows().length;
    $('f-empty').hidden = !none;
    /* Si solo se ve una sección, sube al primer puesto. */
    $('favs').className = rows().length === 1 ? 'single' : '';
  }
  function open() { var it = data[row] && data[row][pos[row]]; if (it) host.open(it, data.live, pos.live); }
  function remove(it) { host.remove(it); read(); draw(); }

  function key(k) {
    if (k === K.BACK || k === K.ESC) return host.menu();
    var list = rows(), at = list.indexOf(row);
    if (row === 'filters') {
      if (k === K.UP) return host.menu();
      if (k === K.LEFT && filter > 0) filter--;
      if (k === K.RIGHT && filter < FILTERS.length - 1) filter++;
      if ((k === K.DOWN || k === K.OK) && list.length) row = list[0];
    } else {
      var n = data[row].length, cur = data[row][pos[row]];
      if (k === K.UP) row = at > 0 ? list[at - 1] : 'filters';
      if (k === K.DOWN && at < list.length - 1) row = list[at + 1];
      if (k === K.LEFT) pos[row] = Math.max(0, pos[row] - 1);
      if (k === K.RIGHT) pos[row] = Math.min(n - 1, pos[row] + 1);
      if (k === K.CHUP) pos[row] = Math.max(0, pos[row] - PER[row]);
      if (k === K.CHDN) pos[row] = Math.min(n - 1, pos[row] + PER[row]);
      if (k === K.OK || k === K.PLAY) return open();
      if ((k === K.YELLOW || k === K.F) && cur) return remove(cur);
    }
    draw();
  }

  w.FavView = {
    init: function (h) { host = h; },
    /* Al entrar en la pestaña. */
    show: function () { filter = 0; row = 'filters'; pos = { live: 0, vod: 0 }; top = { live: 0, vod: 0 }; focused = false; read(); draw(); },
    refresh: function () { read(); draw(); },
    focus: function (on) {
      if (on && !focused && row === 'filters' && rows().length) row = rows()[0];
      focused = on; draw();
    },
    key: key
  };
})(window);
