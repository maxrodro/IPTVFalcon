/* Pantalla de reproducción de películas y episodios: controles, avance y cambio rápido. */
(function (w) {
  'use strict';
  var K = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 10009, ESC: 27, PLAY: 415, PAUSE: 19, TOGGLE: 10252, STOP: 413, RW: 412, FF: 417, CHUP: 427, CHDN: 428, YELLOW: 405, F: 70 };
  var ICONS = {
    pause: 'M8 5v14 M16 5v14', play: 'M7 5l12 7-12 7z',
    rew: 'M6 8a8 8 0 1 1-2 6 M4 4v5h5', fwd: 'M18 8a8 8 0 1 0 2 6 M20 4v5h-5', next: 'M5 5l10 7-10 7z M19 5v14',
    subs: 'M3 5h18v14H3z M7 14h5 M15 14h2 M7 10h2 M12 10h5',
    star: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.7l6.2-.9z'
  };
  var STEP = 30, CARDS = 4;
  var host, it = null, list = [], sel = 0, row = 'bar', btn = 'v-pause', paused = false, message = '', target = null;
  var hideTimer, seekTimer, settleTimer, subTimer;
  function $(id) { return document.getElementById(id); }
  function el(parent, tag, cls, text) {
    var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text;
    parent.appendChild(e); return e;
  }
  function svg(name, filled) { return '<svg viewBox="0 0 24 24"><path' + (filled ? ' class="fill"' : '') + ' d="' + ICONS[name] + '"/></svg>'; }
  function clockf(s) { s = Math.floor(s || 0); var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' : '') + ('0' + m).slice(-2) + ':' + ('0' + x).slice(-2); }
  function episode() { return it.kind === 'episode'; }
  function current() { for (var i = 0; i < list.length; i++) if (list[i].key === it.key) return i; return 0; }
  function buttons() {
    var b = ['v-rew', 'v-pause', 'v-fwd', 'v-subs'];
    if (!episode()) b.push('v-fav'); else if (host.next(it)) b.push('v-next');
    return b;
  }

  function visible() { return !$('v-ui').hidden; }
  function show() {
    $('v-ui').hidden = false; $('vod').className = 'open';
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () { if (!paused && !message) hide(); else show(); }, 6000);
    draw();
  }
  function hide() { $('v-ui').hidden = true; $('vod').className = ''; row = 'bar'; btn = 'v-pause'; sel = current(); }

  function drawStrip() {
    var box = $('v-cards'), from = Math.max(0, Math.min(sel - 1, list.length - CARDS)), now = current();
    box.textContent = '';
    $('v-quick').hidden = $('v-help').hidden = !list.length;
    $('v-quick').textContent = episode() ? 'Episodios de la temporada' : 'Más en esta categoría';
    list.slice(from, from + CARDS).forEach(function (c, n) {
      var i = from + n;
      var card = el(box, 'div', 'vcue' + (i === sel && row === 'strip' ? ' focus' : i === now ? ' on' : ''));
      var art = el(card, 'div', 'pic');
      if (c.img) { var g = new Image(); g.onerror = function () { if (g.parentNode) g.parentNode.removeChild(g); }; g.src = c.img; art.appendChild(g); }
      el(card, 'div', 'num', episode() ? 'E' + c.epnum : (i === now ? 'Viendo' : 'Película'));
      el(card, 'div', 'name', episode() ? c.title : host.title(c.name));
      card.onclick = function () { sel = i; choose(); };
    });
  }
  function drawProgress() {
    var t = w.Player.time(), at = target === null ? t.t : target;
    $('v-from').textContent = clockf(at);
    $('v-total').textContent = t.d ? clockf(t.d) : '--:--';
    $('v-bar').firstChild.style.width = (t.d ? Math.min(100, at / t.d * 100) : 0) + '%';
  }
  function draw() {
    if (!it) return;
    var fav = !episode() && host.isFav(it.key), ids = buttons();
    $('v-chip').textContent = episode() ? 'T' + it.season + ' · E' + it.epnum : (host.year(it.name) || 'Película');
    $('v-cat').textContent = episode() ? it.show : host.category(it);
    $('v-state').textContent = message || (paused ? 'En pausa' : '');
    $('v-title').textContent = episode() ? it.title : host.title(it.name);
    $('v-badge').textContent = episode() ? 'SERIE' : 'PELÍCULA';
    $('v-back').textContent = '←  ' + host.backLabel(it);
    $('v-rew').innerHTML = svg('rew') + '<i>' + STEP + '</i>';
    $('v-pause').innerHTML = svg(paused ? 'play' : 'pause');
    $('v-fwd').innerHTML = svg('fwd') + '<i>' + STEP + '</i>';
    $('v-subs').innerHTML = svg('subs');
    $('v-fav').innerHTML = svg('star', fav);
    $('v-next').innerHTML = svg('next');
    ['v-rew', 'v-pause', 'v-fwd', 'v-subs', 'v-fav', 'v-next'].forEach(function (id) {
      $(id).hidden = ids.indexOf(id) < 0;
      $(id).className = (id === 'v-pause' ? 'main' : '') + (row === 'buttons' && btn === id ? ' focus' : '');
    });
    $('v-back').className = row === 'back' ? 'focus' : '';
    $('v-progress').className = row === 'bar' ? 'focus' : '';
    drawProgress(); drawStrip(); quality();
  }
  /* Solo lo que informa el reproductor sobre la señal. */
  function quality() {
    var i = w.Player.info(), t = [];
    if (i.h) t.push(i.h >= 2000 || i.w >= 3800 ? '4K' : i.h >= 1000 || i.w >= 1900 ? 'FHD' : i.h >= 700 ? 'HD' : 'SD', i.w + '×' + i.h);
    if (i.dolby) t.push('Dolby');
    $('v-quality').textContent = t.join(' · '); $('v-quality').hidden = !t.length;
  }

  function cancelSeek() { clearTimeout(seekTimer); clearTimeout(settleTimer); target = null; }
  /* Varias pulsaciones seguidas se suman y se hace un solo salto. */
  function seek(n) {
    var t = w.Player.time();
    if (message || !t.d) return show();
    if (target === null) target = t.t;
    target = Math.max(0, Math.min(t.d - 2, target + n));
    clearTimeout(seekTimer); clearTimeout(settleTimer);
    seekTimer = setTimeout(function () {
      var jump = target - w.Player.time().t;
      if (jump) w.Player.seek(jump);
      settleTimer = setTimeout(function () { target = null; }, 800);
    }, 500);
    show();
  }
  function choose() {
    if (!list[sel] || list[sel].key === it.key) return hide();
    host.play(list[sel]);
  }
  function step(n) {
    var i = current() + n;
    if (list[i]) host.play(list[i]); else show();
  }
  function action(id) {
    if (id === 'v-pause') paused = w.Player.toggle();
    if (id === 'v-rew') return seek(-STEP);
    if (id === 'v-fwd') return seek(STEP);
    if (id === 'v-subs') {
      var on = w.Player.subtitles();
      if (on === null) host.toast('Este video no tiene subtítulos.');
      else { host.toast(on ? 'Subtítulos activados' : 'Subtítulos desactivados'); if (!on) $('v-sub-text').textContent = ''; }
    }
    if (id === 'v-fav' && !episode()) host.favorite(it);
    if (id === 'v-next') { var nx = host.next(it); if (nx) return host.play(nx); }
    show();
  }

  function key(k) {
    if (k === K.BACK || k === K.ESC || k === K.STOP) return host.stop();
    if (k === K.CHUP || k === K.CHDN) return step(k === K.CHUP ? -1 : 1);
    if (k === K.TOGGLE || k === K.PLAY || k === K.PAUSE) return action('v-pause');
    if (k === K.RW) return seek(-STEP);
    if (k === K.FF) return seek(STEP);
    if (k === K.YELLOW || k === K.F) return action('v-fav');
    var open = visible();
    if (k === K.LEFT || k === K.RIGHT) {
      var n = k === K.LEFT ? -1 : 1;
      if (!open || row === 'bar') return seek(n * STEP);
      if (row === 'buttons') { var b = buttons(); btn = b[Math.max(0, Math.min(b.length - 1, b.indexOf(btn) + n))]; }
      if (row === 'strip') sel = Math.max(0, Math.min(list.length - 1, sel + n));
      return show();
    }
    if (k === K.OK && !open) return action('v-pause');
    if (!open) return show();
    var rows = ['back', 'buttons', 'bar'];
    if (list.length) rows.push('strip');
    if (k === K.UP || k === K.DOWN) {
      row = rows[Math.max(0, Math.min(rows.length - 1, rows.indexOf(row) + (k === K.UP ? -1 : 1)))];
      if (row === 'strip') sel = current();
    }
    if (k === K.OK) {
      if (row === 'back') return host.stop();
      if (row === 'buttons') return action(btn);
      if (row === 'strip') return choose();
      return action('v-pause');
    }
    show();
  }

  w.VodView = {
    init: function (h) {
      host = h;
      $('v-back').onclick = function () { host.stop(); };
      ['v-rew', 'v-pause', 'v-fwd', 'v-subs', 'v-fav', 'v-next'].forEach(function (id) { $(id).onclick = function () { action(id); }; });
      $('v-bar').onclick = function (e) {
        var t = w.Player.time(), r = $('v-bar').getBoundingClientRect();
        if (t.d && r.width) seek((e.clientX - r.left) / r.width * t.d - (target === null ? t.t : target));
      };
    },
    open: function (video) {
      cancelSeek(); clearTimeout(subTimer); $('v-sub-text').textContent = '';
      it = video; paused = false; message = ''; row = 'bar'; btn = 'v-pause';
      list = host.list(it); sel = current();
      $('vod').hidden = false; show();
    },
    close: function () {
      it = null; cancelSeek(); clearTimeout(hideTimer); clearTimeout(subTimer);
      $('vod').hidden = true;
    },
    state: function (s) { if (!it) return; message = s; if (s) show(); else draw(); },
    subtitle: function (text, ms) {
      $('v-sub-text').textContent = String(text).replace(/<[^>]*>/g, ' ');
      clearTimeout(subTimer); subTimer = setTimeout(function () { $('v-sub-text').textContent = ''; }, +ms || 4000);
    },
    tick: function () {
      if (!it) return;
      var d = new Date();
      $('v-clock').textContent = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
      if (visible()) { drawProgress(); quality(); }
    },
    key: key
  };
})(window);
