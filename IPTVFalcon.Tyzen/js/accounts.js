/* Pantalla "Cambiar cuenta": perfiles de usuario y listas Xtream Codes. */
(function (w) {
  'use strict';
  var K = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 10009, ESC: 27, DONE: 65376, CANCEL: 65385, YELLOW: 405, F: 70 };
  var TYPES = { adult: 'Todo el contenido', teen: 'Sin categorías para adultos', kid: 'Solo categorías infantiles' };
  var ORDER = ['adult', 'teen', 'kid'];
  var KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Borrar', '0', 'Cancelar'];
  var pin = null, fails = 0, lockedUntil = 0;
  function rank(type) { return ORDER.indexOf(type); }
  function restricted() { return rank(Store.profile().type) > 0; }
  var host, row = 'profiles', pi = 0, ai = 0, bi = 0, focused = false, confirming = '', form = null;
  function $(id) { return document.getElementById(id); }
  function el(parent, tag, cls, text) {
    var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text;
    parent.appendChild(e); return e;
  }
  function server(url) { return String(url).replace(/^https?:\/\//i, '').replace(/:(80|443)$/, ''); }
  function expiry(a) {
    var d = new Date(a.exp * 1000);
    return a.exp > 0 ? 'Vence ' + d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear() : '';
  }
  function buttons(a) {
    var active = a.id === Store.activeAccount(), list = [active ? { id: 'reload', name: '↻ Actualizar datos' } : { id: 'use', name: 'Cambiar a esta lista' }, { id: 'edit', name: 'Editar' }];
    if (!a.debug) list.push({ id: 'del', name: confirming === 'a' + a.id ? '¿Seguro? Eliminar' : 'Eliminar' });
    return list;
  }

  /* El perfil principal no se puede eliminar. */
  function deletable(x) { return !!x && x.id !== 'p1'; }
  /* La segunda pulsación confirma. Si era el perfil activo, se vuelve al principal. */
  function askDelete(x) {
    if (confirming !== 'p' + x.id) { confirming = 'p' + x.id; return draw(); }
    confirming = '';
    guard(function () {
      if (x.id === Store.profiles().active) host.useProfile(Store.profiles().list[0]);
      Store.removeProfile(x.id); pi = 0; row = 'profiles'; host.toast('Perfil eliminado'); draw();
    });
  }
  function drawProfiles() {
    var p = Store.profiles(), box = $('a-profiles'), total = p.list.length + 1, from = Math.max(0, Math.min(pi - 3, total - 4));
    box.textContent = '';
    for (var i = from; i < Math.min(total, from + 4); i++) (function (i) {
      var x = p.list[i], focus = focused && row === 'profiles' && pi === i;
      var card = el(box, 'div', 'pcard' + (focus ? ' focus' : '') + (!x ? ' add' : x.id === p.active ? ' active' : ''));
      el(card, 'div', 'avatar', x ? x.name.charAt(0).toUpperCase() : '+');
      el(card, 'div', 'name', x ? x.name : 'Añadir perfil');
      if (!x) el(card, 'div', 'meta', 'Nuevo miembro');
      else if (x.id === p.active) el(card, 'span', 'badge', 'Perfil activo');
      else el(card, 'div', 'meta', TYPES[x.type]);
      card.onclick = function () { row = 'profiles'; pi = i; ok(); };
      if (deletable(x)) {
        var del = el(card, 'span', 'pdel' + (focused && row === 'pdel' && pi === i ? ' focus' : ''), confirming === 'p' + x.id ? '¿Seguro? Eliminar' : 'Eliminar');
        del.onclick = function (e) { e.stopPropagation(); row = 'pdel'; pi = i; ok(); };
      }
    })(i);
  }
  function drawAccounts() {
    var list = host.accounts(), box = $('a-lists'), from = Math.max(0, Math.min(ai - 1, list.length - 2));
    box.textContent = '';
    list.slice(from, from + 2).forEach(function (a, n) {
      var i = from + n, active = a.id === Store.activeAccount();
      var card = el(box, 'div', 'acard' + (focused && row === 'lists' && ai === i ? ' focus' : ''));
      var head = el(card, 'div', 'head');
      el(head, 'span', 'name', server(a.url));
      el(head, 'span', 'state' + (active ? ' on' : ''), active ? 'Conectado' : 'Inactiva');
      el(card, 'div', 'meta', ['Xtream Codes', 'Usuario ' + a.user, expiry(a), a.max ? a.max + (a.max === '1' ? ' conexión' : ' conexiones') : ''].filter(Boolean).join(' · '));
      var bar = el(card, 'div', 'bar');
      buttons(a).forEach(function (b, j) {
        el(bar, 'span', (b.id === 'use' ? 'main' : '') + (focused && row === 'lists' && ai === i && bi === j ? ' focus' : ''), b.name)
          .onclick = function () { row = 'lists'; ai = i; bi = j; ok(); };
      });
    });
    $('a-add').className = focused && row === 'add' ? 'focus' : '';
  }
  function canChangePin() { return !!Store.pin() && !restricted(); }
  function draw() {
    drawPin();
    if (form) return drawForm();
    $('a-form').hidden = true; drawProfiles(); drawAccounts();
    $('a-chpin').hidden = !canChangePin();
    $('a-chpin').className = focused && row === 'chpin' ? 'focus' : '';
  }

  /* ---- PIN ---- */
  /* mode: check (pedir el actual), new y repeat (crear uno). next: lo que se hace al acertar. */
  function askPin(mode, next) { pin = { mode: mode, value: '', first: '', at: 0, msg: '', next: next }; draw(); }
  /* Con un perfil restringido se pide el PIN antes de seguir. */
  function guard(next) { if (restricted() && Store.pin()) askPin('check', next); else next(); }
  /* Antes de crear o usar un perfil restringido tiene que existir un PIN. */
  function ensurePin(next) { if (Store.pin()) next(); else askPin('new', next); }
  function drawPin() {
    $('a-pin').hidden = !pin;
    if (!pin) return;
    $('p-title').textContent = pin.mode === 'check' ? 'Escribe el PIN' : pin.mode === 'new' ? 'Crea un PIN de 4 dígitos' : 'Repite el PIN';
    $('p-dots').textContent = '●●●●'.slice(0, pin.value.length) + '○○○○'.slice(pin.value.length);
    $('p-msg').textContent = pin.msg;
    var box = $('p-keys'); box.textContent = '';
    KEYS.forEach(function (name, i) {
      el(box, 'span', pin.at === i ? 'focus' : '', name).onclick = function () { pin.at = i; press(name); };
    });
  }
  function closePin() { pin = null; draw(); }
  function press(name) {
    if (name === 'Cancelar') return closePin();
    if (name === 'Borrar') { pin.value = pin.value.slice(0, -1); return draw(); }
    var wait = Math.ceil((lockedUntil - Date.now()) / 1000);
    if (pin.mode === 'check' && wait > 0) { pin.msg = 'Demasiados intentos. Espera ' + wait + ' s.'; return draw(); }
    pin.value += name; pin.msg = '';
    if (pin.value.length < 4) return draw();
    var v = pin.value, next = pin.next;
    pin.value = '';
    if (pin.mode === 'check') {
      if (v !== Store.pin()) {
        if (++fails >= 5) { fails = 0; lockedUntil = Date.now() + 30000; pin.msg = 'Demasiados intentos. Espera 30 s.'; }
        else pin.msg = 'PIN incorrecto.';
        return draw();
      }
      fails = 0; pin = null; next();
    } else if (pin.mode === 'new') { pin.mode = 'repeat'; pin.first = v; }
    else if (v !== pin.first) { pin.mode = 'new'; pin.msg = 'No coinciden. Empieza otra vez.'; }
    else { Store.setPin(v); pin = null; host.toast('PIN guardado'); next(); }
    draw();
  }
  function pinKey(k, e) {
    e.preventDefault();
    if (k === K.BACK || k === K.ESC) return closePin();
    if (k >= 48 && k <= 57) return press(String(k - 48));
    if (k === 8) return press('Borrar');
    if (k === K.LEFT && pin.at % 3) pin.at--;
    if (k === K.RIGHT && pin.at % 3 < 2) pin.at++;
    if (k === K.UP && pin.at > 2) pin.at -= 3;
    if (k === K.DOWN && pin.at < 9) pin.at += 3;
    if (k === K.OK) return press(KEYS[pin.at]);
    draw();
  }

  /* ---- Nuevo perfil ---- */
  function drawForm() {
    $('a-form').hidden = false;
    $('a-type').textContent = 'Contenido: ' + TYPES[ORDER[form.type]];
    ['a-name', 'a-type', 'a-create', 'a-cancel'].forEach(function (id, i) { $(id).className = form.at === i ? 'focus' : ''; });
  }
  function closeForm() { form = null; $('a-name').blur(); draw(); }
  function create() {
    var name = $('a-name').value.trim();
    if (!name) { host.toast('Escribe un nombre para el perfil.'); return; }
    var type = ORDER[form.type];
    var add = function () { Store.addProfile(name.slice(0, 18), type); pi = Store.profiles().list.length - 1; closeForm(); };
    if (type === 'adult') add(); else ensurePin(add);
  }
  function formKey(k, e) {
    var typing = document.activeElement === $('a-name');
    if (typing) {
      if (k !== K.OK && k !== K.DONE && k !== K.CANCEL && k !== K.BACK && k !== K.ESC && k !== K.UP && k !== K.DOWN) return;
      e.preventDefault(); $('a-name').blur();
      if (k === K.OK || k === K.DONE || k === K.DOWN) form.at = 1;
      return draw();
    }
    e.preventDefault();
    if (k === K.BACK || k === K.ESC) return closeForm();
    if (k === K.UP) form.at = Math.max(0, form.at - 1);
    if (k === K.DOWN) form.at = Math.min(3, form.at + 1);
    if (form.at === 1 && (k === K.LEFT || k === K.RIGHT)) form.type = (form.type + (k === K.LEFT ? 2 : 1)) % 3;
    if (form.at > 1 && (k === K.LEFT || k === K.RIGHT)) form.at = k === K.LEFT ? 2 : 3;
    if (k === K.OK) {
      if (form.at === 0) return $('a-name').focus();
      if (form.at === 1) form.type = (form.type + 1) % 3;
      if (form.at === 2) return create();
      if (form.at === 3) return closeForm();
    }
    draw();
  }

  function openForm() { form = { at: 0, type: 0 }; $('a-name').value = ''; draw(); $('a-name').focus(); }
  function useProfile(x) {
    var go = function () { host.useProfile(x); };
    /* Menos restricciones: pide el PIN. Perfil restringido: asegura que haya uno. */
    if (rank(x.type) < rank(Store.profile().type)) guard(go);
    else if (rank(x.type) > 0) ensurePin(go);
    else go();
  }
  function ok() {
    var p = Store.profiles(), a, b;
    if (row === 'profiles') {
      confirming = '';
      if (pi >= p.list.length) return guard(openForm);
      return useProfile(p.list[pi]);
    }
    if (row === 'pdel') return askDelete(p.list[pi]);
    if (row === 'add') return guard(host.addAccount);
    if (row === 'chpin') return askPin('check', function () { askPin('new', function () {}); });
    a = host.accounts()[ai]; if (!a) return;
    b = buttons(a)[bi]; if (!b) return;
    if (b.id === 'del') {
      if (confirming !== 'a' + a.id) { confirming = 'a' + a.id; return draw(); }
      confirming = ''; return guard(function () { host.removeAccount(a); });
    }
    confirming = '';
    if (b.id === 'edit') return guard(function () { host.editAccount(a); });
    host.useAccount(a);
    draw();
  }
  function key(k, e) {
    if (pin) return pinKey(k, e);
    if (form) return formKey(k, e);
    e.preventDefault();
    if (k === K.BACK || k === K.ESC) return host.menu();
    var p = Store.profiles(), list = host.accounts(), x = p.list[pi];
    if (k === K.OK) return ok();
    if ((k === K.YELLOW || k === K.F) && (row === 'profiles' || row === 'pdel') && x) {
      if (!deletable(x)) return host.toast('El perfil principal no se puede eliminar.');
      row = 'pdel';
      return askDelete(x);
    }
    confirming = '';
    if (row === 'profiles') {
      if (k === K.UP) return host.menu();
      if (k === K.DOWN) row = deletable(x) ? 'pdel' : 'add';
      if (k === K.LEFT) pi = Math.max(0, pi - 1);
      if (k === K.RIGHT) pi = Math.min(p.list.length, pi + 1);
    } else if (row === 'pdel') {
      if (k === K.UP) row = 'profiles';
      if (k === K.DOWN) row = 'add';
      if (k === K.LEFT || k === K.RIGHT) {
        pi = Math.max(0, Math.min(p.list.length, pi + (k === K.LEFT ? -1 : 1)));
        if (!deletable(p.list[pi])) row = 'profiles';
      }
    } else if (row === 'chpin') {
      if (k === K.UP) row = 'profiles';
      if (k === K.RIGHT) row = 'add';
      if (k === K.DOWN && list.length) { row = 'lists'; bi = 0; }
    } else if (row === 'add') {
      if (k === K.LEFT && canChangePin()) row = 'chpin';
      if (k === K.UP) row = 'profiles';
      if (k === K.DOWN && list.length) { row = 'lists'; bi = 0; }
    } else {
      var n = buttons(list[ai]).length;
      if (k === K.UP) row = 'add';
      if (k === K.RIGHT) { if (bi < n - 1) bi++; else if (ai < list.length - 1) { ai++; bi = 0; } }
      if (k === K.LEFT) { if (bi > 0) bi--; else if (ai > 0) { ai--; bi = buttons(list[ai]).length - 1; } }
    }
    draw();
  }

  w.AccountsView = {
    init: function (h) {
      host = h;
      $('a-add').onclick = function () { guard(host.addAccount); };
      $('a-chpin').onclick = function () { row = 'chpin'; ok(); };
      $('a-create').onclick = create; $('a-cancel').onclick = closeForm;
      $('a-type').onclick = function () { form.type = (form.type + 1) % 3; draw(); };
    },
    show: function () {
      var p = Store.profiles();
      row = 'profiles'; bi = 0; confirming = ''; form = null; pin = null; focused = false;
      pi = Math.max(0, p.list.map(function (x) { return x.id; }).indexOf(p.active));
      ai = Math.max(0, host.accounts().map(function (a) { return a.id; }).indexOf(Store.activeAccount()));
      draw();
    },
    refresh: function () { ai = Math.min(ai, Math.max(0, host.accounts().length - 1)); draw(); },
    focus: function (on) { focused = on; draw(); },
    hint: function () {
      if (pin) return [['Flechas', 'Moverse'], ['OK', 'Elegir'], ['0 – 9', 'Escribir'], ['Volver', 'Cancelar']];
      return [['Flechas', 'Moverse'], ['OK', row === 'profiles' ? 'Seleccionar perfil' : 'Elegir']].concat(row === 'profiles' ? [['Amarillo', 'Eliminar perfil']] : [], [['Volver', 'Menú']]);
    },
    key: key
  };
})(window);
