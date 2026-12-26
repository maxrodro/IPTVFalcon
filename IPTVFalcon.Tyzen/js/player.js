/* AVPlay en el TV; <video> en el navegador para desarrollo. */
(function (w) {
  'use strict';
  var av = null, v = null, box, token = 0, paused = false, subs = false;
  function init() {
    av = w.webapis && w.webapis.avplay;
    box = document.getElementById(av ? 'av' : 'html5');
    v = av ? null : box;
    document.addEventListener('visibilitychange', function () {
      if (!av || !token || box.style.display !== 'block') return;
      try { document.hidden ? av.suspend() : av.restore(); } catch (e) {}
    });
  }
  function screensaver(on) {
    try {
      var s = w.webapis.appcommon;
      s.setScreenSaver(on ? s.AppCommonScreenSaverState.SCREEN_SAVER_ON : s.AppCommonScreenSaverState.SCREEN_SAVER_OFF);
    } catch (e) {}
  }
  function halt() {
    if (av) { try { av.stop(); } catch (e) {} try { av.close(); } catch (e) {} }
    else { v.onerror = v.onplaying = v.onended = v.onwaiting = v.onloadedmetadata = null; v.pause(); v.removeAttribute('src'); v.load(); }
  }
  /* urls: alternativas en orden. cb: {state(texto), error(), end()}. at: segundo inicial. */
  function play(urls, cb, at) {
    var my = ++token, i = 0;
    halt(); paused = false; subs = false; box.style.display = 'block'; screensaver(false);
    function live() { return my === token; }
    function next() {
      if (!live()) return;
      if (i >= urls.length) return cb.error();
      var u = urls[i++], failed = false;
      function fail() { if (failed || !live()) return; failed = true; halt(); setTimeout(next, 0); }
      cb.state('Cargando…');
      if (av) {
        try {
          av.open(u);
          av.setListener({
            onbufferingstart: function () { if (live()) cb.state('Cargando…'); },
            onbufferingprogress: function (pct) { if (live() && cb.progress) cb.progress(pct); },
            onbufferingcomplete: function () { if (live()) cb.state(''); },
            onstreamcompleted: function () { if (live()) cb.end(); },
            onsubtitlechange: function (ms, text) { if (live() && subs && cb.subtitle) cb.subtitle(text, ms); },
            onerror: fail
          });
          av.setDisplayRect(0, 0, 1920, 1080);
          av.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX');
          var go = function () { if (live()) { av.play(); cb.state(''); } };
          av.prepareAsync(function () { if (!live()) return; if (at) av.seekTo(at * 1000, go, go); else go(); }, fail);
        } catch (e) { fail(); }
      } else {
        v.onerror = fail;
        v.onwaiting = function () { cb.state('Cargando…'); };
        v.onplaying = function () { cb.state(''); };
        v.onended = function () { cb.end(); };
        v.onloadedmetadata = function () { if (at) v.currentTime = at; };
        v.src = u;
        var p = v.play(); if (p && p.catch) p.catch(function () {});
      }
    }
    next();
  }
  w.Player = {
    init: init, play: play,
    stop: function () { token++; halt(); box.style.display = 'none'; screensaver(true); },
    toggle: function () {
      try { if (paused) { av ? av.play() : v.play(); } else { av ? av.pause() : v.pause(); } paused = !paused; } catch (e) {}
      return paused;
    },
    seek: function (s) {
      try { if (av) { s > 0 ? av.jumpForward(s * 1000) : av.jumpBackward(-s * 1000); } else v.currentTime += s; } catch (e) {}
    },
    /* Retrocede s segundos; en directo no todos los canales lo permiten. */
    rewind: function (s, ok, fail) {
      try {
        if (av) return av.jumpBackward(s * 1000, ok, fail);
        if (!v.seekable.length || v.currentTime - s < v.seekable.start(0)) return fail();
        v.currentTime -= s; ok();
      } catch (e) { fail(); }
    },
    /* Activa o desactiva los subtítulos. null: la señal no trae. */
    subtitles: function () {
      try {
        if (av) {
          var t = av.getTotalTrackInfo().filter(function (x) { return x.type === 'TEXT'; })[0];
          if (!t) return null;
          subs = !subs;
          if (subs) av.setSelectTrack('TEXT', t.index);
          av.setSilentSubtitle(!subs);
        } else {
          if (!v.textTracks.length) return null;
          subs = !subs; v.textTracks[0].mode = subs ? 'showing' : 'hidden';
        }
        return subs;
      } catch (e) { return null; }
    },
    /* Resolución y audio de la señal actual, si se conocen. */
    info: function () {
      var r = { w: 0, h: 0, dolby: false };
      try {
        if (av) av.getCurrentStreamInfo().forEach(function (x) {
          var e = JSON.parse(x.extra_info);
          if (x.type === 'VIDEO') { r.w = +e.Width || 0; r.h = +e.Height || 0; }
          if (x.type === 'AUDIO' && /ac-?3|ec-?3/i.test(e.fourCC || '')) r.dolby = true;
        });
        else { r.w = v.videoWidth; r.h = v.videoHeight; }
      } catch (e) {}
      return r;
    },
    time: function () {
      try { return av ? { t: av.getCurrentTime() / 1000, d: av.getDuration() / 1000 } : { t: v.currentTime || 0, d: v.duration || 0 }; }
      catch (e) { return { t: 0, d: 0 }; }
    }
  };
})(window);
