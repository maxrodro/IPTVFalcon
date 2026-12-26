/* Pantalla de reproducción de TV en vivo: controles y cambio rápido de canal. */
(function (w) {
  'use strict';
  var K = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 10009, ESC: 27, PLAY: 415, PAUSE: 19, TOGGLE: 10252, STOP: 413, RW: 412, CHUP: 427, CHDN: 428, YELLOW: 405, F: 70 };
  var ICONS = {
    pause: 'M8 5v14 M16 5v14', play: 'M7 5l12 7-12 7z',
    back: 'M6 8a8 8 0 1 1-2 6 M4 4v5h5', subs: 'M3 5h18v14H3z M7 14h5 M15 14h2 M7 10h2 M12 10h5',
    star: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.7l6.2-.9z'
  };
  var BUTTONS = ['l-pause', 'l-rew', 'l-subs', 'l-fav'];
  var host, it = null, sel = 0, row = 'strip', btn = 0, paused = false, program = null, message = '', hideTimer, zapTimer, subTimer;
  function $(id) { return document.getElementById(id); }
  function el(parent, tag, cls, text) {
    var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text;
    parent.appendChild(e); return e;
  }
  function svg(name, filled) { return '<svg viewBox="0 0 24 24"><path' + (filled ? ' class="fill"' : '') + ' d="' + ICONS[name] + '"/></svg>'; }
  function hm(ts) { var d = new Date(ts * 1000); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }

  function visible() { return !$('l-ui').hidden; }
  function show() {
    $('l-ui').hidden = false; $('live').className = 'open';
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () { if (!paused && !message) hide(); else show(); }, 6000);
    draw();
  }
  function hide() { $('l-ui').hidden = true; $('live').className = ''; row = 'strip'; sel = host.index(); }

  function drawStrip() {
    var list = host.list(), box = $('l-cards'), from = Math.max(0, Math.min(sel, list.length - 4));
    box.textContent = '';
    list.slice(from, from + 4).forEach(function (c, n) {
      var i = from + n, p = host.split(c.name);
      var card = el(box, 'div', 'qcard' + (i === sel ? (row === 'strip' ? ' focus' : ' on') : ''));
      if (c.num) el(card, 'span', 'num', String(c.num));
      el(card, 'span', 'time', p.time);
      el(card, 'div', 'name', p.text);
      card.onclick = function () { sel = i; tune(); };
    });
  }
  function drawProgress() {
    var time = host.split(it.name).time, now = Date.now() / 1000, pct = 100;
    if (program) { time = hm(program.a); pct = Math.max(0, Math.min(100, (now - program.a) / (program.b - program.a) * 100)); }
    $('l-from').textContent = time;
    $('l-bar').firstChild.style.width = pct + '%';
  }
  function draw() {
    if (!it) return;
    var p = host.split(it.name), fav = host.isFav(it.key);
    $('l-chip').textContent = it.num ? 'Canal ' + it.num : 'Canal';
    $('l-cat').textContent = [host.category(it), program && program.title].filter(Boolean).join(' · ');
    $('l-state').textContent = message || (paused ? 'En pausa' : '');
    $('l-title').textContent = p.text;
    $('l-pause').innerHTML = svg(paused ? 'play' : 'pause');
    $('l-rew').innerHTML = svg('back') + '<i>10</i>';
    $('l-subs').innerHTML = svg('subs');
    $('l-fav').innerHTML = svg('star', fav);
    BUTTONS.forEach(function (id, i) { $(id).className = (i === 0 ? 'main' : '') + (row === 'buttons' && btn === i ? ' focus' : ''); });
    $('l-back').className = row === 'back' ? 'focus' : '';
    drawProgress(); drawStrip(); quality();
  }
  /* Solo lo que informa el reproductor sobre la señal. */
  function quality() {
    var i = w.Player.info(), t = [];
    if (i.h) t.push(i.h >= 2000 || i.w >= 3800 ? '4K' : i.h >= 1000 || i.w >= 1900 ? 'FHD' : i.h >= 700 ? 'HD' : 'SD', i.w + '×' + i.h);
    if (i.dolby) t.push('Dolby');
    $('l-quality').textContent = t.join(' · '); $('l-quality').hidden = !t.length;
  }

  function tune() {
    clearTimeout(zapTimer);
    if (sel === host.index()) return show();
    host.tune(sel);
  }
  /* Con varias pulsaciones seguidas solo se sintoniza el último canal. */
  function move(n) {
    var list = host.list();
    sel = Math.max(0, Math.min(list.length - 1, sel + n));
    row = 'strip'; clearTimeout(zapTimer); zapTimer = setTimeout(tune, 700); show();
  }
  function action(id) {
    if (id === 'l-pause') paused = w.Player.toggle();
    if (id === 'l-rew') w.Player.rewind(10, function () { host.toast('Retrocediendo 10 s'); }, function () { host.toast('Este canal no permite retroceder.'); });
    if (id === 'l-subs') {
      var on = w.Player.subtitles();
      if (on === null) host.toast('Este canal no tiene subtítulos.');
      else { host.toast(on ? 'Subtítulos activados' : 'Subtítulos desactivados'); if (!on) $('l-sub-text').textContent = ''; }
    }
    if (id === 'l-fav') host.favorite(it);
    show();
  }

  function key(k) {
    if (k === K.BACK || k === K.ESC || k === K.STOP) return host.stop();
    if (k === K.CHUP || k === K.CHDN) { sel = host.index(); return move(k === K.CHUP ? -1 : 1); }
    if (k === K.TOGGLE || k === K.PLAY || k === K.PAUSE) return action('l-pause');
    if (k === K.RW) return action('l-rew');
    if (k === K.YELLOW || k === K.F) return action('l-fav');
    var open = visible();
    if (k === K.LEFT || k === K.RIGHT) {
      var n = k === K.LEFT ? -1 : 1;
      if (open && row === 'buttons') { btn = Math.max(0, Math.min(BUTTONS.length - 1, btn + n)); return show(); }
      if (open && row === 'back') return show();
      return move(n);
    }
    if (!open) return show();
    if (k === K.UP) row = row === 'strip' ? 'buttons' : 'back';
    if (k === K.DOWN) row = row === 'back' ? 'buttons' : 'strip';
    if (k === K.OK) {
      if (row === 'back') return host.stop();
      if (row === 'buttons') return action(BUTTONS[btn]);
      if (sel !== host.index()) return tune();
      return hide();
    }
    show();
  }

  w.LiveView = {
    init: function (h) {
      host = h;
      $('l-back').onclick = function () { host.stop(); };
      BUTTONS.forEach(function (id) { $(id).onclick = function () { action(id); }; });
    },
    open: function (channel) {
      if (!it) row = 'strip';
      it = channel; sel = host.index(); paused = false; program = null; message = '';
      clearTimeout(zapTimer); clearTimeout(subTimer); $('l-sub-text').textContent = '';
      $('live').hidden = false; show();
      host.epg(channel, function (l) {
        var now = Date.now() / 1000;
        if (it !== channel) return;
        program = l.filter(function (e) { return e.a <= now && now < e.b; })[0] || null;
        draw();
      });
    },
    close: function () {
      it = null; clearTimeout(hideTimer); clearTimeout(zapTimer); clearTimeout(subTimer);
      $('live').hidden = true;
    },
    state: function (s) { if (!it) return; message = s; if (s) show(); else draw(); },
    subtitle: function (text, ms) {
      $('l-sub-text').textContent = String(text).replace(/<[^>]*>/g, ' ');
      clearTimeout(subTimer); subTimer = setTimeout(function () { $('l-sub-text').textContent = ''; }, +ms || 4000);
    },
    tick: function () {
      if (!it) return;
      var d = Date.now() / 1000;
      $('l-clock').textContent = hm(d);
      if (visible()) { drawProgress(); quality(); }
    },
    key: key
  };
})(window);
