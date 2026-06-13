/* 랜덤 식단 룰렛 — 상태관리 · 룰렛 · localStorage (바닐라 JS) */
(function () {
  "use strict";

  // ---- 상수 ----
  var KEYS = {
    menus: "mealRoulette.menus",
    history: "mealRoulette.history",
    settings: "mealRoulette.settings",
  };
  var CATEGORIES = ["한식", "일식", "양식"];
  var HISTORY_LIMIT = 50;
  var PALETTE = ["#ff8a5b", "#ffc15b", "#57c08a", "#5b9bff", "#a785ff", "#ff6b9d"];

  var SEED_MENUS = [
    { category: "한식", names: ["김치찌개", "비빔밥", "제육볶음", "순두부찌개"] },
    { category: "일식", names: ["초밥", "라멘", "돈카츠", "우동"] },
    { category: "양식", names: ["파스타", "스테이크", "햄버거", "피자"] },
  ];

  // ---- 상태 ----
  var menus = [];
  var history = [];
  var settings = { categoryFilter: "전체", excludeRecent: false, excludeRecentN: 3 };
  var candidates = []; // 현재 룰렛에 그려진 후보
  var currentRotation = 0; // 누적 회전각(라디안)
  var isSpinning = false;

  // ---- DOM ----
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $("wheel");
  var ctx = canvas.getContext("2d");
  var spinBtn = $("spinBtn");
  var hintEl = $("hint");
  var banner = $("resultBanner");
  var menuListEl = $("menuList");
  var historyListEl = $("historyList");
  var menuCountEl = $("menuCount");
  var filterEl = $("categoryFilter");
  var excludeChk = $("excludeRecent");
  var excludeNInput = $("excludeRecentN");

  // ---- localStorage ----
  function load(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }
  function save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      /* 저장 실패는 조용히 무시 (시크릿 모드 등) */
    }
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function seedMenus() {
    var list = [];
    SEED_MENUS.forEach(function (group) {
      group.names.forEach(function (name) {
        list.push({ id: uid(), name: name, category: group.category });
      });
    });
    return list;
  }

  function init() {
    var storedMenus = load(KEYS.menus, null);
    menus = Array.isArray(storedMenus) ? storedMenus : seedMenus();
    history = load(KEYS.history, []);
    if (!Array.isArray(history)) history = [];
    var s = load(KEYS.settings, null);
    if (s && typeof s === "object") {
      settings.categoryFilter = s.categoryFilter || "전체";
      settings.excludeRecent = !!s.excludeRecent;
      settings.excludeRecentN = clampN(s.excludeRecentN);
    }
    save(KEYS.menus, menus); // 첫 시딩 영속화

    // 컨트롤 초기 상태 반영
    excludeChk.checked = settings.excludeRecent;
    excludeNInput.value = settings.excludeRecentN;
    setActiveFilterButton();

    bindEvents();
    render();
  }

  function clampN(v) {
    var n = parseInt(v, 10);
    if (isNaN(n)) n = 3;
    return Math.max(1, Math.min(20, n));
  }

  // ---- 후보 산출 ----
  function computeCandidates() {
    var list = menus.filter(function (m) {
      return settings.categoryFilter === "전체" || m.category === settings.categoryFilter;
    });
    var note = "";
    if (settings.excludeRecent && list.length) {
      var recent = {};
      history.slice(0, settings.excludeRecentN).forEach(function (h) { recent[h.name] = true; });
      var filtered = list.filter(function (m) { return !recent[m.name]; });
      if (filtered.length) {
        list = filtered;
      } else {
        note = "최근 제외 조건 때문에 후보가 없어, 이번엔 제외를 무시했어요.";
      }
    }
    return { list: list, note: note };
  }

  // ---- 룰렛 그리기 ----
  function drawWheel(rotation) {
    var size = canvas.width;
    var cx = size / 2;
    var cy = size / 2;
    var radius = size / 2 - 6;
    ctx.clearRect(0, 0, size, size);

    var n = candidates.length;
    if (n === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = "#eee7da";
      ctx.fill();
      ctx.fillStyle = "#8a8a8a";
      ctx.font = "15px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("메뉴 없음", cx, cy);
      return;
    }

    var seg = (Math.PI * 2) / n;
    for (var i = 0; i < n; i++) {
      var start = i * seg + rotation;
      var end = start + seg;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, start, end);
      ctx.closePath();
      ctx.fillStyle = PALETTE[i % PALETTE.length];
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.6)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // 라벨
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start + seg / 2);
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#fff";
      ctx.font = "bold 13px 'Apple SD Gothic Neo', sans-serif";
      ctx.fillText(truncate(candidates[i].name, 6), radius - 14, 0);
      ctx.restore();
    }

    // 중앙 허브
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.strokeStyle = "#e7e3da";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function truncate(str, max) {
    return str.length > max ? str.slice(0, max - 1) + "…" : str;
  }

  // ---- 스핀 ----
  function spin() {
    if (isSpinning) return;
    var c = computeCandidates();
    candidates = c.list;
    if (!candidates.length) return;

    isSpinning = true;
    spinBtn.disabled = true;
    banner.hidden = true;
    hintEl.textContent = "";

    var n = candidates.length;
    var seg = (Math.PI * 2) / n;
    var winner = Math.floor(Math.random() * n);
    var pointer = -Math.PI / 2; // 12시 방향
    // 당첨 세그먼트 중앙이 포인터에 오도록 하는 회전각(모듈러)
    var targetMod = pointer - (winner + 0.5) * seg;
    var fullTurns = Math.PI * 2 * 5;
    var minRotation = currentRotation + fullTurns;
    var finalRotation = targetMod;
    finalRotation += Math.ceil((minRotation - finalRotation) / (Math.PI * 2)) * (Math.PI * 2);

    var from = currentRotation;
    var delta = finalRotation - from;
    var duration = 3500;
    var startTime = performance.now();

    function frame(now) {
      var t = Math.min((now - startTime) / duration, 1);
      var eased = 1 - Math.pow(1 - t, 3); // ease-out-cubic
      drawWheel(from + delta * eased);
      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        currentRotation = finalRotation % (Math.PI * 2);
        finishSpin(candidates[winner]);
      }
    }
    requestAnimationFrame(frame);
  }

  function finishSpin(menu) {
    isSpinning = false;
    banner.textContent = "오늘은 🎉 " + menu.name + "!";
    banner.hidden = false;

    history.unshift({ name: menu.name, category: menu.category, ts: Date.now() });
    if (history.length > HISTORY_LIMIT) history = history.slice(0, HISTORY_LIMIT);
    save(KEYS.history, history);
    render();
  }

  // ---- 렌더링 ----
  function render() {
    var c = computeCandidates();
    candidates = c.list;

    if (!isSpinning) drawWheel(currentRotation);

    var canSpin = candidates.length > 0 && !isSpinning;
    spinBtn.disabled = !canSpin;
    if (!candidates.length) {
      hintEl.textContent = menus.length
        ? "이 카테고리에 메뉴가 없어요. 필터를 바꾸거나 메뉴를 추가하세요."
        : "메뉴를 추가하고 룰렛을 돌려보세요!";
    } else {
      hintEl.textContent = c.note;
    }

    renderMenuList();
    renderHistory();
  }

  function renderMenuList() {
    menuCountEl.textContent = "(" + menus.length + "개)";
    menuListEl.innerHTML = "";
    if (!menus.length) {
      menuListEl.appendChild(emptyRow("아직 메뉴가 없어요. 위에서 추가하세요."));
      return;
    }
    menus.forEach(function (m) {
      var li = document.createElement("li");

      var badge = document.createElement("span");
      badge.className = "badge " + m.category;
      badge.textContent = m.category;

      var name = document.createElement("span");
      name.className = "menu-name";
      name.textContent = m.name;

      var del = document.createElement("button");
      del.className = "del-btn";
      del.type = "button";
      del.setAttribute("aria-label", m.name + " 삭제");
      del.textContent = "×";
      del.addEventListener("click", function () { removeMenu(m.id); });

      li.appendChild(badge);
      li.appendChild(name);
      li.appendChild(del);
      menuListEl.appendChild(li);
    });
  }

  function renderHistory() {
    historyListEl.innerHTML = "";
    if (!history.length) {
      historyListEl.appendChild(emptyRow("아직 기록이 없어요."));
      return;
    }
    history.forEach(function (h) {
      var li = document.createElement("li");

      var badge = document.createElement("span");
      badge.className = "badge " + h.category;
      badge.textContent = h.category;

      var name = document.createElement("span");
      name.textContent = h.name;

      var when = document.createElement("span");
      when.className = "when";
      when.textContent = relativeTime(h.ts);

      li.appendChild(badge);
      li.appendChild(name);
      li.appendChild(when);
      historyListEl.appendChild(li);
    });
  }

  function emptyRow(text) {
    var li = document.createElement("li");
    li.className = "empty";
    li.textContent = text;
    return li;
  }

  function relativeTime(ts) {
    var diff = Date.now() - ts;
    var min = Math.floor(diff / 60000);
    if (min < 1) return "방금";
    if (min < 60) return min + "분 전";
    var hr = Math.floor(min / 60);
    if (hr < 24) return hr + "시간 전";
    var day = Math.floor(hr / 24);
    if (day < 7) return day + "일 전";
    var d = new Date(ts);
    return d.getMonth() + 1 + "/" + d.getDate();
  }

  // ---- 변경 액션 ----
  function addMenu(name, category) {
    name = name.trim();
    if (!name) return;
    if (CATEGORIES.indexOf(category) === -1) category = "한식";
    var dup = menus.some(function (m) { return m.name === name && m.category === category; });
    if (dup) {
      hintEl.textContent = "이미 있는 메뉴예요: " + name;
      return;
    }
    menus.push({ id: uid(), name: name, category: category });
    save(KEYS.menus, menus);
    render();
  }

  function removeMenu(id) {
    menus = menus.filter(function (m) { return m.id !== id; });
    save(KEYS.menus, menus);
    render();
  }

  function setActiveFilterButton() {
    var buttons = filterEl.querySelectorAll(".chip");
    for (var i = 0; i < buttons.length; i++) {
      var b = buttons[i];
      var on = b.getAttribute("data-category") === settings.categoryFilter;
      b.classList.toggle("is-active", on);
    }
  }

  // ---- 이벤트 ----
  function bindEvents() {
    spinBtn.addEventListener("click", spin);

    filterEl.addEventListener("click", function (e) {
      var btn = e.target.closest(".chip");
      if (!btn || isSpinning) return;
      settings.categoryFilter = btn.getAttribute("data-category");
      setActiveFilterButton();
      save(KEYS.settings, settings);
      render();
    });

    excludeChk.addEventListener("change", function () {
      settings.excludeRecent = excludeChk.checked;
      save(KEYS.settings, settings);
      render();
    });

    excludeNInput.addEventListener("change", function () {
      settings.excludeRecentN = clampN(excludeNInput.value);
      excludeNInput.value = settings.excludeRecentN;
      save(KEYS.settings, settings);
      render();
    });

    $("addForm").addEventListener("submit", function (e) {
      e.preventDefault();
      addMenu($("menuName").value, $("menuCategory").value);
      $("menuName").value = "";
      $("menuName").focus();
    });

    $("clearHistory").addEventListener("click", function () {
      if (!history.length) return;
      history = [];
      save(KEYS.history, history);
      render();
    });
  }

  init();
})();
