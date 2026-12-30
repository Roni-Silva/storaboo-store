/* =====================================================================
   STORABOO — store engine (v3, data-driven)
   The catalog lives in data/catalog.js (window.CATALOG): every product
   has a mother category (cat), a subcategory (sub), a stable store
   number (num) and a photo (img = Amazon media URL, or an
   img-data/<slug>.b64 file holding our own photo as base64 text,
   fetched on demand). The Amazon link is built from the ASIN + tag.
   Batched rendering + lazy images keep the page light with hundreds
   of products on a phone.
   ===================================================================== */
(function () {
  "use strict";
  var C = window.CATALOG;
  var AMAZON_TAG = C.amazonTag || "storaboo-20";
  var PRODUCTS = (C.products || []).filter(function (p) { return p.tags && String(p.tags).trim(); });
  var BATCH = 12;        // products per batch in search/filter results
  var SECTION_CAP = 8;   // products per category section on the home page

  var byAsin = function (a) { return PRODUCTS.find(function (p) { return p.asin === a; }); };
  var byNum = function (n) { return PRODUCTS.find(function (p) { return p.num === n; }); };
  var catById = function (id) { return C.categories.find(function (c) { return c.id === id; }); };
  var catName = function (p) { var c = catById(p.cat); return c ? c.name : ""; };
  var amazonUrl = function (asin) { return "https://www.amazon.com/dp/" + asin + "?tag=" + AMAZON_TAG; };
  var esc = function (s) { return String(s == null ? "" : s).replace(/"/g, "&quot;"); };

  /* ---------- On-demand photos (img-data/*.b64) ---------- */
  var b64Cache = {};
  function fetchB64(ref) {
    if (!b64Cache[ref]) {
      b64Cache[ref] = Promise.resolve().then(function () { return fetch(ref); }).then(function (r) { return r.text(); })
        .then(function (t) { return "data:image/jpeg;base64," + t.replace(/\s+/g, ""); })
        .catch(function () { return null; });
    }
    return b64Cache[ref];
  }
  var imgIO = ("IntersectionObserver" in window) ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { loadB64(en.target); imgIO.unobserve(en.target); }
    });
  }, { rootMargin: "600px" }) : null;

  function loadB64(img) {
    var ref = img.getAttribute("data-b64");
    if (!ref) return;
    fetchB64(ref).then(function (uri) {
      if (uri) { img.src = uri; } else { img.classList.add("ld"); }
    });
  }
  function watchImgs(root) {
    root.querySelectorAll("img[data-b64]").forEach(function (img) {
      if (imgIO) imgIO.observe(img); else loadB64(img);
    });
  }
  function imgTag(p, extra) {
    var attrs = ' alt="' + esc(p.name) + '" onload="this.classList.add(\'ld\')" onerror="this.classList.add(\'ld\')"' + (extra || "");
    if (/^https?:/.test(p.img)) return '<img loading="lazy" decoding="async" src="' + p.img + '"' + attrs + '>';
    return '<img loading="lazy" decoding="async" data-b64="' + p.img + '"' + attrs + '>';
  }
  function tileImgTag(c) {
    var attrs = ' alt="' + c.name + ' finds" onload="this.classList.add(\'ld\')"';
    if (/^https?:/.test(c.tile)) return '<img loading="lazy" decoding="async" src="' + c.tile + '"' + attrs + '>';
    return '<img loading="lazy" decoding="async" data-b64="' + c.tile + '"' + attrs + '>';
  }

  /* ---------- Card ---------- */
  var ZOOM_SVG = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7"/><path d="m21 21-5.5-5.5"/><path d="M10.5 7.5v6M7.5 10.5h6"/></svg>';
  function badgeHTML(p) {
    if (p.badge) return '<span class="badge">' + p.badge + '</span>';
    if (p.video) return '<span class="badge">As seen in our video</span>';
    return "";
  }
  function cardHTML(p, inVideoStrip) {
    var btn = p.asin
      ? '<a class="btn" href="' + amazonUrl(p.asin) + '" target="_blank" rel="nofollow sponsored noopener">View on Amazon</a>'
      : '<span class="btn disabled">Link coming soon</span>';
    var proof = p.proof ? '<div class="proof">' + p.proof + '</div>' : "";
    var onamz = p.asin ? '<div class="onamz">Available on Amazon</div>' : "";
    var play = inVideoStrip ? '<span class="play">▶ VIDEO</span>' : "";
    var playBtn = p.yt ? '<button class="playbtn" type="button" aria-label="Play product video">▶</button><button class="zoombtn" type="button" aria-label="Enlarge photo">' + ZOOM_SVG + '</button>' : "";
    return '<article class="card" data-asin="' + (p.asin || "") + '" data-num="' + p.num + '"><div class="imgwrap' + (p.yt ? ' has-video' : '') + '" data-yt="' + (p.yt || "") + '">' + imgTag(p) + badgeHTML(p) + play + playBtn + '<span class="pnum">No. ' + p.num + '</span></div>' +
      '<div class="body"><div class="brand">' + p.brand + '</div><h3>' + p.title + '</h3><p class="benefit">' + p.benefit + '</p>' + proof + onamz + btn + '</div></article>';
  }

  /* ---------- Logo ---------- */
  ["logoImg", "flogoImg"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el && C.logo) el.setAttribute("data-b64", C.logo);
  });
  watchImgs(document);

  /* ---------- Editorial sections ---------- */
  function fillGrid(sel, list, videoStrip) {
    var el = document.querySelector(sel);
    el.innerHTML = list.filter(Boolean).map(function (p) { return cardHTML(p, videoStrip); }).join("");
    watchImgs(el);
  }
  fillGrid('[data-grid="trending"]', (C.trending || []).map(byAsin));
  fillGrid('[data-grid="favorites"]', (C.favorites || []).map(byAsin));
  fillGrid('[data-grid="videos"]', PRODUCTS.filter(function (p) { return p.video; }), true);

  /* This week's videos strip */
  var weekStrip = document.getElementById("weekStrip");
  weekStrip.innerHTML = (C.week || []).map(byAsin).filter(Boolean).map(function (p) {
    return '<button class="wk" type="button" data-num="' + p.num + '">' + imgTag(p) +
      '<span class="wk-n">#' + p.num + ' in the store</span><span class="wk-t">' + p.title + '</span></button>';
  }).join("");
  watchImgs(weekStrip);
  weekStrip.addEventListener("click", function (e) {
    var b = e.target.closest("[data-num]");
    if (b) openProduct(parseInt(b.getAttribute("data-num"), 10));
  });

  /* Room tiles with counts (the 10 mother categories) */
  var tiles = document.getElementById("roomTiles");
  tiles.innerHTML = C.categories.map(function (c) {
    var n = PRODUCTS.filter(function (p) { return p.cat === c.id; }).length;
    if (c.future || n === 0) {
      return '<button class="room future" type="button" data-room="' + c.id + '"><span class="rtile"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 8.2v7.6a2 2 0 0 1-1 1.73l-7 4a2 2 0 0 1-2 0l-7-4A2 2 0 0 1 3 15.8V8.2a2 2 0 0 1 1-1.73l7-4a2 2 0 0 1 2 0l7 4a2 2 0 0 1 1 1.73Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg></span>' +
        '<span class="rbody" style="display:block"><span class="rname">' + c.name + '</span><br><span class="rcount">Coming soon — new finds on the way →</span></span></button>';
    }
    return '<button class="room" type="button" data-room="' + c.id + '">' + tileImgTag(c) +
      '<span class="rbody" style="display:block"><span class="rname">' + c.name + '</span><br><span class="rcount">' + n + ' finds →</span></span></button>';
  }).join("");
  watchImgs(tiles);

  /* Category sections on the home page (first products + "see all") */
  var roomWrap = document.getElementById("roomSections");
  C.categories.forEach(function (c) {
    var items = PRODUCTS.filter(function (p) { return p.cat === c.id; });
    if (!items.length) return;
    var sec = document.createElement("section");
    sec.id = "room-" + c.id;
    sec.innerHTML = "<h2>" + c.name + " — " + items.length + " finds</h2><p class='cat-sub'>" + c.sub + "</p>" +
      '<div class="grid">' + items.slice(0, SECTION_CAP).map(function (p) { return cardHTML(p); }).join("") + "</div>" +
      (items.length > SECTION_CAP ? '<button class="loadmore" type="button" data-seeall="' + c.id + '">See all ' + items.length + ' in ' + c.name + ' →</button>' : "");
    roomWrap.appendChild(sec);
  });
  watchImgs(roomWrap);
  roomWrap.addEventListener("click", function (e) {
    var b = e.target.closest("[data-seeall]");
    if (b) openCategory(b.getAttribute("data-seeall"), null);
  });

  /* ---------- Editorial × results modes ---------- */
  var editorial = ["weekvideos", "trending", "favorites", "rooms", "videos", "how", "trust", "faq"].map(function (id) { return document.getElementById(id); });
  var roomSectionsEl = document.getElementById("roomSections");
  var productSec = document.getElementById("productPage");
  var productDetail = document.getElementById("productDetail");
  var stickyBar = document.getElementById("stickyBar");
  var stickyProof = document.getElementById("stickyProof");
  var stickyBtn = document.getElementById("stickyBtn");
  function hideProductPage() {
    productSec.classList.add("hidden");
    stickyBar.classList.add("hidden");
    document.body.classList.remove("has-stickybar");
  }
  var resultsSec = document.getElementById("results");
  var resultsGrid = document.getElementById("resultsGrid");
  var resultsTitle = document.getElementById("resultsTitle");
  var resultsCount = document.getElementById("resultsCount");
  var resultsMore = document.getElementById("resultsMore");
  var subchipsEl = document.getElementById("subchips");
  var currentResults = [], shownResults = 0;

  function showEditorial() {
    hideProductPage();
    editorial.forEach(function (el) { el.classList.remove("hidden"); });
    roomSectionsEl.classList.remove("hidden");
    resultsSec.classList.add("hidden");
    subchipsEl.classList.add("hidden");
  }
  function addResultBatch() {
    var next = currentResults.slice(shownResults, shownResults + BATCH);
    if (!next.length) { resultsMore.classList.add("hidden"); return; }
    resultsGrid.insertAdjacentHTML("beforeend", next.map(function (p) { return cardHTML(p); }).join(""));
    shownResults += next.length;
    watchImgs(resultsGrid);
    resultsMore.classList.toggle("hidden", shownResults >= currentResults.length);
  }
  function showResults(title, list) {
    hideProductPage();
    editorial.forEach(function (el) { el.classList.add("hidden"); });
    roomSectionsEl.classList.add("hidden");
    resultsSec.classList.remove("hidden");
    resultsTitle.textContent = title;
    currentResults = list; shownResults = 0;
    resultsGrid.innerHTML = list.length ? "" : '<p class="cat-sub">No finds here yet — we add new ones every week.</p>';
    addResultBatch();
    resultsCount.textContent = list.length + (list.length === 1 ? " find" : " finds");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  resultsMore.addEventListener("click", addResultBatch);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting && !resultsSec.classList.contains("hidden")) addResultBatch();
      });
    }, { rootMargin: "800px" }).observe(document.getElementById("resultsSentinel"));
  }

  /* ---------- Subcategories ---------- */
  function renderSubchips(catId, activeSub) {
    var subsPresent = [];
    (catById(catId).subs || []).forEach(function (s) {
      if (PRODUCTS.some(function (p) { return p.cat === catId && p.sub === s; })) subsPresent.push(s);
    });
    if (subsPresent.length < 2) { subchipsEl.classList.add("hidden"); subchipsEl.innerHTML = ""; return; }
    subchipsEl.innerHTML = ['<button type="button" data-sub=""' + (!activeSub ? ' class="active"' : "") + '>All</button>']
      .concat(subsPresent.map(function (s) {
        return '<button type="button" data-sub="' + esc(s) + '"' + (s === activeSub ? ' class="active"' : "") + '>' + s + '</button>';
      })).join("");
    subchipsEl.classList.remove("hidden");
  }
  subchipsEl.addEventListener("click", function (e) {
    if (e.target.tagName !== "BUTTON") return;
    openCategory(subchipsEl.getAttribute("data-cat"), e.target.getAttribute("data-sub") || null, true);
  });

  /* ---------- Navigation: category, product, search ---------- */
  function filterProducts(catId, sub) {
    return PRODUCTS.filter(function (p) {
      return p.cat === catId && (!sub || p.sub === sub);
    });
  }
  function openCategory(catId, sub) {
    var c = catById(catId);
    if (!c) return;
    setActiveChip(chipIndexForCat(catId));
    document.getElementById("search").value = "";
    subchipsEl.setAttribute("data-cat", catId);
    renderSubchips(catId, sub);
    showResults(sub ? c.name + " · " + sub : c.name, filterProducts(catId, sub));
  }
  /* Product page: big photo, full name, Amazon proof, real details from the
     catalog (brand / category / subcategory / store # / ASIN — nothing invented),
     video when we have one, and a sticky buy bar that never scrolls away. */
  function productHTML(p) {
    var c = catById(p.cat);
    var proof = p.proof ? '<div class="proof">' + p.proof + '</div>' : "";
    var playBtn = p.yt ? '<button class="playbtn" type="button" aria-label="Play product video">▶</button><button class="zoombtn" type="button" aria-label="Enlarge photo">' + ZOOM_SVG + '</button>' : "";
    var btn = p.asin
      ? '<a class="btn" href="' + amazonUrl(p.asin) + '" target="_blank" rel="nofollow sponsored noopener">View on Amazon</a>'
      : '<span class="btn disabled">Link coming soon</span>';
    var specs = '<div class="specs"><h3>Details</h3><dl>' +
      '<dt>Brand</dt><dd>' + esc(p.brand) + '</dd>' +
      '<dt>Category</dt><dd>' + esc(c ? c.name : "") + (p.sub ? ' · ' + esc(p.sub) : "") + '</dd>' +
      '<dt>Store #</dt><dd>No. ' + p.num + ' — the number we use in our videos</dd>' +
      (p.asin ? '<dt>ASIN</dt><dd>' + esc(p.asin) + '</dd>' : "") +
      '<dt>Sold by</dt><dd>Amazon.com — checkout, shipping and returns handled by Amazon</dd>' +
      '</dl></div>';
    return '<div class="pwrap"><div class="imgwrap' + (p.yt ? ' has-video' : '') + '" data-yt="' + (p.yt || "") + '">' + imgTag(p) + badgeHTML(p) + playBtn + '</div>' +
      '<div class="pinfo"><div class="brand">' + p.brand + '</div><h2>' + p.name + '</h2>' + proof +
      '<p class="benefit">' + p.benefit + '</p>' + specs +
      (p.asin ? '<div class="onamz">Available on Amazon</div>' + btn : btn) +
      '<p class="pnote">Price and availability are shown live on Amazon when you tap the button — we never print a price here, so it can\'t go stale. As an Amazon Associate, Storaboo earns from qualifying purchases, at no extra cost to you.</p>' +
      '</div></div>';
  }
  function openProduct(num) {
    var p = byNum(num);
    chipsEl.querySelectorAll("button").forEach(function (b) { b.classList.remove("active"); });
    subchipsEl.classList.add("hidden");
    if (!p) { showResults("Find #" + num + " in the store", []); return; }
    editorial.forEach(function (el) { el.classList.add("hidden"); });
    roomSectionsEl.classList.add("hidden");
    resultsSec.classList.add("hidden");
    productDetail.innerHTML = productHTML(p);
    watchImgs(productDetail);
    productSec.classList.remove("hidden");
    if (p.asin) {
      stickyProof.textContent = p.proof || "Available on Amazon";
      stickyBtn.href = amazonUrl(p.asin);
      stickyBar.classList.remove("hidden");
      document.body.classList.add("has-stickybar");
    } else {
      stickyBar.classList.add("hidden");
      document.body.classList.remove("has-stickybar");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
    try { history.replaceState(null, "", "#produto-" + num); } catch (e) {}
  }
  document.getElementById("productBack").addEventListener("click", function () {
    setActiveChip(0);
    document.getElementById("search").value = "";
    showEditorial();
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  function searchProducts(q) {
    q = String(q || "").trim().toLowerCase();
    if (!q) return null;
    var numMatch = q.match(/^(?:#\s*|n[º°o]?\.?\s*)?(\d{1,3})$/);
    if (numMatch) {
      var found = byNum(parseInt(numMatch[1], 10));
      return { type: "num", num: parseInt(numMatch[1], 10), list: found ? [found] : [] };
    }
    var words = q.split(/\s+/);
    var hits = PRODUCTS.filter(function (p) {
      var hay = (p.name + " " + p.title + " " + p.brand + " " + catName(p) + " " + (p.sub || "") + " " + (p.tags || "") + " #" + p.num).toLowerCase();
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    });
    return { type: "words", list: hits };
  }

  /* ---------- Chips ---------- */
  var chipsEl = document.getElementById("chips");
  var chipDefs = [{ label: "All", mode: "all" }, { label: "Trending", mode: "anchor", target: "trending" }, { label: "Favorites", mode: "anchor", target: "favorites" }]
    .concat(C.categories.map(function (c) { return { label: c.name, mode: "category", target: c.id }; }));
  chipsEl.innerHTML = chipDefs.map(function (d, i) {
    return '<button type="button" data-i="' + i + '"' + (i === 0 ? ' class="active"' : "") + ">" + d.label + "</button>";
  }).join("");
  function chipIndexForCat(catId) {
    return chipDefs.findIndex(function (d) { return d.mode === "category" && d.target === catId; });
  }
  function setActiveChip(i) {
    chipsEl.querySelectorAll("button").forEach(function (b, j) { b.classList.toggle("active", i === j); });
  }
  chipsEl.addEventListener("click", function (e) {
    if (e.target.tagName !== "BUTTON") return;
    var d = chipDefs[+e.target.getAttribute("data-i")];
    document.getElementById("search").value = "";
    if (d.mode === "all") { setActiveChip(0); showEditorial(); window.scrollTo({ top: 0, behavior: "smooth" }); }
    else if (d.mode === "anchor") { setActiveChip(+e.target.getAttribute("data-i")); showEditorial(); document.getElementById(d.target).scrollIntoView({ behavior: "smooth" }); }
    else openCategory(d.target, null);
  });
  tiles.addEventListener("click", function (e) {
    var b = e.target.closest("[data-room]");
    if (!b) return;
    openCategory(b.getAttribute("data-room"), null);
  });

  /* ---------- Search ---------- */
  var searchInput = document.getElementById("search");
  searchInput.addEventListener("input", function () {
    var raw = searchInput.value;
    if (!raw.trim()) { setActiveChip(0); showEditorial(); return; }
    chipsEl.querySelectorAll("button").forEach(function (b) { b.classList.remove("active"); });
    subchipsEl.classList.add("hidden");
    var res = searchProducts(raw);
    if (res.type === "num" && res.list.length) openProduct(res.num);
    else if (res.type === "num") showResults("Find #" + res.num + " in the store", res.list);
    else showResults('Results for "' + raw.trim() + '"', res.list);
  });

  /* ---------- Deep link #produto-N ---------- */
  function applyHash() {
    var m = (location.hash || "").match(/^#produto-(\d{1,3})$/);
    if (m) openProduct(parseInt(m[1], 10));
  }
  window.addEventListener("hashchange", applyHash);
  applyHash();

  /* ---------- Photo zoom (lightbox) + lite YouTube embeds ---------- */
  var lightbox = document.getElementById("lightbox");
  var lbImg = document.getElementById("lbImg");
  function openLightbox(img) {
    if (img.getAttribute("data-b64") && !img.src) {
      fetchB64(img.getAttribute("data-b64")).then(function (uri) {
        if (uri) { lbImg.src = uri; lbImg.alt = img.alt || ""; lightbox.classList.add("open"); document.body.style.overflow = "hidden"; }
      });
      return;
    }
    lbImg.src = img.currentSrc || img.src;
    lbImg.alt = img.alt || "";
    lightbox.classList.add("open");
    document.body.style.overflow = "hidden";
  }
  function closeLightbox() {
    lightbox.classList.remove("open");
    lbImg.src = "";
    document.body.style.overflow = "";
  }
  document.getElementById("lbClose").addEventListener("click", closeLightbox);
  lightbox.addEventListener("click", function (e) { if (e.target === lightbox) closeLightbox(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeLightbox(); });

  function playVideo(wrap) {
    var id = wrap.getAttribute("data-yt");
    if (!id) return;
    wrap.classList.add("playing");
    wrap.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&playsinline=1" title="Product video on YouTube" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
  }

  document.addEventListener("click", function (e) {
    var zb = e.target.closest(".zoombtn");
    if (zb) {
      var img = zb.closest(".imgwrap").querySelector("img");
      if (img) openLightbox(img);
      return;
    }
    var wrap = e.target.closest(".imgwrap");
    if (!wrap || wrap.classList.contains("playing")) return;
    if (wrap.getAttribute("data-yt")) { playVideo(wrap); return; }
    var im = wrap.querySelector("img");
    if (im) openLightbox(im);
  });

  /* Minimal API for automated tests */
  window.__store = { PRODUCTS: PRODUCTS, byNum: byNum, searchProducts: searchProducts, filterProducts: filterProducts };
})();
