/* Cliente de la API Xtream Codes. Nunca escribe credenciales en consola. */
(function (w) {
  'use strict';
  function X(acc) {
    this.base = X.cleanUrl(acc.url);
    this.user = acc.user;
    this.pass = acc.pass;
  }
  X.cleanUrl = function (u) {
    u = String(u || '').trim();
    if (u && !/^https?:\/\//i.test(u)) u = 'http://' + u;
    return u.replace(/\/(player_api|get)\.php.*$/i, '').replace(/\/+$/, '');
  };
  X.prototype.call = function (action, params, ok, fail) {
    var e = encodeURIComponent, url = this.base + '/player_api.php?username=' + e(this.user) + '&password=' + e(this.pass);
    if (action) url += '&action=' + action;
    for (var k in params || {}) url += '&' + k + '=' + e(params[k]);
    var x = new XMLHttpRequest();
    try { x.open('GET', url, true); } catch (err) { return fail('La dirección del servidor no es válida.'); }
    x.timeout = 30000;
    x.onload = function () {
      var d;
      if (x.status === 401 || x.status === 403) return fail('El servidor rechazó el acceso (' + x.status + ').');
      if (x.status !== 200) return fail('El servidor respondió con error ' + x.status + '.');
      try { d = JSON.parse(x.responseText); } catch (err) { return fail('El servidor no respondió con datos Xtream Codes.'); }
      ok(d);
    };
    x.onerror = function () { fail('No se pudo conectar. Revisa la dirección, el puerto y la red.'); };
    x.ontimeout = function () { fail('El servidor tardó demasiado en responder.'); };
    x.send();
  };
  X.prototype.login = function (ok, fail) {
    this.call('', null, function (d) {
      var u = d && d.user_info;
      if (!u || String(u.auth) !== '1') return fail('Usuario o contraseña incorrectos.');
      if (u.status && u.status !== 'Active') return fail('La cuenta no está activa (estado: ' + u.status + ').');
      ok(d);
    }, fail);
  };
  X.prototype.url = function (kind, id, ext) {
    var e = encodeURIComponent;
    return this.base + '/' + kind + '/' + e(this.user) + '/' + e(this.pass) + '/' + e(id) + '.' + (ext || 'mp4');
  };
  /* Los títulos de la guía llegan en base64 UTF-8. */
  X.b64 = function (s) {
    try { return decodeURIComponent(escape(atob(s || ''))); } catch (e) { return s || ''; }
  };
  w.Xtream = X;
})(window);
