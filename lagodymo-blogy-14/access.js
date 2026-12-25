/* Особистий доступ: коли в людини почалися її 14 днів.
   Дата покупки зашита в код посилання: https://сайт/?k=код
   Коди створює сторінка posylannia/index.html, вона використовує цей самий файл. */
(function () {
  "use strict";

  var EPOCH = Date.UTC(2026, 0, 1);
  var MINUTE = 60000, DAY = 86400000;
  var MASK = 0xffffff, MUL = 0x5bd1e9, SALT = 0x2f6e2b;
  var STORE = "lagodymo-14-access";

  // Обернене до MUL за модулем 2^24
  var INV = MUL;
  for (var i = 0; i < 5; i++) INV = Math.imul(INV, 2 - Math.imul(MUL, INV));

  function pad(n, len) {
    var s = n.toString(36);
    while (s.length < len) s = "0" + s;
    return s;
  }
  function check(m) {
    var h = m ^ 0x3c6ef35f;
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
    h = Math.imul(h ^ (h >>> 15), 0x27d4eb2d);
    return ((h ^ (h >>> 16)) >>> 0) % 46656;
  }

  // Дата покупки (мс) -> код із 8 символів
  function encode(ms) {
    var m = Math.floor((ms - EPOCH) / MINUTE);
    if (!(m >= 0 && m <= MASK)) return "";
    return pad((Math.imul(m, MUL) & MASK) ^ SALT, 5) + pad(check(m), 3);
  }
  // Код -> дата покупки (мс), або null, якщо код змінили чи обрізали
  function decode(code) {
    code = String(code || "").trim().toLowerCase();
    if (!/^[0-9a-z]{8}$/.test(code)) return null;
    var x = parseInt(code.slice(0, 5), 36);
    if (x > MASK) return null;
    var m = Math.imul(x ^ SALT, INV) & MASK;
    return pad(check(m), 3) === code.slice(5) ? EPOCH + m * MINUTE : null;
  }

  function load() {
    try { var v = localStorage.getItem(STORE); if (v) return v; } catch (e) {}
    var m = document.cookie.match(new RegExp("(?:^|; )" + STORE + "=([0-9a-z]+)"));
    return m ? m[1] : "";
  }
  function save(code) {
    try { localStorage.setItem(STORE, code); } catch (e) {}
    document.cookie = STORE + "=" + code + ";max-age=31536000;path=/;SameSite=Lax";
  }

  // -> { state: "open" | "ended" | "noCode", deadline }
  function resolve(c, now) {
    var params = new URLSearchParams(location.search);
    var code = params.get("k") || "";
    var start = decode(code);

    // Без коду в адресі: беремо той, з яким людина вже заходила
    if (start === null) {
      code = load();
      start = decode(code);
    }
    if (start === null) {
      if (c.withoutCode !== "firstOpen") return { state: "noCode" };
      // Одне посилання для всіх: відлік іде від першого відкриття
      code = encode(now());
      start = decode(code);
    }
    save(code);
    if (params.get("k") !== code) {
      params.set("k", code);
      history.replaceState(null, "", location.pathname + "?" + params + location.hash);
    }
    var deadline = start + (Number(c.accessDays) || 14) * DAY;
    return { state: now() < deadline ? "open" : "ended", deadline: deadline };
  }

  window.Access = { encode: encode, decode: decode, resolve: resolve, DAY: DAY };
})();
