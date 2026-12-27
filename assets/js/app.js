(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const FRAMED = window.top !== window; // inside the claude.ai viewer printing is blocked
  const HIDDEN = ["ch24"]; // "רגע מזמנך!" removed from the site
  const CH = (window.CHAPTERS || []).filter(c => !HIDDEN.includes(c.id));
  const RULES = window.CALC_RULES || [];
  const I = window.I18N;
  let lang = "he";
  const t = (k, ...a) => { const v = (I[lang] && I[lang][k]) ?? I.he[k] ?? k; return typeof v === "function" ? v(...a) : v; };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const icon = n => `<span class="ico">${window.ICONS[n] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${window.ICONS[n]}</svg>` : ""}</span>`;
  function paintIcons(root = document) {
    $$("[data-icon]", root).forEach(el => {
      const n = el.getAttribute("data-icon");
      if (window.ICONS[n]) el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${window.ICONS[n]}</svg>`;
    });
  }

  /* ---------- plain-text index for search & summaries ---------- */
  const tmp = document.createElement("div");
  const plain = html => { if (!html) return ""; tmp.innerHTML = html.replace(/<\/(p|li|h[1-6]|td|th|tr|div|dt|dd|caption|blockquote)>|<br\s*\/?>/gi, "$& "); return tmp.textContent.replace(/\s+/g, " ").trim(); };
  const TXT = CH.map(c => ({ he: plain(c.html.he), am: plain(c.html.am) }));
  const firstSentence = (s, n = 120) => { if (!s) return ""; const cut = s.slice(0, n); return s.length > n ? cut.replace(/\s+\S*$/, "") + "…" : cut; };

  /* ---------- language ---------- */
  function setLang(l, animate) {
    lang = l === "am" ? "am" : "he";
    const html = document.documentElement;
    html.lang = lang; html.dir = lang === "he" ? "rtl" : "ltr";
    try { localStorage.setItem("lang", lang); } catch (e) {}
    document.title = t("docTitle");
    $$("[data-i18n]").forEach(el => { const v = t(el.dataset.i18n); if (typeof v === "string") el.textContent = v; });
    $$("[data-i18n-ph]").forEach(el => el.placeholder = t(el.dataset.i18nPh));
    $$("[data-i18n-alt]").forEach(el => el.alt = t(el.dataset.i18nAlt));
    $$("[data-i18n-aria]").forEach(el => el.setAttribute("aria-label", t(el.dataset.i18nAria)));
    $$(".lang button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
    renderFilters(); renderGrid(); doSearch(); renderMega();
    renderCalc(); if (lastResults) renderResults();
    if (readerIdx !== null) renderReader();
    updateSoundBtn();
    if (animate) { document.body.classList.remove("lang-anim"); void document.body.offsetWidth; document.body.classList.add("lang-anim"); }
  }
  $$(".lang button").forEach(b => b.addEventListener("click", () => { if (b.dataset.lang !== lang) setLang(b.dataset.lang, true); }));

  /* ---------- topics ---------- */
  let group = "all";
  const GROUPS = ["all", "start", "housing", "money", "work", "edu", "health", "other"];
  function renderFilters() {
    $("#filters").innerHTML = GROUPS.map(g => `<button type="button" role="tab" data-g="${g}" aria-selected="${g === group}">${esc(t("g_" + g))}</button>`).join("");
  }
  $("#filters").addEventListener("click", e => {
    const b = e.target.closest("button[data-g]"); if (!b) return;
    group = b.dataset.g; $("#search").value = ""; renderFilters(); renderGrid(); doSearch();
  });
  function renderGrid() {
    const list = CH.map((c, i) => ({ c, i })).filter(({ c }) => group === "all" || c.group === group);
    $("#grid").innerHTML = list.map(({ c, i }, k) => {
      const sum = firstSentence(TXT[i][lang] || TXT[i].he, 105);
      return `<button type="button" class="tile" data-open="${c.id}" style="animation-delay:${Math.min(k * 35, 500)}ms">
        <span class="tile__icon">${icon(c.icon)}</span>
        <h3>${esc(c.short[lang])}</h3>
        <p>${esc(sum)}</p>
        <span class="tile__go">${esc(t("readMore"))} ${icon(lang === "he" ? "chevron-left" : "chevron-right")}</span>
      </button>`;
    }).join("");
  }
  /* search */
  let searchTimer;
  $("#search").addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(doSearch, 160); });
  function doSearch() {
    const q = $("#search").value.trim();
    const box = $("#searchResults");
    if (q.length < 2) { box.hidden = true; $("#grid").hidden = false; return; }
    const ql = q.toLowerCase();
    const hits = [];
    CH.forEach((c, i) => {
      const langs = lang === "am" ? ["am", "he"] : ["he", "am"];
      for (const L of langs) {
        const s = TXT[i][L]; if (!s) continue;
        const p = s.toLowerCase().indexOf(ql);
        if (p >= 0) {
          let count = 0, x = -1; while ((x = s.toLowerCase().indexOf(ql, x + 1)) >= 0) count++;
          const a = Math.max(0, p - 70), b = Math.min(s.length, p + q.length + 110);
          const snip = (a > 0 ? "…" : "") + s.slice(a, b) + (b < s.length ? "…" : "");
          hits.push({ i, L, count, snip }); break;
        }
      }
    });
    hits.sort((x, y) => y.count - x.count);
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    box.innerHTML = `<p class="results__count">${esc(hits.length ? t("found", hits.length) : t("noResults"))}</p>` +
      hits.map(h => `<button type="button" class="hit" data-open="${CH[h.i].id}" data-lang-open="${h.L}" data-q="${esc(q)}">
        <b>${icon(CH[h.i].icon)} ${esc(CH[h.i].short[lang])}</b>
        <p lang="${h.L}" dir="${h.L === "he" ? "rtl" : "ltr"}">${esc(h.snip).replace(re, m => `<mark>${m}</mark>`)}</p></button>`).join("");
    box.hidden = false; $("#grid").hidden = true;
  }


  /* ---------- topics menu in header ---------- */
  const topicsItem = $("#topicsItem"), topicsLink = $("#topicsLink");
  const isDesktop = () => window.innerWidth > 1100;
  function renderMega() {
    const cols = GROUPS.filter(g => g !== "all").map(g => {
      const items = CH.filter(c => c.group === g);
      if (!items.length) return "";
      return `<div class="mega__col"><p class="mega__h">${esc(t("g_" + g))}</p><ul>${items.map(c =>
        `<li><a href="#${c.id}" data-open="${c.id}">${icon(c.icon)}<span>${esc(c.short[lang])}</span></a></li>`).join("")}</ul></div>`;
    }).join("");
    $("#mega").innerHTML = `<div class="wrap mega__inner"><div class="mega__grid">${cols}</div>
      <a class="mega__all" href="#topics" data-mega-all>${esc(t("allTopics"))} ${icon(lang === "he" ? "chevron-left" : "chevron-right")}</a></div>`;
  }
  let megaTimer, hoverOpenedAt = 0;
  function setMega(open) {
    clearTimeout(megaTimer);
    topicsItem.classList.toggle("open", open);
    topicsLink.setAttribute("aria-expanded", String(open));
  }
  topicsItem.addEventListener("mouseenter", () => { if (!isDesktop()) return; if (!topicsItem.classList.contains("open")) hoverOpenedAt = Date.now(); setMega(true); });
  topicsItem.addEventListener("mouseleave", () => { if (isDesktop()) megaTimer = setTimeout(() => setMega(false), 180); });
  topicsLink.addEventListener("click", e => {
    if (!isDesktop()) return; // mobile: the list is already shown inside the open menu
    e.preventDefault(); e.stopPropagation();
    const open = topicsItem.classList.contains("open");
    setMega(!open || Date.now() - hoverOpenedAt < 600); // a click right after hover-open keeps it open
  });
  topicsItem.addEventListener("focusout", e => { if (isDesktop() && !topicsItem.contains(e.relatedTarget)) setMega(false); });
  $("#mega").addEventListener("click", e => {
    if (e.target.closest("a")) { setMega(false); $("#nav").classList.remove("open"); $("#menuBtn").setAttribute("aria-expanded", "false"); }
  });
  document.addEventListener("click", e => { if (topicsItem.classList.contains("open") && !topicsItem.contains(e.target)) setMega(false); });

  /* ---------- reader ---------- */
  let readerIdx = null, readerQ = "", lastFocus = null, readerLang = "he";
  function openChapter(id, q, L) {
    const i = CH.findIndex(c => c.id === id); if (i < 0) return;
    if (L === "he" || L === "am") readerLang = L; else if (readerIdx === null) readerLang = lang;
    lastFocus = document.activeElement; readerIdx = i; readerQ = q || "";
    $("#reader").hidden = false; document.body.style.overflow = "hidden";
    renderReader(); $("#readerBody").scrollTop = 0;
    setTimeout(() => $("#reader [data-close].icon-btn").focus(), 50);
    if (location.hash !== "#" + id) history.replaceState(null, "", "#" + id);
  }
  function closeReader() {
    $("#reader").hidden = true; document.body.style.overflow = ""; readerIdx = null;
    history.replaceState(null, "", location.pathname + location.search);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function renderReader() {
    const c = CH[readerIdx], L = readerLang;
    const tr = (k, ...a) => { const v = (I[L] && I[L][k]) ?? I.he[k] ?? k; return typeof v === "function" ? v(...a) : v; };
    const panel = $("#readerPanel");
    panel.lang = L; panel.dir = L === "he" ? "rtl" : "ltr";
    $$(".rlang button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.rlang === L)));
    $("#readerIcon").innerHTML = window.ICONS[c.icon] ? `<svg viewBox="0 0 24 24">${window.ICONS[c.icon]}</svg>` : "";
    $("#readerTitle").textContent = c.title[L] || c.short[L] || c.title.he || c.short.he;
    const pg = c.page[L] || c.page.he;
    $("#readerPage").textContent = pg ? tr("page", pg) : "";
    $("#readerPrintT").textContent = tr("print");
    $("#reader .icon-btn[data-close]").setAttribute("aria-label", tr("close"));
    const hasMain = !!c.html[L];
    const shown = hasMain ? L : "he";
    $("#readerNote").textContent = !hasMain ? tr("noAm") : (L === "am" ? tr("noteHe") : "");
    $("#readerBody").innerHTML = `<div class="cols"><div class="col prose" lang="${shown}" dir="${shown === "he" ? "rtl" : "ltr"}">${c.html[shown]}</div></div>`;
    if (readerQ) highlight($("#readerBody"), readerQ);
    const prev = CH[readerIdx - 1], next = CH[readerIdx + 1];
    $("#readerPrev").style.visibility = prev ? "visible" : "hidden";
    $("#readerNext").style.visibility = next ? "visible" : "hidden";
    $("#readerPrevT").textContent = prev ? (prev.short[L] || prev.short.he) : "";
    $("#readerNextT").textContent = next ? (next.short[L] || next.short.he) : "";
  }
  function highlight(root, q) {
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = []; while (walker.nextNode()) if (re.test(walker.currentNode.nodeValue)) nodes.push(walker.currentNode);
    nodes.forEach(n => { const s = document.createElement("span"); s.innerHTML = esc(n.nodeValue).replace(re, m => `<mark>${m}</mark>`); n.replaceWith(s); });
    const m = $("mark", root); if (m) setTimeout(() => m.scrollIntoView({ block: "center" }), 80);
  }
  $$(".rlang button").forEach(b => b.addEventListener("click", () => {
    if (b.dataset.rlang === readerLang) return;
    readerLang = b.dataset.rlang; readerQ = ""; renderReader(); $("#readerBody").scrollTop = 0;
  }));
  $("#readerPrev").addEventListener("click", () => { if (readerIdx > 0) openChapter(CH[readerIdx - 1].id); });
  $("#readerNext").addEventListener("click", () => { if (readerIdx < CH.length - 1) openChapter(CH[readerIdx + 1].id); });
  $("#readerPrint").addEventListener("click", () => { document.body.classList.add("print-reader"); window.print(); setTimeout(() => document.body.classList.remove("print-reader"), 500); });
  $("#reader").addEventListener("click", e => { if (e.target.closest("[data-close]")) closeReader(); });
  document.addEventListener("click", e => {
    const o = e.target.closest("[data-open]");
    if (o) { e.preventDefault(); openChapter(o.dataset.open, o.dataset.q, o.dataset.langOpen); }
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") { if (topicsItem.classList.contains("open")) { setMega(false); topicsLink.focus(); } else if (!$("#intro").hidden) closeIntro(); else if (readerIdx !== null) closeReader(); }
    if (e.key === "Tab" && readerIdx !== null) { // focus trap
      const f = $$("#reader button, #reader a[href], #reader input").filter(x => x.offsetParent !== null);
      if (!f.length) return; const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ---------- calculator ---------- */
  const DEF = { years: 0, age: 30, gender: "m", family: "couple", kids: 2, kidsUnder6: false, housing: "center", work: "unemployed", income: "none",
    disability: false, pregnant: false, loneSoldier: false, scientist: false, entrepreneur: false, athleteArtist: false, foreignLicense: false, prisonerZion: false, hardship: false };
  let S = Object.assign({}, DEF);
  try { const saved = JSON.parse(localStorage.getItem("calc") || "null"); if (saved) S = Object.assign({}, DEF, saved); } catch (e) {}
  let step = 0, lastResults = null, resFilter = "all";
  const FLAGS = ["disability", "pregnant", "loneSoldier", "scientist", "entrepreneur", "athleteArtist", "foreignLicense", "prisonerZion", "hardship"];
  const radios = (name, opts) => `<div class="field"><div class="lbl" id="l_${name}">${esc(t("q_" + name))}</div><div class="choices" role="radiogroup" aria-labelledby="l_${name}">` +
    opts.map(o => `<label class="choice"><input type="radio" name="${name}" value="${o}" ${S[name] === o ? "checked" : ""}><span>${esc(t(name + "_" + o))}</span></label>`).join("") + `</div></div>`;
  const check = (name, label) => `<label class="choice choice--check"><input type="checkbox" name="${name}" ${S[name] ? "checked" : ""}><span>${esc(label)}</span></label>`;
  function renderCalc() {
    $("#steps").innerHTML = [1, 2, 3, 4].map((n, i) => `<li class="${i < step ? "done" : ""} ${i === step ? "cur" : ""}" data-step="${i}">${esc(t("step" + n))}</li>`).join("");
    const panes = [
      `<div class="field"><label for="f_years">${esc(t("q_years"))} <output id="o_years">${esc(t("yearsLabel", S.years))}</output></label><input type="range" id="f_years" name="years" min="0" max="20" step="1" value="${S.years}"></div>
       <div class="field"><label for="f_age">${esc(t("q_age"))} <output id="o_age">${S.age}</output></label><input type="range" id="f_age" name="age" min="16" max="95" step="1" value="${S.age}"></div>
       ${radios("gender", ["m", "f"])}`,
      `${radios("family", ["single", "couple", "single_parent"])}
       <div class="field"><div class="lbl">${esc(t("q_kids"))}</div><div class="stepper"><button type="button" data-kids="-1" aria-label="-">−</button><output id="o_kids">${S.kids}</output><button type="button" data-kids="1" aria-label="+">+</button></div></div>
       <div class="choices">${check("kidsUnder6", t("q_kidsUnder6"))}</div>
       ${radios("housing", ["center", "rent", "own", "public_wait"])}`,
      `${radios("work", ["employed", "self_employed", "unemployed", "student", "soldier", "retired", "not_working"])}
       ${radios("income", ["none", "low", "mid", "high"])}`,
      `<div class="field"><div class="lbl">${esc(t("q_flags"))}</div><div class="choices">${FLAGS.map(f => check(f, t("f_" + f))).join("")}</div></div>`
    ];
    $("#calcPanes").innerHTML = panes.map((p, i) => `<div class="pane ${i === step ? "on" : ""}" data-pane="${i}">${p}</div>`).join("");
    $("#prevStep").style.display = step === 0 ? "none" : "";
    $("#nextStep").style.display = step === 3 ? "none" : "";
    paintIcons($("#calcForm"));
  }
  function save() { try { localStorage.setItem("calc", JSON.stringify(S)); } catch (e) {} }
  try { const hot = window.claude && window.claude.hot; if (hot) { if (hot.data && hot.data.S) S = Object.assign({}, DEF, hot.data.S); hot.snapshot && hot.snapshot(() => ({ S })); } } catch (e) {}
  $("#calcForm").addEventListener("input", e => {
    const el = e.target; if (!el.name) return;
    if (el.type === "range") { S[el.name] = +el.value; const o = $("#o_" + el.name); if (o) o.textContent = el.name === "years" ? t("yearsLabel", S.years) : S[el.name]; }
    else if (el.type === "radio") S[el.name] = el.value;
    else if (el.type === "checkbox") S[el.name] = el.checked;
    save(); if (lastResults) compute(true);
  });
  $("#calcForm").addEventListener("click", e => {
    const k = e.target.closest("[data-kids]");
    if (k) { S.kids = Math.max(0, Math.min(12, S.kids + +k.dataset.kids)); $("#o_kids").textContent = S.kids; save(); if (lastResults) compute(true); }
    const st = e.target.closest("[data-step]");
    if (st) { step = +st.dataset.step; renderCalc(); }
  });
  $("#nextStep").addEventListener("click", () => { step = Math.min(3, step + 1); renderCalc(); });
  $("#prevStep").addEventListener("click", () => { step = Math.max(0, step - 1); renderCalc(); });
  $("#calcForm").addEventListener("submit", e => {
    e.preventDefault(); compute();
    if (window.innerWidth < 1020) $("#calcOut").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  const VARS = Object.keys(DEF);
  const fnCache = {};
  function evalWhen(w) {
    try { fnCache[w] = fnCache[w] || new Function(...VARS, `"use strict";return (${w});`); return !!fnCache[w](...VARS.map(k => S[k])); }
    catch (err) { console.warn("rule error", w, err); return false; }
  }
  const CAT_ICON = { money: "coins", housing: "house", education: "school", work: "briefcase-business", tax: "receipt-text", health: "heart-pulse", family: "baby", army: "shield", senior: "user-round", welfare: "hand-heart", other: "info" };
  const CAT_ORDER = ["money", "housing", "tax", "work", "education", "family", "health", "welfare", "army", "senior", "other"];
  function compute(quiet) {
    lastResults = RULES.filter(r => evalWhen(r.when)).sort((a, b) =>
      (a.level === "likely" ? 0 : 1) - (b.level === "likely" ? 0 : 1) || CAT_ORDER.indexOf(a.cat) - CAT_ORDER.indexOf(b.cat));
    if (!quiet) resFilter = "all";
    renderResults(quiet);
  }
  function renderResults(quiet) {
    const out = $("#calcOut"); out.classList.add("has");
    const cats = CAT_ORDER.filter(c => lastResults.some(r => r.cat === c));
    if (resFilter !== "all" && resFilter !== "likely" && !cats.includes(resFilter)) resFilter = "all";
    const list = lastResults.filter(r => resFilter === "all" || (resFilter === "likely" ? r.level === "likely" : r.cat === resFilter));
    const prof = [t("yearsLabel", S.years), `${t("q_age")}: ${S.age}`, t("family_" + S.family), `${t("kidsShort")}: ${S.kids}`, t("housing_" + S.housing), t("work_" + S.work), t("income_" + S.income)]
      .concat(FLAGS.filter(f => S[f]).map(f => t("f_" + f)));
    out.innerHTML = `
      <div class="res__head">
        <h3><span class="count">${lastResults.length}</span>${esc(t("resultsTitle", lastResults.length).replace(String(lastResults.length), "").trim())}</h3>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn btn--small btn--ghost-dark" id="resReset">${icon("rotate-ccw")}<span>${esc(t("reset"))}</span></button>
          ${FRAMED ? "" : `<button type="button" class="btn btn--small btn--primary" id="resPrint">${icon("printer")}<span>${esc(t("printResults"))}</span></button>`}
        </div>
      </div>
      <div class="res__profile" aria-label="${esc(t("summary"))}">${prof.map(p => `<span>${esc(p)}</span>`).join("")}</div>
      <div class="res__filters">
        <button type="button" data-rf="all" aria-pressed="${resFilter === "all"}">${esc(t("all"))} (${lastResults.length})</button>
        <button type="button" data-rf="likely" aria-pressed="${resFilter === "likely"}">${esc(t("onlyLikely"))} (${lastResults.filter(r => r.level === "likely").length})</button>
        ${cats.map(c => `<button type="button" data-rf="${c}" aria-pressed="${resFilter === c}">${esc(t("cat_" + c))} (${lastResults.filter(r => r.cat === c).length})</button>`).join("")}
      </div>
      <div class="res__list">${list.map((r, k) => {
        const ch = CH[r.chapter];
        return `<article class="right ${r.level}" style="animation-delay:${quiet ? 0 : Math.min(k * 45, 700)}ms">
          <header><span class="right__ic">${icon(CAT_ICON[r.cat] || "info")}</span>
            <div><h4>${esc(r.title[lang])}</h4>
              <span class="badge badge--${r.level}">${esc(t(r.level))}</span> <span class="badge badge--cat">${esc(t("cat_" + r.cat))}</span></div></header>
          <p>${esc(r.desc[lang])}</p>
          <dl>${r.period && r.period[lang] ? `<dt>${esc(t("period"))}</dt><dd>${esc(r.period[lang])}</dd>` : ""}
              ${r.action && r.action[lang] ? `<dt>${esc(t("action"))}</dt><dd>${esc(r.action[lang])}</dd>` : ""}</dl>
          ${ch ? `<button type="button" class="more" data-open="${ch.id}">${icon("book-open")} ${esc(t("readChapter"))}: ${esc(ch.short[lang])}</button>` : ""}
        </article>`; }).join("")}</div>`;
  }
  $("#calcOut").addEventListener("click", e => {
    const f = e.target.closest("[data-rf]"); if (f) { resFilter = f.dataset.rf; renderResults(true); return; }
    if (e.target.closest("#resPrint")) window.print();
    if (e.target.closest("#resReset")) {
      S = Object.assign({}, DEF); save(); step = 0; lastResults = null; renderCalc();
      const out = $("#calcOut"); out.classList.remove("has");
      out.innerHTML = `<div class="calc__empty">${icon("list-checks").replace('class="ico"', 'class="ico ico--xl"')}<p>${esc(t("calcEmpty"))}</p></div>`;
      $("#calc").scrollIntoView({ behavior: "smooth" });
    }
  });

  /* ---------- intro video ---------- */
  const intro = $("#intro"), vid = $("#introVideo");
  function updateSoundBtn() {
    const b = $("#introSound"); if (!b) return;
    b.innerHTML = `${icon(vid.muted ? "volume-x" : "volume-2")}<span>${esc(t(vid.muted ? "soundOn" : "soundOff"))}</span>`;
  }
  function openIntro(withSound) {
    intro.hidden = false; intro.classList.remove("closing"); document.body.style.overflow = "hidden";
    vid.currentTime = 0; vid.muted = !withSound; updateSoundBtn();
    const p = vid.play(); if (p && p.catch) p.catch(() => { vid.muted = true; updateSoundBtn(); vid.play().catch(() => {}); });
    setTimeout(() => $("#introSkip").focus(), 60);
  }
  function closeIntro() {
    if (intro.hidden) return;
    intro.classList.add("closing"); vid.pause();
    try { sessionStorage.setItem("introSeen", "1"); } catch (e) {}
    setTimeout(() => { intro.hidden = true; document.body.style.overflow = ""; }, 480);
  }
  vid.addEventListener("timeupdate", () => { $("#introProg").style.width = (vid.currentTime / (vid.duration || 30) * 100) + "%"; });
  vid.addEventListener("ended", () => setTimeout(closeIntro, 600));
  vid.addEventListener("click", () => { vid.paused ? vid.play() : vid.pause(); });
  $("#introSound").addEventListener("click", () => { vid.muted = !vid.muted; if (vid.paused) vid.play(); updateSoundBtn(); });
  $("#introSkip").addEventListener("click", closeIntro);
  $("#introClose").addEventListener("click", closeIntro);
  intro.addEventListener("click", e => { if (e.target === intro) closeIntro(); });
  $("#replayVideo").addEventListener("click", () => openIntro(true));

  /* ---------- misc UI ---------- */
  $("#menuBtn").addEventListener("click", () => { const n = $("#nav"); const o = n.classList.toggle("open"); $("#menuBtn").setAttribute("aria-expanded", String(o)); });
  $$("#nav > a, #topicsLink").forEach(a => a.addEventListener("click", () => { if (!isDesktop()) { $("#nav").classList.remove("open"); $("#menuBtn").setAttribute("aria-expanded", "false"); } }));
  $$("img[src*='logo-jafi']").forEach(img => {
    const fail = () => { img.style.display = "none"; if (img.classList.contains("brand__jafi")) { const s = $(".brand__sep"); if (s) s.style.display = "none"; } };
    if (img.complete && !img.naturalWidth) fail(); else img.addEventListener("error", fail);
  });
  window.addEventListener("scroll", () => { $("#toTop").classList.toggle("show", scrollY > 700); }, { passive: true });
  $("#toTop").addEventListener("click", () => scrollTo({ top: 0, behavior: "smooth" }));
  const secs = ["topics", "calc", "download", "contact"].map(id => document.getElementById(id));
  const io = new IntersectionObserver(es => es.forEach(en => {
    if (en.isIntersecting) $$("#nav > a, #topicsLink").forEach(a => a.classList.toggle("active", a.getAttribute("href") === "#" + en.target.id));
  }), { rootMargin: "-45% 0px -50% 0px" });
  secs.forEach(s => s && io.observe(s));
  // reveal + counters
  const rv = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add("in"); rv.unobserve(en.target); } }), { threshold: .12 });
  $$(".section__head, .download, .card, .calc").forEach(el => { el.classList.add("reveal"); rv.observe(el); });
  const cnt = new IntersectionObserver(es => es.forEach(en => {
    if (!en.isIntersecting) return; cnt.unobserve(en.target);
    $$("[data-count]", en.target).forEach(b => { const end = +b.dataset.count, t0 = performance.now();
      const tick = now => { const p = Math.min(1, (now - t0) / 1200); b.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  }), { threshold: .4 });
  cnt.observe($("#stats"));

  /* ---------- boot ---------- */
  if (window.top !== window) $$("#readerPrint").forEach(b => b.style.display = "none"), document.documentElement.classList.add("framed");
  paintIcons();
  const qs = new URLSearchParams(location.search);
  let initial = qs.get("lang");
  if (!initial) { try { initial = localStorage.getItem("lang"); } catch (e) {} }
  setLang(initial || "he", false);
  const h = location.hash.slice(1);
  if (/^ch\d+$/.test(h)) openChapter(h);
  let seen = false; try { seen = sessionStorage.getItem("introSeen") === "1"; } catch (e) {}
  if (!seen && !qs.has("nointro") && !/^ch\d+$/.test(h)) openIntro(false);
})();
