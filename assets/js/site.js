/* Clavis — site behaviour. No dependencies. */

/* ── Email-link codes (runs first, before GoatCounter is loaded) ──────────────
   Links in our emails to businesses carry a short code made for that business, e.g.
   teams.html?ref=email-partner&f=k7q2m (privacy.html#email-links). This block:
   - takes f off the address bar at once, valid or not, and on the trial page also the app's
     ?code=K7Q2-M9XD or #code=K7Q2-M9XD (3.18.2+ opens trial.html?ref=app-sidebar#code=…: a browser never
     sends the part after # to any server), which it hands to trial.js in memory (window.clavisTrialCode).
     GoatCounter's count.js sends the address bar's query with every hit, so neither code reaches it that way;
   - keeps a valid code only in this closure: no cookies, no localStorage or sessionStorage, no
     window.name, so it lasts one page view. A click on a link to another of our pages gets f added
     at that moment, and the next page takes it off again, so one visit stays one firm's visit;
   - reports "opened" only on the first real input (pointer, key, wheel, touch, a mouse move).
     Corporate mail scanners open links in sandboxes without touching the page, and those must not
     look like a visit. Cost: someone who opens the page and leaves without touching it isn't reported.
   Events (the alerts Worker matches ^firm-(open|trial|click)-<code>-[a-z0-9-]{1,60}$):
     firm-open-<code>-<page>   firm-click-<code>-<button>   firm-trial-<code>-<plan> (trial.js)
   Nothing is sent on a local copy or on data-no-analytics pages (encrypt, open); f is still taken off. */
(() => {
  "use strict";
  const CODE = /^[0-9abcdefghjkmnpqrstvwxyz]{5}$/;           // lowercase Crockford: no i, l, o, u
  const INPUTS = ["pointerdown", "keydown", "wheel", "touchstart", "pointermove"];
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 60);
  const key = part => { const k = part.split("=")[0].replace(/\+/g, " "); try { return decodeURIComponent(k); } catch (e) { return k; } };
  // the query without the named parameters; every other parameter is kept exactly as written
  const without = (search, names) => {
    const kept = search.replace(/^\?/, "").split("&").filter(p => p && !names.includes(key(p)));
    return kept.length ? "?" + kept.join("&") : "";
  };

  const params = new URLSearchParams(location.search);
  const trial = /\/trial(\.html)?$/.test(location.pathname);
  // Dodo returns buyers to thanks.html?payment_id=…&status=…: nothing on our side needs them, so they go
  // before GoatCounter, Google Analytics or Clarity can read the address (the status is kept for the purchase event).
  const thanks = /\/thanks(\.html)?$/.test(location.pathname);
  const strip = trial ? ["f", "code"] : thanks ? ["f", "payment_id", "status", "subscription_id"] : ["f"];
  if (trial && params.has("code")) window.clavisTrialCode = params.get("code");
  if (thanks && params.has("status")) window.clavisPaymentStatus = params.get("status");
  // The app's #code=: used when it looks like a PC code and ?code= gave none; taken off either way (#tips-… stays).
  const hashCode = trial ? /^#code=(.*)$/.exec(location.hash) : null;
  if (hashCode && /^[0-9A-Za-z-]{8,12}$/.test(hashCode[1]) && typeof window.clavisTrialCode !== "string") window.clavisTrialCode = hashCode[1];
  if (strip.some(n => params.has(n)) || hashCode) {
    try { history.replaceState(history.state, "", location.pathname + without(location.search, strip) + (hashCode ? "" : location.hash)); } catch (e) { /* keep going */ }
  }

  const host = location.hostname;
  if (host === "localhost" || host === "127.0.0.1" || host === "") return;
  if (document.documentElement.hasAttribute("data-no-analytics")) return;
  // some mail programs take a sentence's full stop or bracket into the link: k7q2m. -> k7q2m
  const code = (params.get("f") || "").trim().replace(/[.,;:)]+$/, "").toLowerCase();
  if (!CODE.test(code)) return;
  window.clavisFirmVisit = true;   // links on this page will carry the code: no Clarity recording (see below)

  // Events wait for GoatCounter's count.js (the next block loads it), as the other blocks do (30 tries).
  const queue = [];
  let tries = 0, waiting = false;
  const flush = () => {
    waiting = false;
    const gc = window.goatcounter;
    if (!gc || typeof gc.count !== "function") { if (++tries < 30) { waiting = true; setTimeout(flush, 1000); } return; }
    while (queue.length) gc.count({ path: queue.shift(), title: "Email link", event: true });   // the title never has the code
  };
  const send = (kind, what) => {
    const name = slug(what);
    if (!name) return;
    queue.push("firm-" + kind + "-" + code + "-" + name);
    if (!waiting) flush();
  };

  // "Opened": the first trusted input; a mouse move counts once the pointer has really moved.
  let page = location.pathname.replace(/^\/+/, "").replace(/\.html$/, "");
  if (page === "index") page = "";
  let opened = false, at = null;
  const open = e => {
    if (opened || !e.isTrusted) return;
    if (e.type === "pointermove") {
      if (!at) { at = [e.clientX, e.clientY]; return; }
      if (Math.abs(e.clientX - at[0]) + Math.abs(e.clientY - at[1]) < 3) return;
    }
    opened = true;
    INPUTS.forEach(t => removeEventListener(t, open, true));
    send("open", page || "home");
  };
  INPUTS.forEach(t => addEventListener(t, open, { capture: true, passive: true }));

  // Links to our other pages take the code along (added at click time, never stored).
  const carry = a => {
    if (a.hasAttribute("download")) return;
    let u;
    try { u = new URL(a.href, location.href); } catch (e) { return; }
    if (u.origin !== location.origin) return;
    const last = u.pathname.split("/").pop();
    if (last.includes(".") && !/\.html$/.test(last)) return;                             // files, not pages
    if (u.hash && u.pathname === location.pathname && u.search === location.search) return; // a jump within this page
    const q = without(u.search, ["f"]);
    u.search = (q ? q + "&" : "?") + "f=" + code;
    a.href = u.href;
  };
  // Clicks on buttons we already count (download-*, buy-*, teams-*, ask-*). Links to the trial page
  // (names ending in -trial) are left out: the trial page reports itself.
  const click = e => {
    if (e.type === "auxclick" && e.button !== 1) return;
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    const counted = t.closest("[data-goatcounter-click]");
    if (counted && e.isTrusted && !/-trial$/.test(counted.dataset.goatcounterClick || "")) send("click", counted.dataset.goatcounterClick || "");
    const a = t.closest("a[href]");
    if (a) carry(a);
  };
  addEventListener("click", click, true);
  addEventListener("auxclick", click, true);

  // trial.js calls this after a new trial key: firm-trial-<code>-<plan>
  window.clavisFirmEvent = (kind, what) => { if (kind === "trial") send("trial", what); };
})();

(() => {
  "use strict";
  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const range = (p, a, b) => clamp((p - a) / (b - a));                 // 0→1 across [a,b]
  const ease  = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  /* ── Nav ──────────────────────────────────────────────────────────── */
  const nav = $(".nav");
  const onScrollNav = () => nav && nav.classList.toggle("scrolled", scrollY > 12);
  addEventListener("scroll", onScrollNav, { passive: true }); onScrollNav();
  const menu = $(".menu-btn");
  if (menu) menu.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    menu.setAttribute("aria-expanded", String(open));
  });

  /* ── Help centre search: filters the article cards as you type ────── */
  const helpSearch = $("[data-help-search]");
  if (helpSearch) helpSearch.addEventListener("input", () => {
    const words = helpSearch.value.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    $$(".help-cat").forEach(sec => {
      let any = false;
      $$(".help-card", sec).forEach(card => {
        const hit = words.every(w => card.textContent.toLowerCase().includes(w));
        card.hidden = !hit; any = any || hit; if (hit) shown++;
      });
      sec.hidden = !any;
    });
    const empty = $(".help-empty");
    if (empty) empty.hidden = shown > 0;
  });

  /* ── Reveal on scroll ─────────────────────────────────────────────── */
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }), { rootMargin: "0px 0px -8% 0px", threshold: .12 });
  $$("[data-reveal]").forEach(el => io.observe(el));

  /* ── Home story: the real Clavis window, scroll-synced ────────────────
     Three zones are measured on every resize — copy on top, the window in the
     middle, the file tray underneath — and placed so they never overlap. Scroll
     progress p (0→1 across #story) then drives everything:
       .02–.17  window rises from under the hero and docks
       .19–.37  files fly from the tray into Source, the path types in
       .41–.64  Execute, the key turns, Encrypting 1…3 of 3
       .62–.72  files come back out as .enc
       .73–.87  feature callouts take the tray
       .86–1    closing line                                                */
  const story = $("#story");
  if (story) {
    const stage = $("#stage"), hero = $("#hero"), copy = $("#copy"), device = $("#device"), win = $("#win");
    const tray = $("#tray"), chips = $$(".chip", tray), callouts = $$(".feat-pill", tray), chaps = $$(".chap", copy);
    const field = $("#field"), pathEl = $("#path"), exec = $("#exec"), seal = $("#seal");
    const dial = $("#pl-dial"), shackle = $("#pl-shackle"), glow = $("#pl-glow"), sbar = $("#sbar"), pbar = $("#pbar"), stxt = $("#stxt"), ssub = $("#ssub");
    const rail = $$("#rail div");
    const W = 880, H = 560, NAV = 76, PATH = "C:\\Users\\you\\Documents\\Tax Returns 2025";
    const lerp = (a, b, t) => a + (b - a) * t;
    const out = t => 1 - Math.pow(1 - t, 3);
    const icons = chips.map(c => $(".fi", c).innerHTML);
    const lockIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/></svg>';
    let L = null, cur = 0, target = 0, raf = 0;
    (() => {
      const NS = "http://www.w3.org/2000/svg", mk = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
      const ticks = $("#pl-ticks"), nums = $("#pl-nums"), grip = $("#pl-grip"), cx = 110, cy = 152;
      for (let i = 0; i < 100; i++) {
        const a = i * 3.6 * Math.PI / 180, r1 = i % 10 ? 37 : 33;
        ticks.appendChild(mk("line", { x1: cx + r1 * Math.sin(a), y1: cy - r1 * Math.cos(a), x2: cx + 42 * Math.sin(a), y2: cy - 42 * Math.cos(a), "stroke-width": i % 10 ? .6 : 1.2, "stroke-opacity": i % 10 ? .45 : .9 }));
        if (i % 10 === 0) { const t = mk("text", { x: cx + 26 * Math.sin(a), y: cy - 26 * Math.cos(a) + 2.5 }); t.textContent = String(i).padStart(2, "0"); nums.appendChild(t); }
      }
      for (let i = 0; i < 20; i++) { const a = i * 18 * Math.PI / 180; grip.appendChild(mk("line", { x1: cx + 9 * Math.sin(a), y1: cy - 9 * Math.cos(a), x2: cx + 14 * Math.sin(a), y2: cy - 14 * Math.cos(a) })); }
    })();

    const offsetIn = (el, anc) => { let x = 0, y = 0; while (el && el !== anc) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent; } return [x, y]; };

    const layout = () => {
      const vw = stage.clientWidth, vh = stage.clientHeight;
      if (!vw || !vh) return;
      const g = clamp(vh * .035, 14, 36), pad = clamp(vh * .04, 14, 44);
      const heroTop = NAV + pad;
      hero.style.top = heroTop + "px";
      const copyH = copy.offsetHeight, trayH = tray.offsetHeight, heroH = hero.offsetHeight;
      const room = vh - heroTop - pad;
      const s = Math.max(.2, Math.min(1, (room - copyH - trayH - 2 * g) / H, (vw - (vw < 640 ? 16 : 40)) / W));
      const free = Math.max(0, room - (copyH + g + s * H + g + trayH));
      const copyTop = heroTop + free / 2;                 // centre the copy · window · tray stack
      copy.style.top = copyTop + "px";
      const dockTop = copyTop + copyH + g;
      tray.style.top = (dockTop + s * H + g) + "px";
      const startTop = Math.max(dockTop, heroTop + heroH + g * 1.6);
      const [fx, fy] = offsetIn(field, device);
      const fieldC = [vw / 2 - s * W / 2 + s * (fx + field.offsetWidth * .35), dockTop + s * (fy + field.offsetHeight / 2)];
      const chipC = chips.map(c => { const [x, y] = offsetIn(c, stage); return [x + c.offsetWidth / 2, y + c.offsetHeight / 2]; });
      L = { s, dockTop, startTop, fieldC, chipC };
    };

    const render = p => {
      if (!L) layout();
      if (!L) return;
      const { s, dockTop, startTop, fieldC, chipC } = L;
      const h = range(p, .015, .085);
      hero.style.opacity = 1 - h;
      hero.style.transform = `translateY(${(-48 * h).toFixed(1)}px)`;
      hero.style.visibility = h >= 1 ? "hidden" : "visible";
      chaps.forEach(c => {
        const a = +c.dataset.a, b = +c.dataset.b;
        const o = range(p, a, a + .035) * (1 - range(p, b - .035, b));
        c.style.opacity = o;
        c.style.transform = `translateY(${((1 - o) * 18).toFixed(1)}px)`;
        c.style.visibility = o > 0 ? "visible" : "hidden";
      });
      // the window rises from under the hero, flattens and docks
      const d = ease(range(p, .05, .17)), k = ease(range(p, .86, .95));
      const scl = s * lerp(.92, 1, d);
      const ty = lerp(startTop, dockTop, d) + scl * H / 2 - H / 2;
      device.style.transform = `translate(-50%, ${ty.toFixed(1)}px) perspective(2200px) rotateX(${(14 * (1 - d)).toFixed(2)}deg) scale(${scl.toFixed(4)})`;
      win.style.boxShadow = `0 70px 120px -50px rgba(0,0,0,.95), 0 0 0 1px rgba(255,255,255,.07), 0 0 ${(90 * k).toFixed(0)}px -10px rgba(217,168,79,.4)`;
      // files: wait in the tray, fly into Source, come back out as .enc
      const trayIn = range(p, .13, .17);
      chips.forEach((c, i) => {
        const a = .19 + i * .03, t = ease(range(p, a, a + .09));
        const b = .62 + i * .022, u = ease(range(p, b, b + .08));
        const enc = p >= b, nm = $("b", c), sm = $("small", c);
        const want = enc ? nm.dataset.out : nm.dataset.in;
        if (nm.textContent !== want) {
          nm.textContent = want; sm.textContent = enc ? sm.dataset.out : sm.dataset.in;
          c.classList.toggle("enc", enc); $(".fi", c).innerHTML = enc ? lockIcon : icons[i];
        }
        const f = enc ? 1 - u : t;                         // 0 = resting in the tray, 1 = inside Source
        const dx = (fieldC[0] - chipC[i][0]) * f, dy = (fieldC[1] - chipC[i][1]) * f - Math.sin(Math.PI * f) * 60;
        c.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${lerp(1, .22, f).toFixed(3)})`;
        c.style.opacity = ((enc ? 1 : trayIn) * (1 - range(f, .55, .9)) * (1 - range(p, .71, .74))).toFixed(3);
      });
      // Source types the folder path
      const typing = range(p, .27, .37), n = Math.round(PATH.length * typing);
      const html = n ? PATH.slice(0, n) + (typing < 1 ? '<span class="caret"></span>' : "") : '<span class="ph">Choose a file or folder…</span>';
      if (pathEl.innerHTML !== html) pathEl.innerHTML = html;
      field.classList.toggle("hot", p > .19 && p < .4);
      // Execute, the seal, the key
      const press = range(p, .41, .43) * (1 - range(p, .44, .46));
      exec.style.transform = `scale(${(1 - .03 * press).toFixed(3)})`;
      const so = range(p, .43, .46) * (1 - range(p, .62, .65));
      seal.style.opacity = so; seal.style.visibility = so > 0 ? "visible" : "hidden";
      // the combination: right to 27 (one turn past), left to 04, right to 91 — then the shackle drops
      const A = n => -n * 3.6;
      const d1 = ease(range(p, .46, .51)), d2 = ease(range(p, .515, .545)), d3 = ease(range(p, .55, .58));
      const ang = p >= .55 ? A(4) + (A(91) - 360 - A(4)) * d3 : p >= .515 ? (A(27) - 360) + (A(4) - (A(27) - 360)) * d2 : (A(27) - 360) * d1;
      dial.setAttribute("transform", `rotate(${ang.toFixed(1)} 110 152)`);
      const drop = range(p, .582, .6), back = t => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
      shackle.setAttribute("transform", `translate(0 ${(-24 * (1 - (drop < 1 ? back(drop) : 1))).toFixed(1)})`);
      const c = range(p, .598, .625);
      glow.setAttribute("opacity", (c > 0 && c < 1 ? Math.sin(Math.PI * c) : 0).toFixed(3));
      // status bar, worded like the app's own
      const prog = range(p, .55, .64);
      pbar.style.transform = `scaleX(${prog.toFixed(3)})`;
      pbar.style.opacity = prog > 0 && prog < 1 ? 1 : 0;
      let st, sub = "", ok = false;
      if (p < .36) st = "Ready";
      else if (p < .55) st = "Tax Returns 2025 · 3 files";
      else if (p < .64) st = `Encrypting ${Math.min(3, 1 + Math.floor(prog * 3))} of 3…`;
      else { st = "Encrypted 3 files in Tax Returns 2025"; sub = p < .86 ? "· originals deleted" : "· locks when you step away"; ok = true; }
      if (stxt.textContent !== st) stxt.textContent = st;
      if (ssub.textContent !== sub) ssub.textContent = sub;
      sbar.classList.toggle("ok", ok);
      callouts.forEach((el, i) => {
        const o = range(p, .73 + i * .02, .76 + i * .02) * (1 - range(p, .845, .87));
        el.style.opacity = o.toFixed(3);
        el.style.transform = `translateY(${((1 - o) * 14).toFixed(1)}px)`;
      });
      const step = p < .41 ? 0 : p < .67 ? 1 : p < .86 ? 2 : 3;
      rail.forEach((r, i) => r.classList.toggle("on", i === step));
    };

    const forced = new URLSearchParams(location.search).get("story");   // ?story=0.7 → fixed frame (screenshots)
    const progress = () => { const r = story.getBoundingClientRect(); return clamp(-r.top / (r.height - innerHeight)); };
    const tick = () => {
      cur += (target - cur) * .16;
      if (Math.abs(target - cur) < .0004) cur = target;
      render(cur);
      raf = cur !== target ? requestAnimationFrame(tick) : 0;
    };
    const onScroll = () => {
      target = forced !== null ? +forced : progress();
      if (reduced || forced !== null) { cur = target; render(cur); }
      else if (!raf) raf = requestAnimationFrame(tick);
    };
    const relayout = () => { layout(); render(cur); };
    addEventListener("scroll", onScroll, { passive: true });
    let rz = 0;
    addEventListener("resize", () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(relayout); });
    if (document.fonts) { document.fonts.addEventListener("loadingdone", relayout); document.fonts.ready.then(relayout); }
    addEventListener("load", relayout);
    onScroll();
  }

  /* ── Download page: the visitor's system first, marked "For this computer" ── */
  const tiles = $$(".os-tile[data-os]");
  if (tiles.length) {
    const ua = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || navigator.userAgent || "";
    // The same test as the home page, which sends touch-only devices here for the email form: an iPad (whose Safari
    // says "Macintosh") or a phone in "desktop site" mode is touch-only too. A link to #signup always shows the form.
    const touchOnly = matchMedia("(hover: none) and (pointer: coarse)").matches && !/Windows NT/.test(navigator.userAgent);
    const phone = /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent) || touchOnly;
    const os = phone ? "" : /win/i.test(ua) ? "windows" : /linux|x11/i.test(ua) ? "linux" : "";
    const mine = tiles.find(t => t.dataset.os === os);
    if (phone) { const n = $("#mobile-note"); if (n) n.hidden = false; }
    if (phone || location.hash === "#signup") {
      $$("form[data-phone-only]").forEach(f => { f.hidden = false; });   // on a PC the download button is enough
      // the browser jumped to #signup while the form was still hidden: jump again now that it is there
      const target = location.hash === "#signup" && document.getElementById("signup");
      if (target) target.scrollIntoView();   // site.css keeps its top clear of the fixed header
    }
    const copy = $("#copy-dl-link");
    if (copy) copy.addEventListener("click", async () => {
      const url = location.origin + "/download.html";
      try { await navigator.clipboard.writeText(url); copy.textContent = "Link copied"; }
      catch (e) { copy.textContent = url; }
    });
    if (mine) { mine.classList.add("is-you"); mine.parentNode.classList.add("detected"); mine.parentNode.prepend(mine); }
  }

  /* ── Blog: filter cards by type ───────────────────────────────────── */
  const filters = $$("[data-blog-filter]");
  filters.forEach(b => b.addEventListener("click", () => {
    const f = b.dataset.blogFilter;
    filters.forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    $$(".post-card[data-tag]").forEach(c => { c.hidden = f !== "all" && c.dataset.tag !== f; });
  }));

  /* ── Articles: a thin reading-progress bar under the top edge ─────── */
  if ($("article .post, .post article, article.post, .wrap.post")) {
    const bar = document.createElement("div");
    bar.className = "readbar"; bar.setAttribute("aria-hidden", "true");
    document.body.appendChild(bar);
    const upd = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      bar.style.transform = `scaleX(${max > 0 ? clamp(scrollY / max) : 0})`;
    };
    addEventListener("scroll", upd, { passive: true }); upd();
  }

  /* ── Guides: side rails on wide screens (site.css "guide side rails") ──
     Left: "On this page" from the guide's h2s (Sources left out). Right: a small Clavis card in place of
     an ad, its text matched to the guide's topic (RAIL_TOPIC; a guide not listed gets the default).
     CSS shows both from 1240px only, so phones and narrow windows see the page as before. */
  const guide = (location.pathname.match(/\/(blog-[a-z0-9-]+?)(?:\.html)?$/) || [])[1];
  const sheet = $(".doc .sheet");
  const article = sheet && $(":scope > .wrap.post", sheet);
  if (guide && article) {
    const RAIL_TOPIC = {
      usb: ["bitlocker-osv-fdv-rdv-drives", "encrypt-usb-drive-windows-11-home", "carry-encrypted-files-on-usb-stick"],
      bitlocker: ["bitlocker-vs-device-encryption-windows-11-home", "check-if-drive-is-encrypted-windows-11",
        "device-encryption-not-available-windows-11", "find-bitlocker-recovery-key-windows-11",
        "turn-off-device-encryption-windows-11", "encrypt-contents-to-secure-data-greyed-out", "is-windows-backup-encrypted"],
      cli: ["7zip-command-line-password", "encrypt-file-powershell", "encrypt-files-command-line-windows",
        "gpg-encrypt-file-windows", "openssl-encrypt-file-windows", "password-protect-zip-file-windows-11"],
      hide: ["hide-folder-windows-11", "lock-folder-password-without-software", "encrypt-folder-on-windows", "keep-files-private-shared-family-pc"],
      photos: ["encrypt-photos-windows", "keep-private-photos-private-laptop"],
      repair: ["protect-files-before-laptop-repair"],
      find: ["find-sensitive-documents-on-your-pc", "find-aadhaar-pan-scans-on-your-pc", "keep-aadhaar-pan-scans-safe-laptop"],
      share: ["encrypt-files-before-emailing", "share-encrypted-files-without-password"],
      cloud: ["encrypt-before-onedrive-google-drive-dropbox", "share-encrypted-folder-team-onedrive-google-drive-dropbox", "local-vs-cloud-encryption"],
      office: ["password-protect-pdf-windows", "batch-password-protect-pdf-files", "password-protect-word-excel-file"],
      shred: ["shred-files-windows-11-what-actually-works"],
      linux: ["file-encryption-linux"],
      quantum: ["nsa-post-quantum-warning-encrypted-files", "post-quantum-recovery-key"],
      team: ["chartered-accountants-protect-client-data", "clinics-protect-patient-records-dpdp",
        "government-employees-protect-official-documents", "lawyers-protect-case-files-evidence", "small-business-protect-employee-salary-data"]
    };
    const FREE_PRO = "Free encrypts files. Pro (USD 24, one-time) adds whole folders.";
    const CARD = {
      default: { h: "Lock your files with a password, right on your PC", p: "Works on Windows 10 and 11, including Home. No account, and nothing is uploaded." },
      usb: { h: "Lock files on a USB stick, even on Windows 11 Home", p: "Home can't use BitLocker To Go. Clavis locks the files you choose with a password, on any drive. No account, nothing uploaded." },
      bitlocker: { h: "Encryption that doesn't need BitLocker", p: "Clavis locks the files you choose with a password on any Windows 10 or 11 PC, Home included, with a recovery key you keep." },
      cli: { h: "Rather not type commands?", p: "Clavis encrypts files with a password in a simple window: AES-256-GCM with Argon2id. Premium adds a command-line tool for scripts.",
        fine: "The command-line tool comes with the installer version, not the Microsoft Store app.", dl: "#dl-btn" },
      hide: { h: "Hiding a folder isn't locking it", p: "Anyone who turns on Show hidden items can open a hidden folder. Clavis puts a real password on the files you choose." },
      photos: { h: "Lock your private photos with a password", p: "Clavis encrypts photos and videos on your PC, so people who borrow it or see your shared screen can't open them." },
      repair: { h: "Lock private files before the repair", p: "Encrypted files stay locked even if the repair shop has your Windows password. Only your Clavis password opens them." },
      find: { h: "Find and lock ID, bank and tax files", p: "Find sensitive files (Pro) helps you find them on this PC, then encrypts the ones you tick. Nothing leaves your computer.",
        fine: "Try every Pro feature free for 7 days." },
      share: { h: "Send files only the right person can open", p: "Send with a password that opens in any browser (free), or share with a Clavis ID so no password is needed at all (Premium)." },
      cloud: { h: "Encrypt before it reaches the cloud", p: "Clavis encrypts on your PC first, so OneDrive, Google Drive and Dropbox only store locked copies. Premium encrypts straight into those folders.",
        fine: "Free encrypts files. Premium (USD 34, one-time) adds cloud and team folders." },
      office: { h: "One password tool for every file type", p: "PDFs, Word and Excel files, photos, ZIPs: Clavis encrypts any file with a password, right on your PC." },
      shred: { h: "Shred files you no longer need", p: "Clavis Free includes Shred for files and folders: best effort on SSDs, USB sticks and memory cards, as this guide explains." },
      linux: { h: "Clavis runs on Linux too", p: "Encrypt files on Ubuntu and Debian with the same app and file format as on Windows.", fine: "Free download for Ubuntu and Debian (.deb)." },
      quantum: { h: "AES-256 for your files, ML-KEM for sharing", p: "Clavis encrypts files on your PC with AES-256-GCM and your password. Shared files and new recovery keys add ML-KEM-768 to X25519. No account, nothing uploaded.",
        fine: "Encrypting files, the recovery key and opening shared files are free." },
      team: { h: "Keep work files locked on every office PC", p: "Clavis encrypts the files you choose on each PC. One-time licences, no subscription.",
        fine: "Team prices: 15% off from 3 licences, 25% off from 10.", link: ["See team prices", "teams.html", "rail-teams"] }
    };
    const topic = Object.keys(RAIL_TOPIC).find(t => RAIL_TOPIC[t].includes(guide.slice(5))) || "default";
    const card = CARD[topic];
    const ref = "?ref=rail-" + guide;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

    // Left: the contents, when there are at least three sections to jump between
    const heads = $$(":scope > h2", article).filter(h => !(h.nextElementSibling && h.nextElementSibling.matches(".sources")));
    const links = [];
    if (heads.length >= 3) {
      const nav = el("nav", "rail rail-l"); nav.setAttribute("aria-label", "On this page");
      const inner = el("div", "rail-in"), list = el("ol", "rail-toc");
      inner.append(el("p", "rail-toc-h", "On this page"), list); nav.append(inner);
      heads.forEach(h => {
        if (!h.id) {
          const base = h.textContent.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "section";
          let id = base, n = 2;
          while (document.getElementById(id)) id = base + "-" + n++;
          h.id = id;
        }
        const a = el("a", "", h.textContent.trim()); a.href = "#" + h.id;
        const li = el("li"); li.append(a); list.append(li); links.push(a);
      });
      sheet.insertBefore(nav, article);
    }

    // Right: the Clavis card
    const aside = el("aside", "rail rail-r"); aside.setAttribute("aria-label", "Clavis Encrypt");
    const box = el("div", "rcard");
    const brand = el("p", "rcard-brand");
    brand.innerHTML = '<svg viewBox="66 124 392 240" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" transform="translate(22 -6)"><path d="M237.9 188.1A96 96 0 1 0 237.9 323.9" stroke-width="40"/><path d="M170 256H404" stroke-width="36"/><path d="M404 256V316" stroke-width="36"/><path d="M342 256V300" stroke-width="32"/></g></svg>';
    brand.append("Clavis Encrypt");
    const btn = el("a", "btn btn-primary rcard-btn");
    btn.href = "download.html" + ref + (card.dl || ""); btn.dataset.goatcounterClick = "rail-download";
    btn.innerHTML = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3v10M5.5 8.5 10 13l4.5-4.5M4 17h12"/></svg>';
    btn.append("Download free");
    const [ltext, lhref, lev] = card.link || ["Try Pro free for 7 days", "trial.html", "rail-trial"];
    const more = el("a", "rcard-link", ltext); more.href = lhref + ref; more.dataset.goatcounterClick = lev;
    box.append(brand, el("p", "rcard-h", card.h), el("p", "rcard-p", card.p), btn, more, el("p", "rcard-fine", card.fine || FREE_PRO));
    const cardIn = el("div", "rail-in"); cardIn.append(box); aside.append(cardIn);
    sheet.append(aside);
    sheet.classList.add("has-rails");

    // the section being read: the last heading that has passed the top third of the screen
    if (links.length) {
      let queued = false;
      const mark = () => {
        queued = false;
        const line = innerHeight * 0.33;
        let cur = -1;
        heads.forEach((h, i) => { if (h.getBoundingClientRect().top <= line) cur = i; });
        links.forEach((a, i) => { if (i === cur) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
      };
      addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(mark); } }, { passive: true });
      mark();
    }
    // the card steps aside while the guide's own call to action is on screen
    const cta = $(".post-cta", article);
    if (cta && "IntersectionObserver" in window) new IntersectionObserver(es => aside.classList.toggle("is-quiet", es[es.length - 1].isIntersecting)).observe(cta);
  }

  /* ── Copy buttons: data-copy="#id" copies that element's text ─────── */
  $$("[data-copy]").forEach(b => b.addEventListener("click", () => {
    const el = $(b.dataset.copy); if (!el) return;
    const label = b.textContent;
    const done = t => { b.textContent = t; setTimeout(() => { b.textContent = label; }, 1600); };
    const pick = () => { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); done("Press Ctrl+C"); };
    if (navigator.clipboard) navigator.clipboard.writeText(el.textContent).then(() => done("Copied"), pick); else pick();
  }));

  /* ── Release info (version, size, notes) ──────────────────────────── */
  const need = $$("[data-release]").length || $("#notes");
  if (need) fetch("data/release.json", { cache: "no-cache" })
    .then(r => r.ok ? r.json() : Promise.reject(r.status))
    .then(rel => {
      $$("[data-release]").forEach(el => {
        const k = el.dataset.release;
        if (k === "date" && rel.date) {
          el.textContent = new Date(rel.date + "T00:00:00").toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
        } else if (rel[k]) el.textContent = rel[k];
      });
      const notes = $("#notes");
      if (notes && rel.notes) notes.innerHTML = md(rel.notes);
    })
    .catch(() => {});

  // Minimal Markdown for release notes: headings, bullets, bold, inline code, links.
  function md(src) {
    src = src.replace(/^# .*\n?/m, "").split(/^## Install/m)[0].trim();
    const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    // [text](https://…) and bare https://… become links; links to this site stay on it (relative).
    const href = u => u.replace(/^https:\/\/clavisenc\.com\//, "") || "./";
    const links = s => s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/(?:[^\s<&]|&amp;)*[^\s<&.,;:!?)\]])/g,
      (m, text, url, bare) => '<a href="' + href(url || bare) + '">' + (text || bare) + "</a>");
    const inline = s => links(esc(s)).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/`(.+?)`/g, "<code>$1</code>");
    let html = "", list = false;
    for (const raw of src.split(/\r?\n/)) {
      const line = raw.trim();
      if (/^[-*] /.test(line)) { if (!list) { html += "<ul>"; list = true; } html += "<li>" + inline(line.slice(2)) + "</li>"; continue; }
      if (list) { html += "</ul>"; list = false; }
      if (!line) continue;
      const h = line.match(/^#{2,3} (.*)/);
      html += h ? "<h3>" + inline(h[1].replace(/^[^\w]+/, "")) + "</h3>" : "<p>" + inline(line) + "</p>";
    }
    return html + (list ? "</ul>" : "");
  }

  $$("[data-year]").forEach(el => el.textContent = new Date().getFullYear());

  // ?solo=<section id>: show only that section, revealed (used to render page previews).
  const solo = new URLSearchParams(location.search).get("solo");
  if (solo && document.getElementById(solo)) {
    // sections may sit inside a paper .sheet: keep whatever holds the target, hide everything else
    const t = document.getElementById(solo);
    $$("main > *, main > .sheet > *").forEach(el => { if (el !== t && !el.contains(t)) el.style.display = "none"; });
    $$("[data-reveal]").forEach(el => el.classList.add("in"));
    document.getElementById(solo).style.paddingTop = "120px";
  }
})();

/* ── Privacy-friendly analytics (GoatCounter) ─────────────────────────────
   No cookies and no cross-site tracking; ordinary visits are counted anonymously,
   so no cookie banner is needed. Exception: email-link codes (the "Email-link codes"
   block at the top of this file; privacy.html#email-links).
   Set ENDPOINT to your GoatCounter URL (from goatcounter.com signup);
   this is the ONLY place to change it. Leave "" to disable. */
(() => {
  "use strict";
  const ENDPOINT = "https://clavis.goatcounter.com/count";
  const host = location.hostname;
  if (!ENDPOINT || host === "localhost" || host === "127.0.0.1" || host === "") return;
  if (document.documentElement.hasAttribute("data-no-analytics")) return;   // e.g. open.html: nothing leaves that page
  const s = document.createElement("script");
  s.async = true;
  s.src = "//gc.zgo.at/count.js";
  s.setAttribute("data-goatcounter", ENDPOINT);
  document.head.appendChild(s);

  /* Where people lose interest, still without cookies: anonymous events for how
     far each page is read, which sections come into view and how long the tab
     stays open. Each fires at most once per page view. They show up in
     GoatCounter as e.g. "read 75% /pricing.html", "saw #features /",
     "stayed 30s /download.html". */
  const page = location.pathname.replace(/\/index\.html$/, "/") || "/";
  const sent = new Set();
  const queue = [];
  const send = (name) => {
    if (sent.has(name)) return;
    sent.add(name);
    queue.push(name);
    flush();
  };
  const flush = () => {
    const gc = window.goatcounter;
    if (!gc || typeof gc.count !== "function") { setTimeout(flush, 1000); return; }
    while (queue.length) {
      const name = queue.shift();
      gc.count({ path: name + " " + page, title: name, event: true });
    }
  };

  // Read depth: 25 / 50 / 75 / 100 % of the page.
  const depth = () => {
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const pct = max <= 0 ? 100 : (window.scrollY / max) * 100;
    for (const mark of [25, 50, 75, 100]) if (pct >= mark - 1) send("read " + mark + "%");
  };
  let ticking = false;
  window.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; depth(); });
  }, { passive: true });
  window.addEventListener("load", depth);   // short pages are read in full without scrolling

  // Sections reached (any <section id> or element with data-track="name").
  if ("IntersectionObserver" in window) {
    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target;
        send("saw " + (el.dataset.track || "#" + el.id));
        seen.unobserve(el);
      }
    }, { threshold: 0.35 });
    document.querySelectorAll("section[id], [data-track]").forEach((el) => seen.observe(el));
  }

  // Time on page: still open (and visible) after 30 s and 2 min.
  let visibleMs = 0, last = Date.now();
  setInterval(() => {
    const now = Date.now();
    if (document.visibilityState === "visible") visibleMs += now - last;
    last = now;
    if (visibleMs >= 30000) send("stayed 30s");
    if (visibleMs >= 120000) send("stayed 2m");
  }, 5000);
})();

/* ── Email before download ──────────────────────────────────────────────────
   Download buttons first ask for an email (required); updates are an optional box.
   The email goes to Brevo ("Downloaders"), which sends the setup guide. The download
   starts either way once a valid email is given, even if Brevo can't be reached.
   Asked once per browser. Off until the form has its Brevo address (data-action). */
(() => {
  "use strict";
  const dlg = document.getElementById("dl-gate");
  const form = document.getElementById("dl-signup");
  if (!dlg || !form || !form.dataset.action || typeof dlg.showModal !== "function") return;
  const KEY = "clavis-dl-email";
  const known = () => { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } };
  const remember = () => { try { localStorage.setItem(KEY, "1"); } catch (e) {} };
  const msg = form.querySelector(".signup-msg"), btn = form.querySelector("button[type=submit]");
  const email = form.querySelector("input[name=EMAIL]");
  const event = name => { const gc = window.goatcounter; if (gc && typeof gc.count === "function") gc.count({ path: name, title: name, event: true }); };

  // The download always starts at once (the link is followed as usual); the guide is offered
  // afterwards on every download until an email is given ("No thanks" isn't remembered).
  // The "download-trial" link opens the trial page, not a download, so it is left out.
  document.querySelectorAll('a[data-goatcounter-click^="download-"]:not([data-goatcounter-click="download-trial"])').forEach(a => a.addEventListener("click", () => {
    if (known() || dlg.open) return;
    msg.textContent = ""; btn.disabled = false;
    setTimeout(() => { dlg.show(); event("download-email-offered"); }, 400);
  }));
  const dismiss = () => { if (!dlg.open) return; event("download-email-dismissed"); dlg.close(); };
  form.querySelector(".dl-gate-x").addEventListener("click", dismiss);
  form.querySelector(".dl-gate-no").addEventListener("click", dismiss);
  dlg.addEventListener("cancel", e => { e.preventDefault(); dismiss(); });
  // show() opens it non-modal, and a non-modal dialog gets no "cancel" from Escape: close it here too
  document.addEventListener("keydown", e => { if (e.key === "Escape" && dlg.open) dismiss(); });

  form.addEventListener("submit", async ev => {
    ev.preventDefault();
    if (!email.value.trim() || !email.checkValidity()) { msg.textContent = "Please enter a valid email address."; msg.dataset.kind = "error"; email.focus(); return; }
    btn.disabled = true; msg.textContent = "Sending…"; msg.dataset.kind = "";
    let ok = false;
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
      const res = await fetch(form.dataset.action + (form.dataset.action.includes("?") ? "&" : "?") + "isAjax=1",
                              { method: "POST", body: new FormData(form), signal: ctl.signal });
      clearTimeout(t);
      const data = await res.json().catch(() => ({}));
      ok = res.ok && !!data.success;
    } catch (e) { ok = false; }
    event(ok ? "download-email-given" : "download-email-failed");
    if (form.querySelector("input[name=OPT_IN]").checked) event("download-email-updates-yes");
    remember();
    msg.textContent = ok ? "Sent. Check your inbox (Outlook or Hotmail: Junk)." : "That didn't go through. Your download isn't affected.";
    msg.dataset.kind = ok ? "" : "error";
    setTimeout(() => dlg.close(), ok ? 3500 : 5000);
  });
})();

/* ── Email sign-up (Brevo double opt-in) ──────────────────────────────────
   Posts the form to Brevo in the background and shows the result in place.
   Brevo answers {"success":true} and emails a confirmation link; the address
   joins the "Website signups" list only after that link is clicked. */
(() => {
  "use strict";
  document.querySelectorAll("form.signup:not([data-gate])").forEach((form) => {
    const msg = form.querySelector(".signup-msg");
    const button = form.querySelector("button[type=submit]");
    const say = (text, kind) => { msg.textContent = text; msg.dataset.kind = kind || ""; };
    const clearError = () => { if (msg.dataset.kind === "error") say(""); };
    form.querySelectorAll("input").forEach((el) => el.addEventListener(el.type === "checkbox" ? "change" : "input", clearError));
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const email = form.querySelector("input[name=EMAIL]");
      const consent = form.querySelector("input[name=OPT_IN]");
      if (!email.value.trim() || !email.checkValidity()) { say("Please enter a valid email address.", "error"); email.focus(); return; }
      if (consent && consent.required && !consent.checked) { say("Please tick the box so we're allowed to email you.", "error"); consent.focus(); return; }
      button.disabled = true;
      say("Sending…");
      try {
        const res = await fetch(form.action + (form.action.includes("?") ? "&" : "?") + "isAjax=1",
                                { method: "POST", body: new FormData(form) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) throw new Error("rejected");
        say(form.dataset.ok || "Almost done: check your inbox and click the link to confirm. Not there in a minute? Look in Junk or Spam (Outlook and Hotmail often put new senders there) and mark it Not junk.", "ok");
        form.classList.add("is-done");
        const gc = window.goatcounter;
        if (gc && typeof gc.count === "function")
          gc.count({ path: form.dataset.signup || "signup", title: "Email sign-up", event: true });
      } catch (e) {
        say("That didn't go through. Please try again, or email ", "error");
        const mail = document.createElement("a");
        mail.href = "mailto:hello@clavisenc.com"; mail.textContent = "hello@clavisenc.com";
        msg.append(mail, ".");
      } finally {
        button.disabled = false;
      }
    });
  });
})();

/* ── After uninstall (uninstalled.html) ─────────────────────────────────
   The Windows uninstaller opens this page as uninstalled.html?v=<version>. The
   app itself sends nothing; this page counts one anonymous event for the version
   and, only if the visitor clicks one, one for the reason. */
(() => {
  "use strict";
  const box = document.querySelector("[data-uninstall-reasons]");
  if (!box) return;
  const queue = [];
  let tries = 0;
  const flush = () => {
    const gc = window.goatcounter;
    if (!gc || typeof gc.count !== "function") { if (++tries < 30) setTimeout(flush, 1000); return; }
    while (queue.length) { const name = queue.shift(); gc.count({ path: name, title: name, event: true }); }
  };
  const event = name => { queue.push(name); flush(); };

  // Version: digits and dots only (anything else in ?v= is ignored). Once per tab, so a reload doesn't count twice.
  const v = new URLSearchParams(location.search).get("v") || "";
  if (/^\d{1,4}(\.\d{1,6}){0,3}$/.test(v)) {
    let seen = false;
    try { seen = sessionStorage.getItem("clavis-uninstalled") === v; sessionStorage.setItem("clavis-uninstalled", v); } catch (e) {}
    if (!seen) event("uninstalled-v" + v);
  }

  const thanks = document.querySelector("[data-reason-thanks]");
  const buttons = [...box.querySelectorAll("button[data-reason]")];
  buttons.forEach(b => b.addEventListener("click", () => {
    const reason = b.dataset.reason;
    if (box.dataset.done || !/^[a-z-]{1,32}$/.test(reason)) return;
    box.dataset.done = "1";
    event("uninstall-reason-" + reason);
    buttons.forEach(o => { o.disabled = true; o.setAttribute("aria-pressed", String(o === b)); });
    if (thanks) thanks.hidden = false;
  }));
})();

/* Wide tables and code blocks that scroll sideways (mostly on phones) must be reachable by keyboard
   (WCAG 2.1.1): while one overflows it gets tabindex=0 and a name, so arrow keys can scroll it. */
(function () {
  const boxes = document.querySelectorAll(".table-wrap, main pre");
  if (!boxes.length) return;
  const kind = el => (el.matches("pre") ? "Code" : "Table");
  const number = new Map([...boxes].map((el, i, all) => [el, [...all].slice(0, i + 1).filter(o => kind(o) === kind(el)).length]));
  const fit = () => boxes.forEach(el => {
    const scrolls = el.scrollWidth > el.clientWidth + 1;
    if (scrolls && !el.hasAttribute("tabindex")) {
      el.tabIndex = 0;
      el.dataset.kbScroll = "1";
      if (!el.hasAttribute("aria-label")) {
        el.setAttribute("role", "region");
        el.setAttribute("aria-label", `${kind(el)} ${number.get(el)}, scrolls sideways`);   // a landmark: names must be unique
        el.dataset.kbLabel = "1";
      }
    } else if (!scrolls && el.dataset.kbScroll) {
      el.removeAttribute("tabindex");
      delete el.dataset.kbScroll;
      if (el.dataset.kbLabel) { el.removeAttribute("role"); el.removeAttribute("aria-label"); delete el.dataset.kbLabel; }
    }
  });
  fit();
  let t;
  window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(fit, 150); });
})();

/* Release notes / Changelog switch at the bottom of release-notes-*.html and changelog.html: the dark pill
   slides to the side you choose, then that page opens. Choosing the page you're on takes you to its top. */
(function () {
  const sw = document.querySelector(".rn-switch");
  if (!sw) return;
  const links = [...sw.querySelectorAll("a[data-side]")];
  const home = sw.dataset.on;
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const choose = side => {
    sw.dataset.on = side;
    links.forEach(a => (a.dataset.side === side ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  };
  links.forEach(a => a.addEventListener("click", e => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // new tab or window: the browser's job
    e.preventDefault();
    if (a.dataset.side === home) { window.scrollTo({ top: 0, behavior: still() ? "auto" : "smooth" }); return; }
    choose(a.dataset.side);
    if (still()) { location.href = a.href; return; }
    // A page reached by the switch keeps its fade-in animation's last frame (fully shown), which would win over
    // the fade-out: drop it first, let the browser take in the change, then fade out while the pill slides.
    document.documentElement.classList.remove("rn-in");
    void document.body.offsetWidth;
    document.body.classList.add("rn-leaving");
    try { sessionStorage.setItem("rn-switch", a.getAttribute("href")); } catch (err) { /* no fade-in, still fine */ }
    setTimeout(() => { location.href = a.href; }, 340);
  }));
  // Coming back with the Back button, the browser may show this page as it was left: faded, pill moved across.
  window.addEventListener("pageshow", () => { choose(home); document.body.classList.remove("rn-leaving"); });
})();

/* Time-limited notices (data-until="YYYY-MM-DD", last day included) hide themselves afterwards,
   so the site never shows an expired offer even if nobody removes it. */
(function () {
  document.querySelectorAll("[data-until]").forEach(el => {
    const end = new Date(el.getAttribute("data-until") + "T23:59:59");
    if (!isNaN(end) && new Date() > end) el.hidden = true;
  });
})();

/* Launch offer bar at the top of every page, until the offer ends (then nothing is added).
   Closing it hides it for the rest of the visit. */
(function () {
  const END = new Date("2026-11-30T23:59:59");
  if (!(new Date() <= END)) return;
  if (/(^|\/)(thanks|uninstalled|404)\.html$/.test(location.pathname)) return;
  try { if (sessionStorage.getItem("offer-closed") === "1") return; } catch (e) { /* storage blocked: show it */ }
  const bar = document.createElement("div");
  bar.className = "offer-bar";
  bar.setAttribute("role", "region");
  bar.setAttribute("aria-label", "Launch offer");
  bar.innerHTML = '<span><span class="offer-long">Hurry: launch offer ends 30 Nov. 20% off Pro &amp; Premium with code </span><code>LAUNCH20</code><span class="offer-short"> = 20% off until 30 Nov</span></span>'
    + '<a href="pricing.html?ref=offer-bar">See pricing &rarr;</a>'
    + '<button type="button" class="offer-close" aria-label="Close">&times;</button>';
  document.body.prepend(bar);
  const root = document.documentElement;
  const fit = () => root.style.setProperty("--offer-h", bar.offsetHeight + "px");
  root.classList.add("has-offer");
  fit();
  window.addEventListener("resize", fit);
  bar.querySelector(".offer-close").addEventListener("click", () => {
    // The page loses the bar's reserved space when it closes: scroll up by the same amount so
    // whatever the reader is looking at stays exactly where it is instead of sliding under the nav.
    const h = bar.offsetHeight;
    bar.remove();
    root.classList.remove("has-offer");
    if (window.scrollY > 0) window.scrollTo({ top: Math.max(0, window.scrollY - h), behavior: "instant" });
    window.removeEventListener("resize", fit);
    try { sessionStorage.setItem("offer-closed", "1"); } catch (e) { /* fine */ }
  });
})();

/* ── Google Analytics and Microsoft Clarity (privacy.html#google-analytics) ─────────────────
   Both are off on data-no-analytics pages (encrypt, open) and on local copies. The visitor's choice
   is kept in localStorage "clavis-analytics": "yes" (both on) or "no" (neither loads). Global Privacy
   Control turns Clarity off. Clarity gets analytics consent only, never Microsoft's advertising use.
   EU, EEA, UK and Switzerland: Google Analytics sets no cookies until Allow (consent mode; Google
   finds the region itself), and Clarity gets consent only after Allow. Our api.clavisenc.com/where
   says whether the visitor's country needs asking (it stores nothing); if it can't be reached we ask.
   Never sent: emails, PC codes, keys, ?f= codes, payment ids, organisation names, anything about files.
   The address sent is the path plus only ref, utm_* and cid. */
(() => {
  "use strict";
  const GA_ID = "G-K2NCMQ7V68";
  const CLARITY_ID = "zr2j2uaknb";
  const KEY = "clavis-analytics";
  const WHERE = "https://api.clavisenc.com/where";
  const GRANTED = { ad_Storage: "denied", analytics_Storage: "granted" };   // analytics only, no advertising use

  const host = location.hostname;
  if (host === "localhost" || host === "127.0.0.1" || host === "") return;
  if (document.documentElement.hasAttribute("data-no-analytics")) return;

  const read = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  const stored = read();
  const state = {
    choice: ["yes", "no"].includes(stored) ? stored : null,
    gpc: navigator.globalPrivacyControl === true,
    region: null,              // "required" | "no" | "unknown" once /where has answered or failed
    ga: false, clarity: false, // loaded on this page
  };
  const clarityAllowed = () => state.choice !== "no" && !state.gpc;

  // The address Google sees: path plus ref, utm_* and cid only (the top block already took f, code and payment ids off).
  const keptQuery = search => {
    const kept = [];
    new URLSearchParams(search).forEach((v, k) => {
      if (k === "ref" || k === "cid" || /^utm_[a-z_]+$/.test(k)) kept.push(encodeURIComponent(k) + "=" + encodeURIComponent(v));
    });
    return kept.length ? "?" + kept.join("&") : "";
  };
  const cleanLocation = () => location.origin + location.pathname + keptQuery(location.search);
  // The page before, when it was ours, cleaned the same way (an older address may still hold a code or payment id).
  const cleanReferrer = () => {
    let r;
    try { r = new URL(document.referrer); } catch (e) { return null; }
    return r.origin === location.origin ? r.origin + r.pathname + keptQuery(r.search) : null;
  };

  window.dataLayer = window.dataLayer || [];
  const gtag = function () { window.dataLayer.push(arguments); };

  const loadGA = () => {
    if (state.ga) return;
    state.ga = true;
    window["ga-disable-" + GA_ID] = false;
    window.gtag = gtag;
    // Denied everywhere until a stored choice or /where says otherwise (3.5 s: /where gives up after 3), so Google's
    // own idea of the country never sets cookies for a visitor our banner is still asking.
    gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied", wait_for_update: 3500 });
    gtag("set", "ads_data_redaction", true);
    gtag("set", "url_passthrough", false);
    if (state.choice === "yes") gtag("consent", "update", { analytics_storage: "granted" });
    gtag("js", new Date());
    const cfg = { page_location: cleanLocation(), allow_google_signals: true, allow_ad_personalization_signals: false,
                  cookie_expires: 34214400 };   // 396 days: _ga cookies last 13 months, not Google's default 2 years
    const ref = cleanReferrer();
    if (ref) cfg.page_referrer = ref;
    gtag("config", GA_ID, cfg);
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
    document.head.appendChild(s);
  };

  // Clarity starts only after a real visit: the first scroll, pointer press or key press on the page. Email link
  // scanners open pages without any of those, and made most of the recordings. The consent rules are unchanged:
  // loadClarity() still asks clarityAllowed() (and, in the regions we ask, waits for Allow) before anything is armed,
  // and startClarity() asks again, so a "No thanks" given meanwhile is obeyed.
  const startClarity = () => {
    if (state.clarity || !clarityAllowed() || window.clavisFirmVisit) return;   // email visits: links carry the code
    state.clarity = true;
    // Loaded only once it may run with consent: Clarity's servers set Microsoft cookies (MUID) even in its
    // no-consent mode, so visitors we ask get no Clarity until they allow it.
    // Microsoft's snippet: a queue until the tag arrives.
    window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
    window.clarity("consentv2", GRANTED);
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://www.clarity.ms/tag/" + CLARITY_ID;
    document.head.appendChild(s);
  };
  let clarityWaiting = false;
  const loadClarity = () => {
    if (state.clarity || clarityWaiting || !clarityAllowed() || window.clavisFirmVisit) return;
    clarityWaiting = true;
    const EVENTS = ["scroll", "pointerdown", "keydown"];
    const go = e => {
      if (e && e.isTrusted === false) return;       // a script's own event is not a visitor
      EVENTS.forEach(t => removeEventListener(t, go, true));
      clarityWaiting = false;
      startClarity();
    };
    EVENTS.forEach(t => addEventListener(t, go, { capture: true, passive: true }));
  };

  /** Sends one event to Google Analytics and Clarity, when they're on. */
  window.clavisTrack = (name, params) => {
    if (state.choice === "no") return;
    if (state.ga) gtag("event", name, params || {});
    if (state.clarity && clarityAllowed()) window.clarity("event", name);
  };

  /** Stores a choice and applies it to this page at once. */
  const set = choice => {
    if (!["yes", "no"].includes(choice)) return;
    try { localStorage.setItem(KEY, choice); } catch (e) { /* this page still obeys it */ }
    state.choice = choice;
    if (choice === "no") {
      if (state.ga) { gtag("consent", "update", { analytics_storage: "denied" }); window["ga-disable-" + GA_ID] = true; }
      if (state.clarity) window.clarity("consent", false);
      return;
    }
    loadGA();
    window["ga-disable-" + GA_ID] = false;
    gtag("consent", "update", { analytics_storage: "granted" });
    if (state.clarity) window.clarity("consentv2", GRANTED); else startClarity();   // pressing Allow is itself a real interaction; startClarity grants as it loads
  };

  window.clavisAnalytics = {
    get region() { return state.region; },
    get choice() { return state.choice; },
    get gpc() { return state.gpc; },
    set,
  };

  if (state.choice !== "no") loadGA();
  if (state.choice === "yes") loadClarity();

  const known = region => {
    state.region = region;
    if (region === "no" && state.choice === null) {
      if (state.ga) gtag("consent", "update", { analytics_storage: "granted" });
      loadClarity();
    }
    document.dispatchEvent(new CustomEvent("clavis-analytics-region", { detail: { region } }));
    showBanner();
  };
  if (state.choice === null) {
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = setTimeout(() => ctl && ctl.abort(), 3000);
    fetch(WHERE, { cache: "no-store", credentials: "omit", signal: ctl ? ctl.signal : undefined })
      .then(r => (r.ok ? r.json() : null))
      .then(d => known(d && (d.consent === "required" || d.consent === "no") ? d.consent : "unknown"))
      .catch(() => known("unknown"))
      .finally(() => clearTimeout(timer));
  }

  // Every counted click (data-goatcounter-click) also goes to Google Analytics and Clarity.
  document.addEventListener("click", e => {
    const el = e.target && e.target.closest ? e.target.closest("[data-goatcounter-click]") : null;
    if (!el || state.choice === "no") return;
    const name = el.dataset.goatcounterClick || "";
    if (!name) return;
    if (state.ga) gtag("event", "button_click", { button: name });
    if (state.clarity && clarityAllowed()) window.clarity("event", name);
    if (/^download-/.test(name) && name !== "download-trial") window.clavisTrack("download_click", { button: name });
    const buy = /^buy-(pro|premium)$/.exec(name);
    if (buy) window.clavisTrack("checkout_start", { source: /\/trial(\.html)?$/.test(location.pathname) ? "trial" : "pricing", plan: buy[1] });
  }, true);

  // Only a payment Dodo reports as succeeded (the top block kept its status); a reload has none, so it isn't counted twice.
  if (/\/thanks(\.html)?$/.test(location.pathname) && window.clavisPaymentStatus === "succeeded") window.clavisTrack("purchase", {});

  /* The cards: the short one asks visitors in the EU, EEA, UK and Switzerland (and anyone whose region
     we couldn't check) before anything is stored; "Cookie settings" in the footer opens the full
     one for everyone. Allow and No thanks look the same on purpose. One card at a time. */
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const privacyLink = (text, hash) => { const a = el("a", "", text); a.href = "privacy.html#" + hash; return a; };
  let card = null, opener = null;

  function place(c) {
    const skip = document.querySelector("body > .skip");
    if (skip) skip.after(c); else document.body.prepend(c);
    const fit = () => { if (card === c) document.body.style.paddingBottom = (c.offsetHeight + 24) + "px"; };
    fit();
    window.addEventListener("resize", fit);
    c._unfit = () => window.removeEventListener("resize", fit);
  }

  function closeCard(back) {
    if (!card) return;
    const c = card;
    card = null;
    c._unfit();
    c.remove();
    document.body.style.paddingBottom = "";
    if (back && opener) opener.focus();
  }

  function showBanner() {
    if (card || state.choice !== null || state.region === null || state.region === "no") return;
    const c = el("div", "consent consent-ask");
    c.setAttribute("role", "dialog");
    c.setAttribute("aria-label", "Cookies and analytics");
    const p = el("p", "consent-text",
      "We use cookies only to understand how this website is used. The Clavis app itself collects nothing. ");
    p.append(privacyLink("Privacy policy", "this-website"));
    const row = el("div", "consent-buttons");
    const yes = el("button", "consent-btn", "Allow"), no = el("button", "consent-btn", "No thanks");
    yes.type = no.type = "button";
    yes.addEventListener("click", () => { set("yes"); closeCard(false); });
    no.addEventListener("click", () => { set("no"); closeCard(false); });
    row.append(yes, no);
    c.append(p, row);
    card = c;
    place(c);
  }

  function showChoices() {
    closeCard(false);
    const c = el("div", "consent consent-choices");
    c.setAttribute("role", "dialog");
    c.setAttribute("aria-labelledby", "consent-title");
    const close = el("button", "consent-close");
    close.type = "button";
    close.setAttribute("aria-label", "Close");
    close.innerHTML = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2 2 12"/></svg>';
    close.addEventListener("click", () => closeAndAsk());
    const h = el("h2", "consent-title", "Cookie settings");
    h.id = "consent-title";
    const on = state.choice === "yes" || (state.choice === null && state.region === "no");
    const option = (id, label, about, checked) => {
      const row = el("div", "consent-option");
      const box = el("input");
      box.type = "checkbox"; box.id = id; box.checked = checked;
      const lab = el("label", "", label);
      lab.htmlFor = id;
      const small = el("p", "consent-about", about);
      small.id = id + "-about";
      box.setAttribute("aria-describedby", small.id);
      const text = el("div");
      text.append(lab, small);
      row.append(box, text);
      return [row, box];
    };
    const [r1, analytics] = option("consent-analytics", "Analytics cookies",
      "Show us which pages of this website are read and what's clicked, so we can make it easier to use.", on);
    c.append(close, h, r1);
    if (state.gpc) c.append(el("p", "consent-about consent-gpc", "Your browser sends Global Privacy Control, so Clarity stays off."));
    const note = el("p", "consent-note",
      "Your choice is kept in this browser. ");
    note.append(privacyLink("Privacy policy", "your-choices"));
    const save = el("button", "consent-btn", "Save");
    save.type = "button";
    save.addEventListener("click", () => {
      set(analytics.checked ? "yes" : "no");
      closeCard(true);
    });
    const row = el("div", "consent-buttons");
    row.append(save);
    c.append(note, row);
    c.addEventListener("keydown", e => { if (e.key === "Escape") { e.preventDefault(); closeAndAsk(); } });
    card = c;
    place(c);
    analytics.focus();
  }

  // Closing the choices without saving: back to the short card if this visitor still has to be asked.
  function closeAndAsk() { closeCard(true); showBanner(); }

  const legal = document.querySelector('footer a[href="privacy.html"]');
  if (legal) {
    const a = privacyLink("Cookie settings", "your-choices");
    a.addEventListener("click", e => { e.preventDefault(); opener = a; showChoices(); });
    legal.after(a);
  }
})();
