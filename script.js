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
  var ICONS = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>',
    vol: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="m16 9.5 5 5m0-5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    fs: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    fsExit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  function fmtTime(t) {
    if (!isFinite(t) || t < 0) t = 0;
    t = Math.floor(t);
    var h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }
  function speedLabel(s) { return String(s).replace(".", ",") + "×"; }

  // opts: { video, poster, label, dark }. Повертає { video } або { iframe }, або {} без відео.
  function buildPlayer(root, opts) {
    var frame = $(".player__frame", root);
    var url = (opts.video || "").trim();
    var poster = opts.poster || (opts.dark ? "" : "assets/video-thumb.webp");
    var label = opts.label || "Відео";
    var playCls = opts.dark ? "video__play video__play--line" : "video__play";

    if (url && !isFile(url) && embedUrl(url)) {
      var iframe = document.createElement("iframe");
      iframe.src = embedUrl(url);
      iframe.title = label;
      iframe.loading = "lazy";
      iframe.allow = "autoplay; fullscreen; picture-in-picture; encrypted-media";
      iframe.allowFullscreen = true;
      frame.appendChild(iframe);
      return { iframe: iframe };
    }

    if (!url) {
      frame.classList.add("player__frame--empty");
      if (poster) {
        var img = document.createElement("img");
        img.src = poster; img.alt = ""; img.loading = "lazy";
        frame.appendChild(img);
      }
      frame.insertAdjacentHTML("beforeend",
        '<span class="' + playCls + '" aria-hidden="true"></span>' +
        '<span class="video__label">Відео скоро з’явиться</span>');
      return {};
    }

    frame.classList.add("player__frame--video");
    if (opts.ratio) frame.style.aspectRatio = opts.ratio;
    var video = document.createElement("video");
    video.preload = "metadata";
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    video.setAttribute("controlslist", "nodownload");
    if (poster) video.poster = poster;
    video.src = url;
    video.setAttribute("aria-label", label);
    frame.appendChild(video);

    // Велика кнопка відтворення поверх постера (до першого запуску)
    var cover = document.createElement("button");
    cover.type = "button";
    cover.className = "player__cover";
    cover.setAttribute("aria-label", "Відтворити: " + label);
    cover.innerHTML = '<span class="' + playCls + '" aria-hidden="true"></span><span class="video__label">' + label + "</span>";
    if (poster) cover.style.backgroundImage = "linear-gradient(rgba(38,38,36,.05), rgba(38,38,36,.55)), url(\"" + poster.replace(/"/g, "%22") + "\")";
    frame.appendChild(cover);

    // Панель керування
    var bar = document.createElement("div");
    bar.className = "pc";
    bar.innerHTML =
      '<div class="pc__progress"><input type="range" class="pc__seek" min="0" max="1000" step="1" value="0" aria-label="Перемотування"></div>' +
      '<div class="pc__row">' +
        '<button type="button" class="pc__btn pc__play" aria-label="Відтворити">' + ICONS.play + '</button>' +
        '<button type="button" class="pc__btn pc__mute" aria-label="Вимкнути звук">' + ICONS.vol + '</button>' +
        '<span class="pc__time"><span class="pc__cur">0:00</span> / <span class="pc__dur">0:00</span></span>' +
        '<span class="pc__spacer"></span>' +
        '<div class="pc__speed">' +
          '<button type="button" class="pc__btn pc__speed-btn" aria-haspopup="true" aria-expanded="false" aria-label="Швидкість відтворення">1×</button>' +
          '<div class="pc__menu" role="menu" hidden></div>' +
        '</div>' +
        '<button type="button" class="pc__btn pc__fs" aria-label="На весь екран">' + ICONS.fs + '</button>' +
      '</div>';
    frame.appendChild(bar);

    var playBtn = $(".pc__play", bar), muteBtn = $(".pc__mute", bar), fsBtn = $(".pc__fs", bar);
    var seek = $(".pc__seek", bar), cur = $(".pc__cur", bar), dur = $(".pc__dur", bar);
    var speedBtn = $(".pc__speed-btn", bar), menu = $(".pc__menu", bar);

    SPEEDS.forEach(function (sp) {
      var item = document.createElement("button");
      item.type = "button";
      item.className = "pc__menu-item" + (sp === 1 ? " is-active" : "");
      item.setAttribute("role", "menuitemradio");
      item.setAttribute("aria-checked", sp === 1 ? "true" : "false");
      item.textContent = speedLabel(sp);
      item.addEventListener("click", function (e) {
        e.stopPropagation();
        video.playbackRate = sp;
        closeMenu();
      });
      menu.appendChild(item);
    });
    function closeMenu() { menu.hidden = true; speedBtn.setAttribute("aria-expanded", "false"); }
    speedBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      menu.hidden = !menu.hidden;
      speedBtn.setAttribute("aria-expanded", menu.hidden ? "false" : "true");
      showControls();
    });
    document.addEventListener("click", function (e) { if (!bar.contains(e.target)) closeMenu(); });
    video.addEventListener("ratechange", function () {
      speedBtn.textContent = speedLabel(video.playbackRate);
      $all(".pc__menu-item", menu).forEach(function (x, i) {
        var on = SPEEDS[i] === video.playbackRate;
        x.classList.toggle("is-active", on);
        x.setAttribute("aria-checked", on ? "true" : "false");
      });
    });

    function toggle() { if (video.paused || video.ended) video.play(); else video.pause(); }
    cover.addEventListener("click", function () { video.play(); });
    playBtn.addEventListener("click", toggle);
    video.addEventListener("click", function () { if (!menu.hidden) closeMenu(); else toggle(); });

    video.addEventListener("play", function () {
      cover.hidden = true;
      frame.classList.add("is-started");
      playBtn.innerHTML = ICONS.pause; playBtn.setAttribute("aria-label", "Пауза");
      $all("video").forEach(function (v) { if (v !== video) v.pause(); });
      scheduleHide();
    });
    video.addEventListener("pause", function () {
      playBtn.innerHTML = ICONS.play; playBtn.setAttribute("aria-label", "Відтворити");
      showControls();
    });

    muteBtn.addEventListener("click", function () { video.muted = !video.muted; });
    video.addEventListener("volumechange", function () {
      muteBtn.innerHTML = video.muted ? ICONS.mute : ICONS.vol;
      muteBtn.setAttribute("aria-label", video.muted ? "Увімкнути звук" : "Вимкнути звук");
    });

    var seeking = false;
    function paintSeek() {
      var p = video.duration ? video.currentTime / video.duration : 0;
      if (!seeking) seek.value = Math.round(p * 1000);
      seek.style.setProperty("--p", (seek.value / 10) + "%");
      cur.textContent = fmtTime(video.currentTime);
    }
    video.addEventListener("loadedmetadata", function () {
      dur.textContent = fmtTime(video.duration);
      paintSeek();
      if (opts.ratio && video.videoWidth && video.videoHeight) frame.style.aspectRatio = video.videoWidth + " / " + video.videoHeight;
    });
    video.addEventListener("timeupdate", paintSeek);
    seek.addEventListener("input", function () {
      seeking = true;
      if (video.duration) video.currentTime = seek.value / 1000 * video.duration;
      seek.style.setProperty("--p", (seek.value / 10) + "%");
      cur.textContent = fmtTime(seek.value / 1000 * (video.duration || 0));
    });
    seek.addEventListener("change", function () { seeking = false; });

    // На весь екран: уся рамка з панеллю (швидкість лишається доступною)
    function isFs() { return (document.fullscreenElement || document.webkitFullscreenElement) === frame; }
    fsBtn.addEventListener("click", function () {
      if (isFs()) {
        (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else if (frame.requestFullscreen) {
        frame.requestFullscreen();
      } else if (frame.webkitRequestFullscreen) {
        frame.webkitRequestFullscreen();
      } else if (video.webkitEnterFullscreen) {
        // iPhone: системний плеєр, у ньому теж є вибір швидкості
        video.webkitEnterFullscreen();
      }
    });
    function onFs() {
      var on = isFs();
      frame.classList.toggle("is-fullscreen", on);
      fsBtn.innerHTML = on ? ICONS.fsExit : ICONS.fs;
      fsBtn.setAttribute("aria-label", on ? "Вийти з повноекранного режиму" : "На весь екран");
    }
    document.addEventListener("fullscreenchange", onFs);
    document.addEventListener("webkitfullscreenchange", onFs);

    // Панель ховається під час перегляду, з'являється від руху чи дотику
    var hideId;
    function showControls() {
      frame.classList.remove("is-idle");
      scheduleHide();
    }
    function scheduleHide() {
      clearTimeout(hideId);
      hideId = setTimeout(function () {
        if (!video.paused && menu.hidden) frame.classList.add("is-idle");
      }, 2600);
    }
    ["mousemove", "touchstart", "focusin"].forEach(function (ev) {
      frame.addEventListener(ev, showControls, { passive: true });
    });

    // Клавіатура
    frame.tabIndex = -1;
    frame.addEventListener("keydown", function (e) {
      if (e.target.tagName === "INPUT") return;
      if (e.key === " " || e.key === "k") { e.preventDefault(); toggle(); }
      else if (e.key === "ArrowRight") { video.currentTime = Math.min(video.duration || 0, video.currentTime + 10); }
      else if (e.key === "ArrowLeft") { video.currentTime = Math.max(0, video.currentTime - 10); }
      else if (e.key === "f") { fsBtn.click(); }
      else if (e.key === "Escape") { closeMenu(); }
    });
    return { video: video };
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
      buildPlayer($(".player", node), { video: day.video, poster: day.poster, label: "День " + (i + 1) + " · запис" });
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

    // Бонус-практика
    if (blocks.practice !== false) setupPractice(c.practice || {});

    startTimer(c);
    startReveal();
  }

  // ---------- Бонус-практика ----------
  var UNLOCK_KEY = "lagodymo-practice-unlocked";

  function toast(text) {
    var t = $(".copied-toast");
    if (!t) {
      t = document.createElement("div");
      t.className = "copied-toast";
      t.setAttribute("role", "status");
      document.body.appendChild(t);
    }
    t.textContent = text;
    t.classList.add("is-on");
    clearTimeout(t._id);
    t._id = setTimeout(function () { t.classList.remove("is-on"); }, 1800);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) {}
      ta.remove();
      if (ok) resolve(); else reject();
    });
  }

  function setupPrompts(texts) {
    $all(".prompt").forEach(function (card) {
      var key = card.getAttribute("data-prompt");
      var textEl = $(".prompt__text", card);
      var custom = texts && typeof texts[key] === "string" ? texts[key].trim() : "";
      if (custom) textEl.textContent = custom;
      var text = textEl.textContent.trim();
      if (!text) {
        card.classList.add("is-empty");
        textEl.textContent = "Текст промпту скоро зʼявиться тут.";
      }
      var head = $(".prompt__head", card), tog = $(".prompt__toggle", card);
      function setOpen(on) {
        card.classList.toggle("is-open", on);
        head.setAttribute("aria-expanded", on ? "true" : "false");
        tog.setAttribute("aria-label", on ? "Згорнути промпт" : "Розгорнути промпт");
      }
      head.addEventListener("click", function () { setOpen(!card.classList.contains("is-open")); });
      tog.addEventListener("click", function () { setOpen(!card.classList.contains("is-open")); });
      $all(".prompt__copy, .prompt__copy-big", card).forEach(function (btn) {
        btn.addEventListener("click", function () {
          if (!text) return;
          copyText(text).then(function () {
            toast("Промпт скопійовано");
            var small = $(".prompt__copy", card);
            small.classList.add("is-copied");
            setTimeout(function () { small.classList.remove("is-copied"); }, 2000);
          }, function () {
            setOpen(true);
            toast("Виділи текст промпту й скопіюй вручну");
          });
        });
      });
    });
  }

  function setupPractice(p) {
    var section = $(".practice");
    if (!section) return;
    if (p.visible === false) { section.hidden = true; return; }

    var pdf = $('[data-practice="pdf"]');
    if (pdf) setLink(pdf, (p.pdf || "").trim() || pdf.getAttribute("data-default") || "");
    setupPrompts(p.prompts || {});

    var need = Math.max(0, parseInt(p.unlockSeconds, 10));
    if (isNaN(need)) need = 60;
    var player = buildPlayer($(".p-video .player"), { video: p.video, poster: p.poster, label: "Як пройти практику", dark: true, ratio: p.ratio || "" });
    var lock = $(".p-lock"), lockText = $(".p-lock__text"), fill = $(".p-lock__fill");
    var hasVideo = !!(player.video || player.iframe);
    var unlocked = false;
    try { unlocked = localStorage.getItem(UNLOCK_KEY) === "1"; } catch (e) {}

    // Без відео (або коли відкриття вимкнено) — усе відкрито одразу
    if (!hasVideo || need === 0 || unlocked) {
      if (!hasVideo || need === 0) lock.hidden = true;
      else done(false);
      return;
    }

    section.classList.add("is-locked");
    var watched = 0;
    function progress() { fill.style.setProperty("--progress", Math.min(1, watched / need)); }
    progress();

    function done(animate) {
      section.classList.remove("is-locked");
      lock.classList.add("is-done");
      lockText.innerHTML = 'Готово! Файл практики та промпти вже нижче. <a href="#step-1">Перейти до кроку&nbsp;1&nbsp;↓</a>';
      try { localStorage.setItem(UNLOCK_KEY, "1"); } catch (e) {}
      if (animate) {
        section.classList.add("is-unlocking");
        setTimeout(function () { section.classList.remove("is-unlocking"); }, 1600);
      }
    }
    function addWatched(sec) {
      if (!section.classList.contains("is-locked")) return;
      watched += sec;
      progress();
      if (watched >= need) done(true);
    }

    if (player.video) {
      // Рахуємо лише реально переглянутий час (перемотування не зараховується)
      var v = player.video, last = null;
      v.addEventListener("timeupdate", function () {
        var t = v.currentTime;
        if (last !== null && !v.paused && !v.seeking) {
          var d = t - last;
          if (d > 0 && d < 1.5 * Math.max(1, v.playbackRate || 1)) addWatched(d);
        }
        last = t;
      });
      v.addEventListener("seeking", function () { last = null; });
    } else {
      // YouTube / Vimeo: таймер стартує, коли користувач натиснув на відео
      var started = false;
      window.addEventListener("blur", function () {
        setTimeout(function () {
          if (started || document.activeElement !== player.iframe) return;
          started = true;
          var id = setInterval(function () {
            addWatched(1);
            if (!section.classList.contains("is-locked")) clearInterval(id);
          }, 1000);
        }, 0);
      });
    }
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
    var els = $all(".stat, .hero__text, .timer, .day-buttons, .day-card, .p-hero > *, .p-video > *, .p-final, .footer__inner");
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
