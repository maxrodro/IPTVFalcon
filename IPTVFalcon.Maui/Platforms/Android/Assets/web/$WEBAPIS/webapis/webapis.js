/* Puente Android: imita las API de Samsung (tizen y webapis) que usa la app, sin cambiar su código. */
(function (w) {
  'use strict';
  var N = w.Android;
  if (!N) return;

  w.tizen = {
    application: { getCurrentApplication: function () { return { exit: function () { N.exit(); } }; } },
    tvinputdevice: { registerKey: function () {} },
    keymanager: {
      getData: function (q) { var v = N.secureGet(q.name); if (!v) throw new Error('sin datos'); return v; },
      saveData: function (name, data, password, ok, fail) { setTimeout(N.secureSet(name, data) ? ok : fail, 0); },
      removeData: function (q) { N.secureRemove(q.name); }
    }
  };

  var id = 0, url = '', listener = {}, pending = null, state = {};
  var av = {
    open: function (u) { url = u; id++; listener = {}; pending = null; state = { t: 0, d: 0 }; },
    setListener: function (l) { listener = l; },
    setDisplayRect: function () {},
    setDisplayMethod: function () {},
    prepareAsync: function (ok, fail) { pending = { ok: ok, fail: fail }; N.open(url, id); },
    play: function () { N.play(); },
    pause: function () { N.pause(); },
    stop: function () { N.pause(); },
    close: function () { pending = null; id++; N.close(); },
    suspend: function () {},
    restore: function () {},
    seekTo: function (ms, ok) { state.t = ms; N.seek(ms); if (ok) setTimeout(ok, 0); },
    jumpForward: function (ms) { av.seekTo(state.t + ms); },
    jumpBackward: function (ms, ok, fail) {
      if (!state.d && fail) return setTimeout(fail, 0);   // en directo sin ventana de retroceso
      av.seekTo(Math.max(0, state.t - ms), ok);
    },
    getCurrentTime: function () { return state.t || 0; },
    getDuration: function () { return state.d || 0; },
    getTotalTrackInfo: function () { return state.text ? [{ type: 'TEXT', index: 0 }] : []; },
    setSelectTrack: function () {},
    setSilentSubtitle: function (silent) { N.subtitles(!silent); },
    getCurrentStreamInfo: function () {
      return [
        { type: 'VIDEO', extra_info: JSON.stringify({ Width: state.w || 0, Height: state.h || 0 }) },
        { type: 'AUDIO', extra_info: JSON.stringify({ fourCC: /ac3/i.test(state.audio || '') ? 'ac-3' : '' }) }
      ];
    }
  };

  w.__av = {
    emit: function (name, session, data) {
      if (session !== id) return;
      if (name === 'state') state = data;
      else if (name === 'ready') {
        if (pending) { var p = pending; pending = null; p.ok(); }
        else if (listener.onbufferingcomplete) listener.onbufferingcomplete();
      } else if (name === 'buffering') { if (listener.onbufferingstart) listener.onbufferingstart(); }
      else if (name === 'end') { if (listener.onstreamcompleted) listener.onstreamcompleted(); }
      else if (name === 'error') {
        var f = pending ? pending.fail : listener.onerror; pending = null;
        if (f) f();
      }
    }
  };

  w.webapis = {
    avplay: av,
    appcommon: {
      AppCommonScreenSaverState: { SCREEN_SAVER_ON: 1, SCREEN_SAVER_OFF: 0 },
      setScreenSaver: function (s) { N.keepScreenOn(s === 0); }
    }
  };

  /* Teclas del control remoto, entregadas como las del televisor Samsung. */
  function press(code, target) {
    var e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true });
    Object.defineProperty(e, 'keyCode', { get: function () { return code; } });
    (target || document.activeElement || document.body).dispatchEvent(e);
  }
  var editing = null, last = null;
  function edit(el) {
    editing = last = el;
    var label = el.parentNode && el.parentNode.tagName === 'LABEL' ? el.parentNode.textContent.trim() : el.placeholder;
    N.edit(label || 'Escribe', el.value, el.type === 'password');
  }
  w.__tv = {
    key: function (code) {
      var before = document.activeElement;
      press(code);
      var el = document.activeElement;
      if (!el || el.tagName !== 'INPUT') return;
      /* OK sobre un campo, o un campo que OK acaba de abrir (buscador, nombre de perfil). */
      if (code === 13 && (el === before || el.id === 'q' || el.id === 'a-name')) edit(el);
    },
    /* El WebView quita el foco al perderlo la ventana: se repone para que se vea el campo. */
    refocus: function () {
      var el = document.activeElement;
      if ((!el || el === document.body) && last && last.offsetParent) el = last;
      if (el && el.tagName === 'INPUT' && el.id !== 'q') { el.blur(); el.focus(); }
    },
    /* Respuesta de la ventana de texto; null si se canceló. */
    edited: function (value) {
      var el = editing; editing = null;
      if (!el) return;
      el.focus();
      if (value !== null) {
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (el.id === 'q' || el.id === 'a-name') press(value === null ? 10009 : 13, el);
      else if (value !== null) press(40, el);   /* cuenta: pasa al siguiente campo */
    }
  };
  /* Con ratón o toque se abre la misma ventana, sin el teclado de la web. */
  document.addEventListener('mousedown', function (e) {
    if (e.target.tagName !== 'INPUT') return;
    e.preventDefault(); e.target.focus(); edit(e.target);
  }, true);
})(window);
