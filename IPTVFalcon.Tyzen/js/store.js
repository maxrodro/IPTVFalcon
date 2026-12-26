/* Cuentas: almacén seguro de Tizen (KeyManager). Perfiles, favoritos y avance: localStorage. */
(function (w) {
  'use strict';
  var KEY = 'cuentas', OLD = 'cuenta', FAV = 'favoritos', PROG = 'progreso';
  var memory = null;
  function km() { return w.tizen && w.tizen.keymanager; }
  function read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function get(name) { try { return JSON.parse(km().getData({ name: name })); } catch (e) { return null; } }
  function profiles() {
    var p = read('perfiles');
    return p && p.list && p.list.length ? p : { active: 'p1', list: [{ id: 'p1', name: 'Principal', type: 'adult' }] };
  }
  function activeAccount() { return read('cuentaActiva') || ''; }
  /* Cada perfil y cuenta tiene sus propios datos. El perfil y la cuenta iniciales usan las claves antiguas. */
  function scoped(base) {
    var p = profiles().active, a = activeAccount();
    return p === 'p1' && !a ? base : base + '|' + p + '|' + a;
  }
  function forget(test) {
    var drop = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i), m = /^(favoritos|progreso)(?:\|([^|]*)\|(.*))?$/.exec(k);
        if (m && test(m[2] === undefined ? 'p1' : m[2], m[3] || '')) drop.push(k);
      }
      drop.forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) {}
  }
  /* e: avance de cada episodio; s: último episodio visto de cada serie. */
  function prog() { var p = read(scoped(PROG)); return p && p.e && p.s ? p : { e: {}, s: {} }; }

  w.Store = {
    /* La cuenta que guardaban versiones anteriores pasa a ser la primera de la lista. */
    accounts: function () {
      if (memory) return memory.slice();
      var l = get(KEY), old;
      if (!l) { old = get(OLD); l = old ? [{ id: '', url: old.url, user: old.user, pass: old.pass }] : []; }
      memory = l;
      return l.slice();
    },
    /* Sin KeyManager (navegador) las cuentas solo viven en memoria: done(false). */
    saveAccounts: function (list, done) {
      memory = list.slice();
      if (!km()) return done(false);
      try { km().removeData({ name: KEY }); } catch (e) {}
      try { km().removeData({ name: OLD }); } catch (e) {}
      try { km().saveData(KEY, JSON.stringify(list), null, function () { done(true); }, function () { done(false); }); }
      catch (e) { done(false); }
    },
    activeAccount: activeAccount,
    setActiveAccount: function (id) { write('cuentaActiva', id); },
    forgetAccount: function (id) { forget(function (p, a) { return a === id; }); },

    /* PIN parental: evita que un perfil restringido se quite las restricciones. */
    pin: function () { return read('pin') || ''; },
    setPin: function (v) { write('pin', v); },

    profiles: profiles,
    profile: function () {
      var p = profiles();
      return p.list.filter(function (x) { return x.id === p.active; })[0] || p.list[0];
    },
    setProfile: function (id) { var p = profiles(); p.active = id; write('perfiles', p); },
    addProfile: function (name, type) { var p = profiles(); p.list.push({ id: 'p' + Date.now() + '-' + Math.floor(Math.random() * 1e6), name: name, type: type }); write('perfiles', p); },
    removeProfile: function (id) {
      var p = profiles();
      if (id === 'p1' || id === p.active) return false;
      p.list = p.list.filter(function (x) { return x.id !== id; }); write('perfiles', p);
      forget(function (pid) { return pid === id; });
      return true;
    },

    progress: function (id) { return prog().e[id] || null; },
    lastEpisode: function (sid) { return prog().s[sid] || null; },
    lastLabel: function (sid) { return (prog().l || {})[sid] || ''; },
    /* Terminado (95 %): se borra el avance y se pasa al siguiente. */
    saveProgress: function (it, t, d) {
      if (!(t > 30)) return;
      var p = prog();
      if (d && t / d > 0.95) { delete p.e[it.id]; p.s[it.sid] = it.next || it.id; }
      else { p.e[it.id] = { t: Math.floor(t), d: Math.floor(d || 0) }; p.s[it.sid] = it.id; }
      p.l = p.l || {}; p.l[it.sid] = 'T' + it.season + ' E' + it.epnum;
      write(scoped(PROG), p);
    },
    favs: function () { return read(scoped(FAV)) || []; },
    toggleFav: function (it) {
      var l = this.favs(), n = l.filter(function (f) { return f.key !== it.key; }), added = n.length === l.length;
      if (added) n.push(it);
      write(scoped(FAV), n);
      return added;
    }
  };
})(window);
