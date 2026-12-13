(function () {
  "use strict";
  var config = window.SITE_CONFIG || {};
  var links = config.links || {};

  // Посилання з config.js
  document.querySelectorAll("[data-link]").forEach(function (el) {
    var url = links[el.getAttribute("data-link")];
    if (url) {
      el.setAttribute("href", url);
    } else {
      el.setAttribute("aria-disabled", "true");
      el.addEventListener("click", function (e) { e.preventDefault(); });
    }
  });

  // Поява блоків під час прокрутки
  var reveal = document.querySelectorAll(".stat, .hero__text, .timer, .day-buttons, .day-card, .bonus, .footer__inner");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("is-visible"); io.unobserve(e.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    reveal.forEach(function (el) { el.classList.add("reveal"); io.observe(el); });
  }

  // Таймер
  var deadline = Date.parse(config.deadline);
  var timer = document.querySelector(".timer");
  if (!timer || isNaN(deadline)) return;

  var out = {};
  ["days", "hours", "minutes", "seconds"].forEach(function (u) {
    out[u] = timer.querySelector('[data-unit="' + u + '"]');
  });
  var labels = {
    days: ["день", "дні", "днів"],
    hours: ["година", "години", "годин"],
    minutes: ["хвилина", "хвилини", "хвилин"],
    seconds: ["секунда", "секунди", "секунд"],
  };
  function plural(n, forms) {
    var m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return forms[0];
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return forms[1];
    return forms[2];
  }
  function pad(n) { return n < 10 ? "0" + n : String(n); }

  var id;
  function tick() {
    var diff = Math.max(0, deadline - Date.now());
    var s = Math.floor(diff / 1000);
    var values = {
      days: Math.floor(s / 86400),
      hours: Math.floor((s % 86400) / 3600),
      minutes: Math.floor((s % 3600) / 60),
      seconds: s % 60,
    };
    Object.keys(values).forEach(function (u) {
      var text = pad(values[u]);
      if (out[u].textContent !== text) {
        out[u].textContent = text;
        out[u].classList.remove("is-tick");
        void out[u].offsetWidth;
        out[u].classList.add("is-tick");
      }
      var label = timer.querySelector('[data-label="' + u + '"]');
      if (label) label.textContent = plural(values[u], labels[u]);
    });
    if (diff === 0) {
      timer.classList.add("is-over");
      timer.querySelector(".timer__title").textContent = "Доступ до запису завершено";
      clearInterval(id);
    }
  }
  tick();
  id = setInterval(tick, 1000);
})();
