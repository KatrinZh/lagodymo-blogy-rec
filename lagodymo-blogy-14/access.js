/* Особистий доступ: коли в людини почалися її 14 днів.
   Дата покупки приходить у посиланні:
     https://сайт/?d=25.12.2026  дату підставляє сервіс, наприклад SmartSender
     https://сайт/?k=код         та сама дата, зашита в код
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

  // Різниця київського часу з UTC у цей момент (мс)
  function kyivShift(ms) {
    var p = {};
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Kiev", hourCycle: "h23", year: "numeric", month: "numeric",
      day: "numeric", hour: "numeric", minute: "numeric", second: "numeric"
    }).formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = +x.value; });
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
  }
  // Дата з посилання -> { from, to }: момент покупки або весь день, якщо часу немає.
  // Розуміє 25.12.2026, 25.12.2026 18:30, 2026-12-25, 2026-12-25T18:30:00Z, 1798223400
  function parseDate(text) {
    text = String(text || "").trim();
    var ms, m, y, mo, d;
    if (/^\d{10}$|^\d{13}$/.test(text)) {
      ms = +text * (text.length === 10 ? 1000 : 1);
      return { from: ms, to: ms };
    }
    if ((m = text.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(.*)$/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = text.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{4})(.*)$/))) { y = +m[3]; mo = +m[2]; d = +m[1]; }
    else return null;
    var t = m[4].match(/^[T\s,]*(?:(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|[+\s-]\d{2}:?\d{2})?)?$/i);
    var day = new Date(Date.UTC(y, mo - 1, d));
    if (!t || day.getUTCMonth() !== mo - 1 || day.getUTCDate() !== d) return null;
    ms = Date.UTC(y, mo - 1, d, +(t[1] || 0), +(t[2] || 0), +(t[3] || 0));
    if (!t[4]) ms -= kyivShift(ms - 2 * 3600000);
    else if (!/z/i.test(t[4])) {
      // «+» в адресі браузер читає як пробіл
      var z = t[4].replace(":", "");
      ms -= (z[0] === "-" ? -1 : 1) * (+z.slice(1, 3) * 60 + +z.slice(3)) * MINUTE;
    }
    return { from: ms, to: t[1] === undefined ? ms + DAY - MINUTE : ms };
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

    // Дата від сервісу. Якщо прийшов лише день, у день покупки рахуємо від першого відкриття,
    // а пізніше від кінця того дня, щоб людина не втратила години
    var bought = start === null ? parseDate(params.get("d")) : null;
    if (bought) {
      var saved = decode(load());
      var at = saved !== null && saved >= bought.from && saved <= bought.to
        ? saved
        : Math.max(bought.from, Math.min(now(), bought.to));
      code = encode(at);
      start = decode(code);
    }
    // Без дати в адресі: беремо ту, з якою людина вже заходила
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
      params.delete("d");
      params.set("k", code);
      history.replaceState(null, "", location.pathname + "?" + params + location.hash);
    }
    var deadline = start + (Number(c.accessDays) || 14) * DAY;
    return { state: now() < deadline ? "open" : "ended", deadline: deadline };
  }

  window.Access = { encode: encode, decode: decode, parseDate: parseDate, resolve: resolve, DAY: DAY };
})();
