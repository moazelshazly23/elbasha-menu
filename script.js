(function () {
  'use strict';

  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MENU = window.MENU || [];
  var IMGS = window.MENU_IMAGES || {};
  var $ = function (s) { return document.querySelector(s); };

  /* ================= الإعدادات ================= */
  var WA_NUMBER = '201007475474';
  /* ساعات العمل بتوقيت مصر (24 ساعة): من 1 مساءً (13) حتى 4 صباحاً (4) */
  var OPEN_HOUR = 13;
  var CLOSE_HOUR = 4;
  /* رابط Google Sheet منشور كـ CSV (اختياري - اتركه فارغاً لاستخدام menu-data.js فقط) */
  var GOOGLE_SHEET_CSV_URL = '';

  var STORE = 'elbasha_cart_v2';
  var STORE_V1 = 'elbasha_cart_v1';
  var STORE_FAVS = 'elbasha_favs_v1';
  var STORE_CUST = 'elbasha_customer_v1';
  var STORE_LAST = 'elbasha_last_order_v1';
  var STORE_SHEET = 'elbasha_sheet_cache_v1';

  /* الأقسام اللي ينفع يتعمل لها تخصيص وإضافات قبل الإضافة */
  var CUSTOMIZABLE_SECS = {
    trays: ['طحينة', 'سلطة خضراء', 'ويسكي حلال', 'باكيت بطاطس', 'مياه كبيرة', 'مشروب غازي'],
    singles: ['طحينة', 'سلطة خضراء', 'ويسكي حلال', 'باكيت بطاطس', 'صوص شيدر', 'مشروب غازي'],
    pizza: ['موزاريلا', 'إضافة جبنة', 'صوص رانش', 'صوص باربيكيو', 'صوص شيدر', 'لحوم', 'باكيت بطاطس', 'مشروب غازي'],
    grills: ['طحينة', 'سلطة خضراء', 'ويسكي حلال', 'باكيت بطاطس', 'مياه كبيرة', 'مشروب غازي'],
    chicken: ['طحينة', 'سلطة خضراء', 'ويسكي حلال', 'باكيت بطاطس', 'مياه كبيرة', 'مشروب غازي'],
    crepe: ['صوص شيدر', 'صوص رانش', 'صوص باربيكيو', 'موزاريلا', 'باكيت بطاطس', 'بطاطس شيدر', 'مشروب غازي'],
    'crepe-mixes': ['صوص شيدر', 'صوص رانش', 'صوص باربيكيو', 'موزاريلا', 'باكيت بطاطس', 'بطاطس شيدر', 'مشروب غازي'],
    savory: ['موزاريلا', 'إضافة جبنة', 'إضافة شرقي', 'لحوم', 'صوص رانش', 'صوص شيدر', 'مشروب غازي'],
    sweet: ['إضافة مكسرات', 'مياه صغيرة', 'مشروب غازي'],
    sandwiches: ['طحينة', 'سلطة خضراء', 'صوص شيدر', 'صوص رانش', 'باكيت بطاطس', 'بطاطس شيدر', 'مشروب غازي'],
    hawawshi: ['طحينة', 'سلطة خضراء', 'موزاريلا', 'باكيت بطاطس', 'مشروب غازي'],
    smash: ['صوص شيدر', 'صوص رانش', 'صوص باربيكيو', 'باكيت بطاطس', 'بطاطس شيدر', 'بطاطس هالوبينو', 'مشروب غازي']
  };

  /* أصناف المقترحات الذكية داخل السلة (Upselling) */
  var UPSELL_NAMES = [
    'باكيت بطاطس', 'بطاطس شيدر', 'صوص شيدر', 'صوص رانش',
    'صوص باربيكيو', 'طحينة', 'مشروب غازي', 'مياه صغيرة'
  ];

  var REG = {};       /* baseKey -> { secId, name, size, price, label, soldOut, img } */
  var ORDER = [];     /* baseKeys بترتيب المنيو */
  var ITEMS_BY_ID = {}; /* itemId (secId|name) -> { secId, item, img } */
  var EXTRAS_MAP = {}; /* extraName -> { baseKey, name, price, img, soldOut } */
  var cart = {};      /* lineKey -> { baseKey, qty, addons: [{name, price}], note: '' } */
  var qtyEls = {};    /* baseKey -> [elements] */
  var favs = {};      /* itemId -> true */
  var favFilterOn = false;

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function num(v) { return '<span class="num" data-v="' + v + '">' + v + '</span>'; }
  function parts(d) {
    return '<ul class="parts">' + d.split(' + ').map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
  }

  /* ---------- إشعار سريع (Toast) ---------- */
  var toastTimer = 0;
  function showToast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2800);
  }

  /* ---------- registry & controls ---------- */
  function mkKey(secId, name, size) { return [secId, name, size || ''].join('|'); }
  function mkItemId(secId, name) { return secId + '|' + name; }
  function reg(k, secId, name, size, price, soldOut, img) {
    if (!REG[k]) ORDER.push(k);
    REG[k] = {
      secId: secId, name: name, size: size || '', price: price,
      label: size ? name + ' (' + size + ')' : name,
      soldOut: !!soldOut, img: img || ''
    };
  }
  function addBtn(k, soldOut) {
    if (soldOut) return '<span class="sold-tag">غير متاح</span>';
    return '<button type="button" class="btn-add" data-act="inc" data-key="' + esc(k) + '">أضف</button>';
  }
  function qtyBox(k, soldOut) {
    return '<div class="qty" data-key="' + esc(k) + '">' + addBtn(k, soldOut) + '</div>';
  }
  function stepper(k, q) {
    var ek = esc(k);
    return '<div class="stepper"><button type="button" data-act="dec" data-key="' + ek + '" aria-label="إنقاص">−</button>' +
      '<span>' + q + '</span>' +
      '<button type="button" data-act="inc" data-key="' + ek + '" aria-label="زيادة">+</button></div>';
  }

  /* ---------- المفضلة ---------- */
  function loadFavs() {
    try {
      var o = JSON.parse(localStorage.getItem(STORE_FAVS) || '{}');
      if (o && typeof o === 'object') favs = o;
    } catch (e) { /* ignore */ }
  }
  function saveFavs() {
    try { localStorage.setItem(STORE_FAVS, JSON.stringify(favs)); } catch (e) { /* ignore */ }
  }
  function favCount() {
    return Object.keys(favs).filter(function (k) { return !!favs[k] && !!ITEMS_BY_ID[k]; }).length;
  }
  function updateFavChip() {
    var chip = $('#favChip');
    if (!chip) return;
    var c = favCount();
    var cnt = chip.querySelector('.fav-cnt');
    if (cnt) {
      cnt.textContent = c;
      cnt.hidden = c === 0;
    }
    chip.classList.toggle('active', favFilterOn);
  }
  function toggleFav(itemId, btn) {
    if (favs[itemId]) {
      delete favs[itemId];
      if (btn) { btn.classList.remove('on'); btn.textContent = '♡'; btn.setAttribute('aria-pressed', 'false'); }
      showToast('تمت الإزالة من المفضلة');
    } else {
      favs[itemId] = true;
      if (btn) { btn.classList.add('on'); btn.textContent = '♥'; btn.setAttribute('aria-pressed', 'true'); }
      showToast('تمت الإضافة للمفضلة ♥');
    }
    saveFavs();
    updateFavChip();
    if (favFilterOn) applyFilters();
  }

  /* ---------- render ---------- */
  function media(src, name) {
    if (!src) return '';
    return '<figure class="card-media"><img src="' + esc(src) + '" alt="' + esc(name) + '" loading="lazy" decoding="async" width="640" height="640"></figure>';
  }

  function favBtnHtml(itemId) {
    var on = !!favs[itemId];
    return '<button type="button" class="fav-btn' + (on ? ' on' : '') + '" data-fav="' + esc(itemId) + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="إضافة للمفضلة" title="المفضلة">' + (on ? '♥' : '♡') + '</button>';
  }

  function card(sec, it, i, imgIdx) {
    var src = it.img || IMGS[sec.id + '-' + (imgIdx + 1)] || '';
    var itemId = mkItemId(sec.id, it.n);
    var soldOut = !!it.soldOut;
    ITEMS_BY_ID[itemId] = { secId: sec.id, item: it, img: src };

    var h = '<article class="card reveal' + (it.featured ? ' featured' : '') + (src ? ' has-media' : '') + (soldOut ? ' sold-out' : '') + '" data-item-id="' + esc(itemId) + '" style="--d:' + ((i % 3) * 80) + 'ms">';
    h += favBtnHtml(itemId);
    h += media(src, it.n);
    h += '<div class="card-head"><div class="name">' + esc(it.n) + '</div>';
    if (it.badge) h += '<span class="badge">' + esc(it.badge) + '</span>';
    if (soldOut) h += '<span class="sold-tag">غير متاح حالياً</span>';
    h += '</div>';
    if (it.d) {
      if (it.dLabel) h += '<div class="desc-label">' + esc(it.dLabel) + '</div>';
      h += it.d.indexOf(' + ') > -1 ? parts(it.d) : '<p class="desc">' + esc(it.d) + '</p>';
    }
    if (!soldOut && CUSTOMIZABLE_SECS[sec.id]) {
      h += '<div class="card-actions-bar"><button type="button" class="btn-cust" data-cust="' + esc(itemId) + '">⚙ تخصيص / إضافات</button></div>';
    }
    h += '<div class="foot">';
    if (it.s) {
      h += '<div class="sizes" style="--n:' + it.s.length + '" data-n="' + it.s.length + '">';
      it.s.forEach(function (x) {
        var k = mkKey(sec.id, it.n, x[0]);
        reg(k, sec.id, it.n, x[0], x[1], soldOut, src);
        h += '<div class="size"><span class="lbl">' + esc(x[0]) + '</span><span class="val">' + num(x[1]) +
          '<small>جنيه</small></span>' + qtyBox(k, soldOut) + '</div>';
      });
      h += '</div>';
    } else {
      var k1 = mkKey(sec.id, it.n, '');
      reg(k1, sec.id, it.n, '', it.p, soldOut, src);
      h += '<div class="foot-row"><span class="val">' + num(it.p) + '<small>جنيه</small></span>' + qtyBox(k1, soldOut) + '</div>';
    }
    return h + '</div></article>';
  }

  function rows(sec, items, imgIdx) {
    return '<ul class="rows reveal">' + items.map(function (it, i) {
      var k = mkKey(sec.id, it.n, '');
      var itemId = mkItemId(sec.id, it.n);
      var src = it.img || IMGS[sec.id + '-' + (imgIdx + i + 1)] || '';
      var soldOut = !!it.soldOut;
      reg(k, sec.id, it.n, '', it.p, soldOut, src);
      ITEMS_BY_ID[itemId] = { secId: sec.id, item: it, img: src };
      if (sec.id === 'extras') {
        EXTRAS_MAP[it.n] = { baseKey: k, name: it.n, price: it.p, img: src, soldOut: soldOut };
      }
      var thumb = src ? '<img class="row-thumb" src="' + esc(src) + '" alt="' + esc(it.n) + '" loading="lazy" decoding="async" width="96" height="96">' : '';
      return '<li class="row' + (soldOut ? ' sold-out' : '') + '" data-item-id="' + esc(itemId) + '">' +
        favBtnHtml(itemId) + thumb +
        '<span class="rn">' + esc(it.n) + (soldOut ? ' <span class="sold-tag">غير متاح</span>' : '') + '</span>' +
        '<span class="dots"></span><span class="val">' + num(it.p) + '<small>جنيه</small></span>' + qtyBox(k, soldOut) + '</li>';
    }).join('') + '</ul>';
  }

  function render() {
    REG = {};
    ORDER = [];
    ITEMS_BY_ID = {};
    EXTRAS_MAP = {};
    qtyEls = {};

    var main = $('#menu'), track = $('#navTrack'), html = '', nav = '';
    nav += '<button type="button" class="chip fav-chip" id="favChip">♥ المفضلة <span class="fav-cnt" hidden>0</span></button>';

    MENU.forEach(function (sec, idx) {
      nav += '<a class="chip" href="#' + sec.id + '" data-id="' + sec.id + '">' + esc(sec.title) + '</a>';
      var count = sec.groups.reduce(function (t, g) { return t + g.items.length; }, 0);
      html += '<section class="sec" id="' + sec.id + '"><div class="sec-head reveal"><span class="sec-num" aria-hidden="true">' + ('0' + (idx + 1)).slice(-2) + '</span>' +
        '<div class="sec-titles"><h2>' + esc(sec.title) + '</h2><span class="sec-count">' + count + ' صنف</span></div><span class="rule"></span>';
      if (sec.note) html += '<p class="note">' + esc(sec.note) + '</p>';
      html += '</div>';
      var imgIdx = 0;
      sec.groups.forEach(function (g) {
        html += '<div class="group">';
        if (g.title) html += '<h3 class="reveal">' + esc(g.title) + '</h3>';
        if (g.kind === 'rows') {
          html += rows(sec, g.items, imgIdx);
          imgIdx += g.items.length;
        } else {
          var n = g.items.length, two = (n <= 2 || n === 4) ? ' two' : '';
          html += '<div class="grid' + two + '">' + g.items.map(function (it, i) { return card(sec, it, i, imgIdx++); }).join('') + '</div>';
        }
        html += '</div>';
      });
      html += '</section>';
    });
    main.innerHTML = html;
    track.innerHTML = nav;
    document.querySelectorAll('.qty').forEach(function (el) {
      var k = el.getAttribute('data-key');
      (qtyEls[k] = qtyEls[k] || []).push(el);
    });
    updateFavChip();
  }

  /* ---------- cart state (يدعم الأصناف العادية والمخصّصة) ---------- */
  function unitPrice(entry) {
    var base = REG[entry.baseKey];
    if (!base) return 0;
    var sum = base.price;
    if (entry.addons && entry.addons.length) {
      entry.addons.forEach(function (a) { sum += (+a.price || 0); });
    }
    return sum;
  }

  function makeCustomLineKey(baseKey, addons, note) {
    var cleanNote = (note || '').trim();
    var sortedAddons = (addons || []).slice().sort(function (a, b) {
      return a.name.localeCompare(b.name);
    });
    if (!sortedAddons.length && !cleanNote) return baseKey;
    var sig = sortedAddons.map(function (a) { return a.name + ':' + a.price; }).join(',') + '||' + cleanNote;
    return baseKey + '::' + sig;
  }

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(cart)); } catch (e) { /* ignore */ }
  }

  function load() {
    cart = {};
    try {
      var raw = localStorage.getItem(STORE);
      if (raw) {
        var o = JSON.parse(raw);
        Object.keys(o || {}).forEach(function (lk) {
          var en = o[lk];
          if (en && REG[en.baseKey] && !REG[en.baseKey].soldOut && en.qty > 0) {
            cart[lk] = {
              baseKey: en.baseKey,
              qty: Math.min(99, parseInt(en.qty, 10) || 1),
              addons: Array.isArray(en.addons) ? en.addons : [],
              note: typeof en.note === 'string' ? en.note : ''
            };
          }
        });
        return;
      }
      /* ترقية تلقائية من سلة النسخة القديمة v1 */
      var v1 = JSON.parse(localStorage.getItem(STORE_V1) || '{}');
      Object.keys(v1).forEach(function (k) {
        var q = parseInt(v1[k], 10);
        if (REG[k] && !REG[k].soldOut && q > 0) {
          cart[k] = { baseKey: k, qty: Math.min(99, q), addons: [], note: '' };
        }
      });
      if (Object.keys(cart).length) save();
    } catch (e) { /* ignore */ }
  }

  function totals() {
    var c = 0, t = 0;
    Object.keys(cart).forEach(function (lk) {
      var en = cart[lk];
      if (!en || !REG[en.baseKey]) return;
      c += en.qty;
      t += en.qty * unitPrice(en);
    });
    return { c: c, t: t };
  }

  function simpleQty(baseKey) {
    return cart[baseKey] ? cart[baseKey].qty : 0;
  }

  function totalForBaseKey(baseKey) {
    var sum = 0;
    Object.keys(cart).forEach(function (lk) {
      if (cart[lk] && cart[lk].baseKey === baseKey) sum += cart[lk].qty;
    });
    return sum;
  }

  function renderQty(baseKey) {
    var q = simpleQty(baseKey);
    var anyForBase = totalForBaseKey(baseKey) > 0;
    var r = REG[baseKey];
    (qtyEls[baseKey] || []).forEach(function (el) {
      if (r && r.soldOut) {
        el.innerHTML = addBtn(baseKey, true);
      } else {
        el.innerHTML = q ? stepper(baseKey, q) : addBtn(baseKey, false);
      }
      var host = el.closest('.card, .row');
      if (host) {
        var hasAny = !!host.querySelector('.stepper') || anyForBase;
        host.classList.toggle('sel', hasAny);
      }
    });
  }

  function renderAllQty() {
    Object.keys(qtyEls).forEach(renderQty);
  }

  var bar = $('#cartbar'), drawer = $('#drawer'), lastFocus = null;

  function bump() {
    bar.classList.remove('bump'); void bar.offsetWidth; bar.classList.add('bump');
  }

  function orderedLineKeys() {
    var keys = Object.keys(cart).filter(function (lk) { return cart[lk] && REG[cart[lk].baseKey]; });
    keys.sort(function (a, b) {
      var ia = ORDER.indexOf(cart[a].baseKey);
      var ib = ORDER.indexOf(cart[b].baseKey);
      if (ia !== ib) return ia - ib;
      return a.localeCompare(b);
    });
    return keys;
  }

  function renderLines() {
    var ul = $('#lines'), html = '';
    orderedLineKeys().forEach(function (lk) {
      var en = cart[lk];
      var r = REG[en.baseKey];
      var ek = esc(lk);
      var up = unitPrice(en);
      html += '<li class="line"><div class="l-top"><span class="l-name">' + esc(r.name) + '</span>' +
        (r.size ? '<span class="l-size">' + esc(r.size) + '</span>' : '') +
        '<button type="button" class="l-rm" data-act="rm" data-key="' + ek + '">حذف</button></div>';
      if (en.addons && en.addons.length) {
        html += '<div class="l-extras">' + en.addons.map(function (a) {
          return '<span class="l-extra-chip">+ ' + esc(a.name) + ' (' + a.price + ' ج)</span>';
        }).join('') + '</div>';
      }
      if (en.note) {
        html += '<div class="l-note">ملاحظة: ' + esc(en.note) + '</div>';
      }
      html += '<div class="l-bot">' + stepper(lk, en.qty) + '<span class="l-total">' + (en.qty * up) + '<small>جنيه</small></span></div></li>';
    });
    ul.innerHTML = html;
    var empty = !html;
    $('#emptyMsg').hidden = !empty;
    $('#orderForm').hidden = empty;
    renderUpsell(empty);
  }

  /* ---------- مقترحات ذكية داخل السلة (Upselling) ---------- */
  function renderUpsell(cartIsEmpty) {
    var box = $('#upsellBox'), list = $('#upsellList');
    if (!box || !list) return;
    if (cartIsEmpty) { box.hidden = true; return; }
    var picks = UPSELL_NAMES.map(function (n) { return EXTRAS_MAP[n]; }).filter(function (ex) {
      return ex && !ex.soldOut && !totalForBaseKey(ex.baseKey);
    });
    if (!picks.length) { box.hidden = true; return; }
    list.innerHTML = picks.map(function (ex) {
      return '<div class="up-card">' +
        (ex.img ? '<img src="' + esc(ex.img) + '" alt="' + esc(ex.name) + '" loading="lazy">' : '') +
        '<div class="up-name">' + esc(ex.name) + '</div>' +
        '<div class="up-foot"><span class="up-price">' + ex.price + ' ج</span>' +
        '<button type="button" class="up-add" data-act="inc" data-key="' + esc(ex.baseKey) + '">+ أضف</button></div>' +
        '</div>';
    }).join('');
    box.hidden = false;
  }

  function refresh() {
    var tt = totals();
    $('#cbCount').textContent = tt.c;
    $('#cbTotal').textContent = tt.t;
    $('#dTotal').textContent = tt.t;
    bar.classList.toggle('show', tt.c > 0);
    document.body.classList.toggle('has-cart', tt.c > 0);
    $('#sendWa').disabled = !tt.c;
    var shareBtn = $('#shareCart');
    if (shareBtn) shareBtn.disabled = !tt.c;
    renderLines();
    updateReorderButtons();
  }

  function setLineQty(lineKey, q) {
    var existing = cart[lineKey];
    var baseKey = existing ? existing.baseKey : lineKey;
    if (!REG[baseKey] || REG[baseKey].soldOut) return;
    var prev = existing ? existing.qty : 0;
    q = Math.max(0, Math.min(99, q));
    if (q) {
      if (existing) existing.qty = q;
      else cart[lineKey] = { baseKey: baseKey, qty: q, addons: [], note: '' };
    } else {
      delete cart[lineKey];
    }
    save();
    renderQty(baseKey);
    refresh();
    if (q > prev) {
      bump();
      playAdd();
      announce('تمت إضافة ' + REG[baseKey].label + '، الإجمالي ' + totals().t + ' جنيه');
    }
  }

  function addCustomItem(baseKey, addons, note, qty) {
    if (!REG[baseKey] || REG[baseKey].soldOut) return;
    var lk = makeCustomLineKey(baseKey, addons, note);
    var prev = cart[lk] ? cart[lk].qty : 0;
    var next = Math.min(99, prev + (qty || 1));
    cart[lk] = {
      baseKey: baseKey,
      qty: next,
      addons: addons || [],
      note: (note || '').trim()
    };
    save();
    renderQty(baseKey);
    refresh();
    bump();
    playAdd();
    showToast('تمت إضافة ' + REG[baseKey].label + ' للطلب ✓');
  }

  document.addEventListener('click', function (e) {
    var fav = e.target.closest ? e.target.closest('[data-fav]') : null;
    if (fav) {
      e.stopPropagation();
      toggleFav(fav.getAttribute('data-fav'), fav);
      return;
    }
    var cust = e.target.closest ? e.target.closest('[data-cust]') : null;
    if (cust) {
      e.stopPropagation();
      openCustomModal(cust.getAttribute('data-cust'));
      return;
    }
    var b = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!b) return;
    var k = b.getAttribute('data-key'), act = b.getAttribute('data-act');
    var cur = cart[k] ? cart[k].qty : 0;
    if (act === 'inc') setLineQty(k, cur + 1);
    else if (act === 'dec') setLineQty(k, cur - 1);
    else if (act === 'rm') setLineQty(k, 0);
  });

  /* ---------- نافذة تخصيص الصنف قبل الإضافة ---------- */
  var cmWrap = $('#customModal');
  var cmState = { itemId: null, baseKey: null, qty: 1 };

  function updateCmTotal() {
    if (!cmState.baseKey || !REG[cmState.baseKey]) return;
    var sum = REG[cmState.baseKey].price;
    cmWrap.querySelectorAll('input[name="cmAddon"]:checked').forEach(function (cb) {
      sum += (+cb.getAttribute('data-price') || 0);
    });
    $('#cmTotal').textContent = sum * cmState.qty;
    $('#cmQtyVal').textContent = cmState.qty;
  }

  function openCustomModal(itemId) {
    var info = ITEMS_BY_ID[itemId];
    if (!info || !cmWrap) return;
    var it = info.item;
    cmState.itemId = itemId;
    cmState.qty = 1;

    $('#cmTitle').textContent = it.n;
    var descEl = $('#cmDesc');
    if (it.d) { descEl.textContent = it.d; descEl.hidden = false; }
    else { descEl.textContent = ''; descEl.hidden = true; }

    var mediaBox = $('#cmMedia'), imgEl = $('#cmImg');
    if (info.img) {
      imgEl.src = info.img; imgEl.alt = it.n; mediaBox.hidden = false;
    } else {
      mediaBox.hidden = true;
    }

    var sizesSec = $('#cmSizesSec'), sizesEl = $('#cmSizes');
    if (it.s && it.s.length) {
      sizesEl.innerHTML = it.s.map(function (x, idx) {
        var bk = mkKey(info.secId, it.n, x[0]);
        return '<label class="cm-size-opt"><input type="radio" name="cmSize" value="' + esc(bk) + '"' + (idx === 0 ? ' checked' : '') + '>' +
          '<span><strong>' + esc(x[0]) + '</strong><b>' + x[1] + ' جنيه</b></span></label>';
      }).join('');
      cmState.baseKey = mkKey(info.secId, it.n, it.s[0][0]);
      sizesSec.hidden = false;
    } else {
      cmState.baseKey = mkKey(info.secId, it.n, '');
      sizesEl.innerHTML = '';
      sizesSec.hidden = true;
    }

    var addonNames = CUSTOMIZABLE_SECS[info.secId] || [];
    var addonsList = addonNames.map(function (n) { return EXTRAS_MAP[n]; }).filter(function (ex) {
      return ex && !ex.soldOut;
    });
    var addonsSec = $('#cmAddonsSec'), addonsEl = $('#cmAddons');
    if (addonsList.length) {
      addonsEl.innerHTML = addonsList.map(function (ex) {
        return '<label class="cm-addon"><input type="checkbox" name="cmAddon" value="' + esc(ex.name) + '" data-price="' + ex.price + '">' +
          '<span>' + esc(ex.name) + '<em>+' + ex.price + ' ج</em></span></label>';
      }).join('');
      addonsSec.hidden = false;
    } else {
      addonsEl.innerHTML = '';
      addonsSec.hidden = true;
    }

    $('#cmNote').value = '';
    updateCmTotal();

    lastFocus = document.activeElement;
    cmWrap.classList.add('open');
    cmWrap.setAttribute('aria-hidden', 'false');
    document.body.classList.add('noscroll');
    setTimeout(function () { $('#cmClose').focus(); }, 60);
  }

  function closeCustomModal() {
    if (!cmWrap) return;
    cmWrap.classList.remove('open');
    cmWrap.setAttribute('aria-hidden', 'true');
    if (!drawer.classList.contains('open')) document.body.classList.remove('noscroll');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function setupCustomModal() {
    if (!cmWrap) return;
    $('#cmClose').addEventListener('click', closeCustomModal);
    $('#cmBackdrop').addEventListener('click', closeCustomModal);
    cmWrap.addEventListener('change', function (e) {
      if (e.target.name === 'cmSize') cmState.baseKey = e.target.value;
      updateCmTotal();
    });
    $('#cmQtyDec').addEventListener('click', function () {
      if (cmState.qty > 1) { cmState.qty--; updateCmTotal(); }
    });
    $('#cmQtyInc').addEventListener('click', function () {
      if (cmState.qty < 99) { cmState.qty++; updateCmTotal(); }
    });
    $('#cmAddBtn').addEventListener('click', function () {
      var addons = [];
      cmWrap.querySelectorAll('input[name="cmAddon"]:checked').forEach(function (cb) {
        addons.push({ name: cb.value, price: +cb.getAttribute('data-price') || 0 });
      });
      var note = $('#cmNote').value.trim();
      addCustomItem(cmState.baseKey, addons, note, cmState.qty);
      closeCustomModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && cmWrap.classList.contains('open')) closeCustomModal();
    });
  }

  /* ---------- حفظ بيانات العميل + إعادة آخر طلب ---------- */
  function loadCustomer() {
    try {
      var c = JSON.parse(localStorage.getItem(STORE_CUST) || '{}');
      if (c.name) $('#fName').value = c.name;
      if (c.addr) $('#fAddr').value = c.addr;
      if (c.note) $('#fNote').value = c.note;
      if (c.type) {
        var r = document.querySelector('input[name="otype"][value="' + c.type + '"]');
        if (r) {
          r.checked = true;
          $('#fAddr').hidden = c.type !== 'توصيل';
        }
      }
    } catch (e) { /* ignore */ }
  }

  function saveCustomer() {
    try {
      localStorage.setItem(STORE_CUST, JSON.stringify({
        type: getType(),
        name: $('#fName').value.trim(),
        addr: $('#fAddr').value.trim(),
        note: $('#fNote').value.trim()
      }));
    } catch (e) { /* ignore */ }
  }

  function setupCustomerMemory() {
    ['#fName', '#fAddr', '#fNote'].forEach(function (sel) {
      var el = $(sel);
      if (el) el.addEventListener('input', saveCustomer);
    });
  }

  function getLastOrder() {
    try {
      var o = JSON.parse(localStorage.getItem(STORE_LAST) || 'null');
      if (o && o.items && Object.keys(o.items).length) return o;
    } catch (e) { /* ignore */ }
    return null;
  }

  function saveLastOrder() {
    try {
      localStorage.setItem(STORE_LAST, JSON.stringify({
        items: cart,
        total: totals().t,
        savedAt: Date.now()
      }));
      updateReorderButtons();
    } catch (e) { /* ignore */ }
  }

  function updateReorderButtons() {
    var hasLast = !!getLastOrder();
    var topBtn = $('#reorderTopBtn'), emptyBtn = $('#reorderEmptyBtn');
    if (topBtn) topBtn.hidden = !hasLast;
    if (emptyBtn) emptyBtn.hidden = !hasLast;
  }

  function restoreLastOrder() {
    var last = getLastOrder();
    if (!last) return;
    var restored = 0;
    Object.keys(last.items).forEach(function (lk) {
      var en = last.items[lk];
      if (en && REG[en.baseKey] && !REG[en.baseKey].soldOut && en.qty > 0) {
        cart[lk] = {
          baseKey: en.baseKey,
          qty: Math.min(99, en.qty),
          addons: Array.isArray(en.addons) ? en.addons : [],
          note: en.note || ''
        };
        restored++;
      }
    });
    if (!restored) {
      showToast('الأصناف في آخر طلب غير متاحة حالياً');
      return;
    }
    save();
    renderAllQty();
    refresh();
    openDrawer();
    showToast('تمت استعادة آخر طلب بنجاح ↻');
  }

  /* ---------- حالة المطعم أونلاين (توقيت مصر) ---------- */
  function getCairoHour() {
    try {
      var parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Africa/Cairo', hour: 'numeric', hour12: false
      }).formatToParts(new Date());
      for (var i = 0; i < parts.length; i++) {
        if (parts[i].type === 'hour') {
          var h = parseInt(parts[i].value, 10);
          return h === 24 ? 0 : h;
        }
      }
    } catch (e) { /* fallback */ }
    return new Date().getHours();
  }

  function updateStoreStatus() {
    var el = $('#storeStatus');
    if (!el) return;
    var h = getCairoHour();
    /* مفتوح من 13 (1 مساءً) حتى 4 (4 صباحاً) */
    var isOpen = OPEN_HOUR > CLOSE_HOUR
      ? (h >= OPEN_HOUR || h < CLOSE_HOUR)
      : (h >= OPEN_HOUR && h < CLOSE_HOUR);
    el.classList.toggle('open', isOpen);
    el.classList.toggle('closed', !isOpen);
    var txt = el.querySelector('.st-text');
    if (txt) {
      txt.textContent = isOpen
        ? 'مفتوح الآن للطلبات حتى 4 ص'
        : 'مغلق حالياً — نفتح 1 مساءً';
    }
  }

  /* ---------- مشاركة السلة بين الصحاب (Share Cart) ---------- */
  function encodeCartToParam() {
    var payload = [];
    orderedLineKeys().forEach(function (lk) {
      var en = cart[lk];
      var idx = ORDER.indexOf(en.baseKey);
      if (idx < 0) return;
      var item = [idx, en.qty];
      var hasAddons = en.addons && en.addons.length;
      var hasNote = !!en.note;
      if (hasAddons || hasNote) {
        item.push(hasAddons ? en.addons.map(function (a) { return a.name; }) : []);
        if (hasNote) item.push(en.note);
      }
      payload.push(item);
    });
    if (!payload.length) return '';
    var json = JSON.stringify(payload);
    var b64 = btoa(unescape(encodeURIComponent(json)))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return b64;
  }

  function decodeCartFromParam(str) {
    try {
      var pad = str.replace(/-/g, '+').replace(/_/g, '/');
      while (pad.length % 4) pad += '=';
      var json = decodeURIComponent(escape(atob(pad)));
      var arr = JSON.parse(json);
      if (!Array.isArray(arr)) return null;
      var out = {};
      arr.forEach(function (row) {
        if (!Array.isArray(row) || row.length < 2) return;
        var baseKey = ORDER[row[0]];
        var qty = Math.max(1, Math.min(99, parseInt(row[1], 10) || 1));
        if (!baseKey || !REG[baseKey] || REG[baseKey].soldOut) return;
        var addons = [];
        if (Array.isArray(row[2])) {
          row[2].forEach(function (an) {
            if (EXTRAS_MAP[an] && !EXTRAS_MAP[an].soldOut) {
              addons.push({ name: EXTRAS_MAP[an].name, price: EXTRAS_MAP[an].price });
            }
          });
        }
        var note = typeof row[3] === 'string' ? row[3].slice(0, 140) : '';
        var lk = makeCustomLineKey(baseKey, addons, note);
        out[lk] = { baseKey: baseKey, qty: qty, addons: addons, note: note };
      });
      return Object.keys(out).length ? out : null;
    } catch (e) {
      return null;
    }
  }

  function shareCurrentCart() {
    var code = encodeCartToParam();
    if (!code) return;
    var url = location.origin + location.pathname + '?cart=' + code;
    if (navigator.share) {
      navigator.share({
        title: 'طلب من مشويات الباشا',
        text: 'افتح الرابط ده وزوّد أصنافك على طلبنا من مشويات الباشا 🍖',
        url: url
      }).catch(function () { /* user cancelled */ });
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () {
        showToast('تم نسخ رابط الطلب! ابعته لصحابك يزودوا عليه 🔗');
      }).catch(function () { fallbackCopy(url); });
    } else {
      fallbackCopy(url);
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); showToast('تم نسخ رابط الطلب! ابعته لصحابك 🔗'); }
    catch (e) { showToast('انسخ الرابط من شريط العنوان'); }
    ta.remove();
  }

  function checkSharedCart() {
    if (!('URLSearchParams' in window)) return;
    var params = new URLSearchParams(location.search);
    var code = params.get('cart');
    if (!code) return;
    var incoming = decodeCartFromParam(code);
    /* تنظيف الرابط من الـ query عشان لو عمل Refresh ميتكررش */
    try {
      params.delete('cart');
      var cleanUrl = location.pathname + (params.toString() ? '?' + params.toString() : '') + location.hash;
      history.replaceState(null, '', cleanUrl);
    } catch (e) { /* ignore */ }
    if (!incoming) return;

    var count = Object.keys(incoming).reduce(function (s, k) { return s + incoming[k].qty; }, 0);
    if (!totals().c) {
      cart = incoming;
      save(); renderAllQty(); refresh();
      openDrawer();
      showToast('تم فتح طلب صاحبك (' + count + ' أصناف) — تقدر تزود عليه 🎉');
      return;
    }

    var banner = $('#sharedBanner');
    if (!banner) return;
    $('#sbText').textContent = 'صاحبك شاركك طلب فيه ' + count + ' أصناف — تحب تدمجه مع طلبك الحالي؟';
    banner.hidden = false;

    function closeBanner() { banner.hidden = true; }
    $('#sbMerge').onclick = function () {
      Object.keys(incoming).forEach(function (lk) {
        if (cart[lk]) cart[lk].qty = Math.min(99, cart[lk].qty + incoming[lk].qty);
        else cart[lk] = incoming[lk];
      });
      save(); renderAllQty(); refresh(); closeBanner(); openDrawer();
      showToast('تم دمج الطلبين بنجاح ✓');
    };
    $('#sbReplace').onclick = function () {
      cart = incoming;
      save(); renderAllQty(); refresh(); closeBanner(); openDrawer();
      showToast('تم استبدال السلة بالطلب المشترك ✓');
    };
    $('#sbCancel').onclick = closeBanner;
  }

  /* ---------- تحديث الأسعار والتوفر من Google Sheets (اختياري) ---------- */
  function parseCSV(text) {
    var rows = [], row = [], cur = '', inQuotes = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i], next = text[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') { cur += '"'; i++; }
        else if (ch === '"') inQuotes = false;
        else cur += ch;
      } else {
        if (ch === '"') inQuotes = true;
        else if (ch === ',') { row.push(cur.trim()); cur = ''; }
        else if (ch === '\n' || ch === '\r') {
          if (ch === '\r' && next === '\n') i++;
          row.push(cur.trim());
          if (row.some(function (c) { return c !== ''; })) rows.push(row);
          row = []; cur = '';
        } else cur += ch;
      }
    }
    if (cur.length || row.length) {
      row.push(cur.trim());
      if (row.some(function (c) { return c !== ''; })) rows.push(row);
    }
    return rows;
  }

  function applySheetRows(csvText) {
    var rows = parseCSV(csvText);
    if (rows.length < 2) return false;
    var headers = rows[0].map(function (h) { return norm(h); });
    var idxName = headers.findIndex(function (h) { return h === 'name' || h === 'الصنف' || h === 'الاسم'; });
    var idxSize = headers.findIndex(function (h) { return h === 'size' || h === 'الحجم' || h === 'النوع'; });
    var idxPrice = headers.findIndex(function (h) { return h === 'price' || h === 'السعر'; });
    var idxAvail = headers.findIndex(function (h) { return h === 'available' || h === 'متاح' || h === 'الحاله'; });
    if (idxName < 0) return false;

    var updates = {};
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i];
      var nm = norm(r[idxName] || '');
      if (!nm) continue;
      var sz = idxSize >= 0 ? norm(r[idxSize] || '') : '';
      var pr = idxPrice >= 0 ? parseFloat(r[idxPrice]) : NaN;
      var avRaw = idxAvail >= 0 ? norm(r[idxAvail] || '') : '';
      var soldOut = (avRaw === '0' || avRaw === 'false' || avRaw === 'no' || avRaw === 'لا' || avRaw === 'غير متاح' || avRaw === 'خلص');
      updates[nm + '|' + sz] = { price: isNaN(pr) ? null : pr, soldOut: idxAvail >= 0 ? soldOut : null };
    }

    var changed = false;
    MENU.forEach(function (sec) {
      sec.groups.forEach(function (g) {
        g.items.forEach(function (it) {
          var nm = norm(it.n);
          var whole = updates[nm + '|'];
          if (whole) {
            if (whole.soldOut !== null && !!it.soldOut !== whole.soldOut) {
              it.soldOut = whole.soldOut; changed = true;
            }
            if (whole.price !== null && !it.s && it.p !== whole.price) {
              it.p = whole.price; changed = true;
            }
          }
          if (it.s) {
            it.s.forEach(function (x) {
              var u = updates[nm + '|' + norm(x[0])];
              if (u && u.price !== null && x[1] !== u.price) {
                x[1] = u.price; changed = true;
              }
            });
          }
        });
      });
    });
    return changed;
  }

  function syncGoogleSheet() {
    if (!GOOGLE_SHEET_CSV_URL) return;
    /* أولاً: تطبيق آخر نسخة مخزنة فوراً */
    try {
      var cached = localStorage.getItem(STORE_SHEET);
      if (cached && applySheetRows(cached)) {
        render(); renderAllQty(); refresh(); setupReveal(); setupNav();
      }
    } catch (e) { /* ignore */ }

    /* ثانياً: تحديث من الإنترنت في الخلفية */
    fetch(GOOGLE_SHEET_CSV_URL, { cache: 'no-store' })
      .then(function (res) { return res.ok ? res.text() : Promise.reject(); })
      .then(function (csv) {
        try { localStorage.setItem(STORE_SHEET, csv); } catch (e) { /* ignore */ }
        if (applySheetRows(csv)) {
          render(); load(); renderAllQty(); refresh(); setupReveal(); setupNav(); applyFilters();
        }
      })
      .catch(function () { /* fallback تلقائي لـ menu-data.js */ });
  }

  /* ---------- PWA (Service Worker + زر التثبيت) ---------- */
  function setupPWA() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () { /* ignore */ });
      });
    }

    var deferredPrompt = null;
    var installBtn = $('#installPwaBtn');
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredPrompt = e;
      if (installBtn) installBtn.hidden = false;
    });
    if (installBtn) {
      installBtn.addEventListener('click', function () {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then(function () {
          deferredPrompt = null;
          installBtn.hidden = true;
        });
      });
    }
    window.addEventListener('appinstalled', function () {
      if (installBtn) installBtn.hidden = true;
      showToast('تم تثبيت تطبيق مشويات الباشا بنجاح 📲');
    });
  }

  /* ---------- صوت الإضافة ---------- */
  var soundOn = true;
  try { soundOn = localStorage.getItem('elbasha_sound') !== '0'; } catch (e) { /* ignore */ }
  var pool = [], poolIdx = 0, actx = null;

  function initSound() {
    var base = document.getElementById('addSfx');
    if (!base) return;
    for (var i = 0; i < 3; i++) {
      var a = base.cloneNode(true);
      a.volume = 0.65;
      pool.push(a);
    }
  }

  function synthAdd() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      actx = actx || new AC();
      if (actx.state === 'suspended') actx.resume();
      var t0 = actx.currentTime;
      [[880, 0, 0.11], [1318.5, 0.055, 0.17]].forEach(function (n) {
        var o = actx.createOscillator(), g = actx.createGain();
        o.type = 'triangle';
        o.frequency.value = n[0];
        g.gain.setValueAtTime(0.0001, t0 + n[1]);
        g.gain.exponentialRampToValueAtTime(0.22, t0 + n[1] + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + n[1] + n[2]);
        o.connect(g); g.connect(actx.destination);
        o.start(t0 + n[1]); o.stop(t0 + n[1] + n[2] + 0.03);
      });
    } catch (e) { /* ignore */ }
  }

  function playAdd() {
    if (!soundOn) return;
    if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { /* ignore */ } }
    if (pool.length) {
      var a = pool[poolIdx++ % pool.length];
      try {
        a.currentTime = 0;
        var p = a.play();
        if (p && p.catch) p.catch(synthAdd);
        return;
      } catch (e) { /* ignore */ }
    }
    synthAdd();
  }

  function announce(txt) {
    var el = $('#live');
    if (el) el.textContent = txt;
  }

  function setupSoundToggle() {
    var b = $('#soundToggle');
    if (!b) return;
    function paint() {
      b.textContent = soundOn ? '🔊' : '🔇';
      b.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
      b.title = soundOn ? 'صوت الإضافة شغال' : 'صوت الإضافة مقفول';
      b.classList.toggle('off', !soundOn);
    }
    b.addEventListener('click', function () {
      soundOn = !soundOn;
      try { localStorage.setItem('elbasha_sound', soundOn ? '1' : '0'); } catch (e) { /* ignore */ }
      paint();
      if (soundOn) playAdd();
    });
    paint();
  }

  /* ---------- البحث + فلتر المفضلة ---------- */
  function norm(s) {
    return String(s).toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function applyFilters() {
    var input = $('#search'), clearBtn = $('#searchClear'), info = $('#searchInfo'), none = $('#noResults');
    var q = input ? norm(input.value) : '';
    var shown = 0;
    document.querySelectorAll('.sec').forEach(function (sec) {
      var secShown = 0;
      sec.querySelectorAll('.card').forEach(function (c) {
        var id = c.getAttribute('data-item-id');
        var okFav = !favFilterOn || !!favs[id];
        var okQ = !q || norm(c.textContent).indexOf(q) > -1;
        var ok = okFav && okQ;
        c.hidden = !ok;
        if (ok) { secShown++; c.classList.add('in'); }
      });
      sec.querySelectorAll('.row').forEach(function (r) {
        var id = r.getAttribute('data-item-id');
        var okFav = !favFilterOn || !!favs[id];
        var okQ = !q || norm(r.textContent).indexOf(q) > -1;
        var ok = okFav && okQ;
        r.hidden = !ok;
        if (ok) secShown++;
      });
      sec.querySelectorAll('.group').forEach(function (g) {
        g.hidden = !g.querySelector('.card:not([hidden]), .row:not([hidden])');
      });
      sec.hidden = !secShown;
      if (secShown) {
        var sh = sec.querySelector('.sec-head');
        if (sh) sh.classList.add('in');
      }
      shown += secShown;
    });
    if (clearBtn && input) clearBtn.hidden = !input.value;
    if (none) {
      none.hidden = shown > 0;
      none.textContent = favFilterOn && !q
        ? 'مفيش أصناف في المفضلة لسه. اضغط على علامة ♡ على أي صنف تحبه.'
        : 'مفيش صنف بالاسم ده. جرّب كلمة تانية أو امسح البحث.';
    }
    if (info) {
      info.hidden = !q && !favFilterOn;
      if (favFilterOn && q) info.textContent = 'في المفضلة — نتيجة البحث: ' + shown + ' صنف';
      else if (favFilterOn) info.textContent = 'المفضلة: ' + shown + ' صنف';
      else if (q) info.textContent = 'نتيجة البحث: ' + shown + ' صنف';
      else info.textContent = '';
    }
  }

  function setupSearch() {
    var input = $('#search'), clearBtn = $('#searchClear');
    if (!input) return;
    var timer = 0;

    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(applyFilters, 120);
    });
    clearBtn.addEventListener('click', function () {
      input.value = '';
      applyFilters();
      input.focus();
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { input.value = ''; applyFilters(); }
    });
  }

  /* ---------- صورة الصنف بالحجم الكبير ---------- */
  function setupLightbox() {
    var lb = $('#lightbox');
    if (!lb) return;
    var img = lb.querySelector('img'), closeBtn = $('#lbClose');

    function close() {
      lb.classList.remove('open');
      lb.setAttribute('aria-hidden', 'true');
      if (!drawer.classList.contains('open') && (!cmWrap || !cmWrap.classList.contains('open'))) {
        document.body.classList.remove('noscroll');
      }
    }
    document.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('.card-media img, .row-thumb') : null;
      if (!t) return;
      img.src = t.getAttribute('src');
      img.alt = t.getAttribute('alt') || '';
      lb.classList.add('open');
      lb.setAttribute('aria-hidden', 'false');
      document.body.classList.add('noscroll');
    });
    lb.addEventListener('click', close);
    if (closeBtn) closeBtn.addEventListener('click', close);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && lb.classList.contains('open')) close();
    });
  }

  /* ---------- رجوع لأول الصفحة ---------- */
  function setupTop() {
    var b = $('#toTop');
    if (!b) return;
    var on = false;
    function check() {
      var show = window.scrollY > 700;
      if (show !== on) { on = show; b.classList.toggle('show', show); }
    }
    window.addEventListener('scroll', check, { passive: true });
    b.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
    check();
  }

  /* ---------- drawer ---------- */
  function openDrawer() {
    lastFocus = document.activeElement;
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    document.body.classList.add('noscroll');
    setTimeout(function () { $('#dClose').focus(); }, 60);
  }
  function closeDrawer() {
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('noscroll');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  $('#openCart').addEventListener('click', openDrawer);
  $('#dClose').addEventListener('click', closeDrawer);
  $('#dBackdrop').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', function (e) {
    if (!drawer.classList.contains('open')) return;
    if (e.key === 'Escape') { closeDrawer(); return; }
    if (e.key === 'Tab') {
      var f = Array.prototype.filter.call(
        drawer.querySelectorAll('button:not([disabled]), input, textarea'),
        function (x) { return x.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  function getType() {
    var r = document.querySelector('input[name="otype"]:checked');
    return r ? r.value : 'استلام من المطعم';
  }
  document.querySelectorAll('input[name="otype"]').forEach(function (r) {
    r.addEventListener('change', function () {
      var d = getType() === 'توصيل';
      $('#fAddr').hidden = !d;
      if (d) $('#fAddr').focus();
      $('#err').textContent = '';
      saveCustomer();
    });
  });

  var clearArmed = false, clearTimer = 0;
  $('#clearCart').addEventListener('click', function () {
    var btn = this;
    if (!clearArmed) {
      clearArmed = true; btn.textContent = 'اضغط مرة أخرى للتأكيد';
      clearTimer = setTimeout(function () { clearArmed = false; btn.textContent = 'تفريغ الطلب'; }, 3000);
      return;
    }
    clearTimeout(clearTimer); clearArmed = false; btn.textContent = 'تفريغ الطلب';
    cart = {};
    save(); renderAllQty(); refresh();
  });

  /* ---------- whatsapp message ---------- */
  function buildMsg() {
    var type = getType(), name = $('#fName').value.trim(), addr = $('#fAddr').value.trim(), note = $('#fNote').value.trim();
    var L = ['طلب جديد من منيو مشويات الباشا', ''];
    if (name) L.push('الاسم: ' + name);
    L.push('نوع الطلب: ' + type);
    if (type === 'توصيل') L.push('العنوان: ' + addr);
    L.push('', 'الأصناف:');
    var i = 0;
    orderedLineKeys().forEach(function (lk) {
      var en = cart[lk];
      var r = REG[en.baseKey];
      var up = unitPrice(en);
      i++;
      L.push(i + '- ' + r.label + ' × ' + en.qty + ' = ' + (en.qty * up) + ' جنيه');
      if (en.addons && en.addons.length) {
        L.push('   + إضافات: ' + en.addons.map(function (a) { return a.name + ' (+' + a.price + ')'; }).join('، '));
      }
      if (en.note) {
        L.push('   • ملاحظة: ' + en.note);
      }
    });
    L.push('', 'الإجمالي: ' + totals().t + ' جنيه');
    if (type === 'توصيل') L.push('(بدون رسوم التوصيل)');
    if (note) L.push('', 'ملاحظات: ' + note);
    return L.join('\n');
  }
  window.__buildMsg = buildMsg; /* للاختبار فقط */

  function openWhatsApp() {
    var url = 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(buildMsg());
    var a = document.createElement('a');
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    document.body.appendChild(a); a.click(); a.remove();
  }

  $('#sendWa').addEventListener('click', function () {
    if (!totals().c) return;
    var err = $('#err');
    if (getType() === 'توصيل' && !$('#fAddr').value.trim()) {
      err.textContent = 'من فضلك اكتب العنوان للتوصيل';
      $('#fAddr').focus();
      return;
    }
    err.textContent = '';
    saveCustomer();
    saveLastOrder();
    openWhatsApp();
  });

  var shareBtn = $('#shareCart');
  if (shareBtn) shareBtn.addEventListener('click', shareCurrentCart);
  var reorderTopBtn = $('#reorderTopBtn');
  if (reorderTopBtn) reorderTopBtn.addEventListener('click', restoreLastOrder);
  var reorderEmptyBtn = $('#reorderEmptyBtn');
  if (reorderEmptyBtn) reorderEmptyBtn.addEventListener('click', restoreLastOrder);

  /* ---------- reveal + price count-up ---------- */
  function countUp(el) {
    var to = +el.getAttribute('data-v');
    if (reduce || !to) return;
    var t0 = performance.now(), dur = 800;
    el.textContent = '0';
    (function step(t) {
      var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(to * e);
      if (k < 1) requestAnimationFrame(step); else el.textContent = to;
    })(t0);
  }
  function setupReveal() {
    var els = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) {
      els.forEach(function (e) { e.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add('in');
        en.target.querySelectorAll('.num').forEach(countUp);
        io.unobserve(en.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    els.forEach(function (e) { io.observe(e); });
  }

  /* ---------- active section in nav ---------- */
  function setupNav() {
    var chips = {}, lockUntil = 0, current = null;
    document.querySelectorAll('.chip[data-id]').forEach(function (c) { chips[c.getAttribute('data-id')] = c; });

    var favChip = $('#favChip');
    if (favChip) {
      favChip.addEventListener('click', function () {
        favFilterOn = !favFilterOn;
        updateFavChip();
        applyFilters();
        if (favFilterOn) {
          var m = $('#menu');
          if (m) m.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
        }
      });
    }

    function activate(id) {
      if (id === current) return;
      current = id;
      Object.keys(chips).forEach(function (k) {
        var on = k === id;
        chips[k].classList.toggle('active', on);
        if (on) chips[k].setAttribute('aria-current', 'true'); else chips[k].removeAttribute('aria-current');
      });
      if (chips[id]) {
        var c = chips[id], tr = c.parentNode;
        var delta = (c.getBoundingClientRect().left + c.offsetWidth / 2) - (tr.getBoundingClientRect().left + tr.clientWidth / 2);
        tr.scrollBy({ left: delta, behavior: reduce ? 'auto' : 'smooth' });
      }
    }

    document.querySelectorAll('.chip[data-id]').forEach(function (c) {
      c.addEventListener('click', function () {
        if (favFilterOn) {
          favFilterOn = false;
          updateFavChip();
          applyFilters();
        }
        lockUntil = Date.now() + 900;
        activate(c.getAttribute('data-id'));
      });
    });

    if (!('IntersectionObserver' in window)) return;
    var so = new IntersectionObserver(function (entries) {
      if (Date.now() < lockUntil || favFilterOn) return;
      entries.forEach(function (en) { if (en.isIntersecting) activate(en.target.id); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll('.sec').forEach(function (s) { so.observe(s); });

    var hero = $('#top');
    if (hero) new IntersectionObserver(function (en) {
      if (en[0].isIntersecting && Date.now() >= lockUntil) {
        current = null;
        Object.keys(chips).forEach(function (k) { chips[k].classList.remove('active'); chips[k].removeAttribute('aria-current'); });
      }
    }, { threshold: 0.6 }).observe(hero);
  }

  /* ---------- scroll progress ---------- */
  function setupProgress() {
    var pbar = $('#progress'), main = $('#menu'), ticking = false;
    function update() {
      var r = main.getBoundingClientRect(), total = r.height - window.innerHeight;
      var p = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0;
      pbar.style.transform = 'scaleX(' + p + ')';
      ticking = false;
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  /* ---------- sparks (light canvas particles) ---------- */
  function sparks(canvas, count) {
    if (!canvas || reduce || !canvas.getContext) return;
    var ctx = canvas.getContext('2d'), w = 0, h = 0, ps = [], raf = 0, visible = false;

    function size() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function make(init) {
      return {
        x: Math.random() * w, y: init ? Math.random() * h : h + 10,
        r: Math.random() * 1.5 + 0.5, vy: Math.random() * 0.55 + 0.25,
        ph: Math.random() * 6.28, life: init ? Math.random() * 200 : 0,
        max: 220 + Math.random() * 220, hue: 28 + Math.random() * 20
      };
    }
    function init() { size(); ps = []; for (var i = 0; i < count; i++) ps.push(make(true)); }
    function frame() {
      if (!visible) return;
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < ps.length; i++) {
        var p = ps[i];
        p.y -= p.vy; p.life++;
        p.x += Math.sin(p.ph + p.life * 0.02) * 0.3;
        if (p.life > p.max || p.y < -10) { ps[i] = make(false); continue; }
        var a = Math.sin(Math.PI * p.life / p.max) * 0.85;
        ctx.beginPath();
        ctx.fillStyle = 'hsla(' + p.hue + ',100%,60%,' + a.toFixed(3) + ')';
        ctx.arc(p.x, p.y, p.r, 0, 6.283);
        ctx.fill();
      }
      raf = requestAnimationFrame(frame);
    }
    init();
    window.addEventListener('resize', function () { size(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) {
        var v = en[0].isIntersecting;
        if (v && !visible) { visible = true; raf = requestAnimationFrame(frame); }
        else if (!v) { visible = false; cancelAnimationFrame(raf); }
      }).observe(canvas);
    }
  }

  /* ---------- general whatsapp button ---------- */
  function setupWhatsApp() {
    var a = $('#waBtn');
    if (a) a.href = 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent('مرحبا مشويات الباشا، أريد الحجز / الطلب');
  }

  /* ---------- الشريط المتحرك ---------- */
  function setupMarquee() {
    var nav = $('#catnav');
    if (!nav || !MENU.length) return;
    var mq = document.createElement('div');
    mq.className = 'marquee';
    mq.setAttribute('aria-hidden', 'true');
    mq.dir = 'ltr';
    var seq = MENU.map(function (s2) { return '<span>' + esc(s2.title) + '</span><i>\u2726</i>'; }).join('');
    mq.innerHTML = '<div class="marquee-track">' + seq + seq + '</div>';
    nav.parentNode.insertBefore(mq, nav);
  }

  /* ---------- سهم زرار الاستكشاف ---------- */
  function setupCtaArrow() {
    var cta = $('.cta');
    if (cta && !cta.querySelector('.cta-arrow')) {
      cta.insertAdjacentHTML('beforeend', '<span class="cta-arrow" aria-hidden="true">\u2304</span>');
    }
  }

  /* ---------- ميلان الكروت (ديسكتوب فقط) ---------- */
  function setupTilt() {
    if (reduce || !window.matchMedia || !matchMedia('(pointer: fine)').matches) return;
    document.querySelectorAll('.card').forEach(function (card) {
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        card.style.setProperty('--ry', (px * 5).toFixed(2) + 'deg');
        card.style.setProperty('--rx', (-py * 5).toFixed(2) + 'deg');
      });
      card.addEventListener('pointerleave', function () {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });
    });
  }

  /* ---------- go ---------- */
  loadFavs();
  render();
  setupMarquee();
  setupCtaArrow();
  setupTilt();
  load();
  loadCustomer();
  setupCustomerMemory();
  setupCustomModal();
  renderAllQty();
  refresh();
  checkSharedCart();
  updateStoreStatus();
  setInterval(updateStoreStatus, 60000);
  setupPWA();
  setupReveal();
  setupNav();
  setupProgress();
  setupWhatsApp();
  setupSearch();
  setupLightbox();
  setupTop();
  setupSoundToggle();
  initSound();
  syncGoogleSheet();
  var small = window.matchMedia && matchMedia('(max-width: 640px)').matches;
  sparks($('#sparks-hero'), small ? 20 : 36);
  sparks($('#sparks-foot'), small ? 12 : 22);
})();
