(function () {
  "use strict";

  var SPEEDS = [0.75, 1, 1.25, 1.5, 2];

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function setLink(el, url) {
    if (url) {
      el.setAttribute("href", url);
      el.removeAttribute("aria-disabled");
    } else {
      el.setAttribute("href", "#");
      el.setAttribute("aria-disabled", "true");
    }
  }
  // Неактивні посилання нікуди не ведуть
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[aria-disabled="true"]');
    if (a) e.preventDefault();
  });

  function isFile(url) { return /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(url); }

  function embedUrl(url) {
    var m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/i);
    if (m) return "https://www.youtube-nocookie.com/embed/" + m[1] + "?rel=0";
    m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
    if (m) return "https://player.vimeo.com/video/" + m[1];
    return "";
  }

  // ---------- Відеоплеєр ----------
  function buildPlayer(root, day, index) {
    var frame = $(".player__frame", root);
    var speed = $(".player__speed", root);
    var url = (day.video || "").trim();
    var poster = day.poster || "assets/video-thumb.jpg";
    var label = "День " + (index + 1) + " · запис";

    if (url && !isFile(url) && embedUrl(url)) {
      var iframe = document.createElement("iframe");
      iframe.src = embedUrl(url);
      iframe.title = label;
      iframe.loading = "lazy";
      iframe.allow = "autoplay; fullscreen; picture-in-picture; encrypted-media";
      iframe.allowFullscreen = true;
      frame.appendChild(iframe);
      speed.remove();
      return;
    }

    if (!url) {
      frame.classList.add("player__frame--empty");
      var img = document.createElement("img");
      img.src = poster; img.alt = ""; img.loading = "lazy";
      frame.appendChild(img);
      frame.insertAdjacentHTML("beforeend",
        '<span class="video__play" aria-hidden="true"></span>' +
        '<span class="video__label">Відео скоро з’явиться</span>');
      speed.remove();
      return;
    }

    var video = document.createElement("video");
    video.controls = true;
    video.preload = "metadata";
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.setAttribute("controlslist", "nodownload");
    video.poster = poster;
    video.src = url;
    video.setAttribute("aria-label", label);
    frame.appendChild(video);

    // Велика кнопка відтворення поверх постера (до першого запуску)
    var cover = document.createElement("button");
    cover.type = "button";
    cover.className = "player__cover";
    cover.setAttribute("aria-label", "Відтворити: " + label);
    cover.innerHTML = '<span class="video__play" aria-hidden="true"></span><span class="video__label">' + label + "</span>";
    cover.style.backgroundImage = "linear-gradient(rgba(38,38,36,.05), rgba(38,38,36,.55)), url(\"" + poster.replace(/"/g, "%22") + "\")";
    frame.appendChild(cover);
    cover.addEventListener("click", function () {
      video.play();
    });
    video.addEventListener("play", function () {
      cover.hidden = true;
      // Лише одне відео грає одночасно
      $all("video").forEach(function (v) { if (v !== video) v.pause(); });
    });

    var title = document.createElement("span");
    title.className = "player__speed-title";
    title.textContent = "Швидкість";
    speed.appendChild(title);
    SPEEDS.forEach(function (s) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "player__speed-btn" + (s === 1 ? " is-active" : "");
      b.textContent = String(s).replace(".", ",") + "×";
      b.setAttribute("aria-pressed", s === 1 ? "true" : "false");
      b.addEventListener("click", function () {
        video.playbackRate = s;
        $all(".player__speed-btn", speed).forEach(function (x) {
          x.classList.toggle("is-active", x === b);
          x.setAttribute("aria-pressed", x === b ? "true" : "false");
        });
      });
      speed.appendChild(b);
    });
    // Якщо швидкість змінили через меню браузера
    video.addEventListener("ratechange", function () {
      $all(".player__speed-btn", speed).forEach(function (x, i) {
        var on = SPEEDS[i] === video.playbackRate;
        x.classList.toggle("is-active", on);
        x.setAttribute("aria-pressed", on ? "true" : "false");
      });
    });
  }

  // ---------- Рендер сторінки з content.json ----------
  function render(c) {
    if (c.onTimerEnd === "redirect" && c.redirectUrl && Date.parse(c.deadline) <= Date.now()) {
      onTimerEnd(c);
      return;
    }
    var blocks = c.blocks || {};
    $all("[data-block]").forEach(function (el) {
      var key = el.getAttribute("data-block");
      if (blocks[key] === false) el.hidden = true;
    });

    if (c.badge) $(".badge").textContent = c.badge;
    if (c.timerTitle) $(".timer__title").textContent = c.timerTitle;

    var socials = c.socials || {};
    $all("[data-social]").forEach(function (el) {
      var key = el.getAttribute("data-social");
      var url = socials[key] || "";
      if (key === "email" && url && url.indexOf("@") > -1 && url.indexOf("mailto:") !== 0) url = "mailto:" + url;
      if (!url) el.hidden = true; else setLink(el, url);
    });
    var footer = c.footer || {};
    $all("[data-footer]").forEach(function (el) {
      var url = footer[el.getAttribute("data-footer")] || "";
      setLink(el, url);
    });

    // Дні
    var days = (c.days || []).filter(function (d) { return d.visible !== false; });
    var records = $(".records");
    var buttons = $(".day-buttons");
    var tplDay = $("#tpl-day");
    records.innerHTML = "";
    buttons.innerHTML = "";
    days.forEach(function (day, i) {
      var node = tplDay.content.firstElementChild.cloneNode(true);
      node.id = "day-" + (i + 1);
      var t = $(".day-card__title", node);
      (day.title || "").split("\n").forEach(function (line, j) {
        if (j) t.appendChild(document.createElement("br"));
        t.appendChild(document.createTextNode(line));
      });
      buildPlayer($(".player", node), day, i);
      var link = $(".pill-link", node);
      if (day.slides || day.slidesLabel) {
        $(".pill-link__label", link).textContent = day.slidesLabel || "Презентація";
        setLink(link, day.slides || "");
      } else {
        link.remove();
      }
      records.appendChild(node);

      var btn = document.createElement("a");
      btn.className = "btn btn--red";
      btn.href = "#day-" + (i + 1);
      btn.textContent = day.button || "ДЕНЬ " + (i + 1);
      buttons.appendChild(btn);
    });
    if (!days.length || blocks.days === false) { records.hidden = true; buttons.hidden = true; }
    buttons.style.gridTemplateColumns = "repeat(" + Math.max(1, Math.min(days.length, 3)) + ", 1fr)";

    // Бонуси
    var bonuses = (c.bonuses || []).filter(function (b) { return b.visible !== false && (b.title || b.url); });
    var wrap = $(".bonuses");
    var tplBonus = $("#tpl-bonus");
    wrap.innerHTML = "";
    bonuses.forEach(function (b) {
      var node = tplBonus.content.firstElementChild.cloneNode(true);
      $(".bonus__text", node).textContent = b.title || "Бонус";
      setLink(node, b.url || "");
      wrap.appendChild(node);
    });
    if (!bonuses.length) wrap.hidden = true;

    startTimer(c);
    startReveal();
  }

  // ---------- Що відбувається, коли час вийшов ----------
  function onTimerEnd(c) {
    var mode = c.onTimerEnd || "nothing";
    var url = (c.redirectUrl || "").trim();
    if (mode === "redirect" && url && !/^\s*(javascript|data|vbscript):/i.test(url)) {
      location.replace(url);
    } else if (mode === "hideVideos") {
      $all("video").forEach(function (v) { v.pause(); });
      $all(".records, .day-buttons").forEach(function (el) { el.hidden = true; });
    }
  }

  // ---------- Таймер ----------
  function startTimer(c) {
    var timer = $(".timer");
    var deadline = Date.parse(c.deadline);
    if (!timer || isNaN(deadline)) return;

    var out = {};
    ["days", "hours", "minutes", "seconds"].forEach(function (u) {
      out[u] = timer.querySelector('[data-unit="' + u + '"]');
    });
    var labels = {
      days: ["день", "дні", "днів"],
      hours: ["година", "години", "годин"],
      minutes: ["хвилина", "хвилини", "хвилин"],
      seconds: ["секунда", "секунди", "секунд"]
    };
    function plural(n, f) {
      var a = n % 10, b = n % 100;
      if (a === 1 && b !== 11) return f[0];
      if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return f[1];
      return f[2];
    }
    function pad(n) { return n < 10 ? "0" + n : String(n); }

    var id;
    function tick() {
      var diff = Math.max(0, deadline - Date.now());
      var s = Math.floor(diff / 1000);
      var v = {
        days: Math.floor(s / 86400),
        hours: Math.floor((s % 86400) / 3600),
        minutes: Math.floor((s % 3600) / 60),
        seconds: s % 60
      };
      Object.keys(v).forEach(function (u) {
        var text = pad(v[u]);
        if (out[u].textContent !== text) {
          out[u].textContent = text;
          out[u].classList.remove("is-tick");
          void out[u].offsetWidth;
          out[u].classList.add("is-tick");
        }
        var label = timer.querySelector('[data-label="' + u + '"]');
        if (label) label.textContent = plural(v[u], labels[u]);
      });
      if (diff === 0) {
        timer.classList.add("is-over");
        $(".timer__title", timer).textContent = c.timerEndedText || "Доступ до запису завершено";
        clearInterval(id);
        onTimerEnd(c);
      }
    }
    tick();
    id = setInterval(tick, 1000);
  }

  // ---------- Поява блоків під час прокрутки ----------
  function startReveal() {
    if (!("IntersectionObserver" in window)) return;
    var els = $all(".stat, .hero__text, .timer, .day-buttons, .day-card, .bonus, .footer__inner");
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("is-visible"); io.unobserve(e.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    els.forEach(function (el) { el.classList.add("reveal"); io.observe(el); });
  }

  // Демо адмінки (admin-demo/): показати збережені в браузері зміни
  if (/[?&]demo\b/.test(location.search)) {
    try {
      var demo = JSON.parse(localStorage.getItem("lagodymo-demo-content") || "null");
      if (demo) { render(demo); return; }
    } catch (e) {}
  }

  fetch("data/content.json?v=" + Date.now(), { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(render)
    .catch(function (err) {
      if (window.console) console.warn("Не вдалося завантажити data/content.json", err);
      render({});
    });
})();
