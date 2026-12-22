/* ДНК блогу — поведінка сторінки */
(function () {
  "use strict";
  var C = window.SITE_CONFIG || {};
  document.documentElement.classList.add("js");
  var mqMobile = window.matchMedia("(max-width: 1023px)");

  /* Штрихкод у бейджах */
  var bars = [14, 8, 4, 4, 4, 2, 2, 2, 1, 1, 1, 1, 1, 1, 2, 2, 2, 4, 8, 14, 49];
  document.querySelectorAll(".barcode").forEach(function (el) {
    el.innerHTML = bars.map(function (w) { return '<i style="width:' + w + 'px"></i>'; }).join("");
  });

  /* Посилання з config.js */
  function setLink(a, url, external) {
    if (!url) { a.setAttribute("href", "#"); a.addEventListener("click", function (e) { e.preventDefault(); }); a.classList.add("no-link"); return; }
    a.setAttribute("href", url);
    if (external && /^https?:/i.test(url)) { a.target = "_blank"; a.rel = "noopener"; }
  }
  document.querySelectorAll("[data-link]").forEach(function (a) {
    var key = a.getAttribute("data-link"), url = C[key] || "";
    if (key === "email" && url && url.indexOf("mailto:") !== 0) url = "mailto:" + url;
    if (key === "telegramAgent" && !url) url = C.telegram || "";
    if (key === "telegramReviews" && !url) url = C.telegram || "";
    setLink(a, url, true);
  });
  document.querySelectorAll("[data-cta]").forEach(function (a) { if (C.mainCta) a.setAttribute("href", C.mainCta); });

  /* Тарифи: ціни й посилання */
  var T = C.tariffs || {};
  var now = new Date();
  var today = now.getFullYear() + "-" + ("0" + (now.getMonth() + 1)).slice(-2) + "-" + ("0" + now.getDate()).slice(-2);
  function priceState(t) {
    var current = t.price || "", upcoming = [];
    (t.next || []).slice().sort(function (a, b) { return a.from < b.from ? -1 : 1; }).forEach(function (n) {
      if (n.from <= today) current = n.price; else upcoming.push(n);
    });
    return { current: current, upcoming: upcoming };
  }
  function cellHtml(label, price, cls) {
    return '<div class="' + cls + '"><span class="t-date">' + label + '</span><b>' + price + '</b></div>';
  }
  document.querySelectorAll("[data-prices]").forEach(function (box) {
    var t = T[box.getAttribute("data-prices")];
    if (!t || !t.price) return;
    var st = priceState(t);
    // Найдорожча ціна першою, «ЗАРАЗ» завжди остання, праворуч
    var cells = st.upcoming.slice().reverse().map(function (n) {
      var d = n.from.split("-");
      return cellHtml("з " + d[2] + "." + d[1], n.price, "tp");
    });
    cells.push(cellHtml("Зараз", st.current, "tp tp-now"));
    var html = "";
    for (var i = 0; i < cells.length; i += 2) {
      var pair = cells.slice(i, i + 2);
      html += '<div class="tp-row">' + pair.join("") + "</div>";
    }
    box.innerHTML = html;
  });
  document.querySelectorAll("[data-price]").forEach(function (el) {
    var t = T[el.getAttribute("data-price")]; if (t && t.price) el.textContent = priceState(t).current;
  });
  document.querySelectorAll("[data-buy]").forEach(function (a) { var t = T[a.getAttribute("data-buy")] || {}; setLink(a, t.buy, true); });
  document.querySelectorAll("[data-book]").forEach(function (a) { var t = T[a.getAttribute("data-book")] || {}; setLink(a, t.book, true); });

  /* Відгуки й кейси з reviews.js */
  var R = window.SITE_REVIEWS || {};
  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function videoUrl(v) {
    if (!v) return "";
    return /^(https?:|\/|assets\/|uploads\/)/i.test(v) ? v : (R.videoBase || "") + v;
  }
  var arrowIc = '<svg class="ic" aria-hidden="true"><use href="#i-arrow-right"/></svg>';
  var vBox = document.querySelector('[data-reviews="videos"]');
  if (vBox) {
    vBox.innerHTML = (R.videos || []).map(function (v, i) {
      return '<button class="vthumb" type="button" data-video="' + esc(videoUrl(v.video)) + '" aria-label="Дивитися відеовідгук ' + (i + 1) + '">' +
        '<img src="' + esc(v.poster) + '" alt="" loading="lazy" width="302" height="432">' +
        '<span class="vplay" aria-hidden="true"><svg viewBox="0 0 48 56"><path d="M0 0v56l48-28z"/></svg></span></button>';
    }).join("");
  }
  var texts = R.texts || [];
  function textImg(t, alt) { return '<img src="' + esc(t[0]) + '" alt="' + alt + '" loading="lazy" width="' + t[1] + '" height="' + t[2] + '">'; }
  var tCols = document.querySelector('[data-reviews="texts"]');
  if (tCols) {
    tCols.innerHTML = texts.map(function (col) {
      return '<div class="tr-col">' + col.map(function (t) { return textImg(t, "Відгук студентки"); }).join("") + "</div>";
    }).join("");
  }
  var trMore = document.querySelector(".tr-more");
  if (trMore && tCols) {
    trMore.addEventListener("click", function () {
      tCols.classList.add("open"); trMore.setAttribute("aria-expanded", "true"); trMore.hidden = true;
    });
  }
  var tMob = document.querySelector('[data-reviews="texts-mobile"]');
  if (tMob) {
    /* На телефоні збираємо скріни в слайди однакової висоти, як на plitkarka.online/reviews:
       у кожен слайд кладемо стільки скрінів, скільки влазить у рамку 350×430 */
    var MAX = 430 / 350, GAP = 12 / 350, AHEAD = 40;
    var pool = [];
    [].concat.apply([], texts).forEach(function (t) { (t[3] || [t]).forEach(function (p) { pool.push(p); }); });
    var ratio = function (t) { return t[2] / t[1]; };
    var slides = [];
    while (pool.length) {
      var cur = [pool.shift()], h = ratio(cur[0]);
      for (;;) {
        var best = -1, bestR = 0;
        for (var k = 0; k < Math.min(AHEAD, pool.length); k++) {
          var r = ratio(pool[k]);
          if (h + GAP + r <= MAX && r > bestR) { best = k; bestR = r; }
        }
        if (best < 0) break;
        cur.push(pool.splice(best, 1)[0]); h += GAP + bestR;
      }
      slides.push(cur);
    }
    tMob.innerHTML = slides.map(function (sl) {
      return '<div class="tr-slide">' + sl.map(function (t) { return textImg(t, "Відгук студентки"); }).join("") + "</div>";
    }).join("");
  }
  var cBox = document.querySelector('[data-reviews="cases"]');
  if (cBox) {
    cBox.innerHTML = (R.cases || []).map(function (c) {
      var ig = (c.instagram || "").replace(/^@/, "");
      var igUrl = /^https?:/i.test(ig) ? ig : "https://www.instagram.com/" + ig + "/";
      var igName = /^https?:/i.test(ig) ? ig.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/\/.*$/, "") : ig;
      return '<article class="case">' +
        '<div class="case-left">' +
          '<h4 class="case-name">' + esc(c.name) + '</h4>' +
          '<div class="case-niche"><span>Ніша</span><p>' + esc(c.niche) + '</p></div>' +
          '<picture class="case-photo">' + (c.photoMobile ? '<source media="(max-width: 1023px)" srcset="' + esc(c.photoMobile) + '">' : "") +
            '<img src="' + esc(c.photo) + '" alt="' + esc(c.name) + '" loading="lazy"></picture>' +
          (ig ? '<a class="case-ig" href="' + esc(igUrl) + '" target="_blank" rel="noopener">@' + esc(igName) + arrowIc + "</a>" : "") +
        "</div>" +
        '<div class="case-right">' + (c.blocks || []).map(function (b) {
          var items = b.items || [];
          return '<div class="case-block' + (items.length ? "" : " case-lead") + '">' + (b.title ? "<h5>" + b.title + "</h5>" : "") +
            (items.length ? '<ul class="alist">' + items.map(function (it) { return "<li>" + arrowIc + "<span>" + it + "</span></li>"; }).join("") + "</ul>" : "") + "</div>";
        }).join("") + "</div>" +
      "</article>";
    }).join("");
  }

  /* Поява блоків під час прокрутки: заголовки, картки, модулі тощо.
     Сусідні елементи з'являються по черзі з невеликою затримкою. */
  var revealSel = ".h2, .sub-h, .ex-item, .who-card, .module, .bonus, .n-card, .tariff, .inst-box, .ask, .faq-item, .video-box, .rv-banner, .rv-panel, .pr-box, .pop-text, .pop-img, .inside-img, .pr-fur, .result .h3, .not-for li, .num-list li";
  document.querySelectorAll(revealSel).forEach(function (el) {
    if (el.closest(".track, .hero, .site-header")) return;
    el.classList.add("reveal");
  });
  document.querySelectorAll(".reveal").forEach(function (el) {
    var i = 0, s = el.previousElementSibling;
    while (s && i < 5) { if (s.classList.contains("reveal")) i++; else break; s = s.previousElementSibling; }
    if (i) el.style.setProperty("--d", (i * 0.09).toFixed(2) + "s");
  });
  document.querySelectorAll(".tariff, .n-card, .inst-box, .who-card, .ex-item").forEach(function (el) { el.classList.add("lift"); });

  /* Поява блоків під час прокрутки */
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll(".reveal").forEach(function (el) { io.observe(el); });
  } else {
    document.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("in"); });
  }

  /* Модулі програми */
  function setModule(m, open) {
    m.classList.toggle("open", open);
    var body = m.querySelector(".mod-body"), btn = m.querySelector(".mod-toggle");
    if (body) body.hidden = !open;
    if (btn) btn.setAttribute("aria-expanded", open ? "true" : "false");
  }
  document.querySelectorAll(".module").forEach(function (m) {
    var head = m.querySelector(".mod-head");
    head.addEventListener("click", function () {
      if (!m.classList.contains("has-body")) {
        if (mqMobile.matches) m.classList.toggle("open");
        return;
      }
      setModule(m, !m.classList.contains("open"));
    });
  });

  /* Бонуси: на десктопі три колонки завжди відкриті, на мобільному акордеон */
  var bonuses = document.querySelectorAll(".bonus");
  function syncBonuses() {
    bonuses.forEach(function (d, i) { d.open = mqMobile.matches ? i === 0 : true; });
  }
  bonuses.forEach(function (d) {
    d.querySelector("summary").addEventListener("click", function (e) { if (!mqMobile.matches) e.preventDefault(); });
  });
  syncBonuses();
  mqMobile.addEventListener ? mqMobile.addEventListener("change", syncBonuses) : mqMobile.addListener(syncBonuses);

  /* Слайдери */
  document.querySelectorAll("[data-slider]").forEach(function (box) {
    var track = box.querySelector(".track");
    if (!track) return;
    var prevs = box.querySelectorAll(".prev"), nexts = box.querySelectorAll(".next"), dotsEl = box.querySelector(".dots");
    function step() { var item = track.children[0]; if (!item) return track.clientWidth; var gap = parseFloat(getComputedStyle(track).columnGap) || 0; return item.getBoundingClientRect().width + gap; }
    function pages() { var per = Math.max(1, Math.round(track.clientWidth / step())); return Math.max(1, Math.ceil(track.children.length / per) + (track.children.length % per ? 0 : 0)); }
    function pageIndex() { var max = track.scrollWidth - track.clientWidth; if (max <= 2) return 0; var p = pages(); return Math.round((track.scrollLeft / max) * (p - 1)); }
    function render() {
      var p = pages(), i = pageIndex(), max = track.scrollWidth - track.clientWidth;
      if (dotsEl) {
        if (dotsEl.children.length !== p) { dotsEl.innerHTML = p > 1 ? new Array(p + 1).join("<i></i>") : ""; }
        Array.prototype.forEach.call(dotsEl.children, function (d, k) { d.classList.toggle("on", k === i); });
      }
      // Гортається по колу: стрілки вимикаються лише тоді, коли гортати нема чого.
      var none = max <= 2;
      prevs.forEach(function (b) { b.disabled = none; });
      nexts.forEach(function (b) { b.disabled = none; });
    }
    prevs.forEach(function (b) { b.addEventListener("click", function () {
      var max = track.scrollWidth - track.clientWidth;
      if (track.scrollLeft <= 2) track.scrollTo({ left: max, behavior: "smooth" });
      else track.scrollBy({ left: -track.clientWidth, behavior: "smooth" });
    }); });
    nexts.forEach(function (b) { b.addEventListener("click", function () {
      var max = track.scrollWidth - track.clientWidth;
      if (track.scrollLeft >= max - 2) track.scrollTo({ left: 0, behavior: "smooth" });
      else track.scrollBy({ left: track.clientWidth, behavior: "smooth" });
    }); });
    var raf; track.addEventListener("scroll", function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); }, { passive: true });
    window.addEventListener("resize", render);
    window.addEventListener("load", render);
    render();
  });

  /* Відео */
  function embed(url, autoplay) {
    if (!url) return null;
    var yt = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/);
    var vm = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    var el;
    if (yt) {
      el = document.createElement("iframe");
      el.src = "https://www.youtube.com/embed/" + yt[1] + "?rel=0&playsinline=1" + (autoplay ? "&autoplay=1" : "");
      el.allow = "autoplay; fullscreen; picture-in-picture"; el.allowFullscreen = true;
    } else if (vm) {
      el = document.createElement("iframe");
      el.src = "https://player.vimeo.com/video/" + vm[1] + (autoplay ? "?autoplay=1" : "");
      el.allow = "autoplay; fullscreen; picture-in-picture"; el.allowFullscreen = true;
    } else if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(url)) {
      el = document.createElement("video");
      el.src = url; el.controls = true; el.playsInline = true; if (autoplay) el.autoplay = true;
    } else {
      window.open(url, "_blank", "noopener");
      return null;
    }
    return el;
  }
  var appeal = document.getElementById("appeal-video");
  if (appeal) {
    var playBtn = appeal.querySelector(".play-btn");
    if (!C.appealVideo) playBtn.title = "Відео ще не додано";
    playBtn.addEventListener("click", function () {
      var el = embed(C.appealVideo, true);
      if (el) { appeal.appendChild(el); playBtn.remove(); }
    });
  }
  var modal = document.getElementById("video-modal"), media = modal.querySelector(".modal-media");
  function closeModal() { modal.hidden = true; media.innerHTML = ""; document.body.style.overflow = ""; }
  modal.addEventListener("click", function (e) { if (e.target === modal || e.target.closest(".modal-close")) closeModal(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !modal.hidden) closeModal(); });
  document.querySelectorAll("[data-video]").forEach(function (b) {
    var url = b.getAttribute("data-video") || "";
    if (!url) b.classList.add("no-video");
    b.addEventListener("click", function () {
      var el = embed(url, true);
      if (!el) return;
      media.innerHTML = ""; media.classList.add("vertical"); media.appendChild(el);
      modal.hidden = false; document.body.style.overflow = "hidden";
    });
  });
})();
